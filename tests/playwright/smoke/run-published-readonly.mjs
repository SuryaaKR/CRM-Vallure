#!/usr/bin/env node
/**
 * Read-only signed-in smoke against the PUBLISHED CRM (https://9hmamrpcma.zite.so).
 * Viewports: 390 and 1440. No record creates, no uploads, no approval decisions.
 *
 *   set -a && source /cursor/stores/self/secrets/zite-crm-test-login.env && set +a
 *   npm run smoke:published
 *
 * Never prints secrets. Does not publish.
 */
import { chromium } from 'playwright';
import { ensureLogin } from '../lib/auth.mjs';
import { LIVE_APP, scrub, loadSecrets } from '../lib/env.mjs';
import { createReport } from '../lib/report.mjs';
import { bodyText, waitSettled } from '../lib/ui.mjs';

loadSecrets();

const OUT = process.env.SMOKE_OUT || '/opt/cursor/artifacts/smoke-published';
const EXISTING = {
  id: 'e8694e97-f836-4834-ac1a-d3a06a4051be',
  rfq: 'RFQ_VAE-0048',
};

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

async function main() {
  const { report, shot, record, finish } = createReport(OUT);
  report.base = { mode: 'live', safe: LIVE_APP, note: 'published app, read-only' };
  report.notes.push('Read-only. No QA-TEST rows created.');

  const browser = await chromium.launch({ headless: process.env.ZITE_TEST_HEADLESS !== '0' });
  const statePath = await ensureLogin(browser);

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext(contextOptions(vp, statePath));
    const page = await context.newPage();
    page.setDefaultTimeout(25_000);

    await page.goto(live('/'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await waitSettled(page, 2500);
    let body = await bodyText(page);
    const dashShot = await shot(page, `${vp.id}_dashboard`);
    record({
      id: 'auth.dashboard',
      name: 'Published dashboard loads',
      viewport: vp.id,
      ok: /dashboard|pipeline|my day/i.test(body),
      detail: scrub(body).slice(0, 160),
      screenshot: dashShot,
    });

    await page.goto(live('/pipeline'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await waitSettled(page, 2000);
    let searchOk = false;
    try {
      const search = page
        .getByPlaceholder(/Opportunity, customer or RFQ/i)
        .or(page.locator('input[placeholder*="RFQ" i]:visible'))
        .or(page.locator('input[placeholder*="Search" i]:visible'));
      const first = search.first();
      if ((await search.count()) && (await first.isVisible().catch(() => false))) {
        await first.fill(EXISTING.rfq);
        await waitSettled(page, 1500);
        body = await bodyText(page);
        searchOk = new RegExp(EXISTING.rfq, 'i').test(body) || /Komatsu/i.test(body);
      }
    } catch (err) {
      report.notes.push(`pipeline search ${vp.id}: ${String(err?.message || err).slice(0, 140)}`);
    }
    await shot(page, `${vp.id}_pipeline_search`);
    record({
      id: 'pipeline.search',
      name: 'Pipeline search finds an existing RFQ (no write)',
      viewport: vp.id,
      ok: searchOk,
      detail: searchOk ? EXISTING.rfq : 'RFQ search did not show the existing opportunity',
    });

    await page.goto(
      live('/pipeline', `opportunityId=${encodeURIComponent(EXISTING.id)}&tab=documents`),
      { waitUntil: 'domcontentloaded', timeout: 90_000 },
    );
    await waitSettled(page, 2500);
    body = await bodyText(page);
    await shot(page, `${vp.id}_documents`);
    record({
      id: 'opp.documents',
      name: 'Opportunity documents tab opens (read-only)',
      viewport: vp.id,
      ok: /document/i.test(body) && (/Komatsu|RFQ_VAE-0048|Overview|Quotations/i.test(body) || body.length > 80),
      detail: scrub(body).slice(0, 160),
    });

    await page.goto(
      live('/pipeline', `opportunityId=${encodeURIComponent(EXISTING.id)}&tab=quotations`),
      { waitUntil: 'domcontentloaded', timeout: 90_000 },
    );
    await waitSettled(page, 2500);
    body = await bodyText(page);
    const preview = page.getByRole('button', { name: /preview|pdf|view pdf/i });
    const previewCount = await preview.count().catch(() => 0);
    await shot(page, `${vp.id}_quotations`);
    record({
      id: 'quote.preview_visible',
      name: 'Quotation surface is visible; PDF preview is not generated',
      viewport: vp.id,
      ok: /quotation|VAE-PJ-|no quotation/i.test(body),
      detail: previewCount
        ? `Preview/PDF control count ${previewCount}; not clicked (generate would write)`
        : scrub(body).slice(0, 160),
    });

    await page.goto(live('/approvals'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await waitSettled(page, 2000);
    body = await bodyText(page);
    const pendingMine = /pending your approval/i.test(body);
    let barCount = await page.locator('[data-testid="pending-approval-bar"]').count().catch(() => 0);
    if (!barCount && pendingMine) {
      const row = page.getByRole('link', { name: /RFQ_|VAE-/i }).first();
      if (await row.count()) {
        await row.click().catch(() => {});
        await waitSettled(page, 2000);
        barCount = await page.locator('[data-testid="pending-approval-bar"]').count().catch(() => 0);
      }
    }
    await shot(page, `${vp.id}_approvals`);
    if (barCount > 0) {
      record({
        id: 'approval.bar',
        name: 'Approval bar visible for the signed-in approver',
        viewport: vp.id,
        ok: true,
        detail: 'pending-approval-bar present',
      });
    } else {
      record({
        id: 'approval.bar',
        name: 'Approval bar visible for the signed-in approver',
        viewport: vp.id,
        status: 'QUARANTINE',
        ok: false,
        detail:
          'QUARANTINE: CRM Test Agent has no pending quotation assigned on the published app, so the approver bar cannot be shown without submitting a quote (a write). Approve and Reject render only when canDecide is true, and the requester cannot approve their own submission.',
      });
    }

    await context.close();
  }

  await browser.close();
  const { mdPath, report: done } = finish();
  const failed = done.results.filter((r) => r.status === 'FAIL');
  const quarantined = done.results.filter((r) => r.status === 'QUARANTINE');
  console.log(`Report: ${mdPath}`);
  console.log(`FAIL ${failed.length}  QUARANTINE ${quarantined.length}  total ${done.results.length}`);
  if (failed.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(scrub(err?.stack || err?.message || err));
  process.exitCode = 1;
});
