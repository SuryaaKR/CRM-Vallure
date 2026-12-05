/**
 * Verify unpublished preview (editor iframe) + live desktop/tablet layout.
 * Does not print credentials or usage tokens.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const OUT = '/opt/cursor/artifacts/qa-fix-verify';
const LIVE = 'https://9hmamrpcma.zite.so/';
const EDITOR = 'https://app.zite.com/workspace/ae4eaae599e2c4f2/9hmamrpcma/edit';
const secrets = '/cursor/stores/self/secrets/zite-crm-test-login.env';
if (fs.existsSync(secrets)) {
  for (const line of fs.readFileSync(secrets, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
fs.mkdirSync(OUT, { recursive: true });

const meta = JSON.parse(fs.readFileSync('/opt/cursor/artifacts/qa-fix-verify/created.json', 'utf8'));
const report = { created: meta, viewports: [], uploads: [], notes: [], screenshots: [] };

async function shot(page, name) {
  const f = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: f, fullPage: false });
  report.screenshots.push(f);
  return f;
}

async function ensureLogin(browser) {
  const statePath = storageStatePath();
  let boot = await browser.newContext(fs.existsSync(statePath) ? { storageState: statePath } : {});
  if (!fs.existsSync(statePath)) {
    const p = await boot.newPage();
    await loginWithZiteEmailPassword(p);
    await boot.storageState({ path: statePath });
    await p.close();
  }
  await boot.close();
  return statePath;
}

async function openOppInFrame(frame, oppId) {
  await frame.goto(`https://zite-editor-9hmamrpcma.zite.so/pipeline?opportunityId=${oppId}&tab=documents`, {
    waitUntil: 'domcontentloaded',
    timeout: 120000,
  }).catch(() => {});
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const statePath = await ensureLogin(browser);

  // --- Phone verify on editor preview (unpublished snapshot) ---
  {
    const phone = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      storageState: statePath,
    });
    const page = await phone.newPage();
    await page.goto(EDITOR, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForTimeout(5000);
    // Switch preview to phone size if toolbar exists
    const sizeBtn = page.getByRole('button', { name: /Screen size|fullscreen/i });
    if (await sizeBtn.count()) {
      await sizeBtn.click().catch(() => {});
      await page.waitForTimeout(400);
      const phoneOpt = page.getByRole('menuitem', { name: /phone|mobile|iPhone|390/i })
        .or(page.getByText(/iPhone|Mobile|390/i));
      if (await phoneOpt.count()) await phoneOpt.first().click().catch(() => {});
    }
    await page.waitForTimeout(1000);

    // Get preview frame src and open in a dedicated mobile context with that host
    const iframeSrc = await page.evaluate(() => {
      const f = [...document.querySelectorAll('iframe')].find((i) => i.src.includes('zite.so'));
      return f ? f.src : null;
    });
    if (!iframeSrc) throw new Error('No preview iframe src');
    const previewOrigin = new URL(iframeSrc);
    // Strip query for storage; keep usageToken for auth to unpublished build
    const previewBase = `${previewOrigin.origin}/`;
    const previewDocs = `${previewOrigin.origin}/pipeline?opportunityId=${meta.opportunity.id}&tab=documents&${previewOrigin.searchParams.toString()}`;

    await phone.close();

    const mobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    });
    const mp = await mobile.newPage();
    await mp.goto(previewDocs, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await mp.waitForTimeout(4000);
    await mp.reload({ waitUntil: 'networkidle' }).catch(() => {});
    await mp.waitForTimeout(2500);
    await shot(mp, 'phone_docs_before');

    const body0 = await mp.locator('body').innerText();
    report.viewports.push({
      device: 'phone_390_preview',
      probabilityOk: /50%/.test(body0) && !/0\.5%/.test(body0),
      hasUpload: /Upload/i.test(body0),
      snippet: body0.slice(0, 350),
    });

    // Open upload sheet
    const openBtn = mp.getByTestId('document-upload-open').or(mp.getByRole('button', { name: /^Upload$/i }));
    await openBtn.first().click();
    await mp.waitForTimeout(1000);
    await shot(mp, 'phone_upload_sheet');
    const typeSelect = mp.getByTestId('document-type-select').or(mp.locator('#mobile-doc-type'));
    const hasType = (await typeSelect.count()) > 0;
    report.uploads.push({ device: 'phone', categoryPicker: hasType });

    // Upload PDF as Quotation
    if (hasType) {
      await typeSelect.selectOption('quotation');
      await mp.getByTestId('document-file-input').or(mp.locator('#mobile-doc-file')).setInputFiles('/tmp/qa-test-files/QA-TEST-sheet.pdf');
      await mp.waitForTimeout(500);
      await mp.getByTestId('document-upload-submit').or(mp.getByRole('button', { name: /^Upload$/i }).last()).click();
      await mp.waitForTimeout(20000);
      await shot(mp, 'phone_after_pdf');
      const b1 = await mp.locator('body').innerText();
      report.uploads.push({
        device: 'phone-pdf',
        ok: /Document uploaded|uploaded successfully/i.test(b1) || /Quotation/i.test(b1),
        failed: /SharePoint upload failed/i.test(b1),
        hasQuotationLabel: /Quotation/i.test(b1),
      });

      // Upload JPEG as Photo
      await openBtn.first().click().catch(async () => {
        await mp.getByRole('button', { name: /^Upload$/i }).first().click();
      });
      await mp.waitForTimeout(800);
      await typeSelect.selectOption('photo');
      await mp.getByTestId('document-file-input').or(mp.locator('#mobile-doc-file')).setInputFiles('/tmp/qa-test-files/QA-TEST-photo.jpg');
      await mp.waitForTimeout(400);
      await mp.getByTestId('document-upload-submit').or(mp.getByRole('button', { name: /^Upload$/i }).last()).click();
      await mp.waitForTimeout(20000);
      await shot(mp, 'phone_after_photo');
      const b2 = await mp.locator('body').innerText();
      report.uploads.push({
        device: 'phone-photo',
        ok: /Document uploaded|uploaded successfully/i.test(b2) || /Photo/i.test(b2),
        failed: /SharePoint upload failed/i.test(b2),
        hasPhotoLabel: /Photo/i.test(b2),
        probabilityOk: /50%/.test(b2) && !/0\.5%/.test(b2),
      });

      // Preview if available
      const previewBtn = mp.getByTestId('document-preview').or(mp.getByRole('button', { name: /^Preview$/i }));
      if (await previewBtn.count()) {
        await previewBtn.first().click();
        await mp.waitForTimeout(2500);
        await shot(mp, 'phone_preview');
        report.uploads.push({ device: 'phone-preview', opened: true });
        await mp.keyboard.press('Escape').catch(() => {});
      }
      const openBtnDoc = mp.getByTestId('document-open').or(mp.getByRole('button', { name: /^Open$/i }));
      report.uploads.push({ device: 'phone-open-btn', count: await openBtnDoc.count() });
    } else {
      report.notes.push('Phone preview missing document type select — may still be on live build or auth failed');
      await shot(mp, 'phone_missing_type');
    }
    await mobile.close();
  }

  // --- Tablet + desktop on LIVE for layout unchanged compare (upload may still be old on live) ---
  // Prefer preview origin for functional upload parity on tablet/desktop too
  const editorPage = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: statePath })).newPage();
  await editorPage.goto(EDITOR, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await editorPage.waitForTimeout(4000);
  const iframeSrc2 = await editorPage.evaluate(() => {
    const f = [...document.querySelectorAll('iframe')].find((i) => i.src.includes('zite.so'));
    return f ? f.src : null;
  });
  await editorPage.context().close();
  const previewOrigin = iframeSrc2 ? new URL(iframeSrc2) : null;

  for (const vp of [
    { w: 820, h: 1180, name: 'tablet_820' },
    { w: 1440, h: 900, name: 'desktop_1440' },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, storageState: statePath });
    const page = await ctx.newPage();
    const base = previewOrigin ? previewOrigin.origin : LIVE;
    const q = previewOrigin ? `&${previewOrigin.searchParams.toString()}` : '';
    // Layout baseline: pipeline board
    await page.goto(`${base}/pipeline${q ? `?${previewOrigin.searchParams.toString()}` : ''}`, {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
    await page.waitForTimeout(3000);
    await page.reload({ waitUntil: 'networkidle' }).catch(() => {});
    await page.waitForTimeout(2000);
    await shot(page, `${vp.name}_pipeline`);

    await page.goto(`${base}/pipeline?opportunityId=${meta.opportunity.id}&tab=documents${q ? `&${previewOrigin.searchParams.toString()}` : ''}`, {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
    await page.waitForTimeout(3500);
    await shot(page, `${vp.name}_documents`);
    const upload = page.getByRole('button', { name: /upload/i }).first();
    if (await upload.count()) {
      await upload.click();
      await page.waitForTimeout(1000);
      await shot(page, `${vp.name}_upload_dialog`);
      const hasType = (await page.locator('text=/Document Type/i').count()) > 0;
      report.uploads.push({ device: vp.name, categoryPicker: hasType });
      if (hasType && vp.name === 'desktop_1440') {
        await page.locator('input[type="file"]').first().setInputFiles('/tmp/qa-test-files/QA-TEST-note.txt');
        const combo = page.locator('[role="dialog"] [role="combobox"]').first();
        await combo.click();
        await page.getByRole('option', { name: /^Other$/i }).click();
        await page.locator('[role="dialog"]').getByRole('button', { name: /^upload$/i }).click();
        await page.waitForTimeout(18000);
        await shot(page, `${vp.name}_upload_result`);
        const b = await page.locator('body').innerText();
        report.uploads.push({
          device: `${vp.name}-upload`,
          ok: /uploaded successfully|Document uploaded/i.test(b) && !/SharePoint upload failed/i.test(b),
        });
      } else {
        await page.keyboard.press('Escape').catch(() => {});
      }
    }
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, 'verify-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error(String(e && e.stack ? e.stack : e).slice(0, 1200));
  process.exit(1);
});
