# Testing — Vallure CRM smoke suite

Signed-in Playwright tests against app **`9hmamrpcma`** (base **`ae4eaae599e2c4f2`**), as **CRM Test Agent**. Prefer the unpublished **draft/preview** build; fall back to live if the editor preview iframe is unavailable.

## Commands

```bash
set -a && source /cursor/stores/self/secrets/zite-crm-test-login.env && set +a
npm install
npm run zite:login   # refresh storageState
npm run smoke        # full critical-path suite @ 390 / 820 / 1440
npm run parity       # field-parity heuristics for rewritten screens
npm run visual-diff  # live vs draft screenshots for untouched views
```

Reports land under `/opt/cursor/artifacts/smoke-suite/` (override with `SMOKE_OUT`).

## What smoke covers

| Area | Notes |
| --- | --- |
| Sign-in + dashboard | Includes pipeline chart / totals presence |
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

## Layout

```
tests/playwright/
  zite-login.mjs
  lib/           # env, auth, preview, viewports, report, ui
  smoke/
    run-smoke.mjs
    run-parity.mjs
    run-visual-diff.mjs
```
