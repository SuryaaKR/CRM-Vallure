/**
 * Tablet + desktop upload on LIVE — do NOT Escape after deep-link (closes detail).
 */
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
const meta = JSON.parse(fs.readFileSync(path.join(OUT, 'created.json'), 'utf8'));
const report = { uploads: [], screenshots: [], notes: [] };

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

  for (const vp of [
    { w: 820, h: 1180, name: 'tablet_820', file: '/tmp/qa-test-files/QA-TEST-note.txt', typeLabel: /^Other$/i },
    { w: 1440, h: 900, name: 'desktop_1440', file: '/tmp/qa-test-files/QA-TEST-quote.txt', typeLabel: /^Quotation$/i },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, storageState: statePath });
    const page = await ctx.newPage();
    await page.goto(`${LIVE}/pipeline?opportunityId=${meta.opportunity.id}&tab=documents`, {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
    // Wait for detail + documents toolbar; never Escape (closes detail)
    await page.waitForTimeout(5000);
    await page.locator('button').filter({ hasText: /^\+?\s*Upload$/ }).first().waitFor({ timeout: 30000 }).catch(() => {});
    await shot(page, `${vp.name}_docs_open`);

    const uploadBtns = page.locator('button').filter({ hasText: /^\+?\s*Upload$/ });
    if (!(await uploadBtns.count())) {
      report.notes.push(`${vp.name}: no Upload; ` + (await page.locator('body').innerText()).slice(0, 250));
      await shot(page, `${vp.name}_no_upload`);
      await ctx.close();
      continue;
    }

    // Confirm phone uploads visible with categories
    const body0 = await page.locator('body').innerText();
    report.uploads.push({
      device: `${vp.name}-visibility`,
      hasQuotationDoc: /QA-TEST-sheet\.pdf/i.test(body0) && /Quotation/i.test(body0),
      hasPhotoDoc: /QA-TEST-photo\.jpg/i.test(body0) && /Photo/i.test(body0),
      layoutToolbar: /\+ Upload/i.test(body0) && /Link File/i.test(body0),
    });

    await uploadBtns.first().click();
    await page.waitForTimeout(1200);
    await shot(page, `${vp.name}_upload_dialog`);
    const hasType = (await page.getByText(/Document Type/i).count()) > 0;
    report.uploads.push({ device: vp.name, categoryPicker: hasType });

    const combo = page.locator('[role="dialog"] [role="combobox"]').first();
    if (await combo.count()) {
      await combo.click();
      await page.waitForTimeout(400);
      const opt = page.getByRole('option', { name: vp.typeLabel });
      if (await opt.count()) await opt.first().click();
      else await page.keyboard.press('Escape');
    }
    const fileInput = page.locator('[role="dialog"] input[type="file"]').or(page.locator('input[type="file"]'));
    await fileInput.first().setInputFiles(vp.file);
    await page.waitForTimeout(500);
    await page.locator('[role="dialog"]').getByRole('button', { name: /^upload$/i }).click();
    await page.waitForTimeout(22000);
    // Close only Cancel if still open; avoid bare Escape if detail would close
    const cancel = page.getByRole('button', { name: /^Cancel$/i });
    if (await cancel.count()) await cancel.first().click().catch(() => {});
    await page.waitForTimeout(800);
    await shot(page, `${vp.name}_upload_result`);
    const body = await page.locator('body').innerText();
    report.uploads.push({
      device: `${vp.name}-upload`,
      ok: !/SharePoint upload failed/i.test(body)
        && (/uploaded successfully|Document uploaded/i.test(body) || body.includes(path.basename(vp.file))),
      failed: /SharePoint upload failed/i.test(body),
      layoutUnchanged: /Open in SharePoint|Link File|\+ Upload/i.test(body),
    });
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, 'desktop-tablet-upload-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error(String(e && e.stack ? e.stack : e).slice(0, 1500));
  process.exit(1);
});
