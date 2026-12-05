#!/usr/bin/env node
/**
 * Save a CRM backup JSON payload to Agent Store + artifacts.
 *
 * Usage:
 *   node scripts/save-backup-local.mjs /path/to/backup.json
 *   cat backup.json | node scripts/save-backup-local.mjs
 *
 * Writes:
 *   /cursor/stores/self/crm-backups/<timestamp>/
 *   /opt/cursor/artifacts/crm-backups/<timestamp>/
 * Each table → <table>.json + counts.csv / MANIFEST.json
 */
import fs from 'node:fs';
import path from 'node:path';

async function readInput() {
  const arg = process.argv[2];
  if (arg && arg !== '-') return fs.readFileSync(arg, 'utf8');
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}

const raw = await readInput();
const data = JSON.parse(raw);
const stamp = (data.generatedAt || new Date().toISOString()).replace(/[:.]/g, '-');
const roots = [
  path.join('/cursor/stores/self/crm-backups', stamp),
  path.join('/opt/cursor/artifacts/crm-backups', stamp),
];

for (const root of roots) {
  fs.mkdirSync(root, { recursive: true });
  const counts = [];
  for (const [name, payload] of Object.entries(data.tables || {})) {
    const file = path.join(root, `${name}.json`);
    fs.writeFileSync(file, JSON.stringify(payload.rows || payload, null, 2));
    counts.push({ table: name, count: payload.count ?? (payload.rows?.length ?? 0) });
  }
  const csv = ['table,count', ...counts.map((c) => `${c.table},${c.count}`)].join('\n') + '\n';
  fs.writeFileSync(path.join(root, 'counts.csv'), csv);
  fs.writeFileSync(
    path.join(root, 'MANIFEST.json'),
    JSON.stringify(
      {
        generatedAt: data.generatedAt,
        workspaceId: data.workspaceId,
        appId: data.appId,
        mode: data.mode,
        tableCounts: data.tableCounts || Object.fromEntries(counts.map((c) => [c.table, c.count])),
        errors: data.errors || [],
        path: root,
      },
      null,
      2,
    ),
  );
  // Keep a slim pointer without row payloads in repo-friendly location
  fs.writeFileSync(path.join(root, 'FULL.json'), JSON.stringify({ ...data, tables: undefined, tableCounts: data.tableCounts }, null, 2));
  console.log(`saved ${root}`);
  console.log(csv.trim());
}
