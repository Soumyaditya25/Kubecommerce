const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'kubecommerce.db');

// Ensure data directory exists
const fs = require('fs');
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(DB_PATH);

// Enable WAL mode for better concurrency
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS stores (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    namespace TEXT NOT NULL UNIQUE,
    helm_release TEXT NOT NULL,
    hostname TEXT NOT NULL,
    engine TEXT NOT NULL DEFAULT 'woocommerce',
    status TEXT NOT NULL DEFAULT 'PENDING',
    store_url TEXT,
    admin_url TEXT,
    last_error TEXT,
    pvc_size TEXT DEFAULT '1Gi',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    owner TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    started_at TEXT,
    completed_at TEXT,
    error TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (store_id) REFERENCES stores(id)
  );

  CREATE TABLE IF NOT EXISTS provision_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id TEXT NOT NULL,
    timestamp TEXT NOT NULL DEFAULT (datetime('now')),
    message TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'info',
    raw_output TEXT,
    FOREIGN KEY (store_id) REFERENCES stores(id)
  );

  CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
  CREATE INDEX IF NOT EXISTS idx_jobs_store_id ON jobs(store_id);
  CREATE INDEX IF NOT EXISTS idx_events_store_id ON provision_events(store_id);
  CREATE INDEX IF NOT EXISTS idx_stores_status ON stores(status);
`);

// Prepared statements
const stmts = {
  // Stores
  createStore: db.prepare(`
    INSERT INTO stores (id, name, namespace, helm_release, hostname, engine, status, pvc_size)
    VALUES (@id, @name, @namespace, @helmRelease, @hostname, @engine, @status, @pvcSize)
  `),
  getStore: db.prepare('SELECT * FROM stores WHERE id = ?'),
  listStores: db.prepare('SELECT * FROM stores ORDER BY created_at DESC'),
  updateStoreStatus: db.prepare(`
    UPDATE stores SET status = @status, updated_at = datetime('now') WHERE id = @id
  `),
  updateStoreUrls: db.prepare(`
    UPDATE stores SET store_url = @storeUrl, admin_url = @adminUrl, status = 'READY', updated_at = datetime('now') WHERE id = @id
  `),
  updateStoreError: db.prepare(`
    UPDATE stores SET status = 'FAILED', last_error = @error, updated_at = datetime('now') WHERE id = @id
  `),
  deleteStore: db.prepare('DELETE FROM stores WHERE id = ?'),
  getStoreCounts: db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'READY' THEN 1 ELSE 0 END) as ready,
      SUM(CASE WHEN status = 'PROVISIONING' THEN 1 ELSE 0 END) as provisioning,
      SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) as failed,
      SUM(CASE WHEN status = 'DELETING' THEN 1 ELSE 0 END) as deleting
    FROM stores
  `),

  // Jobs
  createJob: db.prepare(`
    INSERT INTO jobs (id, store_id, type, status, max_attempts)
    VALUES (@id, @storeId, @type, 'PENDING', @maxAttempts)
  `),
  claimJob: db.prepare(`
    UPDATE jobs SET status = 'RUNNING', owner = @owner, started_at = datetime('now'), attempts = attempts + 1
    WHERE id = @id AND status = 'PENDING'
  `),
  completeJob: db.prepare(`
    UPDATE jobs SET status = 'COMPLETED', completed_at = datetime('now') WHERE id = ?
  `),
  failJob: db.prepare(`
    UPDATE jobs SET status = @status, error = @error, completed_at = datetime('now') WHERE id = @id
  `),
  retryJob: db.prepare(`
    UPDATE jobs SET status = 'PENDING', owner = NULL WHERE id = ?
  `),
  getPendingJobs: db.prepare(`
    SELECT j.*, s.name as store_name, s.namespace, s.helm_release, s.hostname, s.pvc_size, s.engine
    FROM jobs j
    JOIN stores s ON j.store_id = s.id
    WHERE j.status = 'PENDING'
    ORDER BY j.created_at ASC
    LIMIT ?
  `),
  getJobsByStoreId: db.prepare('SELECT * FROM jobs WHERE store_id = ? ORDER BY created_at DESC'),

  // Provision Events
  createEvent: db.prepare(`
    INSERT INTO provision_events (store_id, message, level, raw_output)
    VALUES (@storeId, @message, @level, @rawOutput)
  `),
  getEventsByStoreId: db.prepare(`
    SELECT * FROM provision_events WHERE store_id = ? ORDER BY timestamp DESC LIMIT 50
  `),
  deleteEventsByStoreId: db.prepare('DELETE FROM provision_events WHERE store_id = ?'),
  deleteJobsByStoreId: db.prepare('DELETE FROM jobs WHERE store_id = ?'),
};

// Metrics counters stored in memory
const metrics = {
  storesCreatedTotal: 0,
  provisioningFailuresTotal: 0,
  storesDeletedTotal: 0,
  provisioningTimeSamples: [],
};

module.exports = { db, stmts, metrics };
