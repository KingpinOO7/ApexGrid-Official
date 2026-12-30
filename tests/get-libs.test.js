'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { downloadTo } = require('../tools/get-libs');

function mock() {
  const good = '/*! lib */ window.THREE = {};' + ' '.repeat(2000);
  const srv = http.createServer((req, res) => {
    if (req.url === '/redir') { res.writeHead(302, { Location: '/good.js' }); return res.end(); }
    if (req.url === '/good.js') { res.writeHead(200); return res.end(good); }
    if (req.url === '/tiny.js') { res.writeHead(200); return res.end('x'); }
    if (req.url === '/wrong.js') { res.writeHead(200); return res.end('hello world '.repeat(200)); }
    res.writeHead(404); res.end('no');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, base: 'http://127.0.0.1:' + srv.address().port })));
}

test('downloads, follows a redirect, writes atomically', async () => {
  const { srv, base } = await mock();
  const dest = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gl-')), 'lib', 'a.js');
  const r = await downloadTo(base + '/redir', dest, 'THREE');
  assert.ok(r.bytes > 1000); assert.match(r.sha256, /^[0-9a-f]{64}$/);
  assert.ok(fs.existsSync(dest)); assert.ok(!fs.existsSync(dest + '.tmp'));
  srv.close();
});

test('rejects 404, tiny and wrong-looking files and leaves no file behind', async () => {
  const { srv, base } = await mock();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-'));
  for (const [p, must] of [['/nope.js', 'THREE'], ['/tiny.js', 'THREE'], ['/wrong.js', 'THREE']]) {
    await assert.rejects(downloadTo(base + p, path.join(dir, 'x.js'), must));
    assert.ok(!fs.existsSync(path.join(dir, 'x.js')));
  }
  srv.close();
});
