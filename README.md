# rpi-backtests

rpi-backtests is a community project for students. Our goal is to make backtests easier to find and use when studying. Students can help by uploading materials from their previous classes.

## Status

The project is early in development. Our initial page prototypes are in `initial_designs/`. We are using React for the frontend, Springboot for the backend, and an R2 bucket for storing the PDFs. Browsing, searching, and uploading are in progress.

## Project goals

- Centralize backtests
  - Put as many backtests as possible in one place so students don't have to search for them, or go in person.
- Ease of use
  - Search and sort by course, professor, semester. Embedded PDF viewer with solutions and blank exams.
- Accessibility
  - Support screen readers and other forms of disability support. Support for mobile users. No required login for viewing PDFs.
- User contributions
  - Students will be able to and encouraged to upload their own backtests, with additional organizational information (course, prof, sem) with checks for duplicate uploads. Any names will be anonymized and given answers can be stripped if necessary.
- Maintainability
  - Keep PDF files in the R2 bucket. Searchable course and backtest metadata in PostgreSQL. Use storage efficiently. Build community support for beyond our time working on this project.

## Tech stack

| Area | Tech | Purpose |
| --- | --- | --- |
| Frontend | React | Builds browser interface
| | Typescript | Write frontend code with typechecking
| | Vite | Build the frontend, runs dev server
| | npm | Manage dependencies, runs commands
| | Bootstrap | layout utilities and UI components
| Backend | Springboot (Java 21) | Build api that will handle requests from the frontend
| | Maven | Manage Java dependencies, build backend
| | PostgreSQL | Database of searchable courses and backtest metadata
| | Cloudflare R2 | PDF storage
| Monitoring | Prometheus | Collect and store backend metrics over time
| | Grafana | Dashboards and graphs for the metrics in Prometheus
| Code checks | ESLint | Check code style, check react mistakes
| | Typescript | Checks types

## Local setup
- [In progress]
- pull code from GitHub
```
cd frontend
npm ci
npm run dev
```

## Monitoring

The backend exposes metrics (request counts and response times per endpoint, JVM memory, database connection pool) at `/actuator/prometheus`. Prometheus collects them every 15 seconds and Grafana graphs them.

| Service | URL | Notes |
| --- | --- | --- |
| Backend metrics | http://localhost:8080/actuator/prometheus | Raw metrics in Prometheus text format
| Prometheus | http://localhost:9090 | **Status → Target health** should show the backend as UP
| Grafana | http://localhost:3000 | Log in with `admin` / `admin`, or `GRAFANA_ADMIN_PASSWORD` if set

Start the backend with monitoring:
```
docker compose -f docker-compose.dev.yml up --build backend prometheus grafana
```

Grafana is set up with Prometheus as its data source on startup (`grafana/provisioning/`). For a ready-made dashboard, go to **Dashboards → New → Import** and enter ID `4701` (JVM Micrometer). Dashboards are kept in the `grafana-data` Docker volume, so they survive restarts.

Useful Prometheus queries:
- `up`: whether Prometheus can reach the backend (1 = yes)
- `rate(http_server_requests_seconds_count[1m])`: requests per second, per endpoint
- `http_server_requests_seconds_count{status=~"5.."}`: server errors, per endpoint

### App metrics

On top of the built-in metrics, the backend records its own, defined in `backend/src/main/java/edu/rpi/backtests/metrics/BackTestMetrics.java`:

| Metric | Type | What it measures |
| --- | --- | --- |
| `backtests_uploads_total{source="student"\|"admin"}` | Counter | Backtests saved after a successful upload
| `backtests_reviews_total{decision="approved"\|"rejected"}` | Counter | Admin review decisions
| `backtests_pending` | Gauge | Uploads waiting for review right now (read from the database on each scrape)
| `backtests_r2_upload_seconds_count` / `_sum` / `_max` | Timer | How long putting a file into R2 takes, failed attempts included

Counters reset to 0 when the backend restarts, so query them through `increase()` or `rate()`, which handle the reset:
- `sum(increase(backtests_uploads_total[1d]))`: uploads in the last day
- `increase(backtests_reviews_total{decision="rejected"}[7d])`: rejections in the last week
- `backtests_pending`: size of the review queue
- `rate(backtests_r2_upload_seconds_sum[5m]) / rate(backtests_r2_upload_seconds_count[5m])`: average R2 upload time

To add a metric, add it to `BackTestMetrics` and call it from the service where the event happens, after the work has succeeded.

Config files:
- `prometheus/prometheus.yml`: what Prometheus scrapes and how often
- `grafana/provisioning/datasources/prometheus.yml`: connects Grafana to Prometheus
- `backend/src/main/resources/application.properties`: `management.endpoints.web.exposure.include` controls which `/actuator` endpoints are public

Don't expose `/actuator/prometheus` or Grafana's default password in production.

## Contributing

### Commits:
- Loosely follow: https://www.conventionalcommits.org (doesn't need to be exact)
- Summary:
```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```
- Example:
```
(title) fix: (frontend) correct search input spacing

(body) fixed by changing spacing in stylesheet
```


### Branches
- Name: \<header\>/\<your name (optional)\>/\<feature\>
    - Examples: 
    - frontend/connor/static-pages
    - backend/zach/pdf-uploads
- Commit to your branch until you are ready to merge.
- If you are working on a frontend/backend sub branch, merge into the frontend/backend branch (no PR), then make a PR into main.
### Pull Requests (PRs)
- Requires at least one LGTM from a core dev before merging.
- Format:
```
Title: Feature/fix name
Answer the following questions/prompts:
What changed? Why?

How was it tested?

```
