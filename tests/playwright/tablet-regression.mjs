import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const OUT = '/opt/cursor/artifacts/tablet-after2';
const EDITOR = 'https://app.zite.com/workspace/ae4eaae599e2c4f2/9hmamrpcma/edit';
const LIVE = 'https://9hmamrpcma.zite.so/';
const OPP_ID = '94cf565b-091e-4cdb-a721-0dae24e5f5ea';

fs.mkdirSync(OUT, { recursive: true });
const secrets = '/cursor/stores/self/secrets/zite-crm-test-login.env';
if (fs.existsSync(secrets)) {
  for (const line of fs.readFileSync(secrets, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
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

async function freshPreview(context) {
  const page = await context.newPage();
  await page.goto(EDITOR, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(8000);
  let src = null;
  for (let i = 0; i < 40 && !src; i++) {
    src = await page.locator('iframe').first().getAttribute('src').catch(() => null);
    if (!src) await page.waitForTimeout(1000);
  }
  await page.close();
  if (!src) throw new Error('no preview');
  return src;
}

async function capture(browser, baseUrl, labelPrefix, viewports) {
  const results = {};
  for (const vp of viewports) {
    const state = storageStatePath();
    const context = await browser.newContext({
      viewport: { width: vp.w, height: vp.h },
      hasTouch: !!vp.touch,
      isMobile: !!vp.mobile,
      storageState: fs.existsSync(state) ? state : undefined,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0,200)); });
    page.on('pageerror', e => errors.push(String(e.message||e).slice(0,200)));
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForTimeout(2500);
    await page.reload({ waitUntil: 'networkidle', timeout: 120000 }).catch(()=>{});
    await page.waitForTimeout(2000);

    for (const route of vp.routes) {
      const u = new URL(route.path, page.url()).toString();
      await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForTimeout(2800);
      if (route.after) await route.after(page);
      const name = `${labelPrefix}__${vp.name}__${route.name}`;
      const file = path.join(OUT, `${name}.png`);
      await page.screenshot({ path: file, fullPage: false });
      const diag = await page.evaluate(() => {
        const cols = [...document.querySelectorAll('[data-stage-column]')];
        let boardLayout = 'none';
        if (cols.length >= 2) {
          const a = cols[0].getBoundingClientRect();
          const b = cols[1].getBoundingClientRect();
          boardLayout = b.top > a.bottom + 10 ? 'stacked' : 'flex-row';
        }
        const navs = [...document.querySelectorAll('aside a.h-nav-item, aside button.h-nav-item')];
        const heights = navs.map(el => el.getBoundingClientRect().height).filter(h => h > 0);
        return {
          boardLayout,
          stageColumnCount: cols.length,
          minNavItemHeight: heights.length ? Math.min(...heights) : null,
          navCount: heights.length,
        };
      });
      results[name] = { file, diag, consoleErrors: errors.filter(t => !/DialogTitle/i.test(t)).slice(0,10), hydration418: errors.some(t=>/#418|hydrat/i.test(t)) };
      console.log(JSON.stringify({ name, diag, err: results[name].consoleErrors.length, h418: results[name].hydration418 }));
    }
    await context.close();
  }
  return results;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const boot = await browser.newContext(fs.existsSync(storageStatePath()) ? { storageState: storageStatePath() } : {});
  await ensureAuth(boot);
  await boot.close();

  const editorCtx = await browser.newContext(fs.existsSync(storageStatePath()) ? { storageState: storageStatePath() } : {});
  const preview = await freshPreview(editorCtx);
  await editorCtx.close();
  console.log('preview', preview.slice(0, 80));

  const phoneDesktop = [
    { name: 'phone_390', w: 390, h: 844, touch: false, mobile: false, routes: [
      { name: 'dashboard', path: '/' },
      { name: 'pipeline_board', path: '/pipeline' },
    ]},
    { name: 'desktop_1440', w: 1440, h: 900, touch: false, mobile: false, routes: [
      { name: 'dashboard', path: '/' },
      { name: 'pipeline_board', path: '/pipeline' },
      { name: 'opportunity_detail', path: `/pipeline?opportunityId=${OPP_ID}` },
    ]},
  ];
  const tablets = [
    { name: 'ipad13_portrait', w: 1024, h: 1366, touch: true, mobile: true, routes: [{ name: 'pipeline_board', path: '/pipeline' }] },
    { name: 'ipad13_landscape', w: 1366, h: 1024, touch: true, mobile: true, routes: [{ name: 'pipeline_board', path: '/pipeline' }] },
    { name: 'ipad11_portrait', w: 834, h: 1194, touch: true, mobile: true, routes: [{ name: 'pipeline_board', path: '/pipeline' }, { name: 'opportunity_detail', path: `/pipeline?opportunityId=${OPP_ID}` }] },
    { name: 'ipad11_landscape', w: 1194, h: 834, touch: true, mobile: true, routes: [{ name: 'pipeline_board', path: '/pipeline' }] },
    { name: 'ipad_min_portrait', w: 768, h: 1024, touch: true, mobile: true, routes: [{ name: 'pipeline_board', path: '/pipeline' }] },
  ];

  // refresh preview mid-way
  const r1 = await capture(browser, preview, 'draft', phoneDesktop);
  const editorCtx2 = await browser.newContext(fs.existsSync(storageStatePath()) ? { storageState: storageStatePath() } : {});
  const preview2 = await freshPreview(editorCtx2);
  await editorCtx2.close();
  const r2 = await capture(browser, preview2, 'draft', tablets);

  // also live desktop pipeline for apples-to-apples? skip — compare to tablet-before
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ r1, r2 }, null, 2));
  await browser.close();
}
main().catch(e => { console.error(e); process.exit(1); });
