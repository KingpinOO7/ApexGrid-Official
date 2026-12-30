/* 4.9.0 - safe three-way merge for saved records.
   base = what this screen started from, mine = what it wants to save, theirs = what the server holds now.
   It combines changes only when they touch different things. If both changed the same value differently it
   refuses (ok:false), so nothing is ever guessed or silently overwritten. */
(function (root) {
  'use strict';
  var CONFLICT = {};
  var STAMP = /^(updatedAt|savedAt|modifiedAt|lastSaved|lastSavedAt|lastUpdated)$/;
  function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function idOf(x) { if (!isObj(x)) return null; var k = ['id', 'no', 'key', 'code', 'work'].filter(function (n) { return x[n] !== undefined && x[n] !== ''; })[0]; return k ? k + ':' + x[k] : null; }
  function identified(list) { var seen = {}; return list.every(function (x) { var i = idOf(x); if (!i || seen[i]) return false; seen[i] = 1; return true; }); }
  function byId(list) { var m = {}; list.forEach(function (x) { m[idOf(x)] = x; }); return m; }
  function merge(b, m, t) {
    if (eq(m, t)) return m;
    if (eq(b, m)) return t;
    if (eq(b, t)) return m;
    if (isObj(m) && isObj(t) && (isObj(b) || b === undefined)) {
      var out = {}, base = b || {};
      Object.keys(Object.assign({}, base, t, m)).forEach(function (k) {
        var v = STAMP.test(k) ? m[k] : merge(base[k], m[k], t[k]);
        if (v === CONFLICT) out = CONFLICT; else if (out !== CONFLICT && v !== undefined) out[k] = v;
      });
      return out;
    }
    if (Array.isArray(m) && Array.isArray(t) && Array.isArray(b || [])) {
      var bb = b || [];
      if (identified(bb) && identified(m) && identified(t)) {
        var B = byId(bb), M = byId(m), T = byId(t), ids = t.map(idOf), res = [];
        m.map(idOf).forEach(function (i) { if (ids.indexOf(i) < 0) ids.push(i); });
        for (var n = 0; n < ids.length; n++) { var v = merge(B[ids[n]], M[ids[n]], T[ids[n]]); if (v === CONFLICT) return CONFLICT; if (v !== undefined) res.push(v); }
        return res;
      }
      if (bb.length === m.length && bb.length === t.length) { var r = []; for (var j = 0; j < m.length; j++) { var w = merge(bb[j], m[j], t[j]); if (w === CONFLICT) return CONFLICT; r.push(w); } return r; }
      // two logs that only gained entries: keep both sets of additions
      var sb = bb.map(function (x) { return JSON.stringify(x); });
      var kept = function (l) { var s = l.map(function (x) { return JSON.stringify(x); }); return sb.every(function (x) { return s.indexOf(x) > -1; }); };
      if (kept(m) && kept(t)) { var st = t.map(function (x) { return JSON.stringify(x); }); return t.concat(m.filter(function (x) { var s = JSON.stringify(x); return sb.indexOf(s) < 0 && st.indexOf(s) < 0; })); }
    }
    return CONFLICT;
  }
  // Saved values are often JSON held in a string; merge the content and return the same kind of value.
  function three(base, mine, theirs) {
    var asText = typeof mine === 'string';
    var p = function (v) { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch (e) { return v; } };
    var out = merge(p(base), p(mine), p(theirs));
    if (out === CONFLICT) return { ok: false };
    return { ok: true, value: asText && typeof out !== 'string' ? JSON.stringify(out) : out };
  }
  var api = { three: three };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.ApexMerge = api;
})(typeof self !== 'undefined' ? self : this);
