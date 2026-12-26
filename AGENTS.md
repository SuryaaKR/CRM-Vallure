# AGENTS.md — Vallure CRM

**Read this first.** Applies to every agent or developer touching Vallure CRM.

> **Folder name is misleading — do not rename it.**  
> `apps/vallure-crm-v0-3-copy` is the **live production** app **Vallure CRM v0.4.1** (app id **`9hmamrpcma`**) in workspace **Vallure Sales** (`ae4eaae599e2c4f2`; older notes say CRM Pilot). Zite and the `SuryaaKR/crm-pilot` two-way GitHub sync locate the app by that folder path. **Never rename or move this folder.** 
> Do **not** build on retired CRM folders (`vallure-crm-v0-3` / `v0-4` / `v0-4-2` / `v0-5` — removed from the Zite workspace repo on 26 Dec 2026, commit `bc967b640a4234d781164b198f89b8918a8a2a26`, unpublished). 
> Confirm the app id from `zite.config.json`, never from the directory name alone. Onboarding: [`docs/ONBOARDING_DEV.md`](docs/ONBOARDING_DEV.md) → [`docs/START_HERE.md`](docs/START_HERE.md). Cutover: [`docs/NEW_APP_CUTOVER.md`](docs/NEW_APP_CUTOVER.md). All Vallure apps: [`docs/VALLURE_APPS_INDEX.md`](docs/VALLURE_APPS_INDEX.md).

| | |
| --- | --- |
| **Live app** | `9hmamrpcma` (“Vallure CRM v0.4.1”) → `https://9hmamrpcma.zite.so` (custom domain `https://crm.valluregroup.com` when mapped) |
| **Workspace / base** | Vallure Sales · `ae4eaae599e2c4f2` |
| **App folder (source of truth)** | `apps/vallure-crm-v0-3-copy` — **do not rename** |
| **Old apps (out of scope)** | Former ids `txwvpsed2h`, `39jzfr8vyg`, `hvsv9jxbzy` — folders removed; do not resurrect |
| **Projects base** | `c5b32f890dfebc3f` · live app `snapaewdvp` · domain `https://projects.valluregroup.com` |
| **GitHub — app code mirror** | `SuryaaKR/crm-pilot` — two-way synced with the Zite CRM Pilot workspace |
| **GitHub — this agent / PRs / docs** | `SuryaaKR/CRM-Vallure` — Playwright safety net + agent docs (not the Zite runtime) |

Other CRM folders in the same workspace are **out of scope** unless Suryaa names them.

---

## Hard rules

1. **Never publish**, delete schema, or write live business data without **Suryaa’s explicit yes**.
2. **Preview and live share ONE database.** Draft UI still reads/writes the same base. Treat every write as production data.
3. Use only **`QA-TEST*`** disposable records for writes; **delete them afterwards** (CRM rows + SharePoint items when present). Verify **0 leftovers** and unchanged pipeline totals.
4. Tests must be **real signed-in** runs as **CRM Test Agent** — never mocked-only for release confidence.
5. Before saying “ready to publish”, run the **pre-publish gate** in [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md) (includes `npm run test:preflight` and cutover checks when domains/apps change) and **report the results**.
6. Test every layout change at **390**, **820**, and **1440** px.
7. **One shared helper per behaviour** across phone, tablet, and desktop. Never re-implement desktop business logic inside phone screens.
8. **No `window` / `matchMedia` / `localStorage` reads during render** (causes React hydration **#418**). Read them in `useEffect` (or equivalent) after mount; keep the first client render identical to SSR.
9. Keep the **15-minute** shell-badge polling floor and fetch-on-focus behaviour; mind **workflow-run cost** (see `shellBadgeGate` / `crmPollers`).
10. Take a **DB export before any backfill or migration** (`scripts/crm-backup-export.ts` → Agent Store). See [`docs/ROLLBACK.md`](docs/ROLLBACK.md).
11. **Never commit secrets.** `ZITE_PROJECTS_API_KEY` (CRM) and `ZITE_CRM_TABLES_API_KEY` (Projects) are workspace secrets. Do not print passwords, JWTs, or usage tokens.
12. Prefer **small, reviewable** changes. One concern per PR/commit when practical.
13. **Keep Docs Current.** If you change routes, env var names, handover payload/fields, app ids, custom domains, or Projects table ids, update the matching docs (`NEW_APP_CUTOVER.md`, `VALLURE_APPS_INDEX.md`, `ARCHITECTURE.md`, `FEATURE_MAP.md`, `docs/contracts/KNOWN_WIRING.json`) **in the same PR** before asking to publish. Run `npm run test:preflight` — it fails on required-doc drift and stale “still writes edwauzm53d” claims.

---

## Development rules: proof before done

Binding. Fuller text: [`docs/DEVELOPMENT_PROCESS.md`](docs/DEVELOPMENT_PROCESS.md). Feature inventory: [`docs/FEATURE_MAP.md`](docs/FEATURE_MAP.md).

1. **Done means proven.** Do not report finished without: type-check + build green; screenshots of changed screens at **390 / 820 / 1440**; the exact signed-in flow clicked; SELECT-only DB checks for numbers/records touched. List evidence in the final report and PR body.
2. **Use it like a real user.** Test in Zite sandbox/preview signed in as the CRM test account (`4vx5br79@mail.grokbot.com` — **never** put credentials in repo or chat). Only **`QA-TEST*`** data; delete afterwards. Keep [`docs/FEATURE_MAP.md`](docs/FEATURE_MAP.md) current with every feature change.
3. **The builder does not grade itself.** Before asking Suryaa to publish, a **separate** reviewer (Tester bot or a fresh agent that did not write the code) checks the change against the feature map and the evidence. Note the result in the PR.
4. **Human approval only for one-way actions.** Publishing, destructive schema changes, and writing live business data need Suryaa’s explicit yes. Reversible work (sandbox edits, commits, branches, PRs, QA-TEST data) proceeds without asking.
5. **Repeated corrections become checks.** Same bug twice → add a deterministic smoke/unit check and record it in [`docs/DECISIONS.md`](docs/DECISIONS.md) or the changelog.

---

## How to work with Zite

1. `create_sandbox` on workspace `ae4eaae599e2c4f2`.
2. Edit only `apps/vallure-crm-v0-3-copy` unless Suryaa names another app.
3. `git pull origin main` in the sandbox before editing (other agents commit here).
4. Change code via `edit_file` / `write_file`; run `check_app` (typecheck/build).
5. **`commit`** to create an unpublished draft snapshot. Share the commit hash + preview.
6. **Do not `publish_app`** unless Suryaa explicitly approved publish after the gate.
7. Data work / integrations: `run_one_off_script` (has credentials). Sandbox `bash` does not.

---

## Docs index

| Doc | Purpose |
| --- | --- |
| [`docs/ONBOARDING_DEV.md`](docs/ONBOARDING_DEV.md) | New developer + AI agent day-one path |
| [`docs/START_HERE.md`](docs/START_HERE.md) | What the app is, who signs in, build / verify / publish |
| [`docs/NEW_APP_CUTOVER.md`](docs/NEW_APP_CUTOVER.md) | New app / domain cutover, secrets, CRM↔Projects linking |
| [`docs/VALLURE_APPS_INDEX.md`](docs/VALLURE_APPS_INDEX.md) | CRM, Projects, Desk, Portal — ids and how they connect |
| [`docs/contracts/KNOWN_WIRING.json`](docs/contracts/KNOWN_WIRING.json) | Machine-readable ids / domains / env names for preflight |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | App structure, layouts, server functions, SharePoint, polling, handover, auth |
| [`docs/GOTCHAS.md`](docs/GOTCHAS.md) | Tax fraction, GST modes, line identity, PDF `INR`, folder names |
| [`docs/GLOSSARY.md`](docs/GLOSSARY.md) | RFQ, quotation revision, approval authority, gate pass, on duty |
| [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) | Tables, fields, selects, link tables, RFQ ID format |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Decision log (Aug–Dec) with status |
| [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | Beta → current live snapshot |
| [`docs/DEVELOPMENT_PROCESS.md`](docs/DEVELOPMENT_PROCESS.md) | Proof-before-done process (full) |
| [`docs/FEATURE_MAP.md`](docs/FEATURE_MAP.md) | User’s-eye pages / buttons / workflows → code + tables |
| [`docs/REGRESSIONS.md`](docs/REGRESSIONS.md) | Known regressions, causes, lessons |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Open items by priority |
| [`docs/TESTING.md`](docs/TESTING.md) | Preflight / contracts / smoke / parity / visual-diff |
| [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md) | Pre-publish gate |
| [`docs/ROLLBACK.md`](docs/ROLLBACK.md) | Backup + rollback runbook |
| [`docs/zite-playwright-login.md`](docs/zite-playwright-login.md) | CRM Test Agent login env |

---

## Reporting

Every handoff names: **commit sha**, **preview/live snapshot id** (if any), what **passed / failed / not tested**. “Not tested” is a valid result. Unqualified “done” is not.
