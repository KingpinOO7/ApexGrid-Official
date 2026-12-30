'use strict';
/* ApexGrid storage: one SQLite database (data/apexgrid.db). Needs Node 22.13+; older Node keeps the old JSON files. */
const fs = require('fs'), path = require('path');
const KEEP = 20;   // older versions kept per record

module.exports = function openStore(dataDir, keyRe) {
  let DatabaseSync;
  try { ({ DatabaseSync } = require('node:sqlite')); } catch (e) {
    if (fs.existsSync(path.join(dataDir, 'apexgrid.db'))) throw new Error('This data is in apexgrid.db. Install Node.js 22.13 or newer.');
    return null;
  }
  const db = new DatabaseSync(path.join(dataDir, 'apexgrid.db'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, version INTEGER NOT NULL, updatedAt TEXT NOT NULL, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS history (key TEXT NOT NULL, version INTEGER NOT NULL, updatedAt TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (key, version));`);
  const get = db.prepare('SELECT * FROM kv WHERE key = ?');
  const put = db.prepare('INSERT OR REPLACE INTO kv VALUES (?, ?, ?, ?)');
  const old = db.prepare('INSERT OR REPLACE INTO history VALUES (?, ?, ?, ?)');
  const trim = db.prepare('DELETE FROM history WHERE key = ? AND version <= ?');
  const read = key => { const r = get.get(key); return r ? { key, version: r.version, updatedAt: r.updatedAt, value: JSON.parse(r.value) } : null; };
  function tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } }
  function save(rec) {
    const cur = get.get(rec.key);
    if (cur) { old.run(cur.key, cur.version, cur.updatedAt, cur.value); trim.run(rec.key, cur.version - KEEP); }
    put.run(rec.key, rec.version, rec.updatedAt, JSON.stringify(rec.value));
  }

  // one-time move of the old JSON files into the database; the files are kept in data/json-before-database
  const files = fs.readdirSync(dataDir).filter(n => n.endsWith('.json') && keyRe.test(n.slice(0, -5)));
  if (files.length && !db.prepare('SELECT COUNT(*) AS n FROM kv').get().n) {
    const recs = files.map(n => {
      for (const c of [n, n + '.prev']) { try { const r = JSON.parse(fs.readFileSync(path.join(dataDir, c), 'utf8')); if (typeof r.version === 'number') return Object.assign(r, { key: n.slice(0, -5) }); } catch (e) { /* try the previous copy */ } }
      throw new Error('Cannot read ' + n + '. Nothing was moved; fix or remove that file first.');
    });
    tx(() => recs.forEach(save));
    const keep = path.join(dataDir, 'json-before-database'); fs.mkdirSync(keep, { recursive: true });
    for (const n of files) for (const c of [n, n + '.prev']) if (fs.existsSync(path.join(dataDir, c))) fs.renameSync(path.join(dataDir, c), path.join(keep, c));
    console.log('[database] moved ' + recs.length + ' records into apexgrid.db');
  }

  return {
    read,
    write(key, value, baseVersion) {
      return tx(() => {
        const cur = read(key), v = cur ? cur.version : 0;
        if (baseVersion !== undefined && baseVersion !== null && baseVersion !== v) throw Object.assign(new Error('Version conflict'), { status: 409, current: cur });
        const rec = { key, version: v + 1, updatedAt: new Date().toISOString(), value };
        save(rec); return rec;
      });
    },
    keys: () => db.prepare('SELECT key FROM kv ORDER BY key').all().map(r => r.key).filter(k => keyRe.test(k)),
    close: () => { try { db.close(); } catch (e) { /* already closed */ } }
  };
};
