import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const OUT = '/opt/cursor/artifacts/qa-fix-verify';
const LIVE = 'https://9hmamrpcma.zite.so';
const secrets = '/cursor/stores/self/secrets/zite-crm-test-login.env';
if (fs.existsSync(secrets)) {
  for (const line of fs.readFileSync(secrets, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
fs.mkdirSync(OUT, { recursive: true });

async function main() {
  const browser = await chromium.launch({ headless: true });
  const statePath = storageStatePath();
  const boot = await browser.newContext(fs.existsSync(statePath) ? { storageState: statePath } : {});
  const p0 = await boot.newPage();
  await loginWithZiteEmailPassword(p0);
  await boot.storageState({ path: statePath });
  await p0.close();
  await boot.close();

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: statePath });
  const page = await ctx.newPage();
  await page.goto(`${LIVE}/pipeline`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(4000);
  await page.reload({ waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(2500);
  const shot = path.join(OUT, 'cleanup_post_pipeline_totals.png');
  await page.screenshot({ path: shot, fullPage: false });
  const body = await page.locator('body').innerText();
  const search = page.getByPlaceholder(/Opportunity, customer or RFQ/i).or(page.locator('input[placeholder*="RFQ"]'));
  if (await search.count()) {
    await search.first().fill('QA-TEST');
    await page.waitForTimeout(1500);
  }
  const searchShot = path.join(OUT, 'cleanup_post_search_QA-TEST.png');
  await page.screenshot({ path: searchShot, fullPage: false });
  const afterSearch = await page.locator('body').innerText();
  const report = {
    shot,
    searchShot,
    has39: /39\s*(active|open)/i.test(body),
    has147: /14\.7\s*Cr/i.test(body),
    snippet: body.slice(0, 500),
    searchSnippet: afterSearch.slice(0, 400),
    qaVisible: /QA-TEST/i.test(afterSearch) && !/0 of 0|No opportunities|Showing 0/i.test(afterSearch),
  };
  fs.writeFileSync(path.join(OUT, 'cleanup-totals.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
