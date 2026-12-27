# CognitiveLens

CognitiveLens is a local behavioral analytics research prototype that explores **within-session changes in performance under cognitive demand**. It combines controlled cognitive experiments with response-time metrics, aggregate interaction signals, and self-reported effort.

## Run locally

**Quick start:** Double-click `CognitiveLens.html` to open the standalone browser version. Results persist in browser storage if supported; export data before closing if storage is unavailable.

**Server mode:** Requires Python 3.10+ and a modern browser. No package installs, accounts, or API keys.

```sh
python3 server.py
```

Open http://127.0.0.1:8765. Use Ctrl+C in the terminal to stop. A different port can be specified using `--port 8766`.

## Experiments

- Stroop: congruent vs. incongruent color-word trials.
- N-back: 1-back vs. 2-back letter matching.
- Task switching: repeated vs. switched judgment rules.
- Reaction time: simple signal vs. choice response.
- Typing: quiet vs. visual-distraction copying trials.
- Visual search: simple feature search vs. conjunction search.

## Guest experience and personal profile

Explore all six challenges without registering. The personal profile shows the latest completed experiment per area, descriptive findings, and four rewards based only on completion (not performance). The individual science page retains detailed timing, accuracy, pointer density and ratings. Use the optional nickname/interest fields to personalize the current page. These inputs are not persisted. The guided Ask Lens assistant uses saved data and rules; it is **not** a generative model.

Download a printable HTML report or a PNG share card with completion milestones only. Open a prefilled email draft in the visitor's mail client; this does not automatically send mail or attach the report. A mail delivery service is required for automatic emailing, with explicit consent.

The science explorer includes a rotatable, animated 3D CSS conceptual illustration with reduced-motion support. It is a teaching diagram, not a visualization of measured brain activity.

## Optional local accounts

The standalone HTML always allows guest access, with browser-based persistence. In server mode, a guest cookie isolates sessions by browser; users may optionally create a username/password account and explicitly choose to move current guest results into the account. Passwords use salted PBKDF2-HMAC-SHA256 hashes; account tokens are random, stored as hashes, and revocable. Accounts and sessions use owner-scoped SQLite storage. The initial prototype database had no saved sessions; any records from earlier unscoped versions remain in a legacy scope rather than being exposed to arbitrary visitors.

This is a localhost-only prototype. Before public deployment, use production authentication, HTTPS with Secure cookies, persistent server-side rate limiting, audit and privacy controls, a tested database migration and an email provider. Do not expose the Python development server directly to the internet.

## Data Lab
Two strictly separate data sources:
- Published reference: 131 paired, self-reported block completion times from Daniel Lakens' MIT-licensed Stroop dataset (2013–2014). Filter by collection year, inspect the paired scatterplot and difference distribution, browse participant rows, and export selected CSV.
- Local trial measurements: filter completed sessions by task, demand condition and response outcome; inspect correct response-time distributions, session-level changes and trial rows; export filtered trials as CSV.

The reference measures block completion in seconds; local measurements are individual browser trial times in milliseconds. The two protocols are not merged or used to rank a person. Dataset snapshot and attribution/license are in `references/`. The Research Library lists NIMH OpenCogData and OpenNeuro ds004636 as **candidate** data sources; their raw data have not yet been imported.

## Model Lab

**Published benchmark:** ordinary least squares, a constant baseline and paired-offset baseline predict incongruent Stroop block completion seconds from congruent completion seconds. Train on 83 participants from 2013; evaluate on 48 unseen participants from 2014. The interface includes model equations, held-out metrics, actual-versus-predicted charts, a hypothetical prediction sandbox and JSON export. Reproduce independently with:

```sh
python3 tools/evaluate_published.py
```

This is a real performance prediction benchmark, **not** a workload predictor. The paired-offset baseline wins this held-out comparison.

**Local participant study:** volunteers can generate random study codes in the consent screen and reuse the code for repeated sessions. Reviewed ratings are explicitly confirmed. After enough eligible sessions, the Model Lab trains an interpretable ridge regression on six task-specific features and evaluates on held-out participant groups; it compares against the training mean. Training is locked until there are sufficient eligible sessions and distinct codes, with additional split and target-variation checks. No local predictive results are fabricated. Study exports use pseudonymous data; keep participant exports private. See MODEL_CARD.md for methodological details and limitations.

## Architecture

- HTML, CSS, JavaScript frontend: timing, task trials, consent, responsive views, trial-level charts, pointer-density maps, and six self-reported workload questions.
- Python HTTP server: localhost-only REST endpoints, structured request validation.
- SQLite: local session persistence. The `data/` directory is gitignored.
- JSON and CSV exports: session and trial analysis.

Raw typed text, key identities, and raw cursor trajectories are not stored. Workload-related metrics are computed using correct response-time medians, accuracy, and omissions. The exploratory demand-change index is a transparent performance-difference formula, not a machine-learning prediction or clinically validated measurement.

## Research limitations

Reaction time, N-back, and typing randomize the two-condition block order; Stroop, visual search, and task switching mix conditions. The interface includes a live unsaved demo and explicitly fictional example results. Practice and fatigue remain potential confounds. Experimental tasks are simplified and browser timing depends on hardware and scheduling. Typing consists of a single trial per condition; it is exploratory. There is no validated mental-workload model. The separate published performance benchmark is trained and evaluated on disjoint year cohorts; local self-report modeling is gated until there are enough consented sessions. Pointer and keystroke summaries are collected as potential feature candidates, not included in the provisional score. The six simplified workload ratings are inspired by NASA TLX, not a validated implementation of that instrument. See RESEARCH.md for sources and the evaluation plan.

Next: counterbalance condition order, add repeat sessions and a validated effort/workload questionnaire, collect consented participant data according to appropriate research and privacy requirements, and evaluate models with participant-level held-out splits.

## API

- `GET /api/sessions`: retrieve up to 200 most recent sessions for the current guest/account.
- `POST /api/sessions`: store a validated completed session.
- `DELETE /api/sessions`: delete only the current guest/account session history.
- `GET /api/account`: check optional login status.
- `POST /api/register`, `POST /api/login`, `POST /api/logout`: optional local account access.

## Run tests

```sh
python3 -m unittest discover -s tests -v
```

Experiment-generator checks (requires Node.js):

```sh
node tests/test_app.cjs
```

## Full-stack architecture (new)

The dependency-free preview above remains supported. The additional architecture uses **FastAPI, PostgreSQL, React/TypeScript, and optional pandas/NumPy/scikit-learn**. It has distinct guest/account ownership, normalized per-trial records, source-separated public observations, parameterized SQL, and foreign-key constraints. See `database/schema.sql`, `backend/storage.py`, and the `research_frontend/` directory. The full interactive challenge experience is preserved as the main page; the React migration covers the dedicated research explorer, not the six experimental task engines. Existing SQLite data remain in their original store.

```text
Browser challenges / personal profile
         |
         | JSON REST, optional guest/account cookies
         v
      FastAPI ------------------ React / TypeScript Research Explorer
         |
         v
     PostgreSQL (accounts, sessions, trials, published study observations)
         ^
         |
 CSV ingestion (schema checks, pinned SHA-256, typed measurements, study metadata)
         ^
   Published source datasets
```

### Run the full-stack local development environment

Install Docker and Compose if not already installed. Create a local `.env` from `.env.example`, replacing the example password with a private, long URL-safe password. Then run:

```sh
python3 tools/ingest_research.py
docker compose up --build
```

Open `http://127.0.0.1:8765` for the challenges and profile, or `http://127.0.0.1:8765/research/` for the React explorer. PostgreSQL is internal to the Compose network, and the web port is published only on loopback. This is a local development configuration.

Alternatively, use a dedicated PostgreSQL 16+ database and install dependencies in a virtual environment (Python 3.12 recommended). Configure `DATABASE_URL` with a private connection string, then run:

```sh
python -m pip install -r requirements.txt
python tools/ingest_research.py
cd research_frontend
npm install
npm run build
cd ..
uvicorn backend.main:create_app --factory --host 127.0.0.1 --port 8765
```

Set `CL_STORAGE=sqlite` instead of providing a database URL if you intend to use the local SQLite compatibility adapter. Do not point the development app at shared or production databases. The production migration is additive and not executed against your existing local SQLite file.

### Reproducible data ingestion

The two source datasets are independent:
- **Lakens Stroop:** 131 source rows, 262 condition measurements, 131 participant IDs. MIT-licensed upstream data.
- **Belenky et al. longitudinal reaction time (optional):** 180 participant-day means, 18 participants, 10 study days. As distributed in lme4 and converted by Rdatasets; source-specific redistribution permission requires verification. Days 0–1 were adaptation/training, day 2 baseline. This is one study group and not a personal recommendation.

The full local snapshot has **442 measurements across two studies**. Each CSV has a pinned source SHA-256; the ingestion script validates unique identifiers, units, counts and schema before generating data assets. The app does not compare a participant against other studies' incompatible protocols. The optional study is omitted from the public archive and only imported if locally supplied. For local research use, fetch it from its documented source:

```sh
python tools/fetch_research.py
python tools/ingest_research.py
python tools/build_standalone.py
```

To import the verified datasets into an explicit PostgreSQL database, run `python tools/ingest_research.py --database-url "$DATABASE_URL"`. The process uses one transaction, study-specific replacement, and duplicate protection. The FastAPI server also imports on startup. The research API `GET /api/research` returns imported research observations with source metadata; `GET /api/health` reports the configured storage type and whether the React UI has been built.

### Machine learning

The existing dependency-free held-out Stroop benchmark is fully reproducible from source. An optional scikit-learn pipeline reproduces that benchmark and evaluates an exploratory ridge model of subsequent study-day average reaction times, using subject-grouped cross-validation and a separate day-2 baseline. It compares simple baselines and prevents group leakage. Install `requirements-ml.txt` and run `python tools/evaluate_sklearn.py`. No results from that optional pipeline are asserted until it executes.

### Testing and publication

Run `python -m unittest discover -s tests -v` and `node tests/test_app.cjs`. FastAPI integration tests require FastAPI/httpx. PostgreSQL integration uses `CL_TEST_DATABASE_URL` pointing only to a disposable database named `cognitivelens_test`. The included CI workflow installs dependencies, fetches the optional study privately for the test job, validates data, runs backend/ML tests, and builds the React explorer.

The local environment verified Python and JavaScript core logic, source-data ETL, and the standalone build. It blocked PostgreSQL shared-memory initialization and lacks the FastAPI/npm/scikit-learn packages, so a real database integration test and framework build have not yet run. Do not call this production-deployed or publicly validated. See `RELEASE.md` for the publication checklist. The GitHub archive intentionally excludes raw optional data and its generated full snapshots. Accounts remain optional. The FastAPI version has opt-in SMTP delivery and an attached HTML report when a TLS-capable provider is configured; until then, email opens a draft. No actual SMTP send has been tested or configured. Lens Coach is guided logic, not a generative chatbot. The present 3D-style animation uses CSS, not Three.js.

### Optional report email

The FastAPI API can send a visitor's own saved report through a TLS-protected SMTP provider using `CL_SMTP_HOST`, `CL_SMTP_FROM`, optional `CL_SMTP_USERNAME` and `CL_SMTP_PASSWORD`, and `CL_SMTP_MODE` (`ssl` or `starttls`) with the appropriate port. Configure these via environment variables, never in committed code. The profile shows the send action only when configured, requires explicit consent, derives the content from the current guest/account's data, and attaches a printable HTML report. It does not retain email addresses. Delivery is rate-limited; acceptance is not a guarantee of inbox arrival. The standalone version remains a draft-and-download experience. No SMTP provider is configured or used in this workspace.
