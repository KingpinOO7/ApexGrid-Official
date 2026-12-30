'use strict';
/* B: two-step sign-in (TOTP, RFC 6238). Works with Google or Microsoft Authenticator, no internet needed. */
const crypto = require('crypto');
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const newSecret = () => Array.from(crypto.randomBytes(32), b => A[b % 32]).join('');
const decode = s => Buffer.from((Array.from(s, c => A.indexOf(c).toString(2).padStart(5, '0')).join('').match(/.{8}/g) || []).map(b => parseInt(b, 2)));
function code(secret, step) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', decode(secret)).update(msg).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, '0');
}
/* returns the matched time step, or 0. A step already used is refused. */
function check(secret, given, last = 0, now = Date.now()) {
  const t = Math.floor(now / 30000), g = String(given || '').replace(/\s/g, '');
  for (const s of [t - 1, t, t + 1]) if (s > last && g === code(secret, s)) return s;
  return 0;
}
module.exports = { newSecret, code, check };
