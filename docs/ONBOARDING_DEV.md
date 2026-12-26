# Onboarding — Vallure CRM developer

For a new developer (e.g. Praveen) and any AI coding agent they run. Keep this short; deep detail lives in linked docs.

## Day-one read order

1. [`AGENTS.md`](../AGENTS.md) — hard rules (no publish, shared DB, QA-TEST only, secrets).
2. This file.
3. [`START_HERE.md`](./START_HERE.md) — what the product is and how to sign in for tests.
4. [`VALLURE_APPS_INDEX.md`](./VALLURE_APPS_INDEX.md) — CRM vs Projects vs Desk/Portal.
5. [`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md) — secrets, domains, handover wiring (read before any new-app or domain work).
6. [`FEATURE_MAP.md`](./FEATURE_MAP.md) + [`DEVELOPMENT_PROCESS.md`](./DEVELOPMENT_PROCESS.md) before changing UI or workflows.

## Two repos, one live app

| Repo | Role |
| --- | --- |
| **Zite workspace** Vallure Sales (`ae4eaae599e2c4f2`) | Live runtime. Edit `apps/vallure-crm-v0-3-copy` only. App id `9hmamrpcma`. |
| `SuryaaKR/crm-pilot` | Two-way GitHub mirror of that Zite app code. |
| **`SuryaaKR/CRM-Vallure` (this repo)** | Agent docs, Playwright smoke, preflight/cutover checks. Not the Zite runtime. |

Projects live in Operations workspace `c5b32f890dfebc3f` / app `snapaewdvp`, with agent docs in `SuryaaKR/Projects-Vallure`.

**Never rename** `apps/vallure-crm-v0-3-copy`. Confirm app id from `zite.config.json`.

## Access you need

- Zite access to workspace Vallure Sales (and Operations if you touch handover/Projects).
- GitHub access to `CRM-Vallure` (and `crm-pilot` if you sync app code via git).
- CRM Test Agent login — **ask Suryaa** for the test account. Env **names** only: `ZITE_TEST_EMAIL`, `ZITE_TEST_PASSWORD`, `ZITE_TEST_APP_URL`. Never commit or paste values into chat or the repo.
- Optional: Cursor Agent Store for backups under `/cursor/stores/self/crm-backups/` (cloud agents only).

Real users sign in with Google on `@valluregroup.com`. The test account uses email/password against the **published** app URL.

### Test login on your laptop vs cloud VM

Cloud agents often load secrets from `/cursor/stores/self/secrets/zite-crm-test-login.env`. That path **does not exist** on a normal laptop.

On your machine:

1. Put the three env vars in a local file outside the repo (e.g. `~/vallure/zite-crm-test-login.env`) — never commit it.
2. Point Playwright at it:

```bash
export ZITE_TEST_SECRETS_FILE="$HOME/vallure/zite-crm-test-login.env"
set -a && source "$ZITE_TEST_SECRETS_FILE" && set +a
```

Or export the three names yourself. Release runs should use `REQUIRE_LOGIN=1` (or `npm run test:functional -- --require-login`) so a missing file fails instead of silently skipping.

## Local setup (this repo)

```bash
cd /path/to/CRM-Vallure
npm install
npx playwright install chromium   # once per machine — needed for smoke / functional
npm run test:preflight            # always safe; no credentials
npm run test:contracts            # offline URL / env-name contracts (local helpers, not live Zite)
```

With test login env loaded:

```bash
export ZITE_TEST_SECRETS_FILE="$HOME/vallure/zite-crm-test-login.env"   # or cloud store path
set -a && source "$ZITE_TEST_SECRETS_FILE" && set +a
export SMOKE_OUT="$HOME/vallure/smoke-out"   # /opt/cursor/artifacts may not be writable on a laptop
mkdir -p "$SMOKE_OUT"
npm run smoke:published     # read-only live CRM @ 390 and 1440
REQUIRE_LOGIN=1 npm run test:functional
npm run smoke               # creates QA-TEST* rows and deletes them — use carefully
```

## Zite edit loop (app code)

`create_sandbox`, `check_app`, `commit`, `edit_file`, and `publish_app` are **Zite MCP tools** (the `zite` server in Cursor / Grok Bot), not npm scripts in this repo. An agent with Zite MCP connected calls them with workspace id `ae4eaae599e2c4f2`. Humans use the Zite editor UI for the same loop.

1. `create_sandbox` on `ae4eaae599e2c4f2` (returns `sandboxId` — required for grep/read/edit).
2. `git pull` in the sandbox before editing.
3. Edit only `apps/vallure-crm-v0-3-copy`.
4. `check_app` → `commit` (unpublished draft). Share the sha + editor link.
5. **Do not `publish_app`** unless Suryaa explicitly says yes after [`RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md).

Preview writes the **same** database as live. Only `QA-TEST*` disposable data; delete CRM + SharePoint leftovers.

## How to submit work

1. Small PR on the right repo (`CRM-Vallure` for docs/tests; Zite/`crm-pilot` for app code).
2. Update docs when you change routes, env vars, handover fields, app ids, or domains ([`AGENTS.md`](../AGENTS.md) “Keep Docs Current”).
3. Evidence: commands run, screenshots at 390 / 820 / 1440 for UI changes, SELECT-only DB notes for numbers touched.
4. Separate reviewer before asking to publish (builder does not grade itself).

## Do / don’t

| Do | Don’t |
| --- | --- |
| Run `npm run test:preflight` before opening a docs/tests PR | Commit secrets, JWTs, or `.env` files |
| Use `QA-TEST*` and delete afterwards | Write real customer/opportunity data from agents |
| Read [`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md) before domain/app cutover | Point custom domains or republish without Suryaa |
| Keep [`FEATURE_MAP.md`](./FEATURE_MAP.md) in sync with UI changes | Build on orphaned folders (`vallure-crm-v0-3`, `v0-4`, `v0-4-2`, `v0-5`) |
| Report pass / fail / not tested | Claim “done” without evidence |

## If your agent is stuck

- Wrong app folder → stop; confirm `9hmamrpcma` / `vallure-crm-v0-3-copy`.
- Handover / Projects API errors → [`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md) secrets table.
- Hydration #418 → no `window` / `matchMedia` / `localStorage` during render ([`GOTCHAS.md`](./GOTCHAS.md)).
- Publish pressure → freeze; run the release checklist; wait for Suryaa.
