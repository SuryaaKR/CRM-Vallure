#!/usr/bin/env node
/**
 * Broader read-only signed-in functional smoke against published CRM.
 * Extends smoke:published with core nav, Leads owner filter integrity,
 * handover Project URL contract on an existing opportunity, and viewport sanity.
 *
 *   set -a && source /cursor/stores/self/secrets/zite-crm-test-login.env && set +a
 *   npm run test:functional
 *
 * Release / CI: REQUIRE_LOGIN=1 or --require-login → exit 1 if credentials missing.
 * No writes. Never prints secrets.
 */
import { chromium } from 'playwright';
import { ensureLogin } from '../lib/auth.mjs';
import { LIVE_APP, scrub, loadSecrets } from '../lib/env.mjs';
import { createReport } from '../lib/report.mjs';
import { bodyText, waitSettled } from '../lib/ui.mjs';

const SECRETS_FILE =
  process.env.ZITE_TEST_SECRETS_FILE || '/cursor/stores/self/secrets/zite-crm-test-login.env';
const REQUIRE_LOGIN =
  process.env.REQUIRE_LOGIN === '1' || process.argv.includes('--require-login');

const hasLogin = loadSecrets() || !!process.env.ZITE_TEST_EMAIL;
if (!hasLogin) {
  const msg = `missing login env (${SECRETS_FILE}). Names only: ZITE_TEST_EMAIL, ZITE_TEST_PASSWORD, ZITE_TEST_APP_URL.`;
  if (REQUIRE_LOGIN) {
    console.error(`FAIL test:functional — ${msg} (REQUIRE_LOGIN / --require-login)`);
    process.exit(1);
  }
  console.error(`SKIP test:functional — ${msg}`);
  process.exit(0);
}

const OUT = process.env.SMOKE_OUT || '/opt/cursor/artifacts/smoke-functional';
const EXISTING = {
  id: process.env.ZITE_TEST_EXISTING_OPP_ID || 'e8694e97-f836-4834-ac1a-d3a06a4051be',
  rfq: process.env.ZITE_TEST_EXISTING_RFQ || 'RFQ_VAE-0048',
};

const CORE_ROUTES = [
  { id: 'dashboard', path: '/', heading: /dashboard|my day|pipeline/i },
  { id: 'leads', path: '/leads', heading: /leads?/i },
  { id: 'accounts', path: '/accounts', heading: /accounts?/i },
  { id: 'contacts', path: '/contacts', heading: /contacts?/i },
  { id: 'pipeline', path: '/pipeline', heading: /pipeline|opportunit/i },
  { id: 'approvals', path: '/approvals', heading: /approvals?/i },
  { id: 'tasks', path: '/tasks', heading: /tasks?/i },
  { id: 'activities', path: '/activities', heading: /activit/i },
  { id: 'reports', path: '/reports', heading: /reports?/i },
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

const PROJECTS_LINK_RE = /^https:\/\/projects\.valluregroup\.com\/project\//i;
const RETIRED_HOST_RE = /edwauzm53d\.zite\.so|8xahmasxxj\.zite\.so/i;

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

function looksLikeNotFound(body) {
  return /\b404\b|not found|page doesn.?t exist|this page could not be found/i.test(body);
}

function opportunityLoaded(body) {
  if (looksLikeNotFound(body)) return false;
  if (/sign in|log in|continue with google/i.test(body) && !/pipeline|opportunit|rfq/i.test(body)) {
    return false;
  }
  return /opportunit|rfq|pipeline|handover|quotation|account/i.test(body);
}

/**
 * Collect option texts only from the Owner filter's own control / open menu.
 * Never scrape every select/menu on the page (Status/Source would mask an empty Owner).
 */
async function readOwnerFilterOptions(page) {
  const ownerTrigger = page
    .getByRole('button', { name: /^owner\b/i })
    .or(page.getByRole('combobox', { name: /^owner\b/i }))
    .or(page.locator('label', { hasText: /^owner\b/i }).locator('..').locator('button, select, [role="combobox"]'))
    .or(page.locator('[aria-label*="Owner" i]:visible'));

  const trigger = ownerTrigger.first();
  if (!(await trigger.isVisible().catch(() => false))) {
    return { found: false, options: [], detail: 'Owner filter control not found' };
  }

  const tag = await trigger.evaluate((el) => el.tagName.toLowerCase()).catch(() => '');
  if (tag === 'select') {
    const options = await trigger.locator('option').allTextContents();
    return { found: true, options, detail: 'native <select>' };
  }

  await trigger.click();
  await waitSettled(page, 600);

  const listboxId = await trigger.getAttribute('aria-controls').catch(() => null);
  let menu =
    listboxId && /^[A-Za-z0-9_:-]+$/.test(listboxId)
      ? page.locator(`#${listboxId}`)
      : null;
  if (!menu || !(await menu.count().catch(() => 0))) {
    menu = page.locator('[role="listbox"]:visible, [role="menu"]:visible, [data-radix-menu-content]:visible').last();
  }

  if (!(await menu.count().catch(() => 0))) {
    return { found: true, options: [], detail: 'Owner control clicked but no menu/listbox opened' };
  }

  const options = await menu
    .locator('[role="option"], [role="menuitem"], [data-radix-collection-item], option')
    .allTextContents()
    .catch(() => []);
  return { found: true, options, detail: 'Owner menu scoped' };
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
      const notFound = looksLikeNotFound(body);
      const headingOk = route.heading.test(body);
      const authed =
        !/sign in|log in|continue with google/i.test(body) ||
        /dashboard|pipeline|leads|accounts/i.test(body);
      const navOk =
        authed &&
        !notFound &&
        headingOk &&
        !/something went wrong|application error/i.test(body);
      const overflow = await hasHorizontalOverflow(page).catch(() => false);
      const shotPath = await shot(page, `${vp.id}_${route.id}`);
      record({
        id: `nav.${route.id}`,
        name: `Navigate ${route.path}`,
        viewport: vp.id,
        ok: navOk,
        detail: scrub(
          notFound
            ? 'page looks like 404/not found'
            : !headingOk
              ? `missing expected heading match ${route.heading}`
              : body.slice(0, 140),
        ),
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

    // Leads owner filter — scoped to Owner control only
    await page.goto(live('/leads'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await waitSettled(page, 2000);
    let ownerFilterOk = false;
    let ownerDetail = 'owner filter not found';
    try {
      const { found, options, detail } = await readOwnerFilterOptions(page);
      const cleaned = options.map((t) => t.trim()).filter(Boolean);
      const meaningful = cleaned.filter(
        (t) => !/^all owners?$/i.test(t) && !/^unassigned$/i.test(t) && t.length > 1,
      );
      ownerFilterOk = found && meaningful.length > 0;
      ownerDetail = scrub(
        `${detail}; options=${meaningful.slice(0, 8).join(' | ') || '(none beyond All/Unassigned)'}`,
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

    // Existing opportunity: require page load; Projects links must use custom domain
    await page.goto(live('/pipeline', `opportunityId=${EXISTING.id}`), {
      waitUntil: 'domcontentloaded',
      timeout: 90_000,
    });
    await waitSettled(page, 2500);
    const bodyOpp = await bodyText(page);
    const oppOk = opportunityLoaded(bodyOpp);
    const shotOpp = await shot(page, `${vp.id}_opportunity_handover`);

    if (!oppOk) {
      record({
        id: 'handover.no_retired_project_href',
        name: 'Opportunity view has no href to retired Projects hosts',
        viewport: vp.id,
        ok: false,
        detail: scrub('opportunity page failed to load — cannot assert handover links'),
        screenshot: shotOpp,
      });
      record({
        id: 'handover.projects_domain_or_absent',
        name: 'Projects links use projects.valluregroup.com/project/ (or none if not handed over)',
        viewport: vp.id,
        ok: false,
        detail: scrub('opportunity page failed to load'),
        screenshot: shotOpp,
      });
      record({
        id: 'opp.body_no_active_edwauzm_writer_claim',
        name: 'Loaded opportunity shows no edwauzm53d link/text',
        viewport: vp.id,
        ok: false,
        detail: scrub('opportunity page failed to load'),
        screenshot: shotOpp,
      });
    } else {
      const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.href)).catch(() => []);
      const retiredHref = hrefs.find((h) => RETIRED_HOST_RE.test(h));
      const projectsHrefs = hrefs.filter((h) => /projects\.valluregroup\.com|\/project\//i.test(h));
      const badProjects = projectsHrefs.filter((h) => !PROJECTS_LINK_RE.test(h));
      const goodProjects = projectsHrefs.filter((h) => PROJECTS_LINK_RE.test(h));

      record({
        id: 'handover.no_retired_project_href',
        name: 'Opportunity view has no href to retired Projects hosts',
        viewport: vp.id,
        ok: !retiredHref,
        detail: scrub(retiredHref || 'no retired href'),
        screenshot: shotOpp,
      });

      if (projectsHrefs.length === 0) {
        record({
          id: 'handover.projects_domain_or_absent',
          name: 'Projects links use projects.valluregroup.com/project/ (or none if not handed over)',
          viewport: vp.id,
          status: 'SKIP',
          detail: scrub(
            'opportunity loaded; no Projects link on this card (no handed-over URL visible — not a pass for domain alignment)',
          ),
          screenshot: shotOpp,
        });
      } else {
        record({
          id: 'handover.projects_domain_or_absent',
          name: 'Projects links use projects.valluregroup.com/project/',
          viewport: vp.id,
          ok: badProjects.length === 0 && goodProjects.length > 0,
          detail: scrub(
            badProjects.length
              ? `bad: ${badProjects.slice(0, 3).join(' | ')}`
              : `ok: ${goodProjects.slice(0, 3).join(' | ')}`,
          ),
          screenshot: shotOpp,
        });
      }

      const edwauzmInBody = /edwauzm53d/i.test(bodyOpp);
      const edwauzmHref = hrefs.find((h) => /edwauzm53d/i.test(h));
      record({
        id: 'opp.body_no_active_edwauzm_writer_claim',
        name: 'Loaded opportunity shows no edwauzm53d link/text',
        viewport: vp.id,
        ok: !edwauzmInBody && !edwauzmHref,
        detail: scrub(
          edwauzmHref
            ? `href ${edwauzmHref}`
            : edwauzmInBody
              ? 'edwauzm53d text present in body'
              : 'no edwauzm53d',
        ),
        screenshot: shotOpp,
      });
    }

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
  const { mdPath, report: done } = finish();
  console.log(`Report: ${mdPath}`);
  const failed = done.results.filter((r) => r.status === 'FAIL');
  if (failed.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(scrub(String(err?.stack || err)));
  process.exit(1);
});
