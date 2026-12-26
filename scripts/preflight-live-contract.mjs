#!/usr/bin/env node
/**
 * Read-only live/preview contract check for CRM ↔ Projects cutover.
 * Does not write DB rows, does not print secrets, does not require login env
 * (login env only used to confirm ZITE_TEST_* *names* are set — never logged).
 *
 *   npm run test:cutover-contract
 *
 * Optional overrides:
 *   CRM_URL=https://crm.valluregroup.com
 *   PROJECTS_URL=https://projects.valluregroup.com
 *   CRM_ZITE_URL=https://9hmamrpcma.zite.so
 *   PROJECTS_ZITE_URL=https://snapaewdvp.zite.so
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wiring = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'docs/contracts/KNOWN_WIRING.json'), 'utf8'),
);

const CRM_URL = process.env.CRM_URL || wiring.crm.customDomain;
const PROJECTS_URL = process.env.PROJECTS_URL || wiring.projects.customDomain;
const CRM_ZITE = process.env.CRM_ZITE_URL || wiring.crm.liveZiteHost;
const PROJECTS_ZITE = process.env.PROJECTS_ZITE_URL || wiring.projects.liveZiteHost;
const RETIRED = wiring.retiredProjectsHostsMustNotBeActiveWriter.map((h) => `https://${h}.zite.so`);

const failures = [];
const notes = [];

function ok(msg) {
  console.log(`PASS  ${msg}`);
}
function fail(msg) {
  failures.push(msg);
  console.error(`FAIL  ${msg}`);
}

async function probe(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: ctrl.signal,
      headers: { Accept: 'text/html,application/json' },
    });
    return {
      url,
      status: res.status,
      location: res.headers.get('location') || '',
      wwwAuth: res.headers.get('www-authenticate') || '',
    };
  } catch (err) {
    return { url, status: 0, error: String(err?.message || err).slice(0, 160) };
  } finally {
    clearTimeout(t);
  }
}

/**
 * Active CRM/Projects hosts must be reachable with a healthy auth gate.
 * 401 / 302-family = pass. 2xx/3xx (non-auth redirect already handled) = pass with note.
 * 403 / 404 / 5xx / unreachable = FAIL (a downed active host must never pass preflight).
 */
function expectAuthGated(result, label) {
  if (result.error) {
    fail(`${label} unreachable: ${result.error}`);
    return;
  }
  if ([401, 302, 303, 307, 308].includes(result.status)) {
    ok(`${label} reachable with auth gate (HTTP ${result.status})`);
    if (result.location && /edwauzm53d|8xahmasxxj/i.test(result.location)) {
      fail(`${label} redirected to retired host: ${result.location}`);
    }
    return;
  }
  if (result.status >= 200 && result.status < 400) {
    ok(`${label} reachable (HTTP ${result.status}) — confirm this is the intended public surface`);
    return;
  }
  if ([403, 404].includes(result.status) || result.status >= 500) {
    fail(
      `${label} unhealthy for an active host (HTTP ${result.status}) — expected auth gate 401/302, not blocked/error`,
    );
    return;
  }
  fail(`${label} unexpected HTTP ${result.status}`);
}

function expectRetiredUnhealthy(result, label) {
  if (result.error) {
    ok(`${label} not usable (${result.error})`);
    return;
  }
  // 403 / 404 / 410 are fine for retired; auth gate means the old app still serves login
  if ([403, 404, 410].includes(result.status)) {
    ok(`${label} retired/blocked (HTTP ${result.status})`);
    return;
  }
  if ([401, 302, 303, 307, 308].includes(result.status)) {
    notes.push(
      `${label} still returns auth gate HTTP ${result.status} — confirm DNS/users are not pointed here`,
    );
    console.warn(`WARN  ${label} still auth-gated (HTTP ${result.status})`);
    return;
  }
  if (result.status >= 500) {
    ok(`${label} not usable (HTTP ${result.status})`);
    return;
  }
  fail(`${label} unexpected HTTP ${result.status}`);
}

console.log('Cutover contract (read-only)');
console.log(`  CRM custom:     ${CRM_URL}`);
console.log(`  Projects custom:${PROJECTS_URL}`);
console.log(`  CRM zite:       ${CRM_ZITE}`);
console.log(`  Projects zite:  ${PROJECTS_ZITE}`);
console.log('');

const probes = await Promise.all([
  probe(CRM_URL),
  probe(PROJECTS_URL),
  probe(CRM_ZITE),
  probe(PROJECTS_ZITE),
  ...RETIRED.map((u) => probe(u)),
]);

const [crmCustom, projectsCustom, crmZite, projectsZite, ...retiredResults] = probes;

expectAuthGated(crmCustom, 'CRM custom domain');
expectAuthGated(projectsCustom, 'Projects custom domain');
expectAuthGated(crmZite, 'CRM zite host');
expectAuthGated(projectsZite, 'Projects zite host');

retiredResults.forEach((r, i) => {
  expectRetiredUnhealthy(r, `Retired host ${RETIRED[i]}`);
});

// Documented env var names vs optional local env file (presence of names only)
const envFile = wiring.testLoginEnvFile;
if (fs.existsSync(envFile)) {
  const raw = fs.readFileSync(envFile, 'utf8');
  const names = new Set(
    raw
      .split('\n')
      .map((l) => l.match(/^([A-Z0-9_]+)=/))
      .filter(Boolean)
      .map((m) => m[1]),
  );
  for (const name of wiring.testLoginEnvNames) {
    if (names.has(name) || process.env[name]) ok(`test login env has name ${name}`);
    else fail(`test login env file missing name ${name} (file path only logged)`);
  }
  // Never print values
  ok('test login env file present (values not printed)');
} else {
  notes.push(`No test login env at ${envFile} — live Playwright suites cannot run on this machine`);
  console.warn(`WARN  missing ${envFile} — skipping credential name check`);
}

// Document required production env var *names* for cutover (cannot read Zite secrets from here)
console.log('');
console.log('Documented CRM env var names (configure in Zite Secrets — values not checked here):');
for (const n of wiring.crm.envVars) console.log(`  - ${n}`);
console.log('Documented Projects env var names:');
for (const n of wiring.projects.envVars) console.log(`  - ${n}`);

if (notes.length) {
  console.log('');
  for (const n of notes) console.log(`NOTE  ${n}`);
}

console.log('');
if (failures.length) {
  console.error(`Cutover contract FAILED: ${failures.length} issue(s)`);
  process.exit(1);
}
console.log('Cutover contract PASSED');
process.exit(0);
