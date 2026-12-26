# Pre-publish gate (Vallure CRM)

**App:** `9hmamrpcma` · **Base:** `ae4eaae599e2c4f2` · **Never publish until this gate is green.**

This checklist is mandatory before any “ready to publish”. Record evidence (smoke report path, screenshots, commit/snapshot ids) in the PR or agent summary.

When the change involves a **new app**, **custom domain**, **API key / secret**, or **CRM↔Projects handover** wiring, also complete [`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md) and keep [`contracts/KNOWN_WIRING.json`](./contracts/KNOWN_WIRING.json) accurate.

## Exact steps

### -1. Repo hygiene + cutover contracts (offline / read-only)

```bash
npm run test:preflight
npm run test:contracts
npm run test:cutover-contract   # optional overrides: CRM_URL, PROJECTS_URL
```

- [ ] `test:preflight` exit 0 (required docs, Keep Docs Current links, no stale edwauzm53d “still writes” claims, no secret-shaped commits).
- [ ] `test:contracts` exit 0 — offline checks of **local** documented URL/env helpers in this repo (not a live Zite import; update helpers when app code changes).
- [ ] `test:cutover-contract` exit 0 when domains/apps are in scope (active CRM/Projects hosts auth-gated; 403 on an active host is a FAIL; retired hosts blocked).
- [ ] If env vars, domains, app ids, or handover fields changed: [`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md) + `KNOWN_WIRING.json` updated in the same change set.

### 0. Freeze the before-state

1. Record **live snapshot / commit id** currently published (Zite editor → published snapshot id, and any app commit hash).
2. Record the **draft/unpublished** commit hash you intend to publish.
3. Run a CRM backup (read-only):

```bash
# Agent: run scripts/crm-backup-export.ts via Zite run_one_off_script (appId=9hmamrpcma),
# then persist:
node scripts/save-backup-local.mjs /path/to/export-output.json
```

Store under `/cursor/stores/self/crm-backups/<timestamp>/` (see `docs/ROLLBACK.md`).

### 1. Shared-component rule (code review)

For every behaviour touched by the change:

- [ ] **One helper per behaviour** across phone, tablet, and desktop (no duplicated business logic in `mobile/` vs desktop).
- [ ] Formatting helpers (probability, Content-Range, handover log labels, money) live in a shared `src/lib/*` module imported by all surfaces.
- [ ] If a screen was rewritten, complete the **field-parity** section below before merging.

### 2. Field-parity check (when a screen is rewritten)

Run against the draft/preview build:

```bash
set -a && source /cursor/stores/self/secrets/zite-crm-test-login.env && set +a
npm run parity
```

Pass criteria:

- [ ] Every field visible on the previous live screen is present on the rewrite (or intentionally removed with product sign-off).
- [ ] Labels, units, and empty states match (e.g. probability shows `50%` not `0.5%`).
- [ ] Phone / tablet / desktop expose the same required actions for that screen.

Attach the parity report JSON/MD to the PR.

### 3. Visual diff vs live (untouched views)

For views the change **should not** touch (dashboard, pipeline board, unrelated record tabs):

```bash
npm run visual-diff
```

Pass criteria:

- [ ] Side-by-side screenshots (live vs draft) at **390 / 820 / 1440** for each untouched view listed in the change description.
- [ ] No unexplained layout/regressed chrome outside the intended surface.
- [ ] Failures are either fixed or explicitly accepted by Suryaa before publish.

### 3b. Deterministic quote regressions (no network)

In the CRM Zite sandbox:

```bash
node --test \
  apps/vallure-crm-v0-3-copy/tests/quotationRegressions.test.mjs \
  apps/vallure-crm-v0-3-copy/tests/quotationTotals.test.mjs \
  apps/vallure-crm-v0-3-copy/tests/quotationTaxSplit.test.mjs \
  apps/vallure-crm-v0-3-copy/tests/quotationPdfText.test.mjs
```

- [ ] Exit code 0. Covers stored `tax` fraction, CGST/SGST split, GST applicable (tax 0, grand total = subtotal, words from subtotal), and per-line part number / label.

### 3c. Published read-only smoke (390 and 1440)

```bash
set -a && source /cursor/stores/self/secrets/zite-crm-test-login.env && set +a
npm run smoke:published
REQUIRE_LOGIN=1 npm run test:functional    # nav + Leads owner filter + Projects URL href contract
```

- [ ] Report shows **0 FAIL**.
- [ ] Functional suite: core routes load with expected headings (not 404); Leads Owner filter (Owner menu only) lists real owners; opportunity page loaded before handover assertions; no `edwauzm53d` href/text; Projects links (when present) use `https://projects.valluregroup.com/project/`.
- [ ] Any `QUARANTINE` / `SKIP` line is copied into the PR with its reason (approval bar quarantine; Projects-link SKIP when the sample opportunity has no handover URL).
- [ ] Release runs use `REQUIRE_LOGIN=1` so missing credentials fail. Do not invent a pass.

### 4. Full smoke suite (draft/preview)

```bash
set -a && source /cursor/stores/self/secrets/zite-crm-test-login.env && set +a
npm run smoke
```

Pass criteria:

- [ ] Report at `/opt/cursor/artifacts/smoke-suite/report.md` (or `$SMOKE_OUT`) shows **0 FAIL**.
- [ ] Only `QA-TEST*` records were created; cleanup left **0 leftovers**.
- [ ] Pipeline totals unchanged vs pre-smoke baseline in the report.
- [ ] Handover checks used **existing data only** (no real Projects handover).

Any FAIL is a **real bug**: list it; do not publish; fix in a follow-up commit and re-run.

### 5. Publish decision

Only when steps 1–4 are green:

1. Re-confirm live snapshot id recorded in step 0 (rollback target).
2. Publish the approved draft in Zite.
3. Re-run a short post-publish smoke on **live** (`ZITE_TEST_APP_URL`) for sign-in, dashboard chart, pipeline totals, and one Opportunity 360 open.
4. Update `docs/ROLLBACK.md` “Last publish” table with new live snapshot/commit.

## Commands cheat-sheet

| Gate | Command |
| --- | --- |
| Login / storageState | `npm run zite:login` |
| Quote regressions | Zite sandbox `node --test` (see §3b) |
| Published read-only smoke | `npm run smoke:published` |
| Full smoke | `npm run smoke` |
| Field parity | `npm run parity` |
| Visual diff | `npm run visual-diff` |
| Backup export | Zite `run_one_off_script` + `node scripts/save-backup-local.mjs <json>` |

## Out of scope / hard rules

- Do **not** change schema in a publish gate run.
- Do **not** leave QA-TEST data behind.
- Do **not** print secrets, usage tokens, or JWTs.
- Code rollback does **not** undo data — see `docs/ROLLBACK.md`.
