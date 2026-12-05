/**
 * Verify synthetic Handover Opportunity Log entry on phone / tablet / desktop.
 * Uses unpublished preview for phone; live deep-link for tablet/desktop layout
 * (detail enrichment already returns changedByUser; new ChangeEntry needs preview).
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const OUT = '/opt/cursor/artifacts/qa-handover-log';
const LIVE = 'https://9hmamrpcma.zite.so';
const EDITOR = 'https://app.zite.com/workspace/ae4eaae599e2c4f2/9hmamrpcma/edit';
const secrets = '/cursor/stores/self/secrets/zite-crm-test-login.env';
if (fs.existsSync(secrets)) {
  for (const line of fs.readFileSync(secrets, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
fs.mkdirSync(OUT, { recursive: true });
const meta = JSON.parse(fs.readFileSync(path.join(OUT, 'created.json'), 'utf8'));
const report = { viewports: [], screenshots: [], notes: [] };

async function shot(page, name) {
  const f = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: f, fullPage: false });
  report.screenshots.push(f);
}

async function ensureLogin(browser) {
  const statePath = storageStatePath();
  const boot = await browser.newContext(fs.existsSync(statePath) ? { storageState: statePath } : {});
  const p = await boot.newPage();
  await loginWithZiteEmailPassword(p);
  await boot.storageState({ path: statePath });
  await p.close();
  await boot.close();
  return statePath;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const statePath = await ensureLogin(browser);

  // Fresh preview usageToken
  const editorCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: statePath });
  const editorPage = await editorCtx.newPage();
  await editorPage.goto(EDITOR, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await editorPage.waitForTimeout(5000);
  const iframeSrc = await editorPage.evaluate(() => {
    const f = [...document.querySelectorAll('iframe')].find((i) => i.src.includes('zite.so'));
    return f ? f.src : null;
  });
  await editorCtx.close();
  if (!iframeSrc) throw new Error('No preview iframe');
  const preview = new URL(iframeSrc);
  const tokenQs = preview.searchParams.toString();
  const oppId = meta.opportunity.id;

  // --- Phone preview ---
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    });
    const page = await ctx.newPage();
    await page.goto(
      `${preview.origin}/pipeline?opportunityId=${oppId}&tab=activities&${tokenQs}`,
      { waitUntil: 'domcontentloaded', timeout: 120000 },
    );
    await page.waitForTimeout(4000);
    await page.reload({ waitUntil: 'networkidle' }).catch(() => {});
    await page.waitForTimeout(2500);
    // Ensure Activities tab
    const actTab = page.getByText(/^Activities$/i).first();
    if (await actTab.count()) await actTab.click().catch(() => {});
    await page.waitForTimeout(1000);
    await shot(page, 'phone_390_activities_handover');
    const body = await page.locator('body').innerText();
    report.viewports.push({
      device: 'phone_390',
      hasHandover: /Handover/i.test(body),
      hasAgentName: /CRM Test Agent/i.test(body),
      hasProjectsLink: /Open Projects/i.test(body) || /Handed Over to Projects/i.test(body),
      snippet: body.slice(0, 400),
    });
    await ctx.close();
  }

  // --- Tablet + desktop on preview (no Escape after open) ---
  for (const vp of [
    { w: 820, h: 1180, name: 'tablet_820' },
    { w: 1440, h: 900, name: 'desktop_1440' },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, storageState: statePath });
    const page = await ctx.newPage();
    await page.goto(
      `${preview.origin}/pipeline?opportunityId=${oppId}&tab=timeline&${tokenQs}`,
      { waitUntil: 'domcontentloaded', timeout: 120000 },
    );
    await page.waitForTimeout(5000);
    // Prefer Changes filter if present
    const changesBtn = page.getByRole('button', { name: /^Changes/i });
    if (await changesBtn.count()) await changesBtn.first().click().catch(() => {});
    await page.waitForTimeout(800);
    // Scroll handover into view
    const handover = page.getByTestId('opp-log-handover').first();
    if (await handover.count()) await handover.scrollIntoViewIfNeeded().catch(() => {});
    await shot(page, `${vp.name}_timeline_handover`);
    const body = await page.locator('body').innerText();
    const link = page.getByTestId('opp-log-handover-project-link');
    report.viewports.push({
      device: vp.name,
      hasHandover: /Handover/i.test(body) || (await handover.count()) > 0,
      hasAgentName: /CRM Test Agent/i.test(body),
      hasProjectsLink: (await link.count()) > 0 || /Open Projects record/i.test(body),
      snippet: body.slice(0, 450),
    });
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, 'verify-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error(String(e && e.stack ? e.stack : e).slice(0, 1500));
  process.exit(1);
});
