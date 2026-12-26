# CRM-Vallure

Agent docs and the Playwright safety net for **Vallure CRM v0.4.1** (`9hmamrpcma`). The running app lives in the Zite workspace, folder `apps/vallure-crm-v0-3-copy`.

New developer: [`docs/ONBOARDING_DEV.md`](docs/ONBOARDING_DEV.md). Product start: [`docs/START_HERE.md`](docs/START_HERE.md). New-app / domain cutover: [`docs/NEW_APP_CUTOVER.md`](docs/NEW_APP_CUTOVER.md). All Vallure apps: [`docs/VALLURE_APPS_INDEX.md`](docs/VALLURE_APPS_INDEX.md).

```bash
npm install
npm run test:offline          # preflight docs + URL contracts (no credentials)
npm run test:cutover-contract # read-only CRM/Projects host probes

set -a && source /cursor/stores/self/secrets/zite-crm-test-login.env && set +a
npm run smoke:published       # read-only, published app, 390 and 1440
npm run test:functional       # nav, Leads owner filter, Projects URL hrefs
npm run smoke                 # fuller suite; creates QA-TEST rows and deletes them
```

Quote tax and line-identity checks run inside the Zite sandbox (they import the app). See [`docs/DEVELOPMENT_PROCESS.md`](docs/DEVELOPMENT_PROCESS.md). Do not publish from this repo.
