#!/usr/bin/env node
'use strict';
/* ApexGrid reset: empties ALL project data (buildings, floors, ledgers, stock, tasks, workforce, assets, requisitions).
   Keeps: sign-in accounts, and the company name/logo saved in Setup (add --all to clear those too).
   A full copy of the database is saved first in the backups folder.
   Usage:  node tools/reset-data.js --yes [--all] [--data <folder>] [--backups <folder>]               */
const fs = require('fs'), path = require('path');
const arg = n => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const ROOT = path.join(__dirname, '..');
const dataDir = arg('--data') || process.env.DATA_DIR || path.join(ROOT, 'data');
const backupDir = arg('--backups') || process.env.BACKUP_DIR || path.join(ROOT, 'backups');
const file = path.join(dataDir, 'apexgrid.db');
if (!process.argv.includes('--yes')) { console.log('This empties all project data in ' + dataDir + '.\nA backup copy is made first. Run again with --yes to continue.'); process.exit(1); }
if (!fs.existsSync(file)) { console.log('No database found at ' + file + '. Nothing to clear.'); process.exit(0); }
let Database; try { Database = require('node:sqlite').DatabaseSync; } catch (e) { console.error('Node.js 22.13 or newer is needed.'); process.exit(2); }
fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const db = new Database(file);
db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
const copy = path.join(backupDir, 'before-reset-' + stamp + '.db');
fs.copyFileSync(file, copy);
const all = process.argv.includes('--all');
const before = db.prepare('SELECT COUNT(*) n FROM kv').get().n;
db.exec(all ? 'DELETE FROM kv' : "DELETE FROM kv WHERE key <> 'erp_company'");
const after = db.prepare('SELECT COUNT(*) n FROM kv').get().n;
db.close();
console.log('Backup saved: ' + copy + '\nRecords before: ' + before + ', after: ' + after + (all ? '' : ' (company name and logo kept)') + '\nSign-in accounts were not touched. Start the server again.');
