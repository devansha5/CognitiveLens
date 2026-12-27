# GitHub release checklist

The public-source archive is prepared separately from the private full local prototype. It omits the optional sleepstudy CSV and every generated snapshot that would reproduce its raw rows. The public archive includes a safe, Stroop-only generated preview; source clones can regenerate it. Local developers may fetch the optional study from its upstream source with `python tools/fetch_research.py` and validate the pinned checksum. Do not publicly deploy or redistribute the optional dataset until the data-specific permission is confirmed. The original lme4 package is GPL ≥2; the Rdatasets maintainer notes uncertainty over data-specific rights. Its bibliographic attribution and license caveat are tracked in the dataset manifest.

## Before publishing the repository

- Review the source-only public archive, not the full local archive. No `data/`, SQLite database, tokens, passwords, `.env`, participant exports or optional CSV should be published.
- Decide on a license for your own code. The separate upstream Lakens MIT license and dataset credits remain intact. No new project-wide license was assumed.
- Clone or extract the public archive, run the setup commands, regenerate approved snapshots, and confirm the browser experience. This developer environment cannot initialize PostgreSQL shared memory or install the FastAPI/React/ML dependencies, so the new framework builds and end-to-end integration are awaiting validation.
- After the GitHub repository exists, run the included GitHub Actions workflow and review PostgreSQL integration, FastAPI tests, scikit-learn benchmark and TypeScript/Vite build. No workflow has run yet.
- Keep the website and code publication separate: public deployment requires HTTPS, production authentication/rate limits, privacy review, data licensing review, and an email provider if automatic delivery is desired. The local preview is not a deployed production service.
