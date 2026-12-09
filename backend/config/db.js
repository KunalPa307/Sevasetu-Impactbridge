const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const env = require('./env');
const supabaseSync = require('../services/supabaseSync');

let dbInstance = null;

function ensureDirectories() {
  const dbDir = path.dirname(path.resolve(env.ROOT_DIR, env.SQLITE_PATH));
  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
  if (!fs.existsSync(env.UPLOAD_DIR)) fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });
}

function getDb() {
  if (dbInstance) return dbInstance;
  ensureDirectories();
  const dbPath = path.isAbsolute(env.SQLITE_PATH)
    ? env.SQLITE_PATH
    : path.resolve(env.ROOT_DIR, env.SQLITE_PATH);
  dbInstance = new DatabaseSync(dbPath);
  const schemaPath = path.resolve(env.ROOT_DIR, 'database/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  dbInstance.exec(schemaSql);

  // Ensure newer governance/overhead columns exist on pre-existing DB files
  const ngoCols = new Set(dbInstance.prepare('PRAGMA table_info(ngos)').all().map((c) => c.name));
  if (!ngoCols.has('program_allocation_pct')) dbInstance.exec('ALTER TABLE ngos ADD COLUMN program_allocation_pct REAL DEFAULT 85');
  if (!ngoCols.has('admin_overhead_pct')) dbInstance.exec('ALTER TABLE ngos ADD COLUMN admin_overhead_pct REAL DEFAULT 10');
  if (!ngoCols.has('fundraising_pct')) dbInstance.exec('ALTER TABLE ngos ADD COLUMN fundraising_pct REAL DEFAULT 5');
  if (!ngoCols.has('leadership_json')) dbInstance.exec("ALTER TABLE ngos ADD COLUMN leadership_json TEXT DEFAULT '[]'");

  return dbInstance;
}

function getDriverInfo() {
  return {
    active_driver: 'sqlite',
    postgres_configured: Boolean(env.DATABASE_URL),
    mongodb_configured: Boolean(env.MONGODB_URI),
    ...supabaseSync.getSupabaseStatus()
  };
}

function normalizeParam(value) {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

function prepareParams(params = []) {
  return params.map(normalizeParam);
}

function all(sql, params = []) {
  const stmt = getDb().prepare(sql);
  return stmt.all(...prepareParams(params));
}

function get(sql, params = []) {
  const stmt = getDb().prepare(sql);
  return stmt.get(...prepareParams(params)) || null;
}

function run(sql, params = []) {
  const stmt = getDb().prepare(sql);
  const info = stmt.run(...prepareParams(params));
  supabaseSync.queueMutationSync(sql, { all });
  return {
    lastInsertRowid: Number(info.lastInsertRowid || 0),
    changes: Number(info.changes || 0)
  };
}

function transaction(fn) {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

module.exports = {
  getDb,
  getDriverInfo,
  all,
  get,
  run,
  transaction
};
