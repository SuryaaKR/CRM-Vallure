/**
 * Probe whether a Member (Use) session can open unpublished draft builds.
 * READ-ONLY. Never logs credential values.
 *
 * Requires prior npm run zite:login (or valid ZITE_TEST_* for inline login).
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const APP_ID = '9hmamrpcma';
const LIVE = process.env.ZITE_TEST_APP_URL || `https://${APP_ID}.zite.so/`;
const DRAFT_SNAPSHOT = process.env.ZITE_DRAFT_SNAPSHOT || '6654153';
const DRAFT_COMMIT = process.env.ZITE_DRAFT_COMMIT || '70cb7af';

function hostOf(u) {
  try { return new URL(u).host; } catch { return '?'; }
}

function safeUrl(u) {
  try {
    const url = new URL(u);
    // Strip tokens / codes that can embed email claims
    for (const key of [...url.searchParams.keys()]) {
      if (/code|token|state|session|auth/i.test(key)) url.searchParams.set(key, '[redacted]');
    }
    url.hash = '';
    return url.toString();
  } catch {
    return '(invalid-url)';
  }
}

async function classify(page, label, url) {
  const result = { label, url, ok: false, finalUrl: '', title: '', signals: [] };
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    result.status = resp?.status() ?? null;
    await page.waitForTimeout(2500);
    result.finalUrl = safeUrl(page.url());
    result.title = await page.title();
    const body = await page.locator('body').innerText().catch(() => '');
    const lower = body.toLowerCase();
    const hasRecent = await page.locator('[data-testid="recent-activity"]').count().catch(() => 0);
    const hasOverdue = await page.locator('[data-testid="overdue-collapsed"]').count().catch(() => 0);
    const hasChart = await page.locator('[data-testid="pipeline-stage-chart"]').count().catch(() => 0);
    const checks = [
      ['login_wall', /sign in to|welcome back|sign in with/i.test(body)],
      ['forbidden', /don't have access|do not have access|not authorized|forbidden|403/i.test(body)],
      ['editor', /app\.zite\.com\/workspace/.test(page.url()) || /editor/i.test(result.title)],
      ['crm_shell', /pipeline|dashboard|my day|approvals/i.test(body)],
      ['redesign_markers', hasRecent > 0 && hasOverdue > 0],
      ['pipeline_chart_marker', hasChart > 0],
    ];
    for (const [name, hit] of checks) if (hit) result.signals.push(name);
    result.ok = result.signals.includes('crm_shell') && !result.signals.includes('login_wall');
  } catch (e) {
    result.error = String(e?.message || e).replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]');
  }
  // Never dump body text (may contain PII from live CRM)
  console.log(JSON.stringify(result));
  return result;
}

async function main() {
  const state = storageStatePath();
  const browser = await chromium.launch({ headless: process.env.ZITE_TEST_HEADLESS !== '0' });
  let context;
  if (fs.existsSync(state)) {
    context = await browser.newContext({ storageState: state });
  } else {
    context = await browser.newContext();
    const page = await context.newPage();
    await loginWithZiteEmailPassword(page);
    await context.storageState({ path: state });
  }
  const page = await context.newPage();

  const candidates = [
    ['live', LIVE],
    ['live_snapshot_query', `${LIVE}?snapshot=${DRAFT_SNAPSHOT}`],
    ['live_version_query', `${LIVE}?version=${DRAFT_SNAPSHOT}`],
    ['live_build_query', `${LIVE}?build=${DRAFT_SNAPSHOT}`],
    ['live_commit_query', `${LIVE}?commit=${DRAFT_COMMIT}`],
    ['preview_subdomain', `https://preview-${APP_ID}.zite.so/`],
    ['draft_subdomain', `https://draft-${APP_ID}.zite.so/`],
    ['snapshot_subdomain', `https://${APP_ID}-preview.zite.so/`],
    ['editor_workspace', `https://app.zite.com/workspace/ae4eaae599e2c4f2/${APP_ID}/edit`],
    ['editor_preview_path', `https://app.zite.com/workspace/ae4eaae599e2c4f2/${APP_ID}/preview`],
    ['editor_snapshot_path', `https://app.zite.com/workspace/ae4eaae599e2c4f2/${APP_ID}/edit?snapshot=${DRAFT_SNAPSHOT}`],
  ];

  console.log(`[probe] host=${hostOf(LIVE)} draftSnapshot=${DRAFT_SNAPSHOT}`);
  const results = [];
  for (const [label, url] of candidates) {
    results.push(await classify(page, label, url));
  }

  const draftReachable = results.some((r) =>
    r.ok && r.label !== 'live' && r.signals.includes('redesign_markers'));
  const liveOk = results.find((r) => r.label === 'live')?.ok;
  const editorBlocked = results
    .filter((r) => r.label.startsWith('editor'))
    .every((r) => r.signals.includes('forbidden') || r.signals.includes('login_wall') || !r.ok);

  console.log(JSON.stringify({
    summary: {
      liveOk: !!liveOk,
      draftReachable,
      editorBlocked,
      note: draftReachable
        ? 'Member session appears to reach draft markers'
        : 'No member-reachable draft URL found among probes',
    },
  }));

  await browser.close();
  process.exit(draftReachable ? 0 : 2);
}

main().catch((e) => {
  console.error(`[probe] ${e?.message || e}`);
  process.exit(1);
});
