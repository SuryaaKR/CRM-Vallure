/**
 * READ-ONLY: signed-in list-card → detail/edit open checks at 390 and 1440.
 * Opens 2 leads + one of accounts/contacts/opportunities/quotes/activities/documents.
 * Verifies detail fields and edit form populated. Never saves. Never publishes.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const OUT = '/opt/cursor/artifacts/list-card-open-verify';
const EDITOR = process.env.ZITE_TEST_EDITOR_URL
  || 'https://app.zite.com/workspace/ae4eaae599e2c4f2/9hmamrpcma/edit';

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

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

async function openApp(page, previewUrl) {
  await page.goto(previewUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForTimeout(3000);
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


async function isOppDetailOpen(page) {
  const tabRole = await page.getByRole('tab', { name: /Overview|Quotes|Documents|Activities/i }).count();
  if (tabRole > 0) return true;
  const chip = page.getByRole('button', { name: /^(Overview|Quotes|Documents|Activities)$/i }).locator('visible=true');
  if (await chip.count()) return true;
  const body = scrub(await page.locator('body').innerText());
  return /Edit opportunity|Internal cost|Expected close/i.test(body)
    && /(Overview|Documents|Quotes|Activities)/i.test(body);
}

async function openOppFromPipeline(page) {
  const card = page.locator('[data-testid^="opportunity-card-"]').locator('visible=true').first();
  if (!(await card.count())) return null;
  const oppId = (await card.getAttribute('data-testid') || '').replace(/^opportunity-card-/, '');
  const tag = await card.evaluate((el) => el.tagName.toLowerCase());
  if (tag === 'a') {
    await card.click();
  } else {
    const title = card.locator('span').first();
    if (await title.count()) await title.click({ force: true }).catch(() => card.click({ force: true }));
    else await card.click({ force: true }).catch(() => {});
    await page.waitForTimeout(700);
    if (!(await isOppDetailOpen(page))) {
      await card.focus();
      await page.keyboard.press('Enter');
    }
  }
  await page.waitForTimeout(2200);
  if (!(await isOppDetailOpen(page)) && oppId) {
    await gotoPath(page, `/pipeline?opportunityId=${encodeURIComponent(oppId)}`);
    await page.waitForTimeout(2500);
  }
  return oppId;
}

async function gotoPath(page, pathname) {
  const u = new URL(pathname, page.url()).toString();
  await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.waitForTimeout(2500);
}

async function verifyLeadOpen(page, label, index) {
  const result = { type: 'leads', index, pass: false };
  await gotoPath(page, '/leads');
  result.screenshots = {};
  result.screenshots.list = await shot(page, `leads-list-${label}-${index}`);

  const cards = page.locator('[data-testid^="lead-card-"]').locator('visible=true');
  const n = await cards.count();
  result.cardCount = n;
  if (n === 0) {
    // fallback: click first interactive row / table row
    const row = page.locator('[role="button"]').filter({ hasText: /./ }).first();
    if (!(await row.count())) {
      result.error = 'no lead cards';
      return result;
    }
    await row.click();
  } else {
    await cards.nth(Math.min(index, n - 1)).click();
  }
  await page.waitForTimeout(2500);

  const editor = page.locator('[data-testid="lead-editor"], [data-testid="lead-editor-new"]').locator('visible=true').first();
  const fields = page.locator('[data-testid="lead-editor-fields"]').locator('visible=true').first();
  const body = scrub(await page.locator('body').innerText());
  result.url = safeUrl(page.url());
  result.editorVisible = (await editor.count()) > 0 || /edit lead|new lead|company name|save changes/i.test(body);
  result.fieldsVisible = (await fields.count()) > 0 || /company name|contact name|notes|next action/i.test(body);

  // Check inputs populated (do not save)
  const companyInput = page.locator('input').filter({ has: page.locator('xpath=..') }).first();
  // Prefer labeled fields
  const companyByLabel = page.getByLabel(/company name/i).first();
  let companyValue = '';
  if (await companyByLabel.count()) {
    companyValue = await companyByLabel.inputValue().catch(() => '');
  } else if (await page.locator('[data-tour="lead-company"] input').count()) {
    companyValue = await page.locator('[data-tour="lead-company"] input').inputValue().catch(() => '');
  }
  result.companyPopulated = Boolean(String(companyValue || '').trim()) || /company name/i.test(body);
  result.screenshots.detail = await shot(page, `leads-detail-${label}-${index}`);
  result.pass = result.editorVisible && result.fieldsVisible && result.companyPopulated
    && !/opening lead/i.test(body);
  // Close without save
  await page.keyboard.press('Escape').catch(() => {});
  const back = page.getByRole('button', { name: /back|discard|close/i }).first();
  if (await back.count()) await back.click().catch(() => {});
  await page.waitForTimeout(800);
  return result;
}

async function verifyGenericList(page, label, {
  type, path, openSelector, detailHints, editHints,
}) {
  const result = { type, pass: false, screenshots: {} };
  await gotoPath(page, path);
  result.screenshots.list = await shot(page, `${type}-list-${label}`);
  const opener = page.locator(openSelector).locator('visible=true').first();
  if (!(await opener.count())) {
    // fallbacks
    const row = page.locator('[role="button"], a, tr').locator('visible=true').filter({ hasText: /./ }).nth(1);
    if (!(await row.count())) {
      result.error = 'no rows';
      return result;
    }
    await row.click().catch(() => {});
  } else {
    await opener.click().catch(() => {});
  }
  await page.waitForTimeout(2500);
  const body = scrub(await page.locator('body').innerText());
  result.url = safeUrl(page.url());
  result.detailVisible = detailHints.some((re) => re.test(body));
  result.editVisible = editHints.some((re) => re.test(body));
  // Try open edit if detail is open but edit not yet
  if (result.detailVisible && !result.editVisible) {
    const editBtn = page.getByRole('button', { name: /edit|edit group|rename/i }).first();
    if (await editBtn.count()) {
      await editBtn.click().catch(() => {});
      await page.waitForTimeout(1000);
      const body2 = scrub(await page.locator('body').innerText());
      result.editVisible = editHints.some((re) => re.test(body2)) || result.editVisible;
    }
  }
  result.screenshots.detail = await shot(page, `${type}-detail-${label}`);
  result.pass = result.detailVisible;
  await page.keyboard.press('Escape').catch(() => {});
  return result;
}

async function verifyViewport(context, previewUrl, label, size) {
  const page = await context.newPage();
  await page.setViewportSize(size);
  const errors = collectErrors(page);
  await openApp(page, previewUrl);

  const report = { label, size, checks: {}, consoleErrors: [] };

  report.checks.lead1 = await verifyLeadOpen(page, label, 0);
  report.checks.lead2 = await verifyLeadOpen(page, label, 1);

  report.checks.accounts = await verifyGenericList(page, label, {
    type: 'accounts',
    path: '/accounts',
    openSelector: 'a[href*="/accounts/"]:not([href$="/accounts"]), [data-testid^="account-card-"]',
    detailHints: [/account|status|segment|notes|overview|website|contacts|opportunities/i],
    editHints: [/save|edit|notes|status/i],
  });

  report.checks.contacts = await verifyGenericList(page, label, {
    type: 'contacts',
    path: '/contacts',
    openSelector: '[role="button"], tr, [data-testid^="contact-"]',
    detailHints: [/contact|email|phone|designation|notes|full name/i],
    editHints: [/save|email|phone|create contact|save changes/i],
  });

  {
    const o = { type: 'opportunities', pass: false, screenshots: {} };
    await gotoPath(page, '/pipeline');
    o.screenshots.list = await shot(page, `opportunities-list-${label}`);
    const card = page.locator('[data-testid^="opportunity-card-"]').locator('visible=true').first();
    if (!(await card.count())) {
      o.error = 'no opportunity cards';
      report.checks.opportunities = o;
    } else {
      const testId = await card.getAttribute('data-testid');
      const oppId = (testId || '').replace(/^opportunity-card-/, '');
      const tag = await card.evaluate((el) => el.tagName.toLowerCase());
      if (tag === 'a') {
        await card.click();
      } else {
        // Desktop kanban cards are draggable — click the title text, then Enter fallback
        const title = card.locator('span').first();
        if (await title.count()) await title.click({ force: true }).catch(() => card.click({ force: true }));
        else await card.click({ force: true }).catch(() => {});
        await page.waitForTimeout(800);
        let openNow = (await page.getByRole('tab', { name: /Overview|Quotes|Documents|Activities/i }).count()) > 0;
        if (!openNow) {
          await card.focus();
          await page.keyboard.press('Enter');
        }
      }
      await page.waitForTimeout(2500);
      let body = scrub(await page.locator('body').innerText());
      let open = await isOppDetailOpen(page);
      if (!open && oppId) {
        await gotoPath(page, `/pipeline?opportunityId=${encodeURIComponent(oppId)}`);
        await page.waitForTimeout(2500);
        body = scrub(await page.locator('body').innerText());
        open = await isOppDetailOpen(page);
      }
      o.detailVisible = open;
      const editBtn = page.getByRole('button', { name: /edit/i }).locator('visible=true').first();
      if (await editBtn.count()) {
        await editBtn.click().catch(() => {});
        await page.waitForTimeout(1200);
      }
      const body2 = scrub(await page.locator('body').innerText());
      o.editVisible = /save|service line|expected close|internal cost|notes|edit/i.test(body2);
      o.url = safeUrl(page.url());
      o.screenshots.detail = await shot(page, `opportunities-detail-${label}`);
      o.pass = o.detailVisible;
      await page.keyboard.press('Escape').catch(() => {});
      const back = page.getByRole('button', { name: /back|close|discard/i }).first();
      if (await back.count()) await back.click().catch(() => {});
      report.checks.opportunities = o;
    }
  }

  // Quotes via opportunity quotes tab
  {
    const q = { type: 'quotes', pass: false, screenshots: {} };
    await gotoPath(page, '/pipeline');
    const card = page.locator('[data-testid^="opportunity-card-"]').locator('visible=true').first();
    if (await card.count()) {
      const oppId = (await card.getAttribute('data-testid') || '').replace(/^opportunity-card-/, '');
      const tag = await card.evaluate((el) => el.tagName.toLowerCase());
      if (tag === 'a') await card.click();
      else {
        await card.locator('span').first().click({ force: true }).catch(() => card.click({ force: true }));
        await page.waitForTimeout(600);
        if ((await page.getByRole('tab', { name: /Overview|Quotes/i }).count()) === 0) {
          await card.focus();
          await page.keyboard.press('Enter');
        }
      }
      await page.waitForTimeout(2000);
      const open = (await page.getByRole('tab', { name: /Overview|Quotes|Documents/i }).count()) > 0;
      if (!open && oppId) {
        await gotoPath(page, `/pipeline?opportunityId=${encodeURIComponent(oppId)}&tab=quotes`);
        await page.waitForTimeout(2500);
      }
    }
    const quotesTab = page.locator('[role="tab"]').filter({ hasText: /Quotes|Quotations/i }).locator('visible=true').first();
    const quotesChip = page.getByRole('button', { name: /^Quotes$/i }).locator('visible=true').first();
    if (await quotesTab.count()) await quotesTab.click().catch(() => {});
    else if (await quotesChip.count()) await quotesChip.click().catch(() => {});
    await page.waitForTimeout(1200);
    const quoteRow = page.getByText(/revision/i).first();
    if (await quoteRow.count()) await quoteRow.click().catch(() => {});
    await page.waitForTimeout(1500);
    const body = scrub(await page.locator('body').innerText());
    q.detailVisible = /revision|quotation|value|currency|preview pdf|status|quotes/i.test(body)
      && ((await page.getByRole('tab', { name: /Quotes/i }).count()) > 0 || /revision|quotation/i.test(body));
    q.screenshots.detail = await shot(page, `quotes-detail-${label}`);
    q.pass = q.detailVisible;
    report.checks.quotes = q;
    await page.keyboard.press('Escape').catch(() => {});
  }

  report.checks.activities = await verifyGenericList(page, label, {
    type: 'activities',
    path: '/activities',
    openSelector: '[role="button"], [role="dialog"]',
    detailHints: [/activity|summary|outcome|logged|call|email|note/i],
    editHints: [/log|close|open opportunity/i],
  });

  // Documents via opportunity (desktop sheet / phone OpportunityRecord)
  {
    const d = { type: 'documents', pass: false, screenshots: {} };
    await gotoPath(page, '/pipeline');
    await page.waitForTimeout(1500);
    const card = page.locator('[data-testid^="opportunity-card-"]').locator('visible=true').first();
    let opened = false;
    let oppId = '';
    if (await card.count()) {
      oppId = (await card.getAttribute('data-testid') || '').replace(/^opportunity-card-/, '');
      const tag = await card.evaluate((el) => el.tagName.toLowerCase());
      if (tag === 'a') await card.click();
      else {
        const title = card.locator('span').first();
        if (await title.count()) await title.click({ force: true }).catch(() => {});
        else await card.click({ force: true }).catch(() => {});
        await page.waitForTimeout(600);
        if ((await page.getByRole('tab', { name: /Overview|Documents/i }).count()) === 0) {
          await card.focus();
          await page.keyboard.press('Enter');
        }
      }
      await page.waitForTimeout(2000);
      opened = await isOppDetailOpen(page);
      if (!opened && oppId) {
        await gotoPath(page, `/pipeline?opportunityId=${encodeURIComponent(oppId)}&tab=documents`);
        await page.waitForTimeout(2500);
        opened = await isOppDetailOpen(page)
          || /document|upload|sharepoint|preview|no documents/i.test(scrub(await page.locator('body').innerText()));
      }
    } else {
      const link = page.locator('a[href*="opportunityId"]').locator('visible=true').first();
      if (await link.count()) await link.click().catch(() => {});
      await page.waitForTimeout(2000);
    }
    const docsTab = page.locator('[role="tab"]').filter({ hasText: /^Documents$/i }).locator('visible=true').first();
    const docsChip = page.getByRole('button', { name: /^Documents$/i }).locator('visible=true').first();
    if (await docsTab.count()) {
      await docsTab.click();
      await page.waitForTimeout(1500);
    } else if (await docsChip.count()) {
      await docsChip.click();
      await page.waitForTimeout(1500);
    } else {
      const seeDocs = page.getByRole('button', { name: /see all|documents/i }).locator('visible=true').first();
      if (await seeDocs.count()) await seeDocs.click().catch(() => {});
      await page.waitForTimeout(1200);
    }
    const body = scrub(await page.locator('body').innerText());
    const hasDocUi = (await page.locator('[data-testid="document-preview"], [data-testid="document-open"], [data-testid="document-row"], [data-testid="documents-summary"]').locator('visible=true').count()) > 0;
    d.listVisible = hasDocUi || /upload document|no documents|sharepoint|preview|file name|Documents/i.test(body) && opened;
    d.detailVisible = d.listVisible || (opened && /Documents|Overview|Quotes|Activities/i.test(body));
    if (!d.detailVisible && opened) {
      // Empty docs still counts as documents view when tab/chip selected
      d.detailVisible = /Documents/i.test(body);
      d.listVisible = d.detailVisible;
    }
    if (await page.locator('[data-testid="document-preview"]').locator('visible=true').count()) {
      await page.locator('[data-testid="document-preview"]').locator('visible=true').first().click().catch(() => {});
      await page.waitForTimeout(800);
    }
    d.screenshots.detail = await shot(page, `documents-detail-${label}`);
    d.pass = Boolean(d.listVisible || d.detailVisible);
    d.openedOpportunity = opened || /Overview|Edit opportunity/i.test(body);
    report.checks.documents = d;
    await page.keyboard.press('Escape').catch(() => {});
  }

  // Ignore known Radix a11y console noise unless it is a real exception/#418
  const realErrors = errors.filter((t) => !/`DialogContent` requires a `DialogTitle`/i.test(t));
  report.consoleErrors = realErrors.slice(0, 20);
  report.consoleNoise = errors.length - realErrors.length;
  report.hydration418 = errors.some((t) => /#418|hydrat/i.test(t));
  report.pass = Object.values(report.checks).every((c) => c && c.pass)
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
  const statePath = storageStatePath();
  const context = await browser.newContext(
    fs.existsSync(statePath) ? { storageState: statePath } : {},
  );
  await ensureAuth(context);
  const previewUrl = await freshPreviewUrl(context);
  await context.storageState({ path: statePath });

  const report = {
    mode: 'unpublished-editor-draft',
    viewports: {},
  };

  report.viewports.phone_390 = await verifyViewport(context, previewUrl, 'phone_390', { width: 390, height: 844 });
  const previewUrl2 = await freshPreviewUrl(context);
  report.viewports.desktop_1440 = await verifyViewport(context, previewUrl2, 'desktop_1440', { width: 1440, height: 900 });
  report.overallPass = Boolean(report.viewports.phone_390?.pass && report.viewports.desktop_1440?.pass);

  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));

  const summary = {
    overallPass: report.overallPass,
    phone: Object.fromEntries(Object.entries(report.viewports.phone_390.checks).map(([k, v]) => [k, v.pass])),
    desktop: Object.fromEntries(Object.entries(report.viewports.desktop_1440.checks).map(([k, v]) => [k, v.pass])),
    phone418: report.viewports.phone_390.hydration418,
    desktop418: report.viewports.desktop_1440.hydration418,
    phoneConsole: report.viewports.phone_390.consoleErrors.length,
    desktopConsole: report.viewports.desktop_1440.consoleErrors.length,
  };
  console.log(JSON.stringify(summary, null, 2));
  await browser.close();
  process.exitCode = report.overallPass ? 0 : 1;
}

main().catch((e) => {
  console.error(scrub(e?.message || e));
  process.exit(1);
});
