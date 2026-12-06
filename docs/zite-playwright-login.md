# Zite CRM Playwright login (test agent)

Unattended email/password sign-in for the dedicated **CRM Test Agent** Zite account (org Member with Use access). Google SSO is not used.

## Env vars (names only)

| Variable | Purpose |
| --- | --- |
| `ZITE_TEST_EMAIL` | Test account email |
| `ZITE_TEST_PASSWORD` | Test account password |
| `ZITE_TEST_APP_URL` | Live CRM base URL (e.g. `https://<app-id>.zite.so/`) |
| `ZITE_TEST_STORAGE_STATE` | Optional. Absolute path for Playwright `storageState` JSON. Default: `/tmp/zite-crm-playwright-auth/storageState.json` |
| `ZITE_TEST_HEADLESS` | Optional. Set `0` to show the browser |

Load values from the Agent Store secrets file (never commit them). Do not print values, put them in screenshots, or log them.

## Usage

```bash
# once per machine / after session expiry
set -a && source /path/to/zite-crm-test-login.env && set +a
npm install
npm run zite:login

# reuse in other Playwright scripts
# const context = await browser.newContext({
#   storageState: process.env.ZITE_TEST_STORAGE_STATE
#     || '/tmp/zite-crm-playwright-auth/storageState.json',
# })
```

Helper entry points:

- `tests/playwright/zite-login.mjs` — CLI + `loginWithZiteEmailPassword` / `storageStatePath` exports
- `.auth/` and `/tmp/zite-crm-playwright-auth/` are gitignored / outside the repo

## Scope

This account reaches the **published** app URL (`ZITE_TEST_APP_URL`). Unpublished drafts are not available to Use-only Members: `9hmamrpcma.zite.so` always serves the published snapshot, preview/draft subdomains 404, and editor workspace URLs do not expose unpublished builds to this role. Draft click-through needs **Editor** access on the CRM app (or a member-shareable draft preview URL from Zite, if/when provided).

Probe helper: `npm run zite:probe-preview` (after login).
