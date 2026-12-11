/**
 * READ-ONLY: screenshot Zite CRM draft preview across phone/desktop/iPad viewports.
 * Captures viewport-only shots + layout diagnostics. Never saves/submits/publishes.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const OUT = process.env.TABLET_BASELINE_OUT || '/opt/cursor/artifacts/tablet-baseline';
const EDITOR = process.env.ZITE_TEST_EDITOR_URL
  || 'https://app.zite.com/workspace/ae4eaae599e2c4f2/9hmamrpcma/edit';
/** When set (e.g. https://9hmamrpcma.zite.so/), skip editor iframe and hit this app URL directly. */
const DIRECT_APP_URL = process.env.ZITE_BASELINE_URL || '';
const OPP_ID = '94cf565b-091e-4cdb-a721-0dae24e5f5ea';
/** Prefer non-handed-over Won opps for handover dialog (read-only open). */
const HANDOVER_OPP_IDS = [
  OPP_ID,
  '231c81b9-5627-452d-b1ab-8b26eeb3d874',
  'fada3ae1-3129-49d8-8d5b-100d5900469e',
];

const VIEWPORTS = [
  { label: 'phone_390', width: 390, height: 844, hasTouch: false, isMobile: false },
  { label: 'desktop_1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { label: 'ipad13_portrait', width: 1024, height: 1366, hasTouch: true, isMobile: true },
  { label: 'ipad13_landscape', width: 1366, height: 1024, hasTouch: true, isMobile: true },
  { label: 'ipad11_portrait', width: 834, height: 1194, hasTouch: true, isMobile: true },
  { label: 'ipad11_landscape', width: 1194, height: 834, hasTouch: true, isMobile: true },
  { label: 'ipad_min_portrait', width: 768, height: 1024, hasTouch: true, isMobile: true },
];

function scrub(s) {
  return String(s || '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g, '[jwt]');
}

function writeReport(viewports) {
  const summary = {
    out: OUT,
    viewportCount: viewports.length,
    perViewport: Object.fromEntries(viewports.map((v) => [v.label, {
      issues: v.issues,
      skipped: v.skipped,
      hydration418: v.hydration418 ?? null,
      consoleErrorCount: (v.consoleErrors || []).length,
      boardLayout: v.diagnostics?.pipeline_board?.boardLayout ?? null,
      stageColumnCount: v.diagnostics?.pipeline_board?.stageColumnCount ?? null,
      horizontalOverflowPages: Object.entries(v.diagnostics || {})
        .filter(([, d]) => d?.horizontalOverflow)
        .map(([name]) => name),
      minAsideBtnHeight: v.diagnostics?.dashboard?.minAsideBtnHeight
        ?? v.diagnostics?.pipeline_board?.minAsideBtnHeight
        ?? null,
      keyScreenshots: {
        dashboard: v.screenshots?.dashboard || null,
        pipeline_board: v.screenshots?.pipeline_board || null,
        opportunity_detail: v.screenshots?.opportunity_detail || null,
        handover: v.screenshots?.handover || null,
        bell: v.screenshots?.bell || v.screenshots?.bell_missing || null,
      },
    }])),
  };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ viewports, summary }, null, 2));
  return summary;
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
  if (DIRECT_APP_URL) return DIRECT_APP_URL;
  const page = await context.newPage();
  await page.goto(EDITOR, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForTimeout(8000);
  let src = null;
  for (let i = 0; i < 30 && !src; i++) {
    const raw = await page.locator('iframe').first().getAttribute('src').catch(() => null);
    if (raw) {
      try {
        const abs = new URL(raw, page.url()).toString();
        if (/^https?:\/\//i.test(abs) && abs.length > 80) src = abs;
      } catch { /* keep polling */ }
    }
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
  const url = page.url();
  if (!/^https?:\/\//i.test(url) || /chrome-error|about:blank/i.test(url)) {
    throw new Error(`Preview failed to load (url=${scrub(url).slice(0, 120)})`);
  }
  return new URL(url).origin;
}

function collectErrors(page) {
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(scrub(m.text()).slice(0, 240));
  });
  page.on('pageerror', (e) => errors.push(scrub(e.message || e).slice(0, 240)));
  return errors;
}

async function gotoPath(page, origin, pathname) {
  const u = new URL(pathname, origin).toString();
  await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.waitForTimeout(2800);
}

async function clickToggle(page, name) {
  const btn = page.getByRole('button', { name: new RegExp(`^${name}$`, 'i') }).locator('visible=true').first();
  if (await btn.count()) {
    await btn.click().catch(() => {});
    await page.waitForTimeout(1200);
    return true;
  }
  const tab = page.getByRole('tab', { name: new RegExp(`^${name}$`, 'i') }).locator('visible=true').first();
  if (await tab.count()) {
    await tab.click().catch(() => {});
    await page.waitForTimeout(1200);
    return true;
  }
  const textBtn = page.locator('button, [role="tab"], [role="radio"]').filter({
    hasText: new RegExp(`^\\s*${name}\\s*$`, 'i'),
  }).locator('visible=true').first();
  if (await textBtn.count()) {
    await textBtn.click().catch(() => {});
    await page.waitForTimeout(1200);
    return true;
  }
  return false;
}

async function collectDiagnostics(page) {
  return page.evaluate(() => {
    const cols = Array.from(document.querySelectorAll('[data-stage-column]'));
    let boardLayout = 'unknown';
    if (cols.length >= 2) {
      const a = cols[0].getBoundingClientRect();
      const b = cols[1].getBoundingClientRect();
      boardLayout = b.top > a.bottom + 10 ? 'stacked' : 'flex-row';
    } else if (cols.length === 1) {
      boardLayout = 'single-column';
    } else {
      boardLayout = 'no-stage-columns';
    }

    // Prefer labeled nav anchors/buttons in aside/nav (ignore tiny icon chrome).
    const navEls = Array.from(document.querySelectorAll(
      'aside a, aside button, nav a, nav button, [data-testid*="nav"] a, [data-testid*="nav"] button',
    ));
    const heights = navEls
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.textContent || '').trim();
        const aria = el.getAttribute('aria-label') || '';
        // Skip decorative / empty micro controls under 12px
        if (r.height < 12 || r.width < 12) return null;
        // Prefer items that look like nav targets
        if (!text && !aria && !el.querySelector('svg')) return null;
        return r.height;
      })
      .filter((h) => typeof h === 'number');
    const minAsideBtnHeight = heights.length ? Math.min(...heights) : null;

    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      stageColumnCount: cols.length,
      boardLayout,
      minAsideBtnHeight,
      asideBtnCount: navEls.length,
    };
  });
}

async function tryQuotes(page, origin) {
  await gotoPath(page, origin, '/quotations');
  const body1 = await page.locator('body').innerText().catch(() => '');
  const looks1 = /quote|quotation|proposal/i.test(body1) && !/404|not found|doesn't exist/i.test(body1.slice(0, 500));
  if (looks1) return { path: '/quotations', ok: true };
  await gotoPath(page, origin, '/quotes');
  const body2 = await page.locator('body').innerText().catch(() => '');
  const looks2 = /quote|quotation|proposal/i.test(body2) && !/404|not found|doesn't exist/i.test(body2.slice(0, 500));
  return { path: '/quotes', ok: looks2, tried: ['/quotations', '/quotes'] };
}

async function tryDocuments(page, origin) {
  await gotoPath(page, origin, '/documents');
  const body = await page.locator('body').innerText().catch(() => '');
  const ok = /document|file|upload|folder/i.test(body) && !/404|not found|doesn't exist/i.test(body.slice(0, 500));
  // Also treat SPA shell that clearly shows Documents heading as ok
  const headingOk = (await page.getByRole('heading', { name: /documents/i }).count()) > 0;
  return { ok: ok || headingOk, bodySnippet: scrub(body).slice(0, 120) };
}

async function openOpportunity(page, origin, oppId) {
  await gotoPath(page, origin, `/pipeline?opportunityId=${oppId}`);
  await page.waitForTimeout(2000);
  // Wait for detail chrome
  for (let i = 0; i < 8; i++) {
    const hasDetail = (await page.getByRole('tab', { name: /Overview|Documents|Quotes|Quotations|Activities/i }).count()) > 0
      || /Edit opportunity|Move stage|Hand over|Handed over|Internal cost/i.test(await page.locator('body').innerText());
    if (hasDetail) return true;
    await page.waitForTimeout(800);
  }
  return false;
}

async function openHandoverIfVisible(page, origin) {
  for (const id of HANDOVER_OPP_IDS) {
    await openOpportunity(page, origin, id);
    const btn = page.locator('[data-testid="handover-open"]').locator('visible=true').first();
    if (await btn.count()) {
      await btn.click();
      await page.waitForTimeout(2500);
      const body = scrub(await page.locator('body').innerText());
      const opened = /PO Number|Committed Delivery|Hand over to Projects|Documents|Step 1|Step 2|Handover/i.test(body);
      return { visible: true, opened, oppId: id };
    }
    // Text fallback when testid missing
    const textBtn = page.getByRole('button', { name: /Hand over|Handover|Retry handover/i }).locator('visible=true').first();
    if (await textBtn.count() && await textBtn.isEnabled()) {
      await textBtn.click();
      await page.waitForTimeout(2500);
      const body = scrub(await page.locator('body').innerText());
      const opened = /PO Number|Committed Delivery|Hand over to Projects|Step 1|Step 2|Handover/i.test(body);
      return { visible: true, opened, oppId: id, viaText: true };
    }
  }
  return { visible: false, opened: false };
}

async function openBell(page) {
  const explicit = page.locator(
    '[data-testid="notifications"], [data-testid="notification-bell"], [aria-label*="notification" i], [aria-label*="bell" i]',
  ).locator('visible=true').first();
  if (await explicit.count()) {
    await explicit.click().catch(() => {});
    await page.waitForTimeout(1200);
    return { clicked: true, via: 'testid-or-aria' };
  }

  const named = page.getByRole('button', { name: /notification|bell|alerts/i }).locator('visible=true').first();
  if (await named.count()) {
    await named.click().catch(() => {});
    await page.waitForTimeout(1200);
    return { clicked: true, via: 'role' };
  }

  const clicked = await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button, [role="button"], a'));
    for (const b of buttons) {
      const label = `${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''} ${b.textContent || ''}`;
      if (/notif|bell|alert/i.test(label)) {
        b.click();
        return true;
      }
      const svg = b.querySelector('svg');
      if (svg && /bell/i.test(svg.outerHTML)) {
        b.click();
        return true;
      }
    }
    return false;
  });
  await page.waitForTimeout(1200);
  return { clicked };
}

async function verifyViewport(browser, previewUrl, vp) {
  const contextOpts = {
    viewport: { width: vp.width, height: vp.height },
    hasTouch: Boolean(vp.hasTouch),
    isMobile: Boolean(vp.isMobile),
  };
  const state = storageStatePath();
  if (fs.existsSync(state)) contextOpts.storageState = state;

  const context = await browser.newContext(contextOpts);
  const page = await context.newPage();
  const errors = collectErrors(page);
  const label = vp.label;
  const report = {
    label,
    size: { width: vp.width, height: vp.height },
    hasTouch: Boolean(vp.hasTouch),
    isMobile: Boolean(vp.isMobile),
    screenshots: {},
    skipped: [],
    diagnostics: {},
    issues: [],
    consoleErrors: [],
  };

  let origin = null;
  try {
    origin = await openApp(page, previewUrl);

    // --- dashboard ---
    await gotoPath(page, origin, '/');
    report.screenshots.dashboard = await shot(page, `${label}__dashboard`);
    report.diagnostics.dashboard = await collectDiagnostics(page);

    // --- pipeline board ---
    await gotoPath(page, origin, '/pipeline');
    report.pipelineBoardToggle = await clickToggle(page, 'Board');
    report.screenshots.pipeline_board = await shot(page, `${label}__pipeline_board`);
    report.diagnostics.pipeline_board = await collectDiagnostics(page);

    // --- pipeline list ---
    const listClicked = await clickToggle(page, 'List');
    if (listClicked) {
      report.screenshots.pipeline_list = await shot(page, `${label}__pipeline_list`);
      report.diagnostics.pipeline_list = await collectDiagnostics(page);
      await clickToggle(page, 'Board');
    } else {
      report.skipped.push('pipeline_list');
    }

    // --- opportunity detail (canonical id) ---
    const oppOpened = await openOpportunity(page, origin, OPP_ID);
    report.opportunityOpened = oppOpened;
    report.screenshots.opportunity_detail = await shot(page, `${label}__opportunity_detail`);
    report.diagnostics.opportunity_detail = await collectDiagnostics(page);
    // Close detail if sheet
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(400);

    // --- handover (open only, never submit) ---
    const handover = await openHandoverIfVisible(page, origin);
    report.handover = handover;
    if (handover.visible) {
      report.screenshots.handover = await shot(page, `${label}__handover`);
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(500);
      const closeBtn = page.getByRole('button', { name: /^Close$|^Cancel$|Discard/i }).locator('visible=true').first();
      if (await closeBtn.count()) await closeBtn.click().catch(() => {});
      await page.keyboard.press('Escape').catch(() => {});
    } else {
      report.skipped.push('handover');
    }

    // --- leads ---
    await gotoPath(page, origin, '/leads');
    report.screenshots.leads = await shot(page, `${label}__leads`);
    report.diagnostics.leads = await collectDiagnostics(page);

    // --- accounts ---
    await gotoPath(page, origin, '/accounts');
    report.screenshots.accounts = await shot(page, `${label}__accounts`);
    report.diagnostics.accounts = await collectDiagnostics(page);

    // --- contacts ---
    await gotoPath(page, origin, '/contacts');
    report.screenshots.contacts = await shot(page, `${label}__contacts`);
    report.diagnostics.contacts = await collectDiagnostics(page);

    // --- quotes ---
    const quotes = await tryQuotes(page, origin);
    report.quotes = quotes;
    if (quotes.ok) {
      report.screenshots.quotes = await shot(page, `${label}__quotes`);
      report.diagnostics.quotes = await collectDiagnostics(page);
    } else {
      report.skipped.push('quotes');
      report.screenshots.quotes_attempt = await shot(page, `${label}__quotes_attempt`);
    }

    // --- activities ---
    await gotoPath(page, origin, '/activities');
    report.screenshots.activities = await shot(page, `${label}__activities`);
    report.diagnostics.activities = await collectDiagnostics(page);

    // --- documents ---
    const docs = await tryDocuments(page, origin);
    report.documents = docs;
    if (docs.ok) {
      report.screenshots.documents = await shot(page, `${label}__documents`);
      report.diagnostics.documents = await collectDiagnostics(page);
    } else {
      report.skipped.push('documents');
    }

    // --- bell / notifications ---
    await gotoPath(page, origin, '/');
    const bell = await openBell(page);
    report.bell = bell;
    if (bell.clicked) {
      report.screenshots.bell = await shot(page, `${label}__bell`);
      await page.keyboard.press('Escape').catch(() => {});
    } else {
      report.skipped.push('bell');
      report.screenshots.bell_missing = await shot(page, `${label}__bell_missing`);
    }

    const realErrors = errors.filter((t) => !/`DialogContent` requires a `DialogTitle`/i.test(t));
    report.consoleErrors = realErrors.slice(0, 30);
    report.hydration418 = errors.some((t) => /#418|hydrat/i.test(t));

    const issueFrom = (name, d) => {
      if (!d) return;
      if (d.horizontalOverflow) {
        report.issues.push(`${name}: horizontal overflow (scrollWidth=${d.scrollWidth} clientWidth=${d.clientWidth})`);
      }
      if (d.innerWidth && Math.abs(d.innerWidth - vp.width) > 2) {
        report.issues.push(`${name}: innerWidth ${d.innerWidth} != viewport ${vp.width}`);
      }
      if (typeof d.minAsideBtnHeight === 'number' && d.minAsideBtnHeight > 0 && d.minAsideBtnHeight < 40 && vp.hasTouch) {
        // Touch targets matter most on tablet/phone-with-touch; flag <40 on touch viewports
        report.issues.push(`${name}: aside nav button min height ${Math.round(d.minAsideBtnHeight)}px < 40`);
      }
    };
    for (const [name, d] of Object.entries(report.diagnostics)) issueFrom(name, d);

    const boardDiag = report.diagnostics.pipeline_board;
    if (boardDiag) {
      if (boardDiag.stageColumnCount === 0 && vp.width >= 768) {
        report.issues.push('pipeline_board: no [data-stage-column] found');
      }
      if (boardDiag.boardLayout === 'stacked' && vp.width >= 768) {
        report.issues.push(`pipeline_board: columns stacked at width ${vp.width} (expected flex-row on tablet+)`);
      }
    }
    if (!oppOpened) report.issues.push('opportunity_detail: deep link did not show detail chrome');
    if (report.hydration418) report.issues.push('React #418 / hydration error in console');
    if (report.consoleErrors.length) {
      report.issues.push(`${report.consoleErrors.length} console error(s)`);
    }
  } catch (err) {
    report.fatal = scrub(err?.message || String(err)).slice(0, 400);
    report.issues.push(`fatal: ${report.fatal}`);
    try {
      report.screenshots.fatal = await shot(page, `${label}__fatal`);
    } catch { /* ignore */ }
  } finally {
    await context.close().catch(() => {});
  }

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
  const bootCtx = await browser.newContext(
    fs.existsSync(storageStatePath()) ? { storageState: storageStatePath() } : {},
  );
  await ensureAuth(bootCtx);
  await bootCtx.close();

  const viewports = [];
  // Refresh JWT per viewport — preview tokens expire ~60s and each viewport takes minutes.
  for (const vp of VIEWPORTS) {
    let report;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const editorCtx = await browser.newContext(
        fs.existsSync(storageStatePath()) ? { storageState: storageStatePath() } : {},
      );
      let previewUrl;
      try {
        previewUrl = await freshPreviewUrl(editorCtx);
      } finally {
        await editorCtx.close();
      }
      console.log(`[tablet-baseline] capturing ${vp.label} ${vp.width}x${vp.height} (attempt ${attempt}, tokenLen=${previewUrl.length})`);
      report = await verifyViewport(browser, previewUrl, vp);
      if (!report.fatal) break;
      console.log(`[tablet-baseline] ${vp.label} failed: ${report.fatal}`);
    }
    viewports.push(report);
    writeReport(viewports);
    console.log(JSON.stringify({
      label: report.label,
      issues: report.issues,
      skipped: report.skipped,
      hydration418: report.hydration418,
      consoleErrors: (report.consoleErrors || []).length,
      boardLayout: report.diagnostics?.pipeline_board?.boardLayout,
      stageColumns: report.diagnostics?.pipeline_board?.stageColumnCount,
      opportunityOpened: report.opportunityOpened,
      handover: report.handover,
    }));
  }

  const summary = writeReport(viewports);
  console.log('\n=== SUMMARY ===');
  console.log(JSON.stringify(summary, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
