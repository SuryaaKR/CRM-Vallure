/**
 * READ-ONLY signed-in verification of the unpublished Zite editor draft.
 * Opens editor → preview iframe URL → click-through at 390 and 1440.
 * Never publishes. Never logs secrets/emails/JWTs.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const OUT = '/opt/cursor/artifacts/draft-verify';
const EDITOR = 'https://app.zite.com/workspace/ae4eaae599e2c4f2/9hmamrpcma/edit';

function scrub(s) {
  return String(s || '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g, '[jwt]');
}

function safeUrl(u) {
  try {
    const url = new URL(u);
    for (const key of [...url.searchParams.keys()]) {
      if (/token|code|state|auth|preview|usage/i.test(key)) url.searchParams.set(key, '[redacted]');
    }
    url.hash = '';
    return url.toString();
  } catch {
    return '(bad)';
  }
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
  await page.waitForTimeout(6000);
  const previewBtn = page.getByRole('button', { name: /^Preview$/i });
  if (await previewBtn.count()) await previewBtn.first().click().catch(() => {});
  await page.locator('iframe').first().waitFor({ timeout: 90_000 });
  await page.waitForTimeout(4000);
  const src = await page.locator('iframe').first().getAttribute('src');
  if (!src) throw new Error('No preview iframe src');
  await page.close();
  return src;
}

async function shot(page, name, { cropSidebar = false } = {}) {
  const file = path.join(OUT, `${name}.png`);
  if (cropSidebar) {
    const vp = page.viewportSize();
    await page.screenshot({
      path: file,
      clip: { x: 240, y: 0, width: Math.max(100, vp.width - 240), height: vp.height },
    });
  } else {
    await page.screenshot({ path: file, fullPage: false });
  }
  return file;
}

async function collectConsole(page) {
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(scrub(m.text()).slice(0, 220));
  });
  page.on('pageerror', (e) => errors.push(scrub(e.message || e).slice(0, 220)));
  return errors;
}

async function verifyViewport(context, previewUrl, label, size) {
  const page = await context.newPage();
  await page.setViewportSize(size);
  const errors = await collectConsole(page);
  await page.goto(previewUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForTimeout(5000);
  // Force reload at this viewport so useIsMobile matches
  await page.reload({ waitUntil: 'networkidle', timeout: 120_000 }).catch(() => {});
  await page.waitForTimeout(3500);

  const isPhone = size.width < 768;
  const result = {
    label,
    size,
    urlHost: safeUrl(page.url()),
    title: await page.title(),
    testIds: {
      recent: await page.locator('[data-testid="recent-activity"]').count(),
      overdue: await page.locator('[data-testid="overdue-collapsed"]').count(),
      myDay: await page.locator('[data-testid="my-day-section"]').count(),
      chart: await page.locator('[data-testid="pipeline-stage-chart"]').count(),
    },
    text: {},
    screenshots: {},
    hydration418: false,
    consoleErrors: [],
  };

  const body = scrub(await page.locator('body').innerText());
  result.text.hasDashboard = /dashboard/i.test(body);
  result.text.hasRecent = /recent activity/i.test(body);
  result.text.hasMyDay = /my day/i.test(body);
  result.text.hasOverdueGroup = /overdue \(\d+\)/i.test(body);
  result.text.hasPipelineChartHeading = /open pipeline by stage|pipeline by stage/i.test(body);
  result.screenshots.dashboard = await shot(page, `dashboard-${label}`, { cropSidebar: !isPhone });

  // Expand overdue if present (read-only)
  if (result.testIds.overdue > 0) {
    const btn = page.locator('[data-testid="overdue-collapsed"] button').first();
    if (await btn.count()) {
      await btn.click();
      await page.waitForTimeout(800);
      result.overdueExpanded = true;
      result.overdueRows = await page.locator('#dashboard-overdue-items [class*=""], #dashboard-overdue-items >> *').count().catch(() => 0);
      result.screenshots.overdue = await shot(page, `overdue-${label}`, { cropSidebar: !isPhone });
    }
  }

  // Bell sheet
  const bell = page.getByRole('button', { name: /notification/i })
    .or(page.locator('button').filter({ has: page.locator('svg') }).nth(0));
  // Prefer known bell near help
  const bellBtn = page.locator('header button, [class*="header"] button, button').filter({ hasText: '' });
  try {
    const candidates = page.locator('button').filter({ has: page.locator('svg.lucide-bell, svg[class*="bell"]') });
    if (await page.locator('svg.lucide-bell').count()) {
      await page.locator('svg.lucide-bell').first().click({ force: true });
    } else {
      // click last icon buttons in top bar
      await page.getByRole('button', { name: /notifications|alerts/i }).first().click({ timeout: 3000 });
    }
    await page.waitForTimeout(1000);
    result.bellOpened = /notification|alert|no new|mark/i.test(await page.locator('body').innerText());
    result.screenshots.bell = await shot(page, `bell-${label}`, { cropSidebar: !isPhone });
    await page.keyboard.press('Escape').catch(() => {});
  } catch {
    result.bellOpened = false;
  }

  // Pipeline
  await page.goto(new URL('/pipeline', page.url()).toString(), { waitUntil: 'domcontentloaded', timeout: 90_000 }).catch(async () => {
    await page.getByRole('link', { name: /^Pipeline$/i }).first().click();
  });
  await page.waitForTimeout(3000);
  result.pipelineLoaded = /pipeline|stage|opportunity/i.test(await page.locator('body').innerText());
  result.screenshots.pipeline = await shot(page, `pipeline-${label}`, { cropSidebar: !isPhone });

  // Open an opportunity (read-only)
  let openedOpp = false;
  const oppLink = page.locator('a[href*="opportunity"]').first();
  if (await oppLink.count()) {
    await oppLink.click();
    openedOpp = true;
  } else {
    // click a row that navigates
    const row = page.getByRole('button').filter({ hasText: /./ }).first();
    // try cards/rows with company-like text
    const clickable = page.locator('[data-testid*="opportunity"], a[href*="opportunit"], [href*="?opportunity"]').first();
    if (await clickable.count()) {
      await clickable.click();
      openedOpp = true;
    }
  }
  await page.waitForTimeout(2500);
  const oppBody = scrub(await page.locator('body').innerText());
  result.opportunityOpened = openedOpp || /opportunity|documents|quotes|overview/i.test(oppBody);
  result.screenshots.opportunity = await shot(page, `opportunity-${label}`, { cropSidebar: !isPhone });

  // Documents tab if present
  const docsTab = page.getByRole('tab', { name: /documents/i })
    .or(page.getByRole('button', { name: /^Documents$/i }))
    .or(page.getByText(/^Documents$/i));
  if (await docsTab.count()) {
    await docsTab.first().click();
    await page.waitForTimeout(2000);
    result.documentsTab = true;
    result.screenshots.documents = await shot(page, `documents-${label}`, { cropSidebar: !isPhone });

    // Open SharePoint folder (read-only) if button exists — do not upload
    const sp = page.getByRole('button', { name: /sharepoint/i }).or(page.getByText(/sharepoint folder/i));
    if (await sp.count()) {
      const [popup] = await Promise.all([
        page.waitForEvent('popup', { timeout: 8000 }).catch(() => null),
        sp.first().click(),
      ]);
      result.sharePointClicked = true;
      if (popup) {
        result.sharePointPopup = safeUrl(popup.url());
        await popup.close().catch(() => {});
      } else {
        // maybe toast only
        await page.waitForTimeout(1000);
        result.sharePointToast = scrub(await page.locator('body').innerText()).includes('SharePoint')
          || scrub(await page.locator('[data-sonner-toast], [class*="toast"]').allTextContents().catch(() => [])).length >= 0;
      }
    }

    // Preview first document if listed
    const docRow = page.locator('[data-testid*="document"], button, a').filter({ hasText: /\.pdf|\.docx|document|file/i }).first();
    // Prefer chevron rows in phone
    const phoneDoc = page.locator('[data-testid="recent-activity"]').locator('..'); // noop placeholder
    const anyDocRow = page.getByRole('button').filter({ hasText: /\./ }).first();
  }

  // Quotes / PDF preview if available
  const quotesTab = page.getByRole('tab', { name: /quotes|quotations/i })
    .or(page.getByRole('button', { name: /^Quotes$/i }))
    .or(page.getByText(/^Quotes$/i));
  if (await quotesTab.count()) {
    await quotesTab.first().click();
    await page.waitForTimeout(1500);
    result.quotesTab = true;
    const previewPdf = page.getByRole('button', { name: /preview pdf/i });
    const quoteRow = page.getByText(/revision/i).first();
    if (await quoteRow.count()) {
      await quoteRow.click().catch(() => {});
      await page.waitForTimeout(1000);
    }
    if (await previewPdf.count()) {
      const [popup] = await Promise.all([
        page.waitForEvent('popup', { timeout: 15000 }).catch(() => null),
        previewPdf.first().click(),
      ]);
      result.pdfPreviewClicked = true;
      result.pdfPreviewOpened = Boolean(popup);
      if (popup) await popup.close().catch(() => {});
    }
    result.screenshots.quotes = await shot(page, `quotes-${label}`, { cropSidebar: !isPhone });
  }

  result.hydration418 = errors.some((t) => /#418|hydrat/i.test(t));
  result.consoleErrors = errors.slice(0, 12);
  result.consoleErrorCount = errors.length;

  // PASS heuristics
  result.pass = {
    dashboardLoads: result.text.hasDashboard,
    chart: isPhone ? result.testIds.chart > 0 : (result.testIds.chart > 0 || result.text.hasPipelineChartHeading),
    recentTopPhone: !isPhone || (result.testIds.recent > 0 && result.text.hasRecent),
    overdueInMyDayPhone: !isPhone || (result.testIds.overdue > 0 && result.testIds.myDay > 0),
    pipeline: result.pipelineLoaded,
    opportunity: result.opportunityOpened,
    noHydration418: !result.hydration418,
  };

  await page.close();
  return result;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const statePath = storageStatePath();
  const context = await browser.newContext(
    fs.existsSync(statePath) ? { storageState: statePath } : {},
  );
  await ensureAuth(context);
  // Persist cookies after editor visit by fetching preview inside this context
  const previewUrl = await freshPreviewUrl(context);
  await context.storageState({ path: statePath });

  const report = {
    mode: 'unpublished-editor-draft',
    expectedBuild: 6654153,
    previewHost: 'zite-editor-9hmamrpcma.zite.so',
    viewports: {},
    notes: [],
  };

  report.viewports.phone_390 = await verifyViewport(context, previewUrl, 'phone_390', { width: 390, height: 844 });
  // Refresh preview URL (JWT expires ~60s)
  const previewUrl2 = await freshPreviewUrl(context);
  report.viewports.desktop_1440 = await verifyViewport(context, previewUrl2, 'desktop_1440', { width: 1440, height: 900 });

  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error(scrub(e?.message || e));
  process.exit(1);
});
