# Pre-publish gate (Vallure CRM)

**App:** `9hmamrpcma` · **Base:** `ae4eaae599e2c4f2` · **Never publish until this gate is green.**

This checklist is mandatory before any “ready to publish”. Record evidence (smoke report path, screenshots, commit/snapshot ids) in the PR or agent summary.

## Exact steps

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
```

- [ ] Report shows **0 FAIL**.
- [ ] Any `QUARANTINE` line is copied into the PR with its reason (the approval bar stays quarantined until a pending quotation is already assigned to the test account — do not create one just to satisfy the check).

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
