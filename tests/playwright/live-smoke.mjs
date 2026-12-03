/**
 * READ-ONLY signed-in smoke of LIVE CRM.
 * Screenshots go under /opt/cursor/artifacts (no secrets).
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const OUT = '/opt/cursor/artifacts/live-smoke';
const APP = process.env.ZITE_TEST_APP_URL || 'https://9hmamrpcma.zite.so/';

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const state = storageStatePath();
  const context = fs.existsSync(state)
    ? await browser.newContext({ storageState: state })
    : await browser.newContext();
  const page = await context.newPage();
  if (!fs.existsSync(state)) {
    await loginWithZiteEmailPassword(page);
    await context.storageState({ path: state });
  }

  const report = { snapshot_expected_live: '6654035', viewports: {} };

  for (const [label, size] of [
    ['phone_390', { width: 390, height: 844 }],
    ['desktop_1440', { width: 1440, height: 900 }],
  ]) {
    await page.setViewportSize(size);
    await page.goto(APP, { waitUntil: 'networkidle', timeout: 60_000 });
    await page.waitForTimeout(2000);

    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 200));
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err.message || err).slice(0, 200)));

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);

    const body = await page.locator('body').innerText();
    const hydration418 = consoleErrors.some((t) => /Minified React error #418|#418|Hydration/i.test(t));
    const entry = {
      url: page.url().split('?')[0],
      title: await page.title(),
      hasDashboardText: /dashboard|pipeline|my day|approvals/i.test(body),
      redesignRecentTestId: await page.locator('[data-testid="recent-activity"]').count(),
      redesignOverdueTestId: await page.locator('[data-testid="overdue-collapsed"]').count(),
      pipelineChartTestId: await page.locator('[data-testid="pipeline-stage-chart"]').count(),
      hydration418,
      consoleErrorCount: consoleErrors.length,
      screenshot: await shot(page, `dashboard-${label}`),
    };

    // Open pipeline if link exists (read-only navigation)
    const pipelineLink = page.getByRole('link', { name: /pipeline/i }).first();
    if (await pipelineLink.count()) {
      await pipelineLink.click().catch(() => {});
      await page.waitForTimeout(1500);
      entry.pipelineScreenshot = await shot(page, `pipeline-${label}`);
    }

    // Try open first opportunity if visible (read-only)
    await page.goto(new URL('/pipeline', APP).toString(), { waitUntil: 'networkidle' }).catch(() => {});
    await page.waitForTimeout(1500);
    const opp = page.locator('a[href*="opportunity"], button, [role="link"]').filter({ hasText: /.+/ }).first();
    entry.pipelineLoaded = /pipeline|stage|opportunity/i.test(await page.locator('body').innerText());
    entry.pipelinePageScreenshot = await shot(page, `pipeline-page-${label}`);

    report.viewports[label] = entry;
  }

  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error(String(e?.message || e).replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted]'));
  process.exit(1);
});
