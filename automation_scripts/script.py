"""Upload every backtest PDF in a folder to the backend's admin upload endpoint.

Note: the backend now serves this at POST /admin/backtests/files, but DEFAULT_URL below still points
at the old POST /backtests path. Pass --url http://127.0.0.1:8080/admin/backtests/files (or set
BACKTESTS_API_URL) until the default is updated.

The endpoint parses the file name (COURSE_PROFESSOR_YYYYMM_TESTTYPE_STATE_ID.pdf), creates the
course if needed, stores the PDF in R2 and inserts the back_test row, so this script only has
to send the files. Expected layout:  <backtests_dir>/<COURSE>/<file name>.pdf

Malformed filenames and UNKNOWN course/state are held for review without uploading or
recording them in uploaded.log. UNKNOWN professor, term and test type are allowed. States
are BLANK, SOLUTION and USERFILLED (stored as FILLED); FILLED is also accepted.

The endpoint isn't idempotent (uploading a file twice creates two rows), so each successful
upload is recorded in uploaded.log next to this script and skipped on later runs. Delete that
file, or pass --no-resume, to upload everything again.

The backtests folder comes from, in order: the command-line argument, the BACKTESTS_DIR
environment variable, or BACKTESTS_DIR in backend/.env. A relative path is taken from the repo
root. The endpoint URL comes from BACKTESTS_API_URL the same way, defaulting to
http://127.0.0.1:8080/backtests.

Usage:
  python script.py [backtests_dir] [--url URL] [--uploader NAME] [--dry-run] [--no-resume]

Common runs (from the repo root, with the backend running):
  python automation_scripts/script.py --dry-run
      Counts what would be uploaded and lists held files; sends nothing and leaves uploaded.log alone.
  python automation_scripts/script.py --url http://127.0.0.1:8080/admin/backtests/files
      The real upload. Safe to stop with Ctrl+C and run again: finished files are skipped.
  python automation_scripts/script.py --no-resume
      Uploads everything again, ignoring uploaded.log. This creates duplicate rows for files that
      were already uploaded, so only use it after the old rows have been deleted.

Exit status: 0 when every attempted upload succeeded, 1 when any failed or the backend could not be
reached. Held files don't count as failures.
"""

import argparse
import os
import re
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

# This file lives in <repo>/automation_scripts, so the repo root is two levels up
REPO_ROOT = Path(__file__).resolve().parent.parent
# Shared with the backend container; BACKTESTS_DIR and BACKTESTS_API_URL can be set here
ENV_FILE = REPO_ROOT / "backend" / ".env"
# One line per uploaded file ("COURSE/filename.pdf"); this is what makes re-runs resume
LOG_FILE = Path(__file__).resolve().parent / "uploaded.log"
# 127.0.0.1 rather than localhost: on Windows, localhost tries IPv6 first and Docker's IPv6 port forward hangs
DEFAULT_URL = "http://127.0.0.1:8080/backtests"


def read_env_var(name, env_file=ENV_FILE):
    """Looks up name in the environment, then in a KEY=VALUE .env file. Returns None if unset."""
    if os.environ.get(name):
        return os.environ[name]
    if not env_file.is_file():
        return None
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        if key.strip() == name:
            return value.strip().strip("\"'") or None
    return None


def resolve_backtests_dir(arg):
    """Returns the folder of course subfolders to upload from.

    Uses the command-line argument if given, otherwise BACKTESTS_DIR. A relative path is taken from
    the repo root (not the current directory), so BACKTESTS_DIR=backtests means <repo>/backtests
    wherever the script is run from. Exits with a message if neither is set.
    """
    value = arg if arg is not None else read_env_var("BACKTESTS_DIR")
    if value is None:
        raise SystemExit(f"No backtests folder: pass one as an argument or set BACKTESTS_DIR in {ENV_FILE}")
    path = Path(value)
    return path if path.is_absolute() else REPO_ROOT / path


def read_uploaded():
    """Returns the set of "COURSE/filename.pdf" keys already uploaded, from uploaded.log."""
    if not LOG_FILE.is_file():
        return set()
    return set(LOG_FILE.read_text(encoding="utf-8").splitlines())


def filename_issue(pdf):
    """Returns why a file needs review, or None when its metadata can be imported.

    This mirrors the checks the backend makes when it parses the name, so files it would reject
    are caught here instead of costing a request (and an R2 upload) each.
    Example of a valid name: CSCI-1100_Uzma-@-Mushtaque_202301_QUIZ-1_USERFILLED_12345678.pdf
    """
    parts = pdf.stem.split("_")
    if len(parts) != 6 or any(not part.strip() for part in parts):
        return "expected COURSE_PROFESSOR_YYYYMM_TESTTYPE_STATE_ID with six nonempty fields"
    course, professor, term, _, state, _ = parts
    if course.upper() == "UNKNOWN":
        return "course is UNKNOWN"
    if not re.fullmatch(r"[A-Z]{2,4}-[0-9]{4}", course):
        return "invalid course code"
    if state.upper() == "UNKNOWN":
        return "state is UNKNOWN"
    if state.upper() not in {"BLANK", "SOLUTION", "USERFILLED", "FILLED"}:
        return "invalid exam state"
    # Professor is First-M-Last; "@" stands in for a missing middle initial
    if professor.upper() != "UNKNOWN":
        name = professor.split("-", 2)
        if (len(name) != 3 or not name[0].strip() or not name[2].strip()
                or not re.fullmatch(r"@|[A-Z]{1,3}", name[1])):
            return "expected professor as Firstname-Middleinitial-Lastname"
    # Term is YYYYMM where the month picks the semester: 01 spring, 05 summer, 09 fall
    if term.upper() != "UNKNOWN" and (
        not re.fullmatch(r"[0-9]{6}", term) or term[4:] not in {"01", "05", "09"}
    ):
        return "expected term as YYYY01, YYYY05 or YYYY09"
    return None


def multipart_body(pdf, fields):
    """Builds a multipart/form-data body with the PDF as the 'file' part.

    Built by hand so the script needs only the standard library (no requests package).
    Each field becomes its own part; the random boundary separates the parts.
    """
    boundary = uuid.uuid4().hex
    chunks = []
    for name, value in fields.items():
        chunks.append(
            f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
        )
    chunks.append(
        (
            f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{pdf.name}"\r\n'
            "Content-Type: application/pdf\r\n\r\n"
        ).encode()
    )
    chunks.append(pdf.read_bytes())
    chunks.append(f"\r\n--{boundary}--\r\n".encode())
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def upload(pdf, url, fields):
    """POSTs one PDF. Returns None on success or an error message. Raises URLError if the server is unreachable."""
    body, content_type = multipart_body(pdf, fields)
    request = urllib.request.Request(url, data=body, method="POST", headers={"Content-Type": content_type})
    try:
        with urllib.request.urlopen(request, timeout=60):
            return None
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8", errors="replace").strip()
        return f"HTTP {err.code}: {detail[:200]}"
    except (TimeoutError, ConnectionError) as err:
        # The server may or may not have stored the file; check before re-uploading it
        return f"{type(err).__name__}: {err}"


def main():
    """Finds the PDFs, sorts out which still need uploading, then uploads them one at a time.

    Steps: read the options, locate the backtests folder, skip files already in uploaded.log, hold
    back files whose names won't parse, print a summary, and (unless --dry-run) upload the rest.
    """
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("backtests_dir", nargs="?", help="defaults to BACKTESTS_DIR from the environment or backend/.env")
    ap.add_argument("--url", default=read_env_var("BACKTESTS_API_URL") or DEFAULT_URL)
    ap.add_argument("--uploader", default="anonymous")
    ap.add_argument("--dry-run", action="store_true", help="show upload counts and held files without sending anything")
    ap.add_argument("--no-resume", action="store_true", help="upload files even if uploaded.log says they're done")
    args = ap.parse_args()

    backtests_dir = resolve_backtests_dir(args.backtests_dir)
    if not backtests_dir.is_dir():
        ap.error(f"not a directory: {backtests_dir}")

    # Split the PDFs into: already uploaded (skipped), held for review (bad names), and to upload
    pdfs = sorted(backtests_dir.glob("*/*.pdf"))
    done = set() if args.no_resume else read_uploaded()
    # Files are keyed as "COURSE/filename.pdf", the same form written to uploaded.log below
    pending = [pdf for pdf in pdfs if f"{pdf.parent.name}/{pdf.name}" not in done]
    todo, held = [], []
    for pdf in pending:
        issue = filename_issue(pdf)
        if issue:
            held.append((pdf, issue))
        else:
            todo.append(pdf)
    print(f"{len(pdfs)} PDFs found, {len(pdfs) - len(pending)} already uploaded, "
          f"{len(held)} held for review, {len(todo)} to upload -> {args.url}")
    for pdf, issue in held:
        print(f"HELD {pdf.parent.name}/{pdf.name}: {issue}")

    if args.dry_run or not todo:
        return

    # Upload one file at a time. Each success is written to uploaded.log immediately (and flushed),
    # so stopping partway loses nothing; a failure isn't logged, so the next run retries it.
    # Sent with every file as form fields. The uploader name is stored on each backtest row;
    # anonymous=false means that name is shown rather than hidden.
    fields = {"uploader": args.uploader, "anonymous": "false"}
    failed = []
    with LOG_FILE.open("a", encoding="utf-8", newline="\n") as log:
        for i, pdf in enumerate(todo, 1):
            key = f"{pdf.parent.name}/{pdf.name}"
            try:
                error = upload(pdf, args.url, fields)
            except urllib.error.URLError as err:
                # The backend itself is unreachable, so every remaining upload would fail too: stop now
                sys.exit(f"\ncan't reach {args.url} ({err.reason}); is the backend running? "
                         f"{i - 1 - len(failed)} uploaded this run, re-run to resume")
            if error:
                failed.append((key, error))
                print(f"[{i}/{len(todo)}] FAILED {key}: {error}")
            else:
                log.write(key + "\n")
                log.flush()
                print(f"[{i}/{len(todo)}] ok {key}")

    print(f"\n{len(todo) - len(failed)} uploaded, {len(failed)} failed, {len(held)} held for review")
    for key, error in failed:
        print(f"  {key}: {error}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
