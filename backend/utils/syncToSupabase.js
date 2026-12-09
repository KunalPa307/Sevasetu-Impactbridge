const db = require('../config/db');
const { seedIfEmpty } = require('./seed');
const supabaseSync = require('../services/supabaseSync');

async function main() {
  db.getDb();
  seedIfEmpty();
  const res = await supabaseSync.syncAllTables(db);
  if (!res.ok) {
    console.error('[Supabase Sync]', res.error);
    process.exit(1);
  }
  console.log(`[Supabase Sync] Synced ${res.rows_synced} rows across ${res.tables_synced} tables cleanly.`);
}

main().catch((err) => {
  console.error('[Supabase Sync Error]', err.message);
  process.exit(1);
});
