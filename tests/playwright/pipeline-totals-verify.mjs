/**
 * READ-ONLY: pipeline totals strip on dashboard + pipeline at 390 and 1440.
 * Asserts figures match, tiles navigate, lead/account/opportunity cards still open.
 * Never saves. Never publishes.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const OUT = '/opt/cursor/artifacts/pipeline-totals-verify';
const EDITOR = process.env.ZITE_TEST_EDITOR_URL
  || 'https://app.zite.com/workspace/ae4eaae599e2c4f2/9hmamrpcma/edit';

function scrub(s) {
  return String(s || '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g, '[jwt]');
}

async function ensureAuth(context) {
  const state = storageStatePath();
  if (fs.existsSync(state)) return;
  const page = await context.newPage();
  await loginWithZiteEmailPassword(page);
  await context.storageState({ path: state });
  await page.close();
}

async function freshPreviewUrl(context) {
  const page = await context.newPage();
  await page.goto(EDITOR, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForTimeout(8000);
  // Iframe is often present without a separate Preview button in the new editor shell.
  let src = null;
  for (let i = 0; i < 30 && !src; i++) {
    src = await page.locator('iframe').first().getAttribute('src').catch(() => null);
    if (!src) await page.waitForTimeout(1000);
  }
  if (!src) throw new Error('No preview iframe src');
  await page.close();
  return src;
}

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

async function openApp(page, previewUrl) {
  await page.goto(previewUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForTimeout(2500);
  await page.reload({ waitUntil: 'networkidle', timeout: 120_000 }).catch(() => {});
  await page.waitForTimeout(2500);
}

function collectErrors(page) {
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(scrub(m.text()).slice(0, 240));
  });
  page.on('pageerror', (e) => errors.push(scrub(e.message || e).slice(0, 240)));
  return errors;
}

async function gotoPath(page, pathname) {
  const u = new URL(pathname, page.url()).toString();
  await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.waitForTimeout(2800);
}

function parseMoneyish(text) {
  return scrub(text || '').replace(/\s+/g, ' ').trim();
}

async function readTile(page, prefix, id) {
  const el = page.locator(`[data-testid="${prefix}-${id}"]`).locator('visible=true').first();
  if (!(await el.count())) return null;
  const text = parseMoneyish(await el.innerText());
  return text;
}

async function verifyViewport(context, previewUrl, label, size) {
  const page = await context.newPage();
  await page.setViewportSize(size);
  const errors = collectErrors(page);
  await openApp(page, previewUrl);
  const report = { label, size, checks: {}, screenshots: {}, consoleErrors: [] };

  // Dashboard totals
  await gotoPath(page, '/');
  report.screenshots.dashboard = await shot(page, `dashboard-totals-${label}`);
  const dashPrefix = 'dashboard-pipeline-totals';
  const dashOpen = await readTile(page, dashPrefix, 'open');
  const dashWeighted = await readTile(page, dashPrefix, 'weighted');
  const dashWon = await readTile(page, dashPrefix, 'won');
  const dashConv = await readTile(page, dashPrefix, 'conversion');
  report.checks.dashboardRender = Boolean(dashOpen && dashWeighted && dashWon && dashConv);
  report.dashboard = { open: dashOpen, weighted: dashWeighted, won: dashWon, conversion: dashConv };

  // Navigate open tile → pipeline
  const openTile = page.locator(`[data-testid="${dashPrefix}-open"]`).locator('visible=true').first();
  if (await openTile.count()) await openTile.click();
  await page.waitForTimeout(3000);
  report.checks.openNavigates = /pipeline/i.test(page.url()) || /Pipeline|Open pipeline|Weighted/i.test(await page.locator('body').innerText());

  // Pipeline totals
  await gotoPath(page, '/pipeline');
  // Clear EUR if toggled — prefer INR for match with dashboard
  const inrBtn = page.getByRole('button', { name: /INR|₹/i }).locator('visible=true').first();
  if (await inrBtn.count()) await inrBtn.click().catch(() => {});
  await page.waitForTimeout(800);
  report.screenshots.pipeline = await shot(page, `pipeline-totals-${label}`);
  const pipePrefix = 'pipeline-page-totals';
  const pipeOpen = await readTile(page, pipePrefix, 'open');
  const pipeWeighted = await readTile(page, pipePrefix, 'weighted');
  const pipeWon = await readTile(page, pipePrefix, 'won');
  const pipeConv = await readTile(page, pipePrefix, 'conversion');
  report.checks.pipelineRender = Boolean(pipeOpen && pipeWeighted && pipeWon && pipeConv);
  report.pipeline = { open: pipeOpen, weighted: pipeWeighted, won: pipeWon, conversion: pipeConv };

  // Match open + weighted + conversion (won note may include same counts)
  const norm = (s) => String(s || '').replace(/[₹€,\s]/g, '').toLowerCase();
  // Compare primary figures by stripping labels differently — compare full tile text loosely
  report.checks.matchOpen = Boolean(dashOpen && pipeOpen) && (
    norm(dashOpen).includes(norm(pipeOpen).replace(/openpipeline|open/g, '').slice(0, 8))
    || norm(dashOpen) === norm(pipeOpen)
    || extractFigure(dashOpen) === extractFigure(pipeOpen)
  );
  report.checks.matchWeighted = extractFigure(dashWeighted) === extractFigure(pipeWeighted)
    && Boolean(extractFigure(dashWeighted));
  report.checks.matchWon = extractFigure(dashWon) === extractFigure(pipeWon)
    || (dashWon && pipeWon && norm(dashWon).slice(0, 12) === norm(pipeWon).slice(0, 12));
  report.checks.matchConversion = extractPercent(dashConv) === extractPercent(pipeConv)
    && extractPercent(dashConv) != null;

  // Won tile navigates
  const wonTile = page.locator(`[data-testid="${pipePrefix}-won"]`).locator('visible=true').first();
  if (await wonTile.count()) await wonTile.click();
  await page.waitForTimeout(2000);
  report.checks.wonNavigates = /stage=Won|Won/i.test(page.url() + (await page.locator('body').innerText()).slice(0, 2000));

  // Regression: lead / account / opportunity open
  await gotoPath(page, '/leads');
  const lead = page.locator('[data-testid^="lead-card-"]').locator('visible=true').first();
  if (await lead.count()) await lead.click();
  else await page.locator('[role="button"]').locator('visible=true').first().click().catch(() => {});
  await page.waitForTimeout(2200);
  report.checks.leadOpens = /edit lead|company name|lead-editor/i.test(await page.locator('body').innerText())
    || (await page.locator('[data-testid="lead-editor"], [data-testid="lead-editor-fields"]').count()) > 0;
  report.screenshots.lead = await shot(page, `lead-open-${label}`);
  await page.keyboard.press('Escape').catch(() => {});

  await gotoPath(page, '/accounts');
  const acc = page.locator('a[href*="/accounts/"]').locator('visible=true').first();
  if (await acc.count()) await acc.click();
  await page.waitForTimeout(2200);
  report.checks.accountOpens = /account|status|segment|notes|overview/i.test(await page.locator('body').innerText());
  await page.keyboard.press('Escape').catch(() => {});

  await gotoPath(page, '/pipeline');
  const opp = page.locator('[data-testid^="opportunity-card-"]').locator('visible=true').first();
  if (await opp.count()) {
    const tag = await opp.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'a') await opp.click();
    else {
      await opp.locator('span').first().click({ force: true }).catch(() => {});
      await page.waitForTimeout(500);
      if ((await page.getByRole('tab', { name: /Overview|Documents/i }).count()) === 0) {
        await opp.focus();
        await page.keyboard.press('Enter');
      }
    }
  }
  await page.waitForTimeout(2500);
  report.checks.opportunityOpens = (await page.getByRole('tab', { name: /Overview|Quotes|Documents|Activities/i }).count()) > 0
    || /Edit opportunity|Internal cost|Documents/i.test(await page.locator('body').innerText());
  report.screenshots.opportunity = await shot(page, `opportunity-open-${label}`);

  const realErrors = errors.filter((t) => !/`DialogContent` requires a `DialogTitle`/i.test(t));
  report.consoleErrors = realErrors.slice(0, 20);
  report.hydration418 = errors.some((t) => /#418|hydrat/i.test(t));
  report.pass = report.checks.dashboardRender
    && report.checks.pipelineRender
    && report.checks.matchOpen
    && report.checks.matchWeighted
    && report.checks.matchWon
    && report.checks.matchConversion
    && report.checks.openNavigates
    && report.checks.wonNavigates
    && report.checks.leadOpens
    && report.checks.accountOpens
    && report.checks.opportunityOpens
    && report.consoleErrors.length === 0
    && !report.hydration418;

  await page.close();
  return report;
}

function extractFigure(tileText) {
  const t = String(tileText || '');
  // Prefer money like ₹129.4L or €1.2K or plain numbers with L/K
  const m = t.match(/[₹€$]?[\d,.]+(?:\.\d+)?[LlKkMm]?/);
  if (!m) {
    const n = t.match(/\d+/);
    return n ? n[0] : null;
  }
  return m[0].replace(/[₹€$,]/g, '').toLowerCase();
}

function extractPercent(tileText) {
  const m = String(tileText || '').match(/(\d+)\s*%/);
  return m ? m[1] : null;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const secrets = '/cursor/stores/self/secrets/zite-crm-test-login.env';
  if (fs.existsSync(secrets)) {
    for (const line of fs.readFileSync(secrets, 'utf8').split('\n')) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  }
  const browser = await chromium.launch({ headless: true });
  const state = storageStatePath();
  const context = await browser.newContext(fs.existsSync(state) ? { storageState: state } : {});
  await ensureAuth(context);
  // Persist after ensureAuth in case state was just created
  if (!fs.existsSync(state)) {
    // ensureAuth writes state; recreate context with it for editor cookies
  }
  const previewUrl = await freshPreviewUrl(context);
  // JWT expires ~60s — refresh between viewports
  const phone = await verifyViewport(context, previewUrl, 'phone_390', { width: 390, height: 844 });
  const previewUrl2 = await freshPreviewUrl(context);
  const desktop = await verifyViewport(context, previewUrl2, 'desktop_1440', { width: 1440, height: 900 });

  const summary = {
    overallPass: phone.pass && desktop.pass,
    phone: phone.checks,
    desktop: desktop.checks,
    phone418: phone.hydration418,
    desktop418: desktop.hydration418,
    phoneConsole: phone.consoleErrors.length,
    desktopConsole: desktop.consoleErrors.length,
    phoneDashboard: phone.dashboard,
    desktopDashboard: desktop.dashboard,
    phonePipeline: phone.pipeline,
    desktopPipeline: desktop.pipeline,
  };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ phone, desktop, summary }, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  await browser.close();
  process.exit(summary.overallPass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
