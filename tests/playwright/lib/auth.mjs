import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from '../zite-login.mjs';
import { loadSecrets } from './env.mjs';

loadSecrets();

/** Ensure storageState exists; refresh login every run for stability. */
export async function ensureLogin(browser) {
  const statePath = storageStatePath();
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  const boot = await browser.newContext(
    fs.existsSync(statePath) ? { storageState: statePath } : {},
  );
  const page = await boot.newPage();
  await loginWithZiteEmailPassword(page);
  await boot.storageState({ path: statePath });
  await page.close();
  await boot.close();
  return statePath;
}
