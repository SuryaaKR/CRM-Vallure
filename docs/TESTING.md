# Testing — Vallure CRM smoke suite

Signed-in Playwright tests against app **`9hmamrpcma`** (base **`ae4eaae599e2c4f2`**), as **CRM Test Agent**. Prefer the unpublished **draft/preview** build; fall back to live if the editor preview iframe is unavailable.

Custom domains (when mapped): CRM `https://crm.valluregroup.com`, Projects `https://projects.valluregroup.com`. Cutover wiring: [`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md).

## Commands

```bash
# Offline — no credentials required
npm install
npm run test:preflight          # docs + hygiene + Keep Docs Current
npm run test:contracts          # handover URL / env-name unit contracts
npm run test:offline            # preflight + contracts
npm run test:cutover-contract   # read-only HTTP probes of CRM/Projects URLs

# Live — needs /cursor/stores/self/secrets/zite-crm-test-login.env
set -a && source /cursor/stores/self/secrets/zite-crm-test-login.env && set +a
npm run zite:login              # refresh storageState
npm run smoke:published         # read-only published app @ 390 and 1440
npm run test:functional         # broader read-only journeys (nav, filters, URLs)
npm run smoke                   # fuller suite @ 390 / 820 / 1440 (creates QA-TEST rows, then deletes them)
npm run parity                  # field-parity heuristics for rewritten screens
npm run visual-diff             # live vs draft screenshots for untouched views
```

Env var **names** only: `ZITE_TEST_EMAIL`, `ZITE_TEST_PASSWORD`, `ZITE_TEST_APP_URL`. Never print values. If the secrets file is absent, `test:functional` exits 0 with SKIP — report **not tested**.

Quote regression tests are not in this repo. They live next to the app and run with `node --test` in the Zite sandbox. Command and what they lock: [`DEVELOPMENT_PROCESS.md`](./DEVELOPMENT_PROCESS.md) section 6.

Reports land under `/opt/cursor/artifacts/smoke-suite/` (override with `SMOKE_OUT`). Functional reports default to `/opt/cursor/artifacts/smoke-functional/`.

## What each suite covers

| Suite | Notes |
| --- | --- |
| `test:preflight` | Required docs present; AGENTS/START_HERE/RELEASE/TESTING link cutover + onboarding; no stale “still writes edwauzm53d” claims; no secret-shaped commits; `package.json` scripts present |
| `test:contracts` | `KNOWN_WIRING.json` ids; Project URL builder = `projects.valluregroup.com/project/:id`; legacy host rewriter; env var names |
| `test:cutover-contract` | Auth-gated reachability of custom + zite hosts; retired Projects hosts not preferred; test-login env **names** if file exists |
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
