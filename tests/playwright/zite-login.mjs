/**
 * Reusable Zite CRM email/password login for Playwright.
 *
 * Env (required):
 *   ZITE_TEST_EMAIL
 *   ZITE_TEST_PASSWORD
 *   ZITE_TEST_APP_URL   e.g. https://9hmamrpcma.zite.so/
 *
 * Optional:
 *   ZITE_TEST_STORAGE_STATE  absolute path for storageState JSON
 *                            (default: /tmp/zite-crm-playwright-auth/storageState.json)
 *   ZITE_TEST_HEADLESS       "0" to show browser (default headless)
 *
 * Usage:
 *   node tests/playwright/zite-login.mjs
 *   # then in other scripts:
 *   const context = await browser.newContext({ storageState: process.env.ZITE_TEST_STORAGE_STATE || DEFAULT })
 *
 * Never logs credential values.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_STATE = '/tmp/zite-crm-playwright-auth/storageState.json';

function requireEnv(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`[zite-login] missing env ${name}`);
    process.exit(1);
  }
  return v;
}

function redactUrl(u) {
  try {
    const url = new URL(u);
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return '(invalid-url)';
  }
}

export async function loginWithZiteEmailPassword(page, {
  email = process.env.ZITE_TEST_EMAIL,
  password = process.env.ZITE_TEST_PASSWORD,
  appUrl = process.env.ZITE_TEST_APP_URL,
} = {}) {
  if (!email || !password || !appUrl) {
    throw new Error('ZITE_TEST_EMAIL, ZITE_TEST_PASSWORD, and ZITE_TEST_APP_URL are required');
  }

  await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });

  // Internal apps bounce to app.zite.com/login
  await page.waitForURL(/app\.zite\.com\/login|zite\.so\//, { timeout: 60_000 });

  if (/app\.zite\.com\/login/.test(page.url())) {
    // Prefer email path when Google/Microsoft are also shown
    const emailBox = page.getByRole('textbox', { name: /email/i });
    await emailBox.waitFor({ state: 'visible', timeout: 30_000 });
    await emailBox.fill(email);

    const continueBtn = page.getByRole('button', { name: /sign in with email|continue|next/i });
    if (await continueBtn.count()) {
      await continueBtn.first().click();
    }

    const passwordBox = page.getByRole('textbox', { name: /password/i })
      .or(page.locator('input[type="password"]'));
    await passwordBox.first().waitFor({ state: 'visible', timeout: 30_000 });
    await passwordBox.first().fill(password);

    const submit = page.getByRole('button', { name: /sign in|log in|continue/i });
    await submit.first().click();
  }

  // Land back on the CRM (or stay if already there)
  await page.waitForURL((url) => {
    const host = url.hostname;
    return host.endsWith('zite.so') && !host.includes('app.zite.com');
  }, { timeout: 90_000 });

  await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
  return page;
}

export function storageStatePath() {
  return process.env.ZITE_TEST_STORAGE_STATE || DEFAULT_STATE;
}

async function main() {
  const email = requireEnv('ZITE_TEST_EMAIL');
  const password = requireEnv('ZITE_TEST_PASSWORD');
  const appUrl = requireEnv('ZITE_TEST_APP_URL');
  const statePath = storageStatePath();
  fs.mkdirSync(path.dirname(statePath), { recursive: true });

  console.log(`[zite-login] starting against ${redactUrl(appUrl)}`);
  console.log(`[zite-login] storageState -> ${statePath}`);

  const browser = await chromium.launch({
    headless: process.env.ZITE_TEST_HEADLESS !== '0',
  });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    await loginWithZiteEmailPassword(page, { email, password, appUrl });
    await context.storageState({ path: statePath });
    console.log(`[zite-login] ok finalUrl=${redactUrl(page.url())}`);
  } catch (err) {
    console.error(`[zite-login] failed: ${err?.message || err}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirect) {
  main();
}
