#!/usr/bin/env node
/**
 * Field-parity check for rewritten screens (draft/preview preferred).
 * Compares required labels/actions at 390 / 820 / 1440.
 *
 * Usage: npm run parity
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { ensureLogin } from '../lib/auth.mjs';
import { loadSecrets, scrub } from '../lib/env.mjs';
import { resolvePreviewBase, appUrl, oppUrl } from '../lib/preview.mjs';
import { VIEWPORTS, contextOptionsFor } from '../lib/viewports.mjs';
import { bodyText, waitSettled } from '../lib/ui.mjs';

loadSecrets();

const OUT = process.env.PARITY_OUT || '/opt/cursor/artifacts/parity';
const EXISTING_OPP = 'e8694e97-f836-4834-ac1a-d3a06a4051be';

const REQUIRED = {
  dashboard: [/dashboard/i, /pipeline|₹|Cr/i],
  pipeline: [/pipeline/i, /open|₹/i],
  opportunity: [/overview|activity|documents|quotes|approvals/i, /probability|%|value|₹/i],
};

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const statePath = await ensureLogin(browser);
  const boot = await browser.newContext({ storageState: statePath, viewport: { width: 1440, height: 900 } });
  const base = await resolvePreviewBase(boot);
  await boot.close();

  const report = { base: { mode: base.mode, safe: base.safe }, results: [] };

  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext(contextOptionsFor(vp, statePath));
    const page = await ctx.newPage();

    for (const [screen, patterns] of Object.entries(REQUIRED)) {
      const url =
        screen === 'opportunity'
          ? oppUrl(base, EXISTING_OPP)
          : appUrl(base, screen === 'dashboard' ? '/' : `/${screen}`);
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90_000 });
      await waitSettled(page, 3000);
      const body = await bodyText(page);
      const missing = patterns.filter((re) => !re.test(body)).map((re) => String(re));
      const shot = path.join(OUT, `${vp.id}_${screen}.png`);
      await page.screenshot({ path: shot, fullPage: false });
      report.results.push({
        viewport: vp.id,
        screen,
        ok: missing.length === 0,
        missing,
        screenshot: shot,
        snippet: scrub(body).slice(0, 180),
      });
    }
    await ctx.close();
  }

  await browser.close();
  const jsonPath = path.join(OUT, 'parity-report.json');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  const failed = report.results.filter((r) => !r.ok);
  console.log(JSON.stringify({ jsonPath, passed: report.results.length - failed.length, failed: failed.length, failedRows: failed }, null, 2));
}

main().catch((e) => {
  console.error(scrub(e?.message || e));
  process.exit(1);
});
