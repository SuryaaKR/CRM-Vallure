# Testing — Vallure CRM smoke suite

Signed-in Playwright tests against app **`9hmamrpcma`** (base **`ae4eaae599e2c4f2`**), as **CRM Test Agent**. Prefer the unpublished **draft/preview** build; fall back to live if the editor preview iframe is unavailable.

Custom domains (when mapped): CRM `https://crm.valluregroup.com`, Projects `https://projects.valluregroup.com`. Cutover wiring: [`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md).

## Commands

```bash
# Offline — no credentials required
npm install
npm run test:preflight          # docs + hygiene + Keep Docs Current
npm run test:contracts          # offline URL / env-name contracts (local helpers in this repo)
npm run test:offline            # preflight + contracts
npm run test:cutover-contract   # read-only HTTP probes of CRM/Projects URLs

# Live — needs login env (cloud store path or ZITE_TEST_SECRETS_FILE on a laptop)
set -a && source "${ZITE_TEST_SECRETS_FILE:-/cursor/stores/self/secrets/zite-crm-test-login.env}" && set +a
npm run zite:login              # refresh storageState
npm run smoke:published         # read-only published app @ 390 and 1440
REQUIRE_LOGIN=1 npm run test:functional   # fail if credentials missing (release runs)
npm run smoke                   # fuller suite @ 390 / 820 / 1440 (creates QA-TEST rows, then deletes them)
npm run parity                  # field-parity heuristics for rewritten screens
npm run visual-diff             # live vs draft screenshots for untouched views
```

Env var **names** only: `ZITE_TEST_EMAIL`, `ZITE_TEST_PASSWORD`, `ZITE_TEST_APP_URL`. Never print values. Without credentials, `test:functional` exits 0 with SKIP unless `REQUIRE_LOGIN=1` / `--require-login` (then exit 1). Report **not tested** when skipped.

**`test:contracts` scope:** runs local copies of the documented Project URL rewriter / env-name rules (`tests/contracts/` + `KNOWN_WIRING.json`). It validates the **documented contract** in this repo. It does **not** import live Zite app source, so it will not catch app-code drift until someone updates the local helpers / `KNOWN_WIRING.json` (Keep Docs Current).

Quote regression tests are not in this repo. They live next to the app and run with `node --test` in the Zite sandbox. Command and what they lock: [`DEVELOPMENT_PROCESS.md`](./DEVELOPMENT_PROCESS.md) section 6.

Reports: default `/opt/cursor/artifacts/smoke-suite/` and `/opt/cursor/artifacts/smoke-functional/` — on a laptop set `SMOKE_OUT` to a writable directory (see [`ONBOARDING_DEV.md`](./ONBOARDING_DEV.md)).

## What each suite covers

| Suite | Notes |
| --- | --- |
| `test:preflight` | Required docs present; AGENTS/START_HERE/RELEASE/TESTING link cutover + onboarding; no stale “still writes edwauzm53d” claims; no secret-shaped commits; `package.json` scripts present |
| `test:contracts` | Local documented contract only (not live Zite): `KNOWN_WIRING.json` ids; Project URL builder = `projects.valluregroup.com/project/:id`; legacy host rewriter; env var names |
| `test:cutover-contract` | Auth-gated reachability of **active** CRM/Projects hosts (403/404/5xx = FAIL); retired hosts expect 403/404 (auth-gated retired = WARN); test-login env **names** if file exists |
| Published read-only (`smoke:published`) | Dashboard, pipeline search, documents tab, quotations surface, approval bar. 390 and 1440. No writes. Approval bar is `QUARANTINE` when this account has nothing pending to decide |
| Functional read-only (`test:functional`) | Core nav (Dashboard, Leads, Accounts, Contacts, Pipeline, Approvals, Tasks, Activities, Reports); Leads **Owner** filter must list assigned owners; no retired Projects hrefs; overflow + pageerror checks @ 390 and 1440 |
| Sign-in + dashboard (`smoke`) | Includes pipeline chart / totals presence |
| Pipeline | Search + filters |
| Opportunity 360 | Open existing + QA-TEST create |
| Stage moves | Forward and back on QA-TEST opp |
| Approvals | Request + withdraw when UI allows |
| Documents | Document Type picker + SharePoint upload session (Content-Range path) on phone/tablet/desktop |
| Probability | Display sanity (not `0.5%` style) |
| Handover | **Existing data only** — never submit a real Projects handover |
| Activities / tasks | Create + open |
| Notifications | Open bell / linked card |
| Global search | By RFQ ID |
| New Account | Form create with `QA-TEST*` name |
| Cleanup | Delete/archive QA-TEST; assert 0 leftovers; pipeline totals unchanged |

## Rules

- Only create clearly named **`QA-TEST*`** records; delete them (CRM + SharePoint when item ids exist) before finishing.
- Never print secrets, usage tokens, or JWTs.
- Any FAIL in the smoke report is a **real bug**: list it; do not silently “fix” assertions.
- Pre-publish: follow [`RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md). Rollback: [`ROLLBACK.md`](./ROLLBACK.md).
- Doc drift is a FAIL: keep [`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md) and [`contracts/KNOWN_WIRING.json`](./contracts/KNOWN_WIRING.json) aligned with code.

## Layout

```
docs/contracts/KNOWN_WIRING.json
scripts/preflight-docs.mjs
scripts/preflight-live-contract.mjs
tests/contracts/           # offline node:test contracts
tests/playwright/
  zite-login.mjs
  lib/                     # env, auth, preview, viewports, report, ui
  smoke/
    run-smoke.mjs
    run-published-readonly.mjs
    run-functional-readonly.mjs
    run-parity.mjs
    run-visual-diff.mjs
```
