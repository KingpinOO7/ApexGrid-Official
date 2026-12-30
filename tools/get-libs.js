'use strict';
/*
 * Downloads the 4 third-party libraries into ./lib so the app never needs the internet again.
 * Run once on a PC that has internet:   node tools/get-libs.js     (or double-click get-libs.bat)
 * Uses the same versions the app already loaded from the internet.
 */
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const LIBS = [
  { file: 'three.min.js',      url: 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',                         must: 'THREE',        name: 'Three.js r128 (MIT)' },
  { file: 'OrbitControls.js',  url: 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js',          must: 'OrbitControls', name: 'Three.js OrbitControls r128 (MIT)' },
  { file: 'chart.umd.min.js',  url: 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',                    must: 'Chart',        name: 'Chart.js 4.4.1 (MIT)' },
  { file: 'xlsx.full.min.js',  url: 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',                       must: 'XLSX',         name: 'SheetJS 0.18.5 (Apache-2.0)' },
];

function fetchBuffer(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https:') ? https : http;
    const req = lib.get(url, { headers: { 'User-Agent': 'muscat-erp-get-libs' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (redirects <= 0) return reject(new Error('Too many redirects'));
        return resolve(fetchBuffer(new URL(res.headers.location, url).toString(), redirects - 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode + ' for ' + url)); }
      const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => resolve(Buffer.concat(chunks)));
    });
    req.setTimeout(30000, () => req.destroy(new Error('Timed out: ' + url)));
    req.on('error', reject);
  });
}

// Downloads one file; refuses empty or wrong-looking content; writes atomically.
async function downloadTo(url, dest, mustContain) {
  const buf = await fetchBuffer(url);
  if (buf.length < 1000) throw new Error('Downloaded file is too small (' + buf.length + ' bytes)');
  if (mustContain && !buf.toString('utf8').includes(mustContain)) throw new Error('Downloaded file does not look right (missing "' + mustContain + '")');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest + '.tmp', buf);
  fs.renameSync(dest + '.tmp', dest);
  return { bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
}

async function main() {
  const dir = path.join(__dirname, '..', 'lib');
  let failed = 0;
  for (const l of LIBS) {
    try {
      const r = await downloadTo(l.url, path.join(dir, l.file), l.must);
      console.log('OK   ' + l.file.padEnd(18) + String(r.bytes).padStart(9) + ' bytes  sha256 ' + r.sha256.slice(0, 16) + '...  ' + l.name);
    } catch (e) { failed++; console.log('FAIL ' + l.file + ' - ' + e.message); }
  }
  console.log(failed ? '\n' + failed + ' file(s) failed. Check your internet connection and run again.' : '\nAll libraries saved in lib/. You can now work offline.');
  process.exit(failed ? 1 : 0);
}

if (require.main === module) main();
module.exports = { downloadTo, LIBS };
