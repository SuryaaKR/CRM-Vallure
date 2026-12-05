#!/usr/bin/env node
/**
 * Visual baseline capture: live vs draft/preview for untouched views.
 * Does not assert pixel equality automatically — writes side-by-side shots
 * for human/agent review per RELEASE_CHECKLIST.md.
 *
 * Usage: npm run visual-diff
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { ensureLogin } from '../lib/auth.mjs';
import { LIVE_APP, loadSecrets, scrub } from '../lib/env.mjs';
import { resolvePreviewBase, appUrl } from '../lib/preview.mjs';
import { VIEWPORTS, contextOptionsFor } from '../lib/viewports.mjs';
import { waitSettled } from '../lib/ui.mjs';

loadSecrets();

const OUT = process.env.VISUAL_OUT || '/opt/cursor/artifacts/visual-diff';
const VIEWS = [
  { id: 'dashboard', path: '/' },
  { id: 'pipeline', path: '/pipeline' },
  { id: 'accounts', path: '/accounts' },
  { id: 'activities', path: '/activities' },
];

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const statePath = await ensureLogin(browser);
  const boot = await browser.newContext({ storageState: statePath, viewport: { width: 1440, height: 900 } });
  const preview = await resolvePreviewBase(boot);
  await boot.close();

  const liveBase = { origin: LIVE_APP, query: '', mode: 'live', safe: LIVE_APP };
  const report = { preview: { mode: preview.mode, safe: preview.safe }, shots: [] };

  for (const target of [liveBase, preview]) {
    const label = target.mode === 'live' ? 'live' : 'draft';
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext(contextOptionsFor(vp, statePath));
      const page = await ctx.newPage();
      for (const view of VIEWS) {
        await page.goto(appUrl(target, view.path), { waitUntil: 'domcontentloaded', timeout: 90_000 });
        await waitSettled(page, 2500);
        const file = path.join(OUT, `${label}_${vp.id}_${view.id}.png`);
        await page.screenshot({ path: file, fullPage: false });
        report.shots.push(file);
      }
      await ctx.close();
    }
  }

  await browser.close();
  const jsonPath = path.join(OUT, 'visual-diff-report.json');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ jsonPath, count: report.shots.length }, null, 2));
}

main().catch((e) => {
  console.error(scrub(e?.message || e));
  process.exit(1);
});
