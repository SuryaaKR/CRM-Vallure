/**
 * READ-ONLY: any signed-in member can open handover on a Won opp they do not own.
 * Opens the handover dialog (getHandoverDocuments is read-only) but NEVER submits.
 * Also spot-checks pipeline totals + lead/opportunity cards. Never publishes.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const OUT = '/opt/cursor/artifacts/handover-any-member-verify';
const EDITOR = process.env.ZITE_TEST_EDITOR_URL
  || 'https://app.zite.com/workspace/ae4eaae599e2c4f2/9hmamrpcma/edit';

/** Won, not handed over, owners are real users — never the grokbot test account. */
const NON_OWNED_WON_OPP_IDS = [
  '94cf565b-091e-4cdb-a721-0dae24e5f5ea', // Robotic Die-Casting — jfMx…
  '231c81b9-5627-452d-b1ab-8b26eeb3d874', // Steam turbine — F3R99…
  'fada3ae1-3129-49d8-8d5b-100d5900469e', // Gantry Autoloaders — Automation
];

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

async function openNonOwnedWon(page) {
  for (const id of NON_OWNED_WON_OPP_IDS) {
    await gotoPath(page, `/pipeline?opportunityId=${id}`);
    await page.waitForTimeout(2000);
    const btn = page.locator('[data-testid="handover-open"]').locator('visible=true').first();
    if (await btn.count()) {
      return { id, found: true };
    }
    // Phone may need a list click if deep-link ignored
    const body = await page.locator('body').innerText();
    if (/Hand over|Handover|Retry handover/i.test(body)) {
      return { id, found: true, viaText: true };
    }
  }
  return { found: false };
}

async function verifyViewport(context, previewUrl, label, size) {
  const page = await context.newPage();
  await page.setViewportSize(size);
  const errors = collectErrors(page);
  await openApp(page, previewUrl);
  const report = { label, size, checks: {}, screenshots: {}, consoleErrors: [] };

  // Session identity — prove we are signed in
  report.checks.signedIn = /pipeline|dashboard|my day|leads/i.test(await page.locator('body').innerText());

  // Open a Won opp the test account does not own
  const opened = await openNonOwnedWon(page);
  report.nonOwnedOppId = opened.id || null;
  report.checks.nonOwnedOppOpened = Boolean(opened.found);

  const handoverBtn = page.locator('[data-testid="handover-open"]').locator('visible=true').first();
  let btnVisible = (await handoverBtn.count()) > 0;
  let btnEnabled = false;
  if (btnVisible) {
    btnEnabled = await handoverBtn.isEnabled();
  } else {
    // Fallback: text button
    const textBtn = page.getByRole('button', { name: /Hand over|Handover|Retry handover/i }).locator('visible=true').first();
    btnVisible = (await textBtn.count()) > 0;
    if (btnVisible) btnEnabled = await textBtn.isEnabled();
  }
  report.checks.handoverVisible = btnVisible;
  report.checks.handoverEnabled = btnEnabled;
  report.screenshots.handoverReady = await shot(page, `handover-ready-${label}`);

  // Open dialog only (getHandoverDocuments) — never submit Hand Over
  let dialogOpened = false;
  let docsOk = false;
  let ownerForbidden = false;
  if (btnVisible && btnEnabled) {
    await handoverBtn.click().catch(async () => {
      await page.getByRole('button', { name: /Hand over|Handover|Retry handover/i }).locator('visible=true').first().click();
    });
    await page.waitForTimeout(3500);
    const body = scrub(await page.locator('body').innerText());
    dialogOpened = /PO Number|Committed Delivery|Hand over to Projects|Documents|Step 1|Step 2/i.test(body);
    ownerForbidden = /Only the opportunity owner/i.test(body);
    docsOk = dialogOpened && !ownerForbidden;
    report.screenshots.handoverDialog = await shot(page, `handover-dialog-${label}`);
    // Close without submitting
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(600);
    const closeBtn = page.getByRole('button', { name: /^Close$|^Cancel$|Discard/i }).locator('visible=true').first();
    if (await closeBtn.count()) await closeBtn.click().catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }
  report.checks.dialogOpened = dialogOpened;
  report.checks.docsPathOk = docsOk;
  report.checks.noOwnerForbidden = !ownerForbidden;

  // Regression: pipeline totals
  await gotoPath(page, '/');
  const dashOpen = await page.locator('[data-testid="dashboard-pipeline-totals-open"]').locator('visible=true').first().count();
  report.checks.dashboardTotals = dashOpen > 0;
  report.screenshots.dashboard = await shot(page, `dashboard-${label}`);

  await gotoPath(page, '/pipeline');
  const pipeOpen = await page.locator('[data-testid="pipeline-page-totals-open"]').locator('visible=true').first().count();
  report.checks.pipelineTotals = pipeOpen > 0;

  // Lead + opportunity cards
  await gotoPath(page, '/leads');
  const lead = page.locator('[data-testid^="lead-card-"]').locator('visible=true').first();
  if (await lead.count()) await lead.click();
  await page.waitForTimeout(2000);
  report.checks.leadOpens = /edit lead|company name|lead-editor/i.test(await page.locator('body').innerText())
    || (await page.locator('[data-testid="lead-editor"], [data-testid="lead-editor-fields"]').count()) > 0;
  await page.keyboard.press('Escape').catch(() => {});

  await gotoPath(page, '/pipeline');
  const opp = page.locator('[data-testid^="opportunity-card-"]').locator('visible=true').first();
  if (await opp.count()) {
    const tag = await opp.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'a') await opp.click();
    else {
      await opp.locator('span').first().click({ force: true }).catch(() => {});
      await page.waitForTimeout(400);
      if ((await page.getByRole('tab', { name: /Overview|Documents/i }).count()) === 0) {
        await opp.focus();
        await page.keyboard.press('Enter');
      }
    }
  }
  await page.waitForTimeout(2200);
  report.checks.opportunityOpens = (await page.getByRole('tab', { name: /Overview|Quotes|Documents|Activities/i }).count()) > 0
    || /Edit opportunity|Internal cost|Documents|Hand over/i.test(await page.locator('body').innerText());
  report.screenshots.opportunity = await shot(page, `opportunity-${label}`);

  const realErrors = errors.filter((t) => !/`DialogContent` requires a `DialogTitle`/i.test(t));
  report.consoleErrors = realErrors.slice(0, 20);
  report.hydration418 = errors.some((t) => /#418|hydrat/i.test(t));
  report.pass = report.checks.signedIn
    && report.checks.nonOwnedOppOpened
    && report.checks.handoverVisible
    && report.checks.handoverEnabled
    && report.checks.dialogOpened
    && report.checks.docsPathOk
    && report.checks.noOwnerForbidden
    && report.checks.dashboardTotals
    && report.checks.pipelineTotals
    && report.checks.leadOpens
    && report.checks.opportunityOpens
    && report.consoleErrors.length === 0
    && !report.hydration418;

  await page.close();
  return report;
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

  const previewUrl = await freshPreviewUrl(context);
  const phone = await verifyViewport(context, previewUrl, 'phone_390', { width: 390, height: 844 });
  const previewUrl2 = await freshPreviewUrl(context);
  const desktop = await verifyViewport(context, previewUrl2, 'desktop_1440', { width: 1440, height: 900 });

  const summary = {
    overallPass: phone.pass && desktop.pass,
    draftCommit: 'f885481',
    latestSnapshotId: 6669995,
    publishedSnapshotId: 6659679,
    phone: phone.checks,
    desktop: desktop.checks,
    phoneOpp: phone.nonOwnedOppId,
    desktopOpp: desktop.nonOwnedOppId,
    phone418: phone.hydration418,
    desktop418: desktop.hydration418,
    phoneConsole: phone.consoleErrors.length,
    desktopConsole: desktop.consoleErrors.length,
    screenshots: {
      phone: phone.screenshots,
      desktop: desktop.screenshots,
    },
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
