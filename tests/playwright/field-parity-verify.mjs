/**
 * READ-ONLY signed-in checks for unpublished draft:
 * - leads KPI navigates to /leads at 390 and 1440
 * - opportunity overview fields (cost, internal cost, notes, comments)
 * - quick audit of other dashboard KPI tiles
 * Never publishes. Never logs secrets/JWTs.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { loginWithZiteEmailPassword, storageStatePath } from './zite-login.mjs';

const OUT = '/opt/cursor/artifacts/field-parity-verify';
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

async function openDashboard(page, previewUrl) {
  await page.goto(previewUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForTimeout(3500);
  await page.reload({ waitUntil: 'networkidle', timeout: 120_000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const dash = new URL('/', page.url()).toString();
  if (!/\/$|\/\?/.test(page.url()) && !page.url().endsWith('/')) {
    await page.goto(dash, { waitUntil: 'domcontentloaded', timeout: 90_000 }).catch(() => {});
    await page.waitForTimeout(2000);
  }
}

async function clickLeadsKpi(page) {
  // Desktop Dashboard renders the KPI twice (sm:hidden + sm:grid); only one is visible.
  const visibleKpi = page.locator('[data-testid="dashboard-leads-kpi"]').locator('visible=true').first();
  if (await visibleKpi.count()) {
    await visibleKpi.click({ timeout: 15_000 });
    return 'testid';
  }
  const byLabel = page.getByRole('button', { name: /new \/ contacted leads|leads:/i }).locator('visible=true').first();
  if (await byLabel.count()) {
    await byLabel.click({ timeout: 15_000 });
    return 'aria';
  }
  const byText = page.locator('button').filter({ hasText: /^Leads$/i }).locator('visible=true').first();
  if (await byText.count()) {
    await byText.click({ timeout: 15_000 });
    return 'text';
  }
  return null;
}

async function auditDashboardTiles(page) {
  const tiles = page.locator('button[data-testid^="dashboard-"], button').filter({
    has: page.locator('.crm-mono, span'),
  });
  // Prefer explicit KPI buttons in the first strip
  const candidates = [];
  const testIds = [
    'dashboard-overdue-kpi',
    'dashboard-due-today-kpi',
    'dashboard-approvals-kpi',
    'dashboard-leads-kpi',
  ];
  for (const id of testIds) {
    const el = page.locator(`[data-testid="${id}"]`).locator('visible=true').first();
    if (await el.count()) candidates.push({ id, locator: el });
  }

  // Desktop KPI strip (visible only): metric buttons with short commercial labels
  if (candidates.length <= 1) {
    const desktopBtns = page.locator('button').locator('visible=true').filter({
      hasText: /pipeline|weighted|open opps|won|accounts|leads|overdue/i,
    });
    const n = Math.min(await desktopBtns.count(), 12);
    for (let i = 0; i < n; i++) {
      const btn = desktopBtns.nth(i);
      const label = scrub((await btn.innerText()).split('\n')[0] || `btn-${i}`);
      if (candidates.some((c) => c.id === label.slice(0, 40))) continue;
      candidates.push({ id: label.slice(0, 40), locator: btn });
    }
  }

  const results = [];
  const startUrl = page.url();
  for (const c of candidates) {
    const before = page.url();
    await c.locator.click().catch(() => {});
    await page.waitForTimeout(1200);
    const after = page.url();
    const navigated = after !== before;
    results.push({
      tile: c.id,
      before: safeUrl(before),
      after: safeUrl(after),
      navigated,
      dead: !navigated,
    });
    if (navigated) {
      await page.goto(startUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 }).catch(() => {});
      await page.waitForTimeout(1500);
    }
  }
  return results;
}

async function verifyViewport(context, previewUrl, label, size) {
  const page = await context.newPage();
  await page.setViewportSize(size);
  await openDashboard(page, previewUrl);

  const report = {
    label,
    size,
    screenshots: {},
    leads: {},
    fields: {},
    otherTiles: [],
  };

  report.screenshots.dashboard = await shot(page, `dashboard-${label}`);

  // --- Leads KPI navigation ---
  const how = await clickLeadsKpi(page);
  await page.waitForTimeout(2000);
  const afterLeads = page.url();
  report.leads = {
    found: Boolean(how),
    how,
    url: safeUrl(afterLeads),
    navigatedToLeads: /\/leads(\/|\?|$)/i.test(afterLeads),
  };
  report.screenshots.leads = await shot(page, `leads-after-kpi-${label}`);
  report.leads.pass = report.leads.found && report.leads.navigatedToLeads;

  // Back to dashboard for tile audit
  await openDashboard(page, previewUrl);
  report.otherTiles = await auditDashboardTiles(page);
  report.deadTiles = report.otherTiles.filter((t) => t.dead && !/leads/i.test(t.tile));

  // --- Opportunity field parity ---
  await page.goto(new URL('/pipeline', page.url()).toString(), { waitUntil: 'domcontentloaded', timeout: 90_000 }).catch(() => {});
  await page.waitForTimeout(2500);

  const oppLink = page.locator('a[href*="opportunityId"], a[href*="opportunity="], [href*="?opportunity"]').first();
  if (await oppLink.count()) {
    await oppLink.click();
  } else {
    // phone rows often use role=button
    const row = page.locator('[role="button"]').filter({ hasText: /./ }).first();
    if (await row.count()) await row.click().catch(() => {});
  }
  await page.waitForTimeout(3000);
  report.screenshots.opportunity = await shot(page, `opportunity-${label}`);

  // Overview tab
  const overviewTab = page.getByRole('tab', { name: /overview/i })
    .or(page.getByRole('button', { name: /^Overview$/i }))
    .or(page.getByText(/^Overview$/i));
  if (await overviewTab.count()) await overviewTab.first().click().catch(() => {});
  await page.waitForTimeout(1000);

  const fieldChecks = {
    cost: await page.locator('[data-testid="opp-field-cost"], [data-testid="opp-field-value"]').count(),
    internalCost: await page.locator('[data-testid="opp-field-internal-cost"], [data-testid="opp-field-internalCostInr"]').count(),
    internalCostNotes: await page.locator('[data-testid="opp-field-internal-cost-notes"], [data-testid="opp-field-internalCostNotes"]').count(),
    notes: await page.locator('[data-testid="opp-field-notes"]').count(),
    overviewBlock: await page.locator('[data-testid="opp-overview-fields"]').count(),
  };

  // Fallback: visible labels in body text (desktop OverviewTab)
  const body = scrub(await page.locator('body').innerText());
  fieldChecks.labelCost = /value|cost/i.test(body);
  fieldChecks.labelInternalCost = /internal cost/i.test(body);
  fieldChecks.labelNotes = /\bnotes\b/i.test(body);
  fieldChecks.labelComments = /comments/i.test(body);

  // Comments: phone activities tab or desktop timeline
  const activitiesTab = page.locator('[role="tab"]').filter({ hasText: /Activities|Timeline/i }).first();
  if (await activitiesTab.count()) {
    await activitiesTab.click({ timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(1500);
  } else {
    await page.getByText(/^Activities$/i).first().click({ timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(1500);
  }
  fieldChecks.commentsSection = await page.locator('[data-testid="opp-comments-section"], [data-testid="opp-timeline"]').count();
  // Phone activities tab also lists comment body text under a Comments heading
  const afterTabBody = scrub(await page.locator('body').innerText());
  fieldChecks.labelComments = /comments/i.test(afterTabBody) || fieldChecks.labelComments;
  report.screenshots.comments = await shot(page, `comments-${label}`);

  // Notes may be below the first viewport on phone overview — scroll and confirm
  await page.locator('[data-testid="opp-field-notes"], [data-testid="opp-field-notes"]').first()
    .scrollIntoViewIfNeeded().catch(() => {});
  if (await page.locator('[role="tab"]').filter({ hasText: /Overview/i }).count()) {
    await page.locator('[role="tab"]').filter({ hasText: /Overview/i }).first().click().catch(() => {});
    await page.waitForTimeout(800);
    await page.locator('[data-testid="opp-field-notes"]').first().scrollIntoViewIfNeeded().catch(() => {});
  }
  report.screenshots.notes = await shot(page, `notes-${label}`);

  report.fields = fieldChecks;
  report.fields.pass = (
    (fieldChecks.cost > 0 || fieldChecks.labelCost)
    && (fieldChecks.internalCost > 0 || fieldChecks.labelInternalCost)
    && (fieldChecks.notes > 0 || fieldChecks.labelNotes)
    && (fieldChecks.commentsSection > 0 || fieldChecks.labelComments)
  );

  // Documents metadata smoke (existing restore)
  const docsTab = page.getByRole('tab', { name: /documents/i })
    .or(page.getByRole('button', { name: /^Documents$/i }))
    .or(page.getByText(/^Documents$/i));
  if (await docsTab.count()) {
    await docsTab.first().click().catch(() => {});
    await page.waitForTimeout(1500);
    report.documents = {
      previewBtn: await page.locator('[data-testid="document-preview"]').count(),
      openBtn: await page.locator('[data-testid="document-open"]').count(),
      rows: await page.locator('[data-testid="document-row"]').count(),
    };
    report.screenshots.documents = await shot(page, `documents-${label}`);
  }

  report.pass = report.leads.pass && report.fields.pass;
  await page.close();
  return report;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  // Load secrets if present (never print values)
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
    commit: 'd3cf48989b18f516021e0e660bee6f9bcde0c5bb',
    viewports: {},
  };

  report.viewports.phone_390 = await verifyViewport(context, previewUrl, 'phone_390', { width: 390, height: 844 });
  const previewUrl2 = await freshPreviewUrl(context);
  report.viewports.desktop_1440 = await verifyViewport(context, previewUrl2, 'desktop_1440', { width: 1440, height: 900 });

  report.overallPass = Boolean(report.viewports.phone_390?.pass && report.viewports.desktop_1440?.pass);
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    overallPass: report.overallPass,
    phone: {
      pass: report.viewports.phone_390.pass,
      leads: report.viewports.phone_390.leads,
      fieldsPass: report.viewports.phone_390.fields.pass,
      deadTiles: report.viewports.phone_390.deadTiles,
    },
    desktop: {
      pass: report.viewports.desktop_1440.pass,
      leads: report.viewports.desktop_1440.leads,
      fieldsPass: report.viewports.desktop_1440.fields.pass,
      deadTiles: report.viewports.desktop_1440.deadTiles,
    },
  }, null, 2));
  await browser.close();
  process.exitCode = report.overallPass ? 0 : 1;
}

main().catch((e) => {
  console.error(scrub(e?.message || e));
  process.exit(1);
});
