# Rollback runbook (Vallure CRM)

**App:** `9hmamrpcma` · **Base:** `ae4eaae599e2c4f2`

A code/snapshot rollback restores **application code only**. It does **not** undo database writes, backfills, or SharePoint deletes. Always take a backup before publish or data migrations.

## Before every publish

1. Note the **live** Zite snapshot id and app commit hash (the thing users are on now).
2. Note the **draft** commit/snapshot you are about to publish.
3. Run a read-only export (`scripts/crm-backup-export.ts` via Zite `run_one_off_script`) and save with `scripts/save-backup-local.mjs`.
4. Confirm backup path + per-table counts are recorded in the PR/agent summary.

### Last publish log (fill in on each publish)

| When (Europe/Berlin) | Live snapshot before | Draft commit published | Backup path | Publisher |
| --- | --- | --- | --- | --- |
| 5 Dec 2026 (pre safety-net; live unchanged) | **6772029** / `c2dd2557` | n/a (docs + tests only; **not published**) | `/cursor/stores/self/crm-backups/2026-12-05T09-23-05Z` (+ artifacts twin) | Agent export; Suryaa owns live |

## Roll back application code

1. Open the Zite editor for app `9hmamrpcma`.
2. Identify the previous good commit/tree (the “Live snapshot before” value).
3. **Commit / restore that previous tree** as a new draft (do not invent fixes on the broken tip).
4. Run `npm run smoke` against the restored draft.
5. Publish only after the pre-publish gate (`docs/RELEASE_CHECKLIST.md`) is green.
6. Record the rollback in the table above.

> Prefer restoring a known-good commit over “forward-fixing” under pressure.

## Restore data from an export

Use when a backfill/migration/script corrupted or deleted CRM rows.

1. Locate the backup folder, e.g. `/cursor/stores/self/crm-backups/<timestamp>/`.
2. Read `MANIFEST.json` and `counts.csv` to confirm it is the right pre-incident export.
3. For each affected table JSON (`accounts.json`, `opportunities.json`, …):
   - Re-create missing rows with Zite `create_record` / `run_one_off_script` using the exported field payloads.
   - Re-link relationships using the exported link ids (do not invent new ids when the export still has them).
4. SharePoint files are **not** fully covered by the CRM JSON export. If files were deleted, restore from SharePoint recycle bin / separate file backup if available.
5. Re-run smoke + pipeline totals check (expect **39 active · ₹14.7 Cr** unless product changed the baseline).

### What the export contains

- All SDK tables listed in `scripts/crm-backup-export.ts` (rows + counts).
- Archived opportunities via an explicit archived filter dump.
- **Not** a byte-for-byte Postgres dump; link tables appear as linked ids on records.

### What code rollback does *not* undo

- Opportunity Log rows, stage changes, approvals, documents metadata
- SharePoint uploads/deletes
- Manual data edits made while the bad build was live

## Incident checklist

- [ ] Stop further publishes
- [ ] Capture live snapshot id + draft commit of the bad build
- [ ] Point users at status / avoid new handovers if Projects sync is involved
- [ ] Restore code tree → smoke → publish
- [ ] Restore data from backup if needed
- [ ] Write a short postmortem (root cause + gate gap)
