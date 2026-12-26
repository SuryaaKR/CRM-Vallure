# Start here — Vallure CRM v0.4.1

Business-development CRM for Vallure: accounts, contacts, leads, opportunities (RFQ through won/lost), quotations, quote approval, documents on SharePoint, and handover of won work into Projects.

| | |
| --- | --- |
| Who uses it | Vallure workspace members on `@valluregroup.com` (Google sign-in). Signup is disabled. Session about 14 days. |
| Roles | There is no separate IdP role list. **Approval Authorities** rows decide who may approve a quotation (linked user, active, can approve, value band). The opportunity owner requests approval and may withdraw it. An approver cannot approve their own submission. |
| App id | `9hmamrpcma` |
| Workspace | Vallure Sales · `ae4eaae599e2c4f2` (older notes say CRM Pilot; the id is the same) |
| Live URL | https://9hmamrpcma.zite.so · custom domain https://crm.valluregroup.com |
| Editor | https://app.zite.com/workspace/vallure-sales-ae4eaae599e2c4f2/9hmamrpcma/edit |
| Source folder | `apps/vallure-crm-v0-3-copy` — do not rename. Orphan folders `v0-3` / `v0-4` / `v0-4-2` / `v0-5` were removed 26 Dec 2026 (commit `bc967b640a4234d781164b198f89b8918a8a2a26`, unpublished). |
| Other apps | [`VALLURE_APPS_INDEX.md`](./VALLURE_APPS_INDEX.md) |
| New hire / agent | [`ONBOARDING_DEV.md`](./ONBOARDING_DEV.md) |
| New app / domain cutover | [`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md) |

## Sign in for testing

CRM Test Agent (`4vx5br79@mail.grokbot.com`) is a Member with Use access on the **published** app. Google SSO is not used for this account.

Env var names only: `ZITE_TEST_EMAIL`, `ZITE_TEST_PASSWORD`, `ZITE_TEST_APP_URL`. Load them from `/cursor/stores/self/secrets/zite-crm-test-login.env`. Playwright storage state file: `zite-crm-storageState.json` (override with `ZITE_TEST_STORAGE_STATE`). Details: [`zite-playwright-login.md`](./zite-playwright-login.md).

That account cannot open unpublished editor previews. `https://9hmamrpcma.zite.so` is always the published snapshot.

## Build, verify, publish

1. `create_sandbox` on `ae4eaae599e2c4f2`. Keep the `sandboxId` — Zite `grep` fails without it.
2. Edit `apps/vallure-crm-v0-3-copy` only.
3. `check_app` with app id `9hmamrpcma` (type-check). `commit` builds the touched app and returns an unpublished sha. Share the sha and the editor link.
4. Before anyone asks Suryaa to publish, run [`RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md): quote regression tests, the read-only published smoke at 390 and 1440, and a separate reviewer against [`FEATURE_MAP.md`](./FEATURE_MAP.md).
5. `publish_app` only after Suryaa’s explicit yes.

Preview writes the same database as live. `QA-TEST*` rows only, then delete them.

## Read next

| Doc | Use it for |
| --- | --- |
| [`ONBOARDING_DEV.md`](./ONBOARDING_DEV.md) | Day-one path for developers and AI agents |
| [`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md) | Secrets, domains, CRM↔Projects linking before cutover |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Folders, tables, server functions, SharePoint, PDF, polling |
| [`FEATURE_MAP.md`](./FEATURE_MAP.md) | Every screen, button, and the tables it touches |
| [`DATA_MODEL.md`](./DATA_MODEL.md) | Fields and RFQ id format |
| [`GOTCHAS.md`](./GOTCHAS.md) | Tax fraction, GST modes, line identity, folder names |
| [`GLOSSARY.md`](./GLOSSARY.md) | RFQ, revision, approval authority, handover |
| [`DEVELOPMENT_PROCESS.md`](./DEVELOPMENT_PROCESS.md) | Proof before done, and how to run the checks |
| [`DECISIONS.md`](./DECISIONS.md) | Why the product is shaped this way |
| [`BACKLOG.md`](./BACKLOG.md) | Open features, improvements, and bugs |
| [`CHANGELOG.md`](./CHANGELOG.md) | Dated log of shipped changes and releases |
