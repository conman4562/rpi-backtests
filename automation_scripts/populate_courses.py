"""Create a course for every entry in catalog.json through the backend's POST /courses endpoint.

catalog.json maps COURSE-CODE (e.g. CSCI-1100) to an entry with a "name" (and other fields the
courses table has no column for, such as the description). Each entry is sent as
{"code": ..., "name": ...}.

The endpoint only creates courses: if a code already exists it answers 400 "already exists" and
leaves the stored name alone. Those are counted as skipped, not failures, so the script is safe to
re-run. That also means a course created earlier by a backtest upload (whose name is just its
code) keeps that name; run this script before uploading backtests, or fix those names separately.

The endpoint URL comes from, in order: --url, the COURSES_API_URL environment variable, or
COURSES_API_URL in backend/.env, defaulting to http://127.0.0.1:8080/courses.

Usage:
  python populate_courses.py [--catalog FILE] [--url URL] [--workers N] [--dry-run]

catalog.json is not in the repo; put a copy at automation_scripts/catalog.json or pass --catalog.
Each entry looks like this (only "name" is used):
  "CSCI-1100": {"subj": "CSCI", "crse": "1100", "name": "Computer Science I",
                "description": "...", "source": "SIS"}

Common runs (from the repo root, with the backend running):
  python automation_scripts/populate_courses.py --dry-run
      Checks the catalog and prints how many courses would be sent; sends nothing.
  python automation_scripts/populate_courses.py
      Creates the courses, printing progress every 250. If it stops early, run it again: courses
      created the first time come back as "already existed".

Order matters: run this before uploading backtests. A backtest upload creates a missing course with
its code as the name; once that course exists, this script can't rename it (update_course_names.py
generates SQL for that case).

Exit status: 0 when no course failed, 1 when any failed or the backend could not be reached.
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

# This file lives in <repo>/automation_scripts, so the repo root is two levels up
REPO_ROOT = Path(__file__).resolve().parent.parent
# Shared with the backend container; COURSES_API_URL can be set here
ENV_FILE = REPO_ROOT / "backend" / ".env"
DEFAULT_CATALOG = Path(__file__).resolve().parent / "catalog.json"
# 127.0.0.1 rather than localhost: on Windows, localhost tries IPv6 first and Docker's IPv6 port forward hangs
DEFAULT_URL = "http://127.0.0.1:8080/courses"

# Column limits from the course table: code VARCHAR(20), name VARCHAR(255)
MAX_CODE_LENGTH = 20
MAX_NAME_LENGTH = 255

# Outcomes of one POST. UNREACHABLE means the backend isn't answering at all, which stops the run;
# FAILED is a single course that went wrong, which is reported and the run carries on.
CREATED, EXISTS, FAILED, UNREACHABLE = "created", "exists", "failed", "unreachable"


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


def load_courses(catalog_path):
    """Returns (courses, problems): courses is a sorted list of (code, name); problems explains skipped entries.

    An entry is skipped, rather than sent, if the course table could not store it: an empty name,
    or a code or name longer than its column. Sending those would only get an error back.
    """
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    courses, problems = [], []
    for code, entry in sorted(catalog.items()):
        name = (entry.get("name") or "").strip() if isinstance(entry, dict) else ""
        if not name:
            problems.append((code, "no name"))
        elif len(code) > MAX_CODE_LENGTH:
            problems.append((code, f"code longer than {MAX_CODE_LENGTH} characters"))
        elif len(name) > MAX_NAME_LENGTH:
            problems.append((code, f"name longer than {MAX_NAME_LENGTH} characters"))
        else:
            courses.append((code, name))
    return courses, problems


def create_course(url, code, name):
    """POSTs one course. Returns (status, detail) where status is CREATED, EXISTS, FAILED or UNREACHABLE."""
    body = json.dumps({"code": code, "name": name}).encode("utf-8")
    request = urllib.request.Request(
        url, data=body, method="POST", headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(request, timeout=60):
            return CREATED, ""
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8", errors="replace").strip()
        # CourseService.uploadCourse answers 400 "Course with code X already exists" for a duplicate;
        # that's expected on a re-run, so it isn't a failure
        if err.code == 400 and "already exists" in detail:
            return EXISTS, ""
        return FAILED, f"HTTP {err.code}: {detail[:200]}"
    except urllib.error.URLError as err:
        return UNREACHABLE, str(err.reason)
    except (TimeoutError, ConnectionError) as err:
        # The server may or may not have created it; a re-run reports it as already existing if it did
        return FAILED, f"{type(err).__name__}: {err}"


def main():
    """Validates the catalog, prints a summary, then (unless --dry-run) creates the courses.

    Only POST requests are sent, so existing courses are never changed or deleted.
    """
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--catalog", type=Path, default=DEFAULT_CATALOG)
    ap.add_argument("--url", default=read_env_var("COURSES_API_URL") or DEFAULT_URL)
    ap.add_argument("--workers", type=int, default=4, help="concurrent requests (default 4)")
    ap.add_argument("--dry-run", action="store_true", help="validate the catalog and show counts without sending anything")
    args = ap.parse_args()

    if not args.catalog.is_file():
        ap.error(f"catalog not found: {args.catalog}")

    courses, problems = load_courses(args.catalog)
    print(f"{len(courses) + len(problems)} catalog entries, {len(problems)} invalid, "
          f"{len(courses)} to send -> {args.url}")
    for code, problem in problems:
        print(f"INVALID {code}: {problem}")

    if args.dry_run or not courses:
        return

    # Send several requests at once: each one is two round trips to the hosted database, so one at a
    # time would take most of an hour for the full catalog. Results arrive in completion order.
    counts = {CREATED: 0, EXISTS: 0, FAILED: 0}
    failed = []
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {pool.submit(create_course, args.url, code, name): code for code, name in courses}
        for done, future in enumerate(as_completed(futures), 1):
            code = futures[future]
            status, detail = future.result()
            if status == UNREACHABLE:
                # Drop the queued requests rather than letting every one of them fail the same way
                pool.shutdown(wait=True, cancel_futures=True)
                sys.exit(f"\ncan't reach {args.url} ({detail}); is the backend running? "
                         f"{counts[CREATED]} created, {counts[EXISTS]} already existed before stopping; re-run to resume")
            counts[status] += 1
            if status == FAILED:
                failed.append((code, detail))
                print(f"[{done}/{len(courses)}] FAILED {code}: {detail}")
            # Successes are only summarized every 250 courses, so a full catalog run stays readable
            elif done % 250 == 0 or done == len(courses):
                print(f"[{done}/{len(courses)}] {counts[CREATED]} created, {counts[EXISTS]} already existed")

    print(f"\n{counts[CREATED]} created, {counts[EXISTS]} already existed, "
          f"{counts[FAILED]} failed, {len(problems)} invalid")
    for code, detail in failed:
        print(f"  {code}: {detail}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
