/**
 * Pass/fail report + screenshot helpers for the smoke suite.
 */
import fs from 'node:fs';
import path from 'node:path';
import { scrub } from './env.mjs';

export function createReport(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const report = {
    startedAt: new Date().toISOString(),
    finishedAt: null,
    base: null,
    pipelineBefore: null,
    pipelineAfter: null,
    created: [],
    results: [],
    screenshots: [],
    leftovers: null,
    notes: [],
  };

  async function shot(page, name) {
    const file = path.join(outDir, `${name}.png`);
    await page.screenshot({ path: file, fullPage: false });
    report.screenshots.push(file);
    return file;
  }

  function record(entry) {
    const row = {
      id: entry.id,
      name: entry.name,
      viewport: entry.viewport || 'n/a',
      status: entry.ok ? 'PASS' : 'FAIL',
      ok: !!entry.ok,
      detail: scrub(entry.detail || '').slice(0, 400),
      screenshot: entry.screenshot || null,
      at: new Date().toISOString(),
    };
    report.results.push(row);
    const mark = row.ok ? 'PASS' : 'FAIL';
    console.log(`[${mark}] ${row.id} (${row.viewport}) ${row.name}${row.ok ? '' : ' — ' + row.detail}`);
    return row;
  }

  function finish() {
    report.finishedAt = new Date().toISOString();
    const jsonPath = path.join(outDir, 'report.json');
    const mdPath = path.join(outDir, 'report.md');
    fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
    fs.writeFileSync(mdPath, toMarkdown(report));
    return { jsonPath, mdPath, report };
  }

  return { report, shot, record, finish, outDir };
}

export function toMarkdown(report) {
  const lines = [
    '# CRM smoke suite report',
    '',
    `- Started: ${report.startedAt}`,
    `- Finished: ${report.finishedAt}`,
    `- Base mode: ${report.base?.mode || 'unknown'}`,
    `- Pipeline before: ${JSON.stringify(report.pipelineBefore)}`,
    `- Pipeline after: ${JSON.stringify(report.pipelineAfter)}`,
    '',
    '| Status | ID | Viewport | Name | Detail |',
    '| --- | --- | --- | --- | --- |',
  ];
  for (const r of report.results) {
    const detail = String(r.detail || '').replace(/\|/g, '\\|').slice(0, 120);
    lines.push(`| ${r.status} | ${r.id} | ${r.viewport} | ${r.name} | ${detail} |`);
  }
  const failed = report.results.filter((r) => !r.ok);
  lines.push('', `**Totals:** ${report.results.length - failed.length} passed / ${failed.length} failed / ${report.results.length} total`);
  if (failed.length) {
    lines.push('', '## Failures (do not fix in the smoke PR — list as bugs)', '');
    for (const f of failed) {
      lines.push(`- **${f.id}** (${f.viewport}) ${f.name}: ${f.detail}`);
    }
  }
  if (report.screenshots?.length) {
    lines.push('', '## Screenshots', '');
    for (const s of report.screenshots) lines.push(`- ${s}`);
  }
  return lines.join('\n') + '\n';
}

export function parsePipelineTotals(bodyText) {
  const text = String(bodyText || '');
  const active =
    text.match(/(\d+)\s*(?:active|open)\b/i)?.[1] ||
    text.match(/\b(\d+)\s*·\s*₹/i)?.[1] ||
    null;
  const cr = text.match(/₹?\s*([\d.]+)\s*Cr/i)?.[1] || null;
  return {
    active: active ? Number(active) : null,
    valueCr: cr ? Number(cr) : null,
    snippet: text.replace(/\s+/g, ' ').slice(0, 220),
  };
}
