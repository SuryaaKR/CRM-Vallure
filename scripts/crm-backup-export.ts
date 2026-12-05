/**
 * READ-ONLY CRM full export for Zite `run_one_off_script`.
 *
 * Paste/run against workspace ae4eaae599e2c4f2 / app 9hmamrpcma.
 * Returns JSON: { generatedAt, tables: { [name]: { count, rows } }, linkTables... }
 *
 * Do NOT print secrets. Store the returned payload outside the live DB
 * (Agent Store / artifacts). See docs/ROLLBACK.md.
 *
 * Usage (agent):
 *   zite.run_one_off_script({ appId: '9hmamrpcma', script: <this file> })
 *   then save output with scripts/save-backup-local.mjs
 */
import { zite } from 'zitejs/db';

const TABLE_KEYS = [
  'accounts',
  'contacts',
  'leads',
  'activities',
  'opportunities',
  'tasks',
  'approvalAuthorities',
  'quoteApprovals',
  'comments',
  'opportunityLog',
  'documents',
  'notifications',
  'projects',
  'quotations',
  'quotationItems',
  'quotationTemplates',
] as const;

async function dumpAll(table: string) {
  const rows: any[] = [];
  let offset = 0;
  const limit = 200;
  for (;;) {
    const page = await (zite as any)[table].findAll({ limit, offset });
    const batch = page.records || [];
    rows.push(...batch);
    if (batch.length < limit) break;
    offset += batch.length;
    if (offset > 20000) break;
  }
  return rows;
}

const generatedAt = new Date().toISOString();
const tables: Record<string, { count: number; rows: any[] }> = {};
const errors: Array<{ table: string; error: string }> = [];

for (const key of TABLE_KEYS) {
  try {
    if (!(zite as any)[key]?.findAll) {
      errors.push({ table: key, error: 'missing findAll' });
      continue;
    }
    const rows = await dumpAll(key);
    tables[key] = { count: rows.length, rows };
  } catch (e: any) {
    errors.push({ table: key, error: e?.message || String(e) });
  }
}

// Also dump archived opportunities explicitly if filter works
try {
  const archived = await zite.opportunities.findAll({ filters: { archived: true }, limit: 500 });
  tables['opportunities_archived_filter'] = {
    count: archived.records.length,
    rows: archived.records,
  };
} catch (e: any) {
  errors.push({ table: 'opportunities_archived_filter', error: e?.message || String(e) });
}

return {
  generatedAt,
  workspaceId: 'ae4eaae599e2c4f2',
  appId: '9hmamrpcma',
  mode: 'read-only-sdk-export',
  tableCounts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.count])),
  errors,
  tables,
};
