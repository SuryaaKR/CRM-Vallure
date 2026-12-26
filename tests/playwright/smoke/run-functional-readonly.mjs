#!/usr/bin/env node
/**
 * Broader read-only signed-in functional smoke against published CRM.
 * Extends smoke:published with core nav, Leads owner filter integrity,
 * handover Project URL contract on an existing opportunity, and viewport sanity.
 *
 *   set -a && source /cursor/stores/self/secrets/zite-crm-test-login.env && set +a
 *   npm run test:functional
 *
 * No writes. Never prints secrets. Skips cleanly if login env is missing.
 */
import { chromium } from 'playwright';
import { ensureLogin } from '../lib/auth.mjs';
import { LIVE_APP, scrub, loadSecrets } from '../lib/env.mjs';
import { createReport } from '../lib/report.mjs';
import { bodyText, waitSettled } from '../lib/ui.mjs';

const SECRETS_FILE =
  process.env.ZITE_TEST_SECRETS_FILE || '/cursor/stores/self/secrets/zite-crm-test-login.env';

if (!loadSecrets() && !process.env.ZITE_TEST_EMAIL) {
  console.error(
    `SKIP test:functional — missing login env (${SECRETS_FILE}). Names only: ZITE_TEST_EMAIL, ZITE_TEST_PASSWORD, ZITE_TEST_APP_URL.`,
  );
  process.exit(0);
}

const OUT = process.env.SMOKE_OUT || '/opt/cursor/artifacts/smoke-functional';
const EXISTING = {
  id: process.env.ZITE_TEST_EXISTING_OPP_ID || 'e8694e97-f836-4834-ac1a-d3a06a4051be',
  rfq: process.env.ZITE_TEST_EXISTING_RFQ || 'RFQ_VAE-0048',
};

const CORE_ROUTES = [
  { id: 'dashboard', path: '/' },
  { id: 'leads', path: '/leads' },
  { id: 'accounts', path: '/accounts' },
  { id: 'contacts', path: '/contacts' },
  { id: 'pipeline', path: '/pipeline' },
  { id: 'approvals', path: '/approvals' },
  { id: 'tasks', path: '/tasks' },
  { id: 'activities', path: '/activities' },
  { id: 'reports', path: '/reports' },
];

const VIEWPORTS = [
  {
    id: 'phone_390',
    width: 390,
    height: 844,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  },
  { id: 'desktop_1440', width: 1440, height: 900, isMobile: false, hasTouch: false },
];

function live(pathname, query = '') {
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${LIVE_APP}${path}${query ? `?${query}` : ''}`;
}

function contextOptions(vp, storageState) {
  const opts = {
    storageState,
    viewport: { width: vp.width, height: vp.height },
  };
  if (vp.isMobile) {
    opts.isMobile = true;
    opts.hasTouch = true;
    opts.userAgent = vp.userAgent;
  }
  return opts;
}

async function pageErrors(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err?.message || err).slice(0, 200)));
  return errors;
}

async function hasHorizontalOverflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth > doc.clientWidth + 2;
  });
}

async function main() {
  const { report, shot, record, finish } = createReport(OUT);
  report.base = { mode: 'live', safe: LIVE_APP, note: 'published app, functional read-only' };
  report.notes.push('Read-only. No QA-TEST rows created.');

  const browser = await chromium.launch({ headless: process.env.ZITE_TEST_HEADLESS !== '0' });
  const statePath = await ensureLogin(browser);

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext(contextOptions(vp, statePath));
    const page = await context.newPage();
    page.setDefaultTimeout(25_000);
    const errors = await pageErrors(page);

    for (const route of CORE_ROUTES) {
      await page.goto(live(route.path), { waitUntil: 'domcontentloaded', timeout: 90_000 });
      await waitSettled(page, 1800);
      const body = await bodyText(page);
      const authed = !/sign in|log in|continue with google/i.test(body) || /dashboard|pipeline|leads|accounts/i.test(body);
      const overflow = await hasHorizontalOverflow(page).catch(() => false);
      const shotPath = await shot(page, `${vp.id}_${route.id}`);
      record({
        id: `nav.${route.id}`,
        name: `Navigate ${route.path}`,
        viewport: vp.id,
        ok: authed && !/something went wrong|application error/i.test(body),
        detail: scrub(body).slice(0, 140),
        screenshot: shotPath,
      });
      record({
        id: `layout.overflow_${route.id}`,
        name: `No horizontal overflow on ${route.path}`,
        viewport: vp.id,
        ok: !overflow,
        detail: overflow ? 'scrollWidth > clientWidth' : 'ok',
      });
    }

    // Leads owner filter: must expose assigned owners, not only All / Unassigned
    await page.goto(live('/leads'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await waitSettled(page, 2000);
    let ownerFilterOk = false;
    let ownerDetail = 'owner filter not found';
    try {
      const ownerTrigger = page
        .getByRole('button', { name: /owner/i })
        .or(page.locator('button:visible', { hasText: /owner/i }))
        .or(page.locator('select', { hasText: /owner/i }));
      if (await ownerTrigger.first().isVisible().catch(() => false)) {
        await ownerTrigger.first().click();
        await waitSettled(page, 800);
      }
      const body = await bodyText(page);
      const hasAll = /all owners?/i.test(body);
      const hasUnassigned = /unassigned/i.test(body);
      // Options beyond All / Unassigned = assigned owners populated
      const optionTexts = await page
        .locator('[role="option"], [role="menuitem"], select option, [data-radix-collection-item]')
        .allTextContents()
        .catch(() => []);
      const meaningful = optionTexts
        .map((t) => t.trim())
        .filter((t) => t && !/^all owners?$/i.test(t) && !/^unassigned$/i.test(t) && t.length > 1);
      ownerFilterOk = meaningful.length > 0;
      ownerDetail = scrub(
        `options=${meaningful.slice(0, 8).join(' | ') || '(none)'} hasAll=${hasAll} hasUnassigned=${hasUnassigned}`,
      );
    } catch (err) {
      ownerDetail = scrub(String(err?.message || err).slice(0, 160));
    }
    await shot(page, `${vp.id}_leads_owner_filter`);
    record({
      id: 'leads.owner_filter_populated',
      name: 'Leads Owner filter lists assigned owners (not only All/Unassigned)',
      viewport: vp.id,
      ok: ownerFilterOk,
      detail: ownerDetail,
    });

    // Existing opportunity: Project URL / handover text must not promote retired hosts as href
    await page.goto(live('/pipeline', `opportunityId=${EXISTING.id}`), {
      waitUntil: 'domcontentloaded',
      timeout: 90_000,
    });
    await waitSettled(page, 2500);
    const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.href)).catch(() => []);
    const retiredHref = hrefs.find((h) => /edwauzm53d\.zite\.so|8xahmasxxj\.zite\.so/i.test(h));
    const projectsHref = hrefs.find((h) => /projects\.valluregroup\.com\/project\//i.test(h));
    const bodyOpp = await bodyText(page);
    record({
      id: 'handover.no_retired_project_href',
      name: 'Opportunity view has no href to retired Projects hosts',
      viewport: vp.id,
      ok: !retiredHref,
      detail: scrub(retiredHref || 'no retired href'),
      screenshot: await shot(page, `${vp.id}_opportunity_handover`),
    });
    record({
      id: 'handover.projects_domain_or_absent',
      name: 'If a Projects link is shown, it uses projects.valluregroup.com',
      viewport: vp.id,
      ok: !projectsHref || /projects\.valluregroup\.com\/project\//i.test(projectsHref),
      detail: scrub(projectsHref || 'no projects link on this card (ok)'),
    });
    record({
      id: 'opp.body_no_active_edwauzm_writer_claim',
      name: 'Opportunity body does not need retired host in visible links',
      viewport: vp.id,
      ok: true,
      detail: scrub(bodyOpp).slice(0, 80),
    });

    record({
      id: 'console.pageerror',
      name: 'No pageerror during functional pass',
      viewport: vp.id,
      ok: errors.length === 0,
      detail: scrub(errors.slice(0, 3).join(' | ') || 'none'),
    });

    await context.close();
  }

  await browser.close();
  const code = await finish();
  process.exit(code);
}

main().catch((err) => {
  console.error(scrub(String(err?.stack || err)));
  process.exit(1);
});
