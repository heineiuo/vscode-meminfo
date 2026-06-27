'use strict';

const path = require('path');
const fs = require('fs');

let _dbDir = null;
let _dbFile = null;
let db = null;
let _insertStmt = null;

function init(storagePath) {
  _dbDir = storagePath;
  _dbFile = path.join(storagePath, 'meminfo.db');
}

function dbDir() {
  if (!_dbDir) throw new Error('db.init() must be called before use');
  return _dbDir;
}
function dbFile() {
  if (!_dbFile) throw new Error('db.init() must be called before use');
  return _dbFile;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS meminfo (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp_iso TEXT NOT NULL,
    serial TEXT NOT NULL,
    pid TEXT NOT NULL,
    native_heap_pss REAL, native_heap_priv_dirty REAL, native_heap_priv_clean REAL,
    native_heap_rss REAL, native_heap_size REAL, native_heap_alloc REAL, native_heap_free REAL,
    dalvik_heap_pss REAL, dalvik_heap_priv_dirty REAL, dalvik_heap_priv_clean REAL,
    dalvik_heap_rss REAL, dalvik_heap_size REAL, dalvik_heap_alloc REAL, dalvik_heap_free REAL,
    dalvik_other_pss REAL, stack_pss REAL, ashmem_pss REAL,
    so_mmap_pss REAL, jar_mmap_pss REAL, apk_mmap_pss REAL,
    dex_mmap_pss REAL, oat_mmap_pss REAL, art_mmap_pss REAL,
    other_mmap_pss REAL, unknown_pss REAL,
    total_pss REAL, total_priv_dirty REAL, total_priv_clean REAL, total_swap_pss REAL, total_rss REAL,
    summary_java_heap_pss REAL, summary_java_heap_rss REAL,
    summary_native_heap_pss REAL, summary_native_heap_rss REAL,
    summary_code_pss REAL, summary_code_rss REAL,
    summary_stack_pss REAL, summary_stack_rss REAL,
    summary_graphics_pss REAL, summary_graphics_rss REAL,
    summary_private_other_pss REAL, summary_system_pss REAL,
    views INTEGER, view_root_impl INTEGER, app_contexts INTEGER, activities INTEGER,
    local_binders INTEGER, proxy_binders INTEGER, death_recipients INTEGER, web_views INTEGER,
    sql_memory_used REAL
  );
  CREATE INDEX IF NOT EXISTS idx_meminfo_ts ON meminfo(timestamp_iso);
  CREATE INDEX IF NOT EXISTS idx_meminfo_serial ON meminfo(serial);
  CREATE INDEX IF NOT EXISTS idx_meminfo_pid ON meminfo(pid);
`;

function open() {
  if (db) return db;
  if (!fs.existsSync(dbDir())) fs.mkdirSync(dbDir(), { recursive: true });
  let DatabaseSync;
  try {
    ({ DatabaseSync } = require('node:sqlite'));
  } catch {
    throw new Error(
      'node:sqlite is not available. VS Code must use Node.js 24+ (Electron 35+).',
    );
  }
  db = new DatabaseSync(dbFile());
  db.exec('PRAGMA journal_mode=WAL');
  db.exec(SCHEMA);
  return db;
}

function insertStmt() {
  if (_insertStmt) return _insertStmt;
  _insertStmt = open().prepare(`INSERT INTO meminfo (
    timestamp_iso, serial, pid,
    native_heap_pss, native_heap_priv_dirty, native_heap_priv_clean,
    native_heap_rss, native_heap_size, native_heap_alloc, native_heap_free,
    dalvik_heap_pss, dalvik_heap_priv_dirty, dalvik_heap_priv_clean,
    dalvik_heap_rss, dalvik_heap_size, dalvik_heap_alloc, dalvik_heap_free,
    dalvik_other_pss, stack_pss, ashmem_pss,
    so_mmap_pss, jar_mmap_pss, apk_mmap_pss,
    dex_mmap_pss, oat_mmap_pss, art_mmap_pss,
    other_mmap_pss, unknown_pss,
    total_pss, total_priv_dirty, total_priv_clean, total_swap_pss, total_rss,
    summary_java_heap_pss, summary_java_heap_rss,
    summary_native_heap_pss, summary_native_heap_rss,
    summary_code_pss, summary_code_rss,
    summary_stack_pss, summary_stack_rss,
    summary_graphics_pss, summary_graphics_rss,
    summary_private_other_pss, summary_system_pss,
    views, view_root_impl, app_contexts, activities,
    local_binders, proxy_binders, death_recipients, web_views,
    sql_memory_used
  ) VALUES (?,?,?, ?,?,?,?,?,?,?, ?,?,?,?,?,?,?, ?,?,?, ?,?,?, ?,?,?, ?,?,
    ?,?,?,?,?, ?,?, ?,?, ?,?, ?,?, ?,?, ?,?, ?,?,?,?, ?,?,?,?, ?)`);
  return _insertStmt;
}

function insertRow(serial, pid, m) {
  // Skip rows where parse completely failed (all numeric fields null)
  if (m == null || m.total_pss == null) return;
  const v = k => (m[k] !== undefined ? m[k] : null);
  const ts = new Date().toISOString();
  insertStmt().run(
    ts, serial || '', pid,
    v('native_heap_pss'), v('native_heap_priv_dirty'), v('native_heap_priv_clean'),
    v('native_heap_rss'), v('native_heap_size'), v('native_heap_alloc'), v('native_heap_free'),
    v('dalvik_heap_pss'), v('dalvik_heap_priv_dirty'), v('dalvik_heap_priv_clean'),
    v('dalvik_heap_rss'), v('dalvik_heap_size'), v('dalvik_heap_alloc'), v('dalvik_heap_free'),
    v('dalvik_other_pss'), v('stack_pss'), v('ashmem_pss'),
    v('so_mmap_pss'), v('jar_mmap_pss'), v('apk_mmap_pss'),
    v('dex_mmap_pss'), v('oat_mmap_pss'), v('art_mmap_pss'),
    v('other_mmap_pss'), v('unknown_pss'),
    v('total_pss'), v('total_priv_dirty'), v('total_priv_clean'), v('total_swap_pss'), v('total_rss'),
    v('summary_java_heap_pss'), v('summary_java_heap_rss'),
    v('summary_native_heap_pss'), v('summary_native_heap_rss'),
    v('summary_code_pss'), v('summary_code_rss'),
    v('summary_stack_pss'), v('summary_stack_rss'),
    v('summary_graphics_pss'), v('summary_graphics_rss'),
    v('summary_private_other_pss'), v('summary_system_pss'),
    v('views'), v('view_root_impl'), v('app_contexts'), v('activities'),
    v('local_binders'), v('proxy_binders'), v('death_recipients'), v('web_views'),
    v('sql_memory_used'),
  );
}

function querySamples(serial_, pid_, startTime, endTime) {
  const conds = [];
  const params = [];
  if (serial_) { conds.push('serial LIKE ?'); params.push(`%${serial_}%`); }
  if (pid_) { conds.push('pid LIKE ?'); params.push(`%${pid_}%`); }
  if (startTime) {
    const ms = Date.parse(startTime);
    if (Number.isFinite(ms)) { conds.push('timestamp_iso >= ?'); params.push(new Date(ms).toISOString()); }
  }
  if (endTime) {
    const ms = Date.parse(endTime);
    if (Number.isFinite(ms)) { conds.push('timestamp_iso <= ?'); params.push(new Date(ms).toISOString()); }
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  return open().prepare(`SELECT * FROM meminfo ${where} ORDER BY timestamp_iso ASC`).all(...params);
}

function getFilterOptions() {
  const d = open();
  const serials = d.prepare('SELECT DISTINCT serial FROM meminfo ORDER BY serial').all().map(r => r.serial);
  const pids = d.prepare('SELECT DISTINCT pid FROM meminfo ORDER BY pid').all().map(r => r.pid);
  return { serials, pids };
}

function close() {
  if (db) { db.close(); db = null; _insertStmt = null; }
}

module.exports = { init, insertRow, querySamples, getFilterOptions, close };
