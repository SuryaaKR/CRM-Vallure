/**
 * Shared env + scrub helpers for CRM Playwright suites.
 * Never logs secret values.
 */
import fs from 'node:fs';

export const LIVE_APP = 'https://9hmamrpcma.zite.so';
export const EDITOR_URL =
  'https://app.zite.com/workspace/ae4eaae599e2c4f2/9hmamrpcma/edit';
export const WORKSPACE_ID = 'ae4eaae599e2c4f2';
export const APP_ID = '9hmamrpcma';
export const QA_PREFIX = 'QA-TEST';

const DEFAULT_SECRETS = '/cursor/stores/self/secrets/zite-crm-test-login.env';

export function loadSecrets(file = process.env.ZITE_TEST_SECRETS_FILE || DEFAULT_SECRETS) {
  if (!fs.existsSync(file)) return false;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
  if (!process.env.ZITE_TEST_APP_URL) process.env.ZITE_TEST_APP_URL = `${LIVE_APP}/`;
  return true;
}

export function scrub(s) {
  return String(s || '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g, '[jwt]')
    .replace(/usageToken=[^&\s]+/gi, 'usageToken=[redacted]');
}

export function safeUrl(u) {
  try {
    const url = new URL(u);
    for (const key of [...url.searchParams.keys()]) {
      if (/token|code|state|auth|preview|usage|password|secret/i.test(key)) {
        url.searchParams.set(key, '[redacted]');
      }
    }
    url.hash = '';
    return url.toString();
  } catch {
    return '(bad-url)';
  }
}

export function qaStamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}
