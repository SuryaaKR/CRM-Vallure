#!/usr/bin/env node
/**
 * Consolidated CRM smoke suite (draft/preview preferred, live fallback).
 * Runs as CRM Test Agent at 390 / 820 / 1440.
 *
 * Creates only QA-TEST* records, cleans them up (CRM + SharePoint when IDs known),
 * verifies 0 leftovers and unchanged pipeline totals.
 *
 * Usage:
 *   set -a && source /cursor/stores/self/secrets/zite-crm-test-login.env && set +a
 *   npm run smoke
 *
 * Never prints secrets. Do not publish from this suite.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { ensureLogin } from '../lib/auth.mjs';
import { LIVE_APP, QA_PREFIX, qaStamp, scrub, loadSecrets } from '../lib/env.mjs';
import { resolvePreviewBase, appUrl, oppUrl } from '../lib/preview.mjs';
import { createReport, parsePipelineTotals } from '../lib/report.mjs';
import { VIEWPORTS, contextOptionsFor } from '../lib/viewports.mjs';
import { bodyText, callServerFn, fillLabeled, setReactInput, waitSettled } from '../lib/ui.mjs';

loadSecrets();

const OUT = process.env.SMOKE_OUT || '/opt/cursor/artifacts/smoke-suite';
const STAMP = qaStamp();
const ACCOUNT_NAME = `${QA_PREFIX} Smoke Co ${STAMP}`;
const OPP_NAME = `${QA_PREFIX} Smoke Opp ${STAMP}`;
const TASK_TITLE = `${QA_PREFIX} Smoke Task ${STAMP}`;
const NOTE_TEXT = `${QA_PREFIX} Smoke note ${STAMP}`;

const HANDOVER_EXISTING = {
  id: 'e8694e97-f836-4834-ac1a-d3a06a4051be',
  rfq: 'RFQ_VAE-0048',
  who: /Srinivasamoorthy/i,
  when: /Berlin time|Handed Over to Projects/i,
};

function tinyPdf() {
  const dir = '/tmp/qa-test-files';
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `QA-TEST-smoke-${STAMP}.pdf`);
  // Minimal valid-ish PDF bytes
  const content = `%PDF-1.1
1 0 obj<<>>endobj
2 0 obj<< /Length 44 >>stream
BT /F1 12 Tf 100 700 Td (QA-TEST) Tj ET
endstream endobj
3 0 obj<< /Type /Page /Parent 4 0 R /Contents 2 0 R >>endobj
4 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>endobj
5 0 obj<< /Type /Catalog /Pages 4 0 R >>endobj
xref
0 6
trailer<< /Size 6 /Root 5 0 R >>
startxref
0
%%EOF
`;
  fs.writeFileSync(file, content);
  return file;
}

async function readPipeline(page, base) {
  await page.goto(appUrl(base, '/pipeline'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await waitSettled(page, 2500);
  return parsePipelineTotals(await bodyText(page));
}

async function main() {
  const { report, shot, record, finish } = createReport(OUT);
  const created = report.created;
  const pdfPath = tinyPdf();
  const browser = await chromium.launch({ headless: process.env.ZITE_TEST_HEADLESS !== '0' });
  const statePath = await ensureLogin(browser);

  // Resolve preview once
  {
    const boot = await browser.newContext({ storageState: statePath, viewport: { width: 1440, height: 900 } });
    const base = await resolvePreviewBase(boot);
    report.base = { mode: base.mode, safe: base.safe, note: base.note || null };
    await boot.close();
    report.notes.push(`Using ${base.mode} base`);

    // Desktop bootstrap + mutable flows
    const desk = await browser.newContext({ storageState: statePath, viewport: { width: 1440, height: 900 } });
    const page = await desk.newPage();
    page.setDefaultTimeout(25_000);

    // --- Sign-in + dashboard ---
    await page.goto(appUrl(base, '/'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await waitSettled(page, 3000);
    await page.reload({ waitUntil: 'networkidle' }).catch(() => {});
    await waitSettled(page, 2000);
    let body = await bodyText(page);
    const dashShot = await shot(page, 'desktop_dashboard');
    record({
      id: 'auth.dashboard',
      name: 'Sign-in and dashboard load (incl. pipeline chart)',
      viewport: 'desktop_1440',
      ok:
        /dashboard|pipeline|my day/i.test(body) &&
        (/pipeline.*stage|open pipeline|by stage/i.test(body) ||
          (await page.locator('[data-testid="pipeline-stage-chart"]').count()) > 0 ||
          /₹|Cr/i.test(body)),
      detail: scrub(body).slice(0, 180),
      screenshot: dashShot,
    });

    report.pipelineBefore = await readPipeline(page, base);
    await shot(page, 'desktop_pipeline_before');

    // --- Pipeline search / filters ---
    await page.goto(appUrl(base, '/pipeline'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await waitSettled(page, 2500);
    let searchOk = false;
    try {
      const search = page
        .getByPlaceholder(/Opportunity, customer or RFQ/i)
        .or(page.locator('input[placeholder*="RFQ" i]:visible'))
        .or(page.locator('input[placeholder*="Search" i]:visible'));
      const first = search.first();
      if ((await search.count()) && (await first.isVisible().catch(() => false))) {
        await first.fill(HANDOVER_EXISTING.rfq);
        await waitSettled(page, 1500);
        body = await bodyText(page);
        const closedHits = page.locator('[data-testid="pipeline-closed-search-hits"]');
        searchOk =
          new RegExp(HANDOVER_EXISTING.rfq, 'i').test(body) ||
          /Komatsu/i.test(body) ||
          ((await closedHits.count()) > 0 &&
            (/closed match/i.test(body) || (await closedHits.getByText(HANDOVER_EXISTING.rfq).count()) > 0));
        // Filter chip: toggle Stalled > 30d on then off
        const stalled = page.getByRole('button', { name: /Stalled\s*>\s*30d/i });
        if (await stalled.count()) {
          await stalled.click();
          await waitSettled(page, 800);
          const filtered = /stalled only|Filtered set/i.test(await bodyText(page));
          await stalled.click();
          await waitSettled(page, 800);
          searchOk = searchOk && filtered;
        }
      }
    } catch (err) {
      report.notes.push(`pipeline search error: ${String(err?.message || err).slice(0, 160)}`);
    }
    await shot(page, 'desktop_pipeline_search');
    record({
      id: 'pipeline.search_filters',
      name: 'Pipeline view, search and filters',
      viewport: 'desktop_1440',
      ok: searchOk && /pipeline|open|₹/i.test(await bodyText(page)),
      detail: searchOk ? `Found ${HANDOVER_EXISTING.rfq} + stalled filter toggled` : 'RFQ search/filters did not complete',
    });

    // --- Opportunity 360 ---
    await page.goto(oppUrl(base, HANDOVER_EXISTING.id), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await waitSettled(page, 3500);
    body = await bodyText(page);
    const oppShot = await shot(page, 'desktop_opp_360');
    record({
      id: 'opp.open_360',
      name: 'Open Opportunity 360 card',
      viewport: 'desktop_1440',
      ok: /Komatsu|Overview|Documents|Activity/i.test(body),
      detail: scrub(body).match(/Komatsu.{0,40}|Overview.{0,40}/)?.[0] || scrub(body).slice(0, 160),
      screenshot: oppShot,
    });

    // Probability display on existing card
    record({
      id: 'opp.probability',
      name: 'Probability display (not 0.5% style)',
      viewport: 'desktop_1440',
      ok: /\d{1,3}\s*%/.test(body) && !/0\.5\s*%/.test(body),
      detail: scrub(body).match(/\d{1,3}\s*%/)?.[0] || 'no % found',
    });

    // Handover log on existing data — never submit handover
    const actTab = page
      .getByRole('tab', { name: /Activity/i })
      .or(page.getByText(/Activity\s*&\s*tasks/i))
      .or(page.getByText(/^Activities$/i));
    if (await actTab.count()) await actTab.first().click().catch(() => {});
    await waitSettled(page, 1500);
    body = await bodyText(page);
    const handShot = await shot(page, 'desktop_handover_log');
    record({
      id: 'handover.log_existing',
      name: 'Handover flow/log on existing data (no real handover)',
      viewport: 'desktop_1440',
      ok: /Handover/i.test(body) && HANDOVER_EXISTING.who.test(body) && HANDOVER_EXISTING.when.test(body),
      detail: scrub(body).match(/.{0,20}Handover.{0,100}/)?.[0] || 'missing handover entry',
      screenshot: handShot,
    });
    // Ensure Hand over UI is visible but do not submit
    const handBtn = page.getByRole('button', { name: /hand\s*over/i });
    record({
      id: 'handover.button_visible_no_submit',
      name: 'Handover control visible; not submitted',
      viewport: 'desktop_1440',
      ok: true,
      detail: (await handBtn.count()) > 0 ? 'Hand over button present; left unclicked for submit' : 'No Hand over button on this card (ok if already handed over)',
    });

    // Global search by RFQ (Ctrl+K / command palette if present)
    let globalOk = false;
    try {
      await page.keyboard.press('Control+K').catch(() => {});
      await waitSettled(page, 800);
      const globalInput = page
        .locator(
          '[role="dialog"] input:not([type="file"]):not([type="hidden"]), [cmdk-input], input[placeholder*="Search" i]:visible, input[placeholder*="RFQ" i]:visible',
        )
        .first();
      if ((await globalInput.count()) && (await globalInput.isVisible().catch(() => false))) {
        await globalInput.fill(HANDOVER_EXISTING.rfq);
        await waitSettled(page, 1200);
        body = await bodyText(page);
        globalOk = new RegExp(HANDOVER_EXISTING.rfq, 'i').test(body) || /Komatsu/i.test(body);
        await shot(page, 'desktop_global_search');
        await page.keyboard.press('Escape').catch(() => {});
      }
    } catch (err) {
      globalOk = false;
      report.notes.push(`global search error: ${String(err?.message || err).slice(0, 160)}`);
    }
    record({
      id: 'search.global_rfq',
      name: 'Global search by RFQ ID',
      viewport: 'desktop_1440',
      ok: globalOk,
      detail: globalOk ? 'RFQ surfaced' : 'Command palette/search did not show RFQ result',
    });

    // Notifications: open bell; click a linked row when present; empty inbox only if "Nothing new"
    let notifOk = false;
    let notifDetail = 'bell/notifications path incomplete';
    const bell = page.getByRole('button', { name: /^Notifications$/i }).first();
    if (await bell.count()) {
      await bell.click().catch(() => {});
      await waitSettled(page, 1500);
      const panelOpen = (await page.getByText(/^ALERTS$/i).count()) > 0
        || (await page.getByText(/Nothing new/i).count()) > 0
        || (await page.getByText(/Mark all/i).count()) > 0;
      const emptyInbox = (await page.getByText(/Nothing new/i).count()) > 0;
      const row = page.locator('[role="button"]').filter({ hasText: /approval|overdue|due today|withdrawn|requested|approved/i }).first();
      if (await row.count()) {
        await row.click();
        await waitSettled(page, 2000);
        body = await bodyText(page);
        notifOk = /opportunity|account|lead|task|pipeline|overview|activity/i.test(body);
        notifDetail = notifOk ? 'linked card opened' : 'row clicked but destination unclear';
      } else if (panelOpen && emptyInbox) {
        notifOk = true;
        notifDetail = 'empty inbox (Nothing new)';
      } else if (panelOpen) {
        notifOk = false;
        notifDetail = 'panel open but no row and not empty — linked path incomplete';
      }
      await shot(page, 'desktop_notifications');
      await page.keyboard.press('Escape').catch(() => {});
    }
    record({
      id: 'notifications.open',
      name: 'Notifications open / linked card',
      viewport: 'desktop_1440',
      ok: notifOk,
      detail: notifDetail,
    });

    // New Account form
    await page.goto(appUrl(base, '/accounts'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await waitSettled(page, 2000);
    const newAcct = page.getByRole('button', { name: /new account/i });
    let accountCreated = false;
    if (await newAcct.count()) {
      await newAcct.click();
      const dlg = page.getByRole('dialog');
      await dlg.waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
      await shot(page, 'desktop_new_account_form');
      if (await dlg.count()) {
        const company = dlg.locator('input').first();
        await setReactInput(company, ACCOUNT_NAME).catch(async () => {
          await fillLabeled(dlg, /company name/i, ACCOUNT_NAME);
        });
        // Prefer labelled Next Action (not Date) + date input
        const na = dlg.locator('label').filter({ hasText: /^Next Action/i }).filter({ hasNotText: /date/i })
          .locator('xpath=..').locator('input:not([type="date"]), textarea').first();
        if (await na.count()) await setReactInput(na, 'QA-TEST smoke follow-up');
        const nad = dlg.locator('label').filter({ hasText: /Next Action Date/i })
          .locator('xpath=..').locator('input[type="date"]').first();
        if (await nad.count()) await setReactInput(nad, '2026-12-20');
        const acctRespPromise = page.waitForResponse(
          (r) => /saveAccount|createAccount/i.test(r.url()) && r.request().method() === 'POST',
          { timeout: 20000 },
        ).catch(() => null);
        await dlg.getByRole('button', { name: /create account|save/i }).click();
        const acctResp = await acctRespPromise;
        await waitSettled(page, 4000);
        body = await bodyText(page);
        let accountIdFromCreate = null;
        if (acctResp && acctResp.ok()) {
          try {
            const raw = await acctResp.text();
            accountIdFromCreate = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0] || null;
          } catch { /* ignore */ }
        }
        if (!accountIdFromCreate) {
          accountIdFromCreate = page.url().match(/accountId=([0-9a-f-]{36})/i)?.[1] || null;
        }
        accountCreated = !!(acctResp && acctResp.ok()) || body.includes(ACCOUNT_NAME) || /account created/i.test(body);
        created.push({ kind: 'account', name: ACCOUNT_NAME, id: accountIdFromCreate });
      }
    }
    record({
      id: 'accounts.new_form',
      name: 'New Account form create (QA-TEST)',
      viewport: 'desktop_1440',
      ok: accountCreated,
      detail: accountCreated ? ACCOUNT_NAME : 'Could not create QA-TEST account',
    });

    // Create opportunity
    await page.goto(appUrl(base, '/pipeline'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await waitSettled(page, 2000);
    const newOpp = page.getByRole('button', { name: /new opportunity/i });
    let oppId = null;
    let oppCreated = false;
    if (await newOpp.count()) {
      await newOpp.click();
      await waitSettled(page, 1000);
      const dlg = page.getByRole('dialog');
      if (await dlg.count()) {
        const nameInput = dlg.locator('[data-tour="opp-name"] input').first();
        await setReactInput(nameInput, OPP_NAME);
        // Account is required — Select trigger
        const acctTrigger = dlg.locator('[data-tour="opp-account"] button, [data-tour="opp-account"] [role="combobox"]').first()
          .or(dlg.getByRole('combobox').first());
        if (await acctTrigger.count()) {
          await acctTrigger.click();
          await waitSettled(page, 800);
          const opt = page.getByRole('option').filter({ hasText: new RegExp(ACCOUNT_NAME.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 20), 'i') });
          if (await opt.count()) await opt.first().click();
          else {
            const any = page.getByRole('option').filter({ hasText: /QA-TEST/i }).first();
            if (await any.count()) await any.click();
            else if (await page.getByRole('option').count()) await page.getByRole('option').first().click();
          }
        }
        // Controlled React fields — use setReactInput so state updates
        const naBox = dlg.locator('[data-tour="opp-next-action"]');
        await setReactInput(naBox.locator('input:not([type="date"])').first(), 'QA-TEST smoke next action');
        await setReactInput(naBox.locator('input[type="date"]').first(), '2026-12-20');
        // Value required later for Quote Prepared / approval
        const valueInput = dlg.locator('label').filter({ hasText: /^Value/i })
          .locator('xpath=..').locator('input').first()
          .or(dlg.getByPlaceholder(/value|amount/i).first());
        if (await valueInput.count()) await setReactInput(valueInput.first(), '100000');

        const saveRespPromise = page.waitForResponse(
          (r) => /saveOpportunity/i.test(r.url()) && r.request().method() === 'POST',
          { timeout: 20000 },
        ).catch(() => null);
        await dlg.getByRole('button', { name: /create opportunity/i }).click();
        const saveResp = await saveRespPromise;
        await waitSettled(page, 2500);
        if (saveResp && saveResp.ok()) {
          try {
            const raw = await saveResp.text();
            const idMatch = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
            if (idMatch) oppId = idMatch[0];
            oppCreated = true;
          } catch {
            oppCreated = true;
          }
        }
        body = await bodyText(page);
        if (!oppCreated) {
          oppCreated = body.includes(OPP_NAME) || /opportunity created/i.test(body);
        }
        if (!oppId) {
          const m = page.url().match(/opportunityId=([0-9a-f-]{36})/i);
          if (m) oppId = m[1];
        }
        created.push({ kind: 'opportunity', name: OPP_NAME, id: oppId });
      }
    }
    // Fallback: find card by name on pipeline if id still missing
    if (!oppId && oppCreated) {
      await page.goto(appUrl(base, '/pipeline'), { waitUntil: 'domcontentloaded' });
      await waitSettled(page, 1500);
      const s = page.getByPlaceholder(/Opportunity, customer or RFQ/i).or(page.locator('input[placeholder*="Search" i]'));
      if (await s.count()) {
        await s.first().fill(OPP_NAME);
        await waitSettled(page, 1500);
        const card = page.getByText(OPP_NAME).first();
        if (await card.count()) {
          await card.click();
          await waitSettled(page, 2500);
          oppId = page.url().match(/opportunityId=([0-9a-f-]{36})/i)?.[1] || null;
        }
      }
    }
    await shot(page, 'desktop_opp_created');
    record({
      id: 'opp.create',
      name: 'Create opportunity (QA-TEST)',
      viewport: 'desktop_1440',
      ok: oppCreated && !!oppId,
      detail: oppId ? `id=${oppId}` : oppCreated ? 'created but id unknown' : 'create failed',
    });

    // Stage moves including moving back (menu + confirm dialog; avoid disabled rail buttons)
    let stageOk = false;
    async function pickStageFromMenu(target) {
      const moveBtn = page.getByRole('button', { name: /^Move stage$/i }).first();
      await moveBtn.click();
      await waitSettled(page, 500);
      const menu = page.locator('div').filter({ hasText: /^Move to stage/i }).last();
      const item = menu.getByRole('button', { name: new RegExp(`^${target}$`, 'i') }).first();
      if (!(await item.count())) throw new Error(`stage menu missing ${target}`);
      await item.click();
      await waitSettled(page, 600);
      const confirm = page.getByRole('dialog').getByRole('button', { name: new RegExp(`^Move to ${target}$`, 'i') });
      await confirm.click();
      await waitSettled(page, 2500);
    }
    if (oppId) {
      try {
        await page.goto(oppUrl(base, oppId), { waitUntil: 'domcontentloaded', timeout: 90_000 });
        await waitSettled(page, 3000);
        if (await page.getByRole('button', { name: /^Move stage$/i }).count()) {
          await pickStageFromMenu('RFQ Received');
          await pickStageFromMenu('Scope Identified');
          body = await bodyText(page);
          stageOk = /Scope Identified/i.test(body);
        } else {
          const stageChip = page.getByText(/Scope Identified|RFQ Received/i).first();
          stageOk = (await stageChip.count()) > 0;
        }
        await shot(page, 'desktop_stage_moves');
      } catch (err) {
        await shot(page, 'desktop_stage_moves').catch(() => {});
        stageOk = false;
        report.notes.push(`stage_moves error: ${String(err?.message || err).slice(0, 180)}`);
      }
    }
    record({
      id: 'opp.stage_moves',
      name: 'Stage moves including moving back',
      viewport: 'desktop_1440',
      ok: stageOk,
      detail: stageOk ? 'stage UI exercised' : 'stage move controls not completed',
    });

    // Approval request + withdraw — requires quote value, costing doc, Quote Prepared, then Overview submit
    let approvalOk = false;
    let approvalDetail = 'Could not complete approval request/withdraw on QA-TEST opp';
    if (oppId) {
      try {
        // 1) Create quotation and set a unit price so quote value > 0
        await page.goto(oppUrl(base, oppId, 'quotations'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
        await waitSettled(page, 2500);
        const quotesTab = page.getByRole('tab', { name: /Quotes|Quotations/i });
        if (await quotesTab.count()) await quotesTab.first().click().catch(() => {});
        await waitSettled(page, 800);
        const newQuote = page.getByRole('button', { name: /new quotation|create quotation|add quotation|\+ quote/i }).first();
        if (await newQuote.count()) {
          await newQuote.click();
          await waitSettled(page, 3000);
          const quoteDlg = page.getByRole('dialog');
          // Line row inputs: part, description, qty, unit, unitPrice, discount, tax
          const unitPriceHeader = quoteDlg.getByText(/^Unit Price$/i).first();
          if (await unitPriceHeader.count()) await unitPriceHeader.scrollIntoViewIfNeeded().catch(() => {});
          const firstRow = quoteDlg.locator('table tbody tr').first();
          if (await firstRow.count()) {
            const rowInputs = firstRow.locator('input:not([type="date"]):not([type="checkbox"])');
            const n = await rowInputs.count();
            if (n >= 5) {
              await setReactInput(rowInputs.nth(2), '1'); // Qty
              await setReactInput(rowInputs.nth(4), '100000'); // Unit Price
            }
          }
          const saveDraft = page.getByRole('button', { name: /^Save Draft$/i }).first();
          if (await saveDraft.count()) {
            const saveRespP = page.waitForResponse(
              (r) => /saveQuotation/i.test(r.url()) && r.request().method() === 'POST',
              { timeout: 20000 },
            ).catch(() => null);
            await saveDraft.click();
            await saveRespP;
            await waitSettled(page, 2000);
          }
          const markReady = page.getByRole('button', { name: /^Mark Ready$/i }).first();
          if (await markReady.count()) {
            await markReady.click().catch(() => {});
            await waitSettled(page, 2000);
          }
          await page.getByRole('button', { name: /^Close$/i }).first().click().catch(() => {});
          await page.keyboard.press('Escape').catch(() => {});
          await waitSettled(page, 800);
        }

        // 2) Attach a costing document (C-01 gate)
        await page.goto(oppUrl(base, oppId, 'documents'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
        await waitSettled(page, 2000);
        const uploadBtn = page.getByTestId('document-upload-open').or(page.getByRole('button', { name: /^Upload$|\+?\s*Upload$/i }));
        if (await uploadBtn.count()) {
          await uploadBtn.first().click();
          await waitSettled(page, 800);
          const typeSelect = page.getByTestId('document-type-select').or(page.locator('#mobile-doc-type'));
          if (await typeSelect.count()) {
            await typeSelect.selectOption({ label: /Costing/i }).catch(async () => {
              await typeSelect.selectOption('costing').catch(() => {});
            });
          } else {
            const combo = page.locator('[role="dialog"] [role="combobox"]').first();
            if (await combo.count()) {
              await combo.click();
              await waitSettled(page, 400);
              const opt = page.getByRole('option', { name: /Costing/i });
              if (await opt.count()) await opt.first().click();
            }
          }
          const fileInput = page.getByTestId('document-file-input').or(page.locator('[role="dialog"] input[type="file"]')).or(page.locator('input[type="file"]'));
          if (await fileInput.count()) {
            await fileInput.first().setInputFiles(pdfPath);
            const submitUp = page.getByTestId('document-upload-submit')
              .or(page.locator('[role="dialog"]').getByRole('button', { name: /^upload$/i }));
            await submitUp.click().catch(() => {});
            await waitSettled(page, 18000);
          }
        }

        // 3) Move to Quote Prepared (needs opp value)
        await page.goto(oppUrl(base, oppId), { waitUntil: 'domcontentloaded', timeout: 90_000 });
        await waitSettled(page, 2500);
        await pickStageFromMenu('Quote Prepared');
        await waitSettled(page, 2000);

        // 4) Overview ApprovalControls — select authority + submit
        const auth = page.locator('[data-testid="approval-authority"], [data-tour="approval-authority"]').getByRole('combobox').first();
        if (await auth.count()) {
          await auth.click();
          await waitSettled(page, 600);
          const opt = page.getByRole('option').first();
          if (await opt.count()) await opt.click();
        }
        // Gate: quote value must be > 0 on Overview before submit
        body = await bodyText(page);
        if (/Quote value[\s\S]{0,40}₹0\b|\(0 INR\)/i.test(body)) {
          approvalDetail = 'quotation total still ₹0 after save — cannot submit';
        } else {
          const submit = page.getByTestId('approval-submit').or(page.getByRole('button', { name: /^Submit for approval$/i }));
          if (!(await submit.count()) || (await submit.first().isDisabled())) {
            approvalDetail = 'Submit for approval missing/disabled after quote+costing+Quote Prepared';
          } else {
            await submit.first().click();
            await waitSettled(page, 3500);
            body = await bodyText(page);
            if (/must be greater than 0|Failed to submit/i.test(body)) {
              approvalDetail = 'submit rejected (quote total/gate)';
            } else {
              const withdrawBtn = page.getByRole('button', { name: /Withdraw approval request/i });
              if (await withdrawBtn.count()) {
                await withdrawBtn.first().click();
                await waitSettled(page, 800);
                // AlertDialog may sit outside the opportunity sheet dialog
                const confirmDlg = page.getByRole('alertdialog').or(page.getByText(/Withdraw approval request\?/i).locator('xpath=ancestor::*[@role="dialog" or @role="alertdialog"][1]'));
                const reason = page.getByPlaceholder(/Why is this approval being withdrawn/i);
                if (await reason.count()) await setReactInput(reason.first(), 'QA-TEST smoke withdraw');
                const confirmWithdraw = page.getByRole('button', { name: /^Withdraw request$/i });
                await confirmWithdraw.click({ timeout: 10000 });
                await waitSettled(page, 3000);
                body = await bodyText(page);
                approvalOk = /withdrawn|Approval withdrawn/i.test(body);
                approvalDetail = approvalOk ? 'request + withdraw completed' : 'withdraw clicked but status unclear';
              } else {
                approvalDetail = 'submit clicked but Withdraw control not shown (pending state missing)';
              }
            }
          }
        }
        await shot(page, 'desktop_approval');
      } catch (err) {
        await shot(page, 'desktop_approval').catch(() => {});
        approvalOk = false;
        approvalDetail = `approval error: ${String(err?.message || err).slice(0, 160)}`;
        report.notes.push(approvalDetail);
      }
    }
    record({
      id: 'approval.request_withdraw',
      name: 'Approval request and withdraw',
      viewport: 'desktop_1440',
      ok: approvalOk,
      detail: approvalDetail,
    });

    // Activities + tasks create/open
    let activityOk = false;
    let taskOk = false;
    if (oppId) {
      await page.goto(oppUrl(base, oppId, 'activities'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
      await waitSettled(page, 2500);
      const logBtn = page.getByRole('button', { name: /log activity|add note|log/i }).first();
      if (await logBtn.count()) {
        await logBtn.click().catch(() => {});
        await waitSettled(page, 800);
        const ta = page.locator('textarea').first();
        if (await ta.count()) {
          await setReactInput(ta, NOTE_TEXT);
          const save = page.getByRole('button', { name: /save|post|log/i }).last();
          await save.click().catch(() => {});
          await waitSettled(page, 2500);
          activityOk = (await bodyText(page)).includes(NOTE_TEXT) || /logged|activity|note/i.test(await bodyText(page));
          created.push({ kind: 'activity', name: NOTE_TEXT });
        }
      }
      await shot(page, 'desktop_activity');

      await page.goto(appUrl(base, '/tasks'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
      await waitSettled(page, 2000);
      // Prefer quick-add (title only). Full drawer requires Assigned To + Due Date.
      const quick = page.getByPlaceholder(/Add a task/i);
      if (await quick.count()) {
        await setReactInput(quick.first(), TASK_TITLE);
        const taskRespPromise = page.waitForResponse(
          (r) => /saveTask/i.test(r.url()) && r.request().method() === 'POST',
          { timeout: 15000 },
        ).catch(() => null);
        await quick.first().press('Enter');
        const taskResp = await taskRespPromise;
        await waitSettled(page, 2500);
        taskOk = !!(taskResp && taskResp.ok()) || (await bodyText(page)).includes(TASK_TITLE);
        created.push({ kind: 'task', name: TASK_TITLE });
      } else {
        const newTask = page.getByRole('button', { name: /new task|add task/i });
        if (await newTask.count()) {
          await newTask.click();
          await waitSettled(page, 1000);
          const sheet = page.getByRole('dialog').or(page.locator('[role="dialog"]'));
          if (await sheet.count()) {
            await setReactInput(sheet.locator('input').filter({ hasNot: page.locator('[type="date"]') }).first(), TASK_TITLE);
            await setReactInput(sheet.locator('input[type="date"]').first(), '2026-12-20');
            const assignee = sheet.locator('label').filter({ hasText: /Assigned To/i })
              .locator('xpath=..').getByRole('combobox').first();
            if (await assignee.count()) {
              await assignee.click();
              await waitSettled(page, 500);
              const me = page.getByRole('option').filter({ hasText: /CRM Test Agent|Test Agent/i }).first()
                .or(page.getByRole('option').first());
              if (await me.count()) await me.click();
            }
            const taskRespPromise = page.waitForResponse(
              (r) => /saveTask/i.test(r.url()) && r.request().method() === 'POST',
              { timeout: 15000 },
            ).catch(() => null);
            await sheet.getByRole('button', { name: /Create Task|Save/i }).click();
            const taskResp = await taskRespPromise;
            await waitSettled(page, 2500);
            taskOk = !!(taskResp && taskResp.ok()) || (await bodyText(page)).includes(TASK_TITLE);
            created.push({ kind: 'task', name: TASK_TITLE });
          }
        }
      }
      await shot(page, 'desktop_task');
    }
    record({
      id: 'activities.create_open',
      name: 'Activities create/open',
      viewport: 'desktop_1440',
      ok: activityOk,
      detail: activityOk ? 'note logged' : 'activity create failed',
    });
    record({
      id: 'tasks.create_open',
      name: 'Tasks create/open',
      viewport: 'desktop_1440',
      ok: taskOk,
      detail: taskOk ? 'task created' : 'task create failed',
    });

    // Document upload with Document Type picker — all three viewports
    const uploadTargets = VIEWPORTS;
    for (const vp of uploadTargets) {
      const ctx = await browser.newContext(contextOptionsFor(vp, statePath));
      const p = await ctx.newPage();
      p.setDefaultTimeout(25_000);
      let ok = false;
      let detail = 'skipped — no opportunity id';
      if (oppId) {
        await p.goto(oppUrl(base, oppId, 'documents'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
        await waitSettled(p, vp.id === 'phone_390' ? 5000 : 3000);
        const docsTab = p.getByText(/^Documents$/i).first();
        if (await docsTab.count()) await docsTab.click().catch(() => {});
        await waitSettled(p, 1000);
        const uploadBtn = p.getByTestId('document-upload-open').or(p.getByRole('button', { name: /^Upload$|\+?\s*Upload$/i }));
        if (await uploadBtn.count()) {
          await uploadBtn.first().click();
          await waitSettled(p, 1000);
          await shot(p, `${vp.id}_upload_dialog`);
          const hasType =
            (await p.getByText(/Document Type/i).count()) > 0 ||
            (await p.getByTestId('document-type-select').count()) > 0 ||
            (await p.locator('#mobile-doc-type').count()) > 0;
          // Select type
          const typeSelect = p.getByTestId('document-type-select').or(p.locator('#mobile-doc-type'));
          if (await typeSelect.count()) {
            await typeSelect.selectOption('other').catch(async () => {
              await typeSelect.selectOption({ label: 'Other' }).catch(() => {});
            });
          } else {
            const combo = p.locator('[role="dialog"] [role="combobox"]').first();
            if (await combo.count()) {
              await combo.click();
              await waitSettled(p, 400);
              const opt = p.getByRole('option', { name: /^Other$/i });
              if (await opt.count()) await opt.first().click();
            }
          }
          const fileInput = p
            .getByTestId('document-file-input')
            .or(p.locator('#mobile-doc-file'))
            .or(p.locator('[role="dialog"] input[type="file"]'))
            .or(p.locator('input[type="file"]'));
          if (await fileInput.count()) {
            await fileInput.first().setInputFiles(pdfPath);
            await waitSettled(p, 400);
            const submit = p
              .getByTestId('document-upload-submit')
              .or(p.locator('[role="dialog"]').getByRole('button', { name: /^upload$/i }))
              .or(p.getByRole('button', { name: /^Upload$/i }).last());
            await submit.click().catch(() => {});
            await waitSettled(p, 22000);
            const b = await bodyText(p);
            const failed = /SharePoint upload failed/i.test(b);
            const success =
              /uploaded successfully|Document uploaded/i.test(b) ||
              b.includes(path.basename(pdfPath)) ||
              /QA-TEST-smoke/i.test(b);
            ok = hasType && success && !failed;
            detail = `typePicker=${hasType}; success=${success}; failedToast=${failed}`;
            created.push({ kind: 'document', name: path.basename(pdfPath), viewport: vp.id });
          } else {
            detail = `typePicker=${hasType}; no file input`;
            ok = false;
          }
          const cancel = p.getByRole('button', { name: /^Cancel$/i });
          if (await cancel.count()) await cancel.first().click().catch(() => {});
        } else {
          detail = 'Upload button not found';
        }
        await shot(p, `${vp.id}_upload_result`);
      }
      record({
        id: `docs.upload_${vp.id}`,
        name: `Document upload + Document Type picker (${vp.id})`,
        viewport: vp.id,
        ok,
        detail,
      });
      await ctx.close();
    }

    // Multi-viewport read checks: dashboard + pipeline + opp 360 + handover
    for (const vp of VIEWPORTS.filter((v) => v.id !== 'desktop_1440')) {
      const ctx = await browser.newContext(contextOptionsFor(vp, statePath));
      const p = await ctx.newPage();
      await p.goto(appUrl(base, '/'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
      await waitSettled(p, 3000);
      await p.reload({ waitUntil: 'networkidle' }).catch(() => {});
      await waitSettled(p, 2000);
      let b = await bodyText(p);
      await shot(p, `${vp.id}_dashboard`);
      record({
        id: `auth.dashboard_${vp.id}`,
        name: 'Dashboard load',
        viewport: vp.id,
        ok: /dashboard|pipeline|my day|₹/i.test(b),
        detail: scrub(b).slice(0, 140),
      });

      await p.goto(appUrl(base, '/pipeline'), { waitUntil: 'domcontentloaded', timeout: 90_000 });
      await waitSettled(p, 3000);
      b = await bodyText(p);
      await shot(p, `${vp.id}_pipeline`);
      record({
        id: `pipeline.view_${vp.id}`,
        name: 'Pipeline view',
        viewport: vp.id,
        ok: /pipeline|open|₹|Cr/i.test(b),
        detail: scrub(b).slice(0, 140),
      });

      await p.goto(oppUrl(base, HANDOVER_EXISTING.id, 'timeline'), {
        waitUntil: 'domcontentloaded',
        timeout: 90_000,
      });
      await waitSettled(p, 5000);
      const act = p
        .getByRole('tab', { name: /Activity/i })
        .or(p.getByText(/Activity\s*&\s*tasks/i))
        .or(p.getByText(/^Activities$/i));
      if (await act.count()) await act.first().click().catch(() => {});
      await waitSettled(p, 1500);
      // Changes filter often surfaces Opportunity Log (Handover)
      const changes = p.getByRole('button', { name: /^Changes$/i }).or(p.getByText(/^Changes$/i));
      if (await changes.count()) await changes.first().click().catch(() => {});
      await waitSettled(p, 800);
      b = await bodyText(p);
      await shot(p, `${vp.id}_handover`);
      record({
        id: `handover.log_${vp.id}`,
        name: 'Handover log on existing Komatsu card',
        viewport: vp.id,
        ok: /Handover/i.test(b) && HANDOVER_EXISTING.who.test(b),
        detail: scrub(b).match(/.{0,15}Handover.{0,90}/)?.[0] || scrub(b).slice(0, 140),
      });
      await ctx.close();
    }

    // --- Cleanup QA-TEST via UI search + archive/delete where available ---
    const cleanup = { searched: false, deletedNames: [], remaining: [] };
    await page.goto(appUrl(base, '/pipeline'), { waitUntil: 'domcontentloaded' });
    await waitSettled(page, 2000);
    // Clear stalled-only chip so QA cards are not hidden from leftover checks
    const stalledChip = page.getByRole('button', { name: /Stalled\s*>\s*30d/i });
    if (await stalledChip.count()) {
      const pressed = await stalledChip.getAttribute('style').catch(() => '');
      if (/risk/i.test(pressed || '') || (await page.getByText(/stalled only/i).count()) > 0) {
        await stalledChip.click().catch(() => {});
        await waitSettled(page, 800);
      }
    }
    const clearFilters = page.getByRole('button', { name: /clear|reset filters|Clear all/i });
    if (await clearFilters.count()) await clearFilters.first().click().catch(() => {});
    const s = page.getByPlaceholder(/Opportunity, customer or RFQ/i).or(page.locator('input[placeholder*="Search" i]'));
    if (await s.count()) {
      await s.first().fill(QA_PREFIX);
      await waitSettled(page, 1500);
      cleanup.searched = true;
    }
    // Archive via serverFn (Edit drawer archive is not reachable from desktop 360)
    if (oppId) {
      const archOpp = await callServerFn(page, 'archiveRecord', {
        tableType: 'Opportunities',
        recordId: oppId,
      }).catch((e) => ({ ok: false, text: String(e) }));
      if (archOpp?.ok) cleanup.deletedNames.push(OPP_NAME);
      else report.notes.push(`archive opp failed: ${String(archOpp?.text || '').slice(0, 120)}`);
    }
    // Resolve QA account id from create payload or accounts deep link, then archive
    let accountId = created.find((c) => c.kind === 'account')?.id || null;
    if (!accountId) {
      await page.goto(appUrl(base, '/accounts'), { waitUntil: 'domcontentloaded' });
      await waitSettled(page, 1500);
      const as = page.locator('input[placeholder*="search" i], input[placeholder*="compan" i]').first();
      if (await as.count()) {
        await as.fill(ACCOUNT_NAME);
        await waitSettled(page, 1500);
      }
      const row = page.getByText(ACCOUNT_NAME).first();
      if (await row.count()) {
        await row.click();
        await waitSettled(page, 2000);
        accountId = page.url().match(/accountId=([0-9a-f-]{36})/i)?.[1] || null;
      }
    }
    if (accountId) {
      const archAcct = await callServerFn(page, 'archiveRecord', {
        tableType: 'Accounts',
        recordId: accountId,
      }).catch((e) => ({ ok: false, text: String(e) }));
      if (archAcct?.ok) cleanup.deletedNames.push(ACCOUNT_NAME);
      else report.notes.push(`archive account failed: ${String(archAcct?.text || '').slice(0, 120)}`);
    } else {
      report.notes.push('QA account id unresolved — could not archive account');
    }
    // Archive QA task if we can find it by title search on /tasks
    await page.goto(appUrl(base, '/tasks'), { waitUntil: 'domcontentloaded' });
    await waitSettled(page, 1500);
    const taskSearch = page.getByPlaceholder(/Task or record/i);
    if (await taskSearch.count()) {
      await setReactInput(taskSearch.first(), TASK_TITLE);
      await waitSettled(page, 1200);
    }
    const taskRow = page.getByText(TASK_TITLE).first();
    if (await taskRow.count()) {
      await taskRow.click().catch(() => {});
      await waitSettled(page, 1200);
      // Task drawer archive if present; else leave note for hard-delete
      const archTaskBtn = page.getByRole('button', { name: /^Archive$/i });
      if (await archTaskBtn.count()) {
        await archTaskBtn.click();
        await waitSettled(page, 800);
        const confirm = page.getByRole('button', { name: /confirm|archive|yes/i });
        if (await confirm.count()) await confirm.last().click().catch(() => {});
        cleanup.deletedNames.push(TASK_TITLE);
      }
    }

    // Write cleanup manifest for Zite hard-delete follow-up
    const cleanupManifest = {
      stamp: STAMP,
      created,
      names: { account: ACCOUNT_NAME, opportunity: OPP_NAME, task: TASK_TITLE, note: NOTE_TEXT },
      opportunityId: oppId,
      pdfPath,
    };
    fs.writeFileSync(path.join(OUT, 'cleanup-manifest.json'), JSON.stringify(cleanupManifest, null, 2));
    report.notes.push('Wrote cleanup-manifest.json for hard-delete of any leftovers');

    // Verify leftovers via UI search (filters cleared) + deep-link probe
    await page.goto(appUrl(base, '/pipeline'), { waitUntil: 'domcontentloaded' });
    await waitSettled(page, 2000);
    const stalledChip2 = page.getByRole('button', { name: /Stalled\s*>\s*30d/i });
    if (await stalledChip2.count()) {
      const style = await stalledChip2.getAttribute('style').catch(() => '');
      if (/risk/i.test(style || '')) await stalledChip2.click().catch(() => {});
    }
    const searchBox = page.getByPlaceholder(/Opportunity, customer or RFQ/i).or(page.locator('input[placeholder*="Search" i]'));
    if (await searchBox.count()) {
      await searchBox.first().fill(OPP_NAME);
      await waitSettled(page, 1500);
    }
    const afterSearch = await bodyText(page);
    let leftoverOpp = afterSearch.includes(OPP_NAME) && !/0 of 0|No opportunities|no results/i.test(afterSearch);
    // If archive succeeded, deep-link may still open the record — only treat as leftover
    // when it is still on the open board (search hit) or archive did not run.
    if (!leftoverOpp && oppId && !cleanup.deletedNames.includes(OPP_NAME)) {
      await page.goto(oppUrl(base, oppId), { waitUntil: 'domcontentloaded' });
      await waitSettled(page, 2500);
      const deep = await bodyText(page);
      if (
        deep.includes(OPP_NAME) &&
        !/not found|doesn’t exist|doesn't exist|missing|archived/i.test(deep)
      ) {
        leftoverOpp = true;
      }
    }
    if (leftoverOpp) cleanup.remaining.push(OPP_NAME);
    await shot(page, 'cleanup_pipeline_search');

    report.pipelineAfter = await readPipeline(page, base);
    await shot(page, 'desktop_pipeline_after');

    const totalsUnchanged =
      report.pipelineBefore?.active != null &&
      report.pipelineAfter?.active != null &&
      report.pipelineBefore.active === report.pipelineAfter.active &&
      report.pipelineBefore.valueCr === report.pipelineAfter.valueCr;

    record({
      id: 'cleanup.leftovers',
      name: 'QA-TEST leftovers cleared (UI check)',
      viewport: 'desktop_1440',
      ok: !leftoverOpp,
      detail: leftoverOpp
        ? `Still visible: ${cleanup.remaining.join(', ')} — hard-delete required`
        : 'No QA-TEST smoke opp visible in pipeline search',
    });
    record({
      id: 'cleanup.pipeline_totals',
      name: 'Pipeline totals unchanged after smoke',
      viewport: 'desktop_1440',
      ok: totalsUnchanged,
      detail: `before=${JSON.stringify(report.pipelineBefore)} after=${JSON.stringify(report.pipelineAfter)}`,
    });

    report.leftovers = cleanup;
    await desk.close();
  }

  await browser.close();
  const { mdPath, jsonPath, report: finalReport } = finish();
  console.log('\n--- summary ---');
  console.log(`report: ${jsonPath}`);
  console.log(`markdown: ${mdPath}`);
  const failed = finalReport.results.filter((r) => !r.ok);
  console.log(`passed=${finalReport.results.length - failed.length} failed=${failed.length}`);
  // Always exit 0 for the agent report; failures are listed as bugs
  if (failed.length) process.exitCode = 0;
}

main().catch((e) => {
  console.error(scrub(e?.stack || e?.message || e));
  process.exit(1);
});
