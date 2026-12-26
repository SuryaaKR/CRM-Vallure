#!/usr/bin/env node
/**
 * Offline repo hygiene + doc-drift preflight.
 * No network, no secrets printed. Exit 1 on failure.
 *
 *   npm run test:preflight
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wiring = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'docs/contracts/KNOWN_WIRING.json'), 'utf8'),
);

const failures = [];
const warnings = [];

function ok(msg) {
  console.log(`PASS  ${msg}`);
}
function fail(msg) {
  failures.push(msg);
  console.error(`FAIL  ${msg}`);
}
function warn(msg) {
  warnings.push(msg);
  console.warn(`WARN  ${msg}`);
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

const REQUIRED_FILES = [
  'AGENTS.md',
  'README.md',
  'package.json',
  'docs/START_HERE.md',
  'docs/VALLURE_APPS_INDEX.md',
  'docs/RELEASE_CHECKLIST.md',
  'docs/TESTING.md',
  'docs/NEW_APP_CUTOVER.md',
  'docs/ONBOARDING_DEV.md',
  'docs/contracts/KNOWN_WIRING.json',
  'docs/ARCHITECTURE.md',
  'docs/FEATURE_MAP.md',
  'docs/DEVELOPMENT_PROCESS.md',
  'docs/ROLLBACK.md',
];

for (const rel of REQUIRED_FILES) {
  if (exists(rel)) ok(`required file ${rel}`);
  else fail(`missing required file ${rel}`);
}

const agents = exists('AGENTS.md') ? read('AGENTS.md') : '';
const startHere = exists('docs/START_HERE.md') ? read('docs/START_HERE.md') : '';
const release = exists('docs/RELEASE_CHECKLIST.md') ? read('docs/RELEASE_CHECKLIST.md') : '';
const testing = exists('docs/TESTING.md') ? read('docs/TESTING.md') : '';
const index = exists('docs/VALLURE_APPS_INDEX.md') ? read('docs/VALLURE_APPS_INDEX.md') : '';
const cutover = exists('docs/NEW_APP_CUTOVER.md') ? read('docs/NEW_APP_CUTOVER.md') : '';
const onboarding = exists('docs/ONBOARDING_DEV.md') ? read('docs/ONBOARDING_DEV.md') : '';
const gotchas = exists('docs/GOTCHAS.md') ? read('docs/GOTCHAS.md') : '';
const glossary = exists('docs/GLOSSARY.md') ? read('docs/GLOSSARY.md') : '';
const architecture = exists('docs/ARCHITECTURE.md') ? read('docs/ARCHITECTURE.md') : '';

function mustLink(docName, haystack, needle, label) {
  if (!haystack) return;
  if (haystack.includes(needle)) ok(`${docName} links ${label}`);
  else fail(`${docName} must mention/link ${label} (${needle})`);
}

mustLink('AGENTS.md', agents, 'NEW_APP_CUTOVER.md', 'cutover playbook');
mustLink('AGENTS.md', agents, 'ONBOARDING_DEV.md', 'onboarding doc');
mustLink('AGENTS.md', agents, 'Keep Docs Current', 'Keep Docs Current rule');
mustLink('docs/START_HERE.md', startHere, 'ONBOARDING_DEV.md', 'onboarding');
mustLink('docs/START_HERE.md', startHere, 'NEW_APP_CUTOVER.md', 'cutover');
mustLink('docs/RELEASE_CHECKLIST.md', release, 'test:preflight', 'preflight command');
mustLink('docs/RELEASE_CHECKLIST.md', release, 'NEW_APP_CUTOVER.md', 'cutover');
mustLink('docs/TESTING.md', testing, 'test:preflight', 'preflight command');
mustLink('docs/TESTING.md', testing, 'test:functional', 'functional suite');
mustLink('docs/VALLURE_APPS_INDEX.md', index, 'projects.valluregroup.com', 'Projects custom domain');
mustLink('docs/NEW_APP_CUTOVER.md', cutover, 'ZITE_PROJECTS_API_KEY', 'CRM Projects API key name');
mustLink('docs/NEW_APP_CUTOVER.md', cutover, 'ZITE_CRM_TABLES_API_KEY', 'Projects CRM API key name');
mustLink('docs/NEW_APP_CUTOVER.md', cutover, 'bc967b640a4234d781164b198f89b8918a8a2a26', 'orphan folder removal commit');
mustLink('docs/ONBOARDING_DEV.md', onboarding, 'QA-TEST', 'QA-TEST rule');

// Live CRM app id must appear in AGENTS
if (agents.includes(wiring.crm.appId)) ok(`AGENTS.md names live CRM app ${wiring.crm.appId}`);
else fail(`AGENTS.md must name live CRM app id ${wiring.crm.appId}`);

// Stale "still writes edwauzm53d" as current behaviour — banned in active gotchas/glossary/architecture/index
const staleWriterPatterns = [
  /Handover still builds Project URL as `https:\/\/edwauzm53d\.zite\.so/i,
  /CRM handover still writes Project URL to this app \(`https:\/\/edwauzm53d/i,
  /Project URL currently points at Projects v0\.2 \(edwauzm53d\)/i,
  /Today it targets Projects v0\.2 \(`edwauzm53d`\)/i,
  /Projects app URL \(records\) \| `https:\/\/edwauzm53d\.zite\.so`/i,
];

for (const [name, text] of [
  ['GOTCHAS.md', gotchas],
  ['GLOSSARY.md', glossary],
  ['ARCHITECTURE.md', architecture],
  ['VALLURE_APPS_INDEX.md', index],
]) {
  for (const re of staleWriterPatterns) {
    if (re.test(text)) {
      fail(`${name} still describes edwauzm53d as the active Project URL writer — update to projects.valluregroup.com`);
    }
  }
}

// Retired hosts must not appear as "active" live URLs in index table cells claiming current write target
for (const host of wiring.retiredProjectsHostsMustNotBeActiveWriter) {
  const activeUrl = `https://${host}.zite.so/project/`;
  // Mentions as retired/legacy are OK; claiming "still writes" is caught above.
  if (cutover.includes(host)) ok(`NEW_APP_CUTOVER.md documents legacy host ${host}`);
}

// package.json scripts
const pkg = JSON.parse(read('package.json'));
for (const script of ['test:preflight', 'test:contracts', 'test:cutover-contract', 'test:functional', 'smoke:published']) {
  if (pkg.scripts?.[script]) ok(`package.json has script ${script}`);
  else fail(`package.json missing script ${script}`);
}

// Secret-shaped values: scan text files. Include .env only when git-tracked
// (local untracked .env must not false-fail a laptop checkout).
const SCAN_GLOBS_DIRS = ['docs', 'scripts', 'tests', '.'];
const SCAN_FILES = [];
function walk(dir, depth = 0) {
  if (depth > 4) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'package-lock.json') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, depth + 1);
    else if (/\.(md|mjs|js|json|ts|tsx|yml|yaml|txt)$/i.test(ent.name)) {
      SCAN_FILES.push(full);
    }
  }
}
for (const d of SCAN_GLOBS_DIRS) walk(path.join(ROOT, d === '.' ? '' : d));

try {
  const trackedEnv = execSync('git ls-files -z -- "*.env" ".env" ".env.*" "**/.env*"', {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\0')
    .filter(Boolean);
  for (const rel of trackedEnv) {
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full) && !SCAN_FILES.includes(full)) SCAN_FILES.push(full);
  }
} catch {
  warn('could not list git-tracked .env files — skipping .env scan');
}

const secretRes = [
  { name: 'PEM private key', re: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'GitHub PAT', re: /\bghp_[A-Za-z0-9]{20,}\b/ },
  { name: 'Slack token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'AWS access key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  // JWT-shaped (three base64url segments). Allow scrubbed placeholders like [jwt].
  { name: 'JWT', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
];

const secretHitsBefore = failures.length;
for (const file of SCAN_FILES) {
  const rel = path.relative(ROOT, file);
  if (rel === 'docs/contracts/KNOWN_WIRING.json') continue;
  const text = fs.readFileSync(file, 'utf8');
  for (const { name, re } of secretRes) {
    if (re.test(text)) fail(`possible committed secret (${name}) in ${rel}`);
  }
  // Password-looking assignments in docs/tests (values, not names)
  if (/(?:password|api[_-]?key|secret)\s*[:=]\s*['"][^'"]{12,}['"]/i.test(text)) {
    // Allow documented placeholders
    if (!/test-key-not-real|qa-fake-token|mock-only|changeme|your-|placeholder|redacted|example/i.test(text)) {
      fail(`possible hardcoded credential assignment in ${rel}`);
    }
  }
}
if (failures.length === secretHitsBefore) {
  ok('no obvious secret values in scanned text files');
} else {
  // Do not print PASS after hits — fail() already recorded each match; exit non-zero at end.
  console.error(`FAIL  secret scan found ${failures.length - secretHitsBefore} issue(s)`);
}

// Orphan removal documented
if (cutover.includes(wiring.orphanCrmFoldersRemoved.commit)) {
  ok('orphan CRM folder removal commit documented');
} else {
  fail('NEW_APP_CUTOVER.md must document orphan folder removal commit');
}

console.log('');
if (warnings.length) console.log(`${warnings.length} warning(s)`);
if (failures.length) {
  console.error(`Preflight FAILED: ${failures.length} issue(s)`);
  process.exit(1);
}
console.log('Preflight PASSED');
process.exit(0);
