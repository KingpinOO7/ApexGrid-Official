'use strict';
/* Server side of the Google Sheet import: reads one sheet tab as CSV. Only Google addresses are ever contacted. */
const https = require('https');
const MAX = 2 * 1024 * 1024;
const err = (message, status) => Object.assign(new Error(message), { status });

function toCsvUrl(link) {
  let u; try { u = new URL(String(link || '').trim()); } catch (e) { throw err('That is not a valid link.', 400); }
  if (u.protocol !== 'https:' || u.hostname !== 'docs.google.com' || u.port || u.username) throw err('Use a https://docs.google.com/spreadsheets/... link.', 400);
  const gid = (/[#&?]gid=(\d+)/.exec(u.search + u.hash) || [])[1];
  let m = /^\/spreadsheets\/d\/e\/([\w-]+)\/pub(html)?$/.exec(u.pathname);
  if (m) return `https://docs.google.com/spreadsheets/d/e/${m[1]}/pub?output=csv${gid ? '&gid=' + gid + '&single=true' : ''}`;
  m = /^\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})(\/|$)/.exec(u.pathname);
  if (m) return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? '&gid=' + gid : ''}`;
  throw err('This link is not a Google Sheet.', 400);
}

const allowedHost = h => h === 'docs.google.com' || h.endsWith('.googleusercontent.com');
const NOT_SHARED = 'Google did not return the data. In the sheet choose Share > Anyone with the link > Viewer, then try again.';

function get(url, hops) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        let next; try { next = new URL(res.headers.location, url); } catch (e) { return reject(err(NOT_SHARED, 502)); }
        if (hops <= 0 || next.protocol !== 'https:' || !allowedHost(next.hostname)) return reject(err(NOT_SHARED, 502));
        return resolve(get(next.toString(), hops - 1));
      }
      if (res.statusCode !== 200 || /text\/html/i.test(res.headers['content-type'] || '')) { res.resume(); return reject(err(NOT_SHARED, 502)); }
      let size = 0; const chunks = [];
      res.on('data', c => { size += c.length; if (size > MAX) { req.destroy(); reject(err('The sheet is larger than 2 MB.', 413)); } else chunks.push(c); });
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      res.on('error', () => reject(err('Connection to Google was interrupted.', 502)));
    });
    req.setTimeout(15000, () => req.destroy(new Error('timeout')));
    req.on('error', () => reject(err('Could not reach Google. Check the internet connection.', 502)));
  });
}

module.exports = { toCsvUrl, allowedHost, fetchCsv: link => get(toCsvUrl(link), 5) };
