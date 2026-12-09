const { createClient } = require('@supabase/supabase-js');
const env = require('../config/env');

// Foreign-key ordered list of all 25 SevaSetu relational tables
const SYNC_TABLES = [
  'users',
  'ngos',
  'ngo_documents',
  'verification_history',
  'campaigns',
  'donations',
  'fund_utilisation_reports',
  'activities',
  'evidence_records',
  'volunteers',
  'volunteer_opportunities',
  'volunteer_applications',
  'beneficiary_requests',
  'sos_emergencies',
  'impact_reports',
  'blogs',
  'complaints',
  'notifications',
  'feedback',
  'events',
  'collaborations',
  'saved_items',
  'government_schemes',
  'audit_logs',
  'assistant_configs',
  'password_resets',
  'login_otps',
  'pending_registrations'
];

let supabaseClient = null;
const pendingTimers = new Map();
const syncState = {
  last_sync_at: null,
  last_sync_error: null,
  tables_synced: 0,
  rows_mirrored: 0
};

function isConfigured() {
  return Boolean(
    env.SUPABASE_URL
    && env.SUPABASE_SERVICE_ROLE_KEY
    && !process.env.SQLITE_PATH?.includes('test-sevasetu.db')
  );
}

function getClient() {
  if (!isConfigured()) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false }
    });
  }
  return supabaseClient;
}

function getSupabaseStatus() {
  return {
    supabase_configured: isConfigured(),
    supabase_url_set: Boolean(env.SUPABASE_URL),
    supabase_url: env.SUPABASE_URL || null,
    sync_mode: isConfigured() ? 'sqlite_primary_with_supabase_mirror' : (env.SUPABASE_URL ? 'supabase_schema_seeded_awaiting_service_role_key' : 'sqlite_local_only'),
    ...syncState
  };
}

async function syncTable(table, rows = []) {
  const client = getClient();
  if (!client || !SYNC_TABLES.includes(table) || !rows.length) {
    return { synced: 0 };
  }
  const chunkSize = 250;
  let total = 0;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await client.from(table).upsert(chunk, { onConflict: 'id' });
    if (error) {
      syncState.last_sync_error = `${table}: ${error.message}`;
      throw new Error(`${table}: ${error.message}`);
    }
    total += chunk.length;
  }
  syncState.last_sync_at = new Date().toISOString();
  syncState.last_sync_error = null;
  syncState.rows_mirrored += total;
  return { synced: total };
}

async function syncAllTables(db) {
  const client = getClient();
  if (!client) {
    return { ok: false, error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set in .env' };
  }
  let tableCount = 0;
  let totalRows = 0;
  const details = {};
  for (const table of SYNC_TABLES) {
    const rows = db.all(`SELECT * FROM ${table} ORDER BY id ASC`);
    if (rows.length) {
      const res = await syncTable(table, rows);
      details[table] = res.synced;
      totalRows += res.synced;
    } else {
      details[table] = 0;
    }
    tableCount += 1;
  }
  syncState.tables_synced = tableCount;
  syncState.last_sync_at = new Date().toISOString();
  syncState.last_sync_error = null;
  return { ok: true, tables_synced: tableCount, rows_synced: totalRows, details };
}

function detectMutatedTable(sql = '') {
  const match = /^\s*(?:INSERT\s+(?:OR\s+\w+\s+)?INTO|UPDATE|REPLACE\s+INTO)\s+["`]?([a-zA-Z0-9_]+)["`]?/i.exec(sql);
  if (!match) return null;
  const tbl = match[1].toLowerCase();
  return SYNC_TABLES.includes(tbl) ? tbl : null;
}

function queueMutationSync(sql, db) {
  if (!isConfigured()) return;
  const table = detectMutatedTable(sql);
  if (!table) return;

  if (pendingTimers.has(table)) clearTimeout(pendingTimers.get(table));
  const timer = setTimeout(async () => {
    pendingTimers.delete(table);
    try {
      const rows = db.all(`SELECT * FROM ${table} ORDER BY id DESC LIMIT 100`);
      await syncTable(table, rows.reverse());
    } catch (err) {
      syncState.last_sync_error = err.message;
    }
  }, 350);
  pendingTimers.set(table, timer);
}

module.exports = {
  SYNC_TABLES,
  isConfigured,
  getSupabaseStatus,
  syncTable,
  syncAllTables,
  queueMutationSync
};
