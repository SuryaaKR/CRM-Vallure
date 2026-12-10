# Vallure apps — cross-app index

One map for agents. Confirm every app id from that app’s `zite.config.json`, not from the folder name. Nothing in this file is a publish approval.

Zite lists three workspaces. Preview and live **share one database** in each workspace. Do not publish, change schema, or write business data unless Suryaa says yes. Disposable writes use a `QA-TEST*` name and are deleted afterwards. Credentials stay in the agent store; docs name env vars only.

| App | Workspace (Zite name) | Workspace id | App id | Live URL | Source folder | GitHub |
| --- | --- | --- | --- | --- | --- | --- |
| Vallure CRM v0.4.1 | Vallure Sales (older notes say CRM Pilot) | `ae4eaae599e2c4f2` | `9hmamrpcma` | https://9hmamrpcma.zite.so | `apps/vallure-crm-v0-3-copy` — **do not rename** | Agent docs: [SuryaaKR/CRM-Vallure](https://github.com/SuryaaKR/CRM-Vallure). App-code mirror: `SuryaaKR/crm-pilot` |
| Vallure Projects v.0.3 | Vallure Operations | `c5b32f890dfebc3f` | `snapaewdvp` | https://snapaewdvp.zite.so | `apps/vallure-projects-v-0-3` | [SuryaaKR/Projects-Vallure](https://github.com/SuryaaKR/Projects-Vallure) |
| Vallure Desk | Vallure Workplace | `be5bc5d4db3b6674` | `4pvtba2bhp` | https://4pvtba2bhp.zite.so | `apps/vallure-desk` | [SuryaaKR/vallure-workplace](https://github.com/SuryaaKR/vallure-workplace) |
| Vallure Portal | Vallure Workplace | `be5bc5d4db3b6674` | `2h1z2xejyc` | https://2h1z2xejyc.zite.so | `apps/vallure-portal` | same workplace repo |

Out of scope unless Suryaa names them:

| Folder / app | Id | Why it is not the live app |
| --- | --- | --- |
| `apps/vallure-crm-v0-3` | `txwvpsed2h` | Old CRM v0.3 |
| `apps/vallure-crm-v0-4` | `39jzfr8vyg` | Not the published CRM |
| `apps/vallure-crm-v0-4-2` | `hvsv9jxbzy` | Not the published CRM |
| `apps/vallure-projects` | `8xahmasxxj` | Projects v0.1 |
| `apps/vallure-projects-v-0-2` | `edwauzm53d` | Projects v0.2. CRM handover still writes Project URL to this app (`https://edwauzm53d.zite.so/project/:id`) |

Archive workspace Vallure SCM (`c822172a31002f31`, app `ekyj8ozceu`) is out of scope.

## How they relate

```
Visitor (no sign-in) → Vallure Portal → Visits (Pending)
Staff (emailed 6-digit code) → Vallure Desk → same Visits + Staff Requests (leave / on duty)
                                         → Security checks the gate; Approver/Admin decide
CRM opportunity (Won) → handover API → Projects base c5b32f890dfebc3f
                      → SharePoint copy
                      → Project URL currently points at Projects v0.2 (edwauzm53d), not snapaewdvp
```

CRM and Projects are separate Zite databases. CRM calls the Projects base with workspace secret `ZITE_PROJECTS_API_KEY` (`projectsApi.baseId` `c5b32f890dfebc3f`, table `tnSj1Chj9vf`). Desk and Portal share the Workplace database (`Visits`, `Staff Roles`, `Staff Requests`, `Visit Log`).

Dates and times on Desk and Portal are India time (`Asia/Kolkata`) via `packages/vallure-time`.

## Where the onboarding pack lives

| App | Start here | In the Zite sandbox |
| --- | --- | --- |
| CRM | `docs/START_HERE.md` in CRM-Vallure and in the app | `apps/vallure-crm-v0-3-copy/docs/` |
| Projects | workspace `docs/START_HERE.md` | `docs/` at the Operations repo root, plus `apps/vallure-projects-v-0-3/AGENTS.md` |
| Desk | `apps/vallure-desk/docs/START_HERE.md` | same path |
| Portal | `apps/vallure-portal/docs/START_HERE.md` | same path |

Each pack: `START_HERE.md`, `ARCHITECTURE.md`, `FEATURE_MAP.md`, `GOTCHAS.md` or `DECISIONS.md`, `GLOSSARY.md`, `DEVELOPMENT_PROCESS.md`, and this index. A short `AGENTS.md` at the app root points at them.

## Zite loop (every app)

1. `create_sandbox` on the workspace id. Reuse that `sandboxId`. `grep` / `read_file` / `edit_file` all require it.
2. Edit only the live folder in the table above.
3. `check_app` with the app id.
4. `commit` for an unpublished snapshot. Share the sha. Do not `publish_app`.

Signed-in CRM checks use CRM Test Agent. Env var **names**: `ZITE_TEST_EMAIL`, `ZITE_TEST_PASSWORD`, `ZITE_TEST_APP_URL`. The file is `/cursor/stores/self/secrets/zite-crm-test-login.env`. Saved session file name: `zite-crm-storageState.json` (path comes from `ZITE_TEST_STORAGE_STATE`). Never copy values into the repo, docs, logs, or screenshots.
