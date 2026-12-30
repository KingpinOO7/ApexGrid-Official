'use strict';
/* SQLite storage (built into Node 22.13+). One file: data/apexgrid.db. Old data/*.json files are imported once and left untouched. */
const fs = require('fs'), path = require('path');

module.exports = function openDb(dataDir, keyRe) {
  const file = path.join(dataDir, 'apexgrid.db');
  let Database;
  try { Database = require('node:sqlite').DatabaseSync; } catch (e) {
    // never fall back to the old files once a database exists: that would show out-of-date data
    if (fs.existsSync(file)) throw new Error('This data needs Node.js 22.13 or newer. Please update Node.js.');
    return null;
  }
  const db = new Database(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;');
  db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, version INTEGER NOT NULL, updatedAt TEXT NOT NULL, value TEXT NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS meta (name TEXT PRIMARY KEY, value TEXT)');
  const get = db.prepare('SELECT * FROM kv WHERE key = ?');
  const put = db.prepare('INSERT INTO kv (key, version, updatedAt, value) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET version = excluded.version, updatedAt = excluded.updatedAt, value = excluded.value');
  const all = db.prepare('SELECT key FROM kv ORDER BY key');
  const store = {
    read(key) { const r = get.get(key); return r ? { key: r.key, version: r.version, updatedAt: r.updatedAt, value: JSON.parse(r.value) } : null; },
    write(rec) { put.run(rec.key, rec.version, rec.updatedAt, JSON.stringify(rec.value === undefined ? null : rec.value)); },
    keys() { return all.all().map(r => r.key); },
    close() { try { db.close(); } catch (e) { /* already closed */ } },
  };
  if (!db.prepare("SELECT 1 FROM meta WHERE name = 'imported'").get()) {
    db.exec('BEGIN');
    try {
      for (const n of fs.readdirSync(dataDir)) {
        const key = n.replace(/\.json(\.prev)?$/, '');
        if (key === n || !keyRe.test(key) || store.read(key)) continue;
        for (const f of [key + '.json', key + '.json.prev']) {
          try { const r = JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8')); if (typeof r.version === 'number') { store.write({ key, version: r.version, updatedAt: r.updatedAt || '', value: r.value }); break; } } catch (e) { /* try the previous copy */ }
        }
        if (!store.read(key)) throw new Error('Cannot read the old data file for "' + key + '". Nothing was changed.');
      }
      db.prepare("INSERT INTO meta (name, value) VALUES ('imported', ?)").run(new Date().toISOString());
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); db.close(); throw e; }
  }
  return store;
};
