#!/usr/bin/env node
/* Emergency password reset for a locked-out Admin. Run ON THE SERVER COMPUTER, with the server STOPPED:
     node tools/reset-password.js <username> <new password> [data folder]
   Then start the server again and sign in. Change the password after sign in. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const [, , username, pw, dir] = process.argv;
if (!username || !pw) { console.log('Usage: node tools/reset-password.js <username> <new password> [data folder]'); process.exit(1); }
if (pw.length < 8) { console.log('The password needs at least 8 characters.'); process.exit(1); }
const file = path.join(path.resolve(dir || process.env.DATA_DIR || path.join(__dirname, '..', 'data')), 'auth', 'users.json');
if (!fs.existsSync(file)) { console.log('User file not found: ' + file); process.exit(1); }
const list = JSON.parse(fs.readFileSync(file, 'utf8')), u = list.find(x => x.username === String(username).toLowerCase());
if (!u) { console.log('No user named ' + username + '. Users: ' + list.map(x => x.username).join(', ')); process.exit(1); }
u.salt = crypto.randomBytes(16).toString('hex'); u.hash = crypto.scryptSync(pw, u.salt, 32).toString('hex'); u.active = true; delete u.totp; delete u.totpNew; delete u.totpLast;
fs.writeFileSync(file + '.tmp', JSON.stringify(list, null, 1), { mode: 0o600 }); fs.renameSync(file + '.tmp', file);
console.log('Password changed for ' + u.username + '. Start the server and sign in.');
