# New-app cutover playbook (CRM ↔ Projects)

Concrete checklist for creating a new Zite app, developing it, and cutting over custom domains. Written from a Dec 2026 read-only audit of live code in:

| Side | Workspace | Live app | Folder |
| --- | --- | --- | --- |
| CRM | Vallure Sales `ae4eaae599e2c4f2` | `9hmamrpcma` (v0.4.1) | `apps/vallure-crm-v0-3-copy` |
| Projects | Vallure Operations `c5b32f890dfebc3f` | `snapaewdvp` (v.0.3) | `apps/vallure-projects-v-0-3` |

Permanent user-facing domains (when mapped in Zite):

- CRM: `https://crm.valluregroup.com`
- Projects: `https://projects.valluregroup.com`

Zite hosts (`*.zite.so`) remain valid fallbacks. Never print secret **values** — only env var **names**.

**Before any cutover publish:** Suryaa’s explicit yes. Preview and live share one database.

---

## 1. What breaks if you forget it

| Wiring | Where it lives | If missing / wrong |
| --- | --- | --- |
| `ZITE_PROJECTS_API_KEY` | CRM `zite.config.json` → `envVars`; `src/lib/projectsApiKey.ts`; used by `handoverOpportunity` | Handover returns `NO_PROJECTS_API_KEY`. No Projects row, no folder. |
| `ZITE_ONEDRIVE_ACCESS_TOKEN` | Injected by OneDrive/SharePoint integration (`onedrive-vallure-crm` / `onedrive-projects`) | Document upload, PDF attach, handover file copy, folder create all fail. |
| `ZITE_APP_URL` | Platform-injected public URL of the app | Approval / notification deep links point at the wrong host. |
| `ZITE_MICROSOFTTEAMS_ACCESS_TOKEN` | CRM Teams integration | Teams notify paths fail (non-blocking for core CRM). |
| `ZITE_CRM_TABLES_API_KEY` | Projects `zite.config.json` → `envVars`; `src/lib/crmAccounts.ts` | Account search / validate on create-project and execution update throws `CRM_LOOKUP_UNAVAILABLE`. |
| `ZITE_SCM_HANDOFF_TOKEN` / `ZITE_SCM_HANDOFF_WEBHOOK_URL` | Projects env | SCM Make-or-Buy handoff fails (Projects → SCM only). |
| Hardcoded Projects table ids | CRM `handoverOpportunity.functions.ts` `PROJECTS_CONFIG` | `baseId` `c5b32f890dfebc3f`, Projects table `tnSj1Chj9vf`, Project Documents `tksAxs8Pn3z`. Wrong ids → create/list 404. |
| Hardcoded CRM table ids | Projects `crmAccounts.ts` / `zite.config.json` `crmApi` | Accounts `tcoa2BVrUKX`, Opportunities `tikT1BSaxsm`, base `ae4eaae599e2c4f2`, appId `9hmamrpcma`. |
| `Source CRM App` = `9hmamrpcma` (`CRM_APP_ID`) | CRM `handoverOpportunity.functions.ts` | Lookup for an existing Projects row filters on **`Source Opportunity UUID` + `Source CRM App`**, and only runs when the opportunity has **no** `projectRecordId` yet. Changing `CRM_APP_ID` to a new app id makes that lookup **miss** older Projects rows stamped with the previous app id → **duplicate** Projects rows on incomplete handovers / retries. Completed handovers that already stored `projectRecordId` skip the lookup and stay safe. **Mitigations:** change the lookup to match by `Source Opportunity UUID` alone (or accept a legacy app-id allowlist), **or** backfill `Source CRM App` on existing Projects rows first (backup + Suryaa’s explicit yes). Also update Projects `crmApi.appId` / docs / Playwright hosts. |
| Project URL host | CRM `src/lib/projectFolderNaming.ts` `PROJECTS_BASE_URL` | Live CRM writes `https://projects.valluregroup.com/project/:id`. Display rewriter maps legacy `edwauzm53d` / `8xahmasxxj` / `snapaewdvp` `.zite.so` hosts. |
| CRM opportunity deep link | **Both** apps: `buildCrmOpportunityUrl` | Still hardcodes `https://9hmamrpcma.zite.so/pipeline?opportunityId=…` (not `crm.valluregroup.com`). Project Summary.txt and reverse links stay on the Zite host until updated. |
| Projects self-link helper | Projects `buildProjectsV02Url` | Still hardcodes `https://snapaewdvp.zite.so/project/:id` — **lags** CRM’s permanent domain. Cutover of Projects must update this (and CRM already expects the custom domain). |
| OneDrive connection | Workspace integrations | New apps do not inherit the connection. Reconnect SharePoint before testing documents/handover. |
| Google SSO / email auth | Each app’s `zite.config.json` `authentication` | CRM: Google + `valluregroup.com` domain, signup disabled. Projects: Google + email. Test account Use access must be granted on the **published** app. |
| Custom domain map | Zite app settings (not in repo) | DNS / domain attach is outside git. Confirm `crm.valluregroup.com` and `projects.valluregroup.com` point at the intended app before telling users. |
| Docs / agent repo | `SuryaaKR/CRM-Vallure` (+ Projects-Vallure) | Stale app ids, domains, or “still writes edwauzm53d” text mislead the next cutover. Run `npm run test:preflight`. |

---

## 2. CRM → new app → cut over to `crm.valluregroup.com`

### A. Create & develop (no publish yet)

1. In workspace `ae4eaae599e2c4f2`, create the new app **or** copy from the live folder only if Suryaa asks. Prefer developing inside `apps/vallure-crm-v0-3-copy` unless a true new app id is intentional.
2. Confirm `zite.config.json` `id` matches the editor app id (never trust the folder name alone).
3. **Secrets / integrations on the new app:**
   - Declare `envVars.ZITE_PROJECTS_API_KEY` (slot already in live CRM config).
   - Copy the Projects Tables API key into **Settings → Secrets** (value from Operations workspace key store — do not paste into chat/repo).
   - Connect OneDrive/SharePoint (`onedrive-vallure-crm` equivalent) so `ZITE_ONEDRIVE_ACCESS_TOKEN` exists at runtime.
   - Confirm email + Teams integrations if those flows are in scope.
4. Keep `projectsApi` (or `PROJECTS_CONFIG` in `handoverOpportunity.functions.ts`) aimed at Operations base `c5b32f890dfebc3f` / table `tnSj1Chj9vf` unless schema moves.
5. If the **CRM app id changes**:
   - Update hardcodes of `9hmamrpcma` / `CRM_APP_ID` / `buildCrmOpportunityUrl` / Playwright `LIVE_APP` / docs, and Projects `crmApi.appId` / `CRM_SOURCE.appId`.
   - **Handover idempotency:** live lookup is `Source Opportunity UUID` + `Source CRM App`, and only when `projectRecordId` is empty. A new `CRM_APP_ID` will miss rows stamped with the old app id and can create **duplicates** on incomplete/retry handovers. Before publishing a new CRM app id, either (a) change the lookup to key on opportunity UUID alone (or allow legacy app ids), or (b) backfill `Source CRM App` on existing Projects rows (backup first; Suryaa must approve the write). Completed handovers with `projectRecordId` already set are unaffected.
6. Develop with `check_app` → `commit` (unpublished). Never `publish_app` without the gate + Suryaa yes.
7. Use only `QA-TEST*` writes; delete afterwards. Preview shares the live DB.

### B. Pre-publish / domain cutover

1. Attach custom domain `crm.valluregroup.com` to the target CRM app in Zite (ops step).
2. Prefer `ZITE_APP_URL` / deep links resolving to `https://crm.valluregroup.com` (update `buildCrmOpportunityUrl` in **CRM and Projects** when Suryaa approves that code change).
3. Grant CRM Test Agent (`4vx5br79@mail.grokbot.com`) **Use** on the published app. Reload `/cursor/stores/self/secrets/zite-crm-test-login.env` so `ZITE_TEST_APP_URL` matches the URL under test.
4. Approval Authorities / Staff: confirm test user (and real approvers) still appear; authorities are DB rows, not IdP roles — they survive app id changes **only** because the base is shared. A **new workspace/base** would require re-seeding.
5. Run [`RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md) including `npm run test:preflight` and cutover contract checks.
6. After publish: spot-check sign-in, dashboard, pipeline, documents upload, and an existing handover Project URL open (read-only — do not submit a real handover from QA).

### C. What Projects must change when CRM app id / domain changes

| Change in CRM | Update in Projects |
| --- | --- |
| New CRM app id | `zite.config.json` → `crmApi.appId`; `src/lib/crmAccounts.ts` → `CRM_SOURCE.appId` |
| New CRM base (rare) | `crmApi.baseId` + Accounts / Opportunities table ids |
| Custom domain only | `buildCrmOpportunityUrl` → `https://crm.valluregroup.com/...` |
| New Tables API key | Re-issue / paste `ZITE_CRM_TABLES_API_KEY` on Projects |

CRM still stamps `'Source CRM App': CRM_APP_ID` on handover. Projects filters and audits depend on that string matching the live CRM app.

---

## 3. Projects → new app → cut over to `projects.valluregroup.com`

### A. Create & develop

1. Work in `apps/vallure-projects-v-0-3` on workspace `c5b32f890dfebc3f` unless Suryaa names another folder.
2. Secrets on the new Projects app:
   - `ZITE_CRM_TABLES_API_KEY` (CRM Sales base Tables API key — read-only account lookup).
   - OneDrive/SharePoint connection (`onedrive-projects`) for documents.
   - SCM handoff pair if that path is live: `ZITE_SCM_HANDOFF_TOKEN`, `ZITE_SCM_HANDOFF_WEBHOOK_URL`.
3. Keep routes `/project/:id` (canonical) and `/projects/:id` (alias). CRM handover links use **singular** `/project/:id`.
4. Align `buildProjectsV02Url` (and any public link helper) with `https://projects.valluregroup.com/project/:id` — live Projects code still had `snapaewdvp.zite.so` as of the Dec 2026 audit; CRM already writes the custom domain.

### B. What CRM must change when Projects app / domain changes

| Change in Projects | Update in CRM |
| --- | --- |
| Custom domain (already live in CRM helpers) | Confirm `PROJECTS_BASE_URL` / `buildProjectsUrl` = `https://projects.valluregroup.com`; keep legacy host rewriter. |
| New Projects **app id** only (same base/tables) | Update `PROJECTS_APP_ID` comment/constant; display rewriter may list the old `.zite.so` host as legacy. |
| New Projects **table** ids | Update `PROJECTS_CONFIG.tableId` / `documentsTableId` and `zite.config.json` `projectsApi`. |
| New Operations **base** | New `ZITE_PROJECTS_API_KEY` scoped to that base; update `baseId`. |
| Domain DNS cutover | Re-test stored Opportunity `projectUrl` via `liveProjectsUrl` (rewriter); optional DB rewrite of stored rows (needs backup + Suryaa yes). |

### C. Handover contract (CRM → Projects) — do not drift

CRM create payload fields (display names on Projects table `tnSj1Chj9vf`):

`Project Name`, `Customer`, `Source Opportunity Ref` (RFQ), `Source Opportunity UUID`, `Source CRM App`, `PO Number`, `PO Date`, `Budget INR`, `Scope`, `Target Completion`, `Notes`, `Missing Information`, `Status`=`Backlog`, `Acceptance Status`=`Pending`, later `Documents Link`.

Lookup for idempotency (only when CRM `projectRecordId` is empty): filter Projects rows by `Source Opportunity UUID` **and** `Source CRM App`. Reusing an opportunity UUID with a **different** `Source CRM App` value does not find the old row — it creates another. Prefer UUID-only (or legacy-app allowlist) lookup, or backfill `Source CRM App`, before changing the live CRM app id.

CRM opportunity fields written: `handoverStatus`, `projectRecordId`, `projectUrl`, `handoverRequester`, `handoverTimestamp`, destination folder URL, Opportunity Log `Field Changed = Handover`.

SharePoint: copy eligible types only (`drawing`, `specification`, `certificate`, `photo`, `3dModel`, `costing`) from CRM drive → Projects drive (`sharePointConfig.ts`).

---

## 4. Pre-publish sign-off (copy/paste)

```
Cutover target: CRM [ ] / Projects [ ] / both [ ]
Draft commit / snapshot: _______________
Live snapshot before publish: _______________

Secrets / integrations
[ ] ZITE_PROJECTS_API_KEY present on CRM app (name only — never paste value)
[ ] ZITE_CRM_TABLES_API_KEY present on Projects app
[ ] OneDrive connected on CRM (ZITE_ONEDRIVE_ACCESS_TOKEN at runtime)
[ ] OneDrive connected on Projects
[ ] ZITE_APP_URL / custom domain matches intended host
[ ] SCM handoff secrets present if that path is in scope

IDs & hosts
[ ] zite.config.json id matches published app
[ ] CRM_APP_ID / Source CRM App matches live CRM app id
[ ] If CRM app id changed: handover lookup mitigated (UUID-only / legacy allowlist) OR Source CRM App backfilled (backup + Suryaa yes) — else incomplete retries can duplicate Projects rows
[ ] projectsApi / PROJECTS_CONFIG baseId + table ids correct
[ ] crmApi / CRM_SOURCE baseId + Accounts table id correct
[ ] New handover Project URL uses https://projects.valluregroup.com/project/:id
[ ] No active docs claim edwauzm53d / 8xahmasxxj as the current Project URL writer
[ ] buildCrmOpportunityUrl reviewed (crm.valluregroup.com vs 9hmamrpcma.zite.so)
[ ] Projects buildProjectsV02Url reviewed (custom domain vs snapaewdvp.zite.so)

Access
[ ] @valluregroup.com Google SSO (or Projects email) works on published URL
[ ] CRM Test Agent Use access on published CRM; ZITE_TEST_APP_URL updated
[ ] Approval Authorities still resolve for real approvers

Verification
[ ] npm run test:preflight  (docs + hygiene)
[ ] npm run test:cutover-contract  (read-only HTTP; optional env overrides)
[ ] RELEASE_CHECKLIST smoke / quote regressions as applicable
[ ] Backup taken if any DB rewrite (docs/ROLLBACK.md)

Rollback
[ ] Know previous published snapshot id
[ ] Keep the previous live app published until the new app passes sign-off; only then move the custom domain / tell users to switch

Suryaa publish approval: [ ] yes  date/time: _______________
Publisher: _______________
```

---

## 5. Orphan CRM folders (workspace hygiene)

On **26 Dec 2026**, orphaned CRM app folders `vallure-crm-v0-3`, `vallure-crm-v0-4`, `vallure-crm-v0-4-2`, and `vallure-crm-v0-5` were removed from the Zite workspace repo in unpublished commit `bc967b640a4234d781164b198f89b8918a8a2a26`. Do not resurrect them. Live code remains `apps/vallure-crm-v0-3-copy` only. Agent docs may still mention old app ids (`txwvpsed2h`, `39jzfr8vyg`, `hvsv9jxbzy`) as **out of scope** — that is intentional.

---

## 6. Runnable checks in this repo

```bash
npm run test:preflight           # docs, required files, no secret-shaped commits, retired-host hygiene
npm run test:cutover-contract    # read-only reachability / auth-shape of CRM + Projects URLs
npm run test:contracts           # offline handover URL + env-name contract unit tests
```

Live Playwright still needs `/cursor/stores/self/secrets/zite-crm-test-login.env` (`ZITE_TEST_EMAIL`, `ZITE_TEST_PASSWORD`, `ZITE_TEST_APP_URL`).
