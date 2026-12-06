/**
 * Resolve an unpublished draft/preview base URL (origin + usage query).
 * Falls back to the live app when the editor preview iframe is unavailable.
 */
import { EDITOR_URL, LIVE_APP, safeUrl } from './env.mjs';

/**
 * @param {import('playwright').BrowserContext} context
 * @returns {Promise<{ origin: string, query: string, mode: 'preview'|'live', safe: string }>}
 */
export async function resolvePreviewBase(context) {
  const page = await context.newPage();
  try {
    await page.goto(EDITOR_URL, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.waitForTimeout(5000);
    const previewBtn = page.getByRole('button', { name: /^Preview$/i });
    if (await previewBtn.count()) await previewBtn.first().click().catch(() => {});
    await page.locator('iframe').first().waitFor({ timeout: 60_000 }).catch(() => {});
    await page.waitForTimeout(2000);
    const src = await page.evaluate(() => {
      const f = [...document.querySelectorAll('iframe')].find((i) =>
        String(i.src || '').includes('zite.so'),
      );
      return f ? f.src : null;
    });
    if (!src) {
      return {
        origin: LIVE_APP,
        query: '',
        mode: 'live',
        safe: LIVE_APP,
        note: 'No editor preview iframe; using live app',
      };
    }
    const u = new URL(src);
    return {
      origin: u.origin,
      query: u.searchParams.toString(),
      mode: 'preview',
      safe: safeUrl(src),
    };
  } finally {
    await page.close().catch(() => {});
  }
}

export function appUrl(base, pathname = '/', extraQuery = '') {
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const q = [base.query, extraQuery].filter(Boolean).join('&');
  return `${base.origin}${path}${q ? `?${q}` : ''}`;
}

export function oppUrl(base, opportunityId, tab) {
  const parts = [`opportunityId=${encodeURIComponent(opportunityId)}`];
  if (tab) {
    // Align with resolveOpportunityDetailTab — activities/quotes are aliases.
    const mapped = tab === 'activities' ? 'timeline' : tab === 'quotes' ? 'quotations' : tab;
    parts.push(`tab=${encodeURIComponent(mapped)}`);
  }
  return appUrl(base, '/pipeline', parts.join('&'));
}
