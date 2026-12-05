# AGENTS.md — Vallure CRM

**Read this first.** Applies to every agent or developer touching Vallure CRM.

| | |
| --- | --- |
| **Live app** | `9hmamrpcma` → `https://9hmamrpcma.zite.so` |
| **Workspace / base** | `ae4eaae599e2c4f2` |
| **App folder (source of truth)** | `apps/vallure-crm-v0-3-copy` in the Zite workspace |
| **Projects base** | `c5b32f890dfebc3f` (Projects API; key is a workspace secret) |
| **This GitHub repo** | `SuryaaKR/CRM-Vallure` — Playwright safety net + agent docs (not the Zite app runtime) |

Confirm the app id from `zite.config.json`, never from the folder name alone. Other CRM folders in the same workspace are **out of scope**.

---

## Hard rules

1. **Never publish**, delete schema, or write live business data without **Suryaa’s explicit yes**.
2. **Preview and live share ONE database.** Draft UI still reads/writes the same base. Treat every write as production data.
3. Use only **`QA-TEST*`** disposable records for writes; **delete them afterwards** (CRM rows + SharePoint items when present). Verify **0 leftovers** and unchanged pipeline totals.
4. Tests must be **real signed-in** runs as **CRM Test Agent** — never mocked-only for release confidence.
5. Before saying “ready to publish”, run the **pre-publish gate** in [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md) and **report the results**.
6. Test every layout change at **390**, **820**, and **1440** px.
7. **One shared helper per behaviour** across phone, tablet, and desktop. Never re-implement desktop business logic inside phone screens.
8. **No `window` / `matchMedia` / `localStorage` reads during render** (causes React hydration **#418**). Read them in `useEffect` (or equivalent) after mount; keep the first client render identical to SSR.
9. Keep the **15-minute** shell-badge polling floor and fetch-on-focus behaviour; mind **workflow-run cost** (see `shellBadgeGate` / `crmPollers`).
10. Take a **DB export before any backfill or migration** (`scripts/crm-backup-export.ts` → Agent Store). See [`docs/ROLLBACK.md`](docs/ROLLBACK.md).
11. **Never commit secrets.** `ZITE_PROJECTS_API_KEY` is a workspace secret. Do not print passwords, JWTs, or usage tokens.
12. Prefer **small, reviewable** changes. One concern per PR/commit when practical.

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
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | App structure, layouts, server functions, SharePoint, polling, handover, auth |
| [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) | Tables, fields, selects, link tables, RFQ ID format |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Decision log (Aug–Dec) with status |
| [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | Beta → current live snapshot |
| [`docs/REGRESSIONS.md`](docs/REGRESSIONS.md) | Known regressions, causes, lessons |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Open items by priority |
| [`docs/TESTING.md`](docs/TESTING.md) | Smoke / parity / visual-diff suite |
| [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md) | Pre-publish gate |
| [`docs/ROLLBACK.md`](docs/ROLLBACK.md) | Backup + rollback runbook |
| [`docs/zite-playwright-login.md`](docs/zite-playwright-login.md) | CRM Test Agent login env |

---

## Reporting

Every handoff names: **commit sha**, **preview/live snapshot id** (if any), what **passed / failed / not tested**. “Not tested” is a valid result. Unqualified “done” is not.
