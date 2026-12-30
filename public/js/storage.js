/*
 * ErpStore - browser-side storage adapter for Muscat ERP (Stage B)
 *
 * Replaces direct localStorage use. Data is saved on the local server (./data),
 * so every browser/device that opens the same server sees the same information.
 * If the server is unreachable (for example the file was opened with file://),
 * it falls back to localStorage and says so via ErpStore.mode.
 *
 * Usage:
 *   await ErpStore.init();                    // once, before the app starts
 *   const project = ErpStore.get('project');  // synchronous read from cache
 *   await ErpStore.set('project', obj);       // saves to the server
 *   ErpStore.on('status', fn)                 // 'server' | 'local' | 'conflict' | 'error'
 */
(function (global) {
  'use strict';
  var PREFIX = 'muscat-erp:';
  var cache = {};      // key -> value
  var versions = {};   // key -> server version
  var bases = {};      // B 4.9.0: key -> what this screen last loaded or saved (the common starting point for a merge)
  function snap(k, v) { bases[k] = JSON.stringify(v === undefined ? null : v); }
  var listeners = {};
  var queue = {};      // key -> promise chain, so saves of one key never overlap
  var pending = 0;     // number of saves not yet confirmed by the server
  var store = { mode: 'unknown' };
  // Each building keeps its own copy of every key. Building 1 uses the original names.
  var building = 'b1', writable = function () { return true; };
  var SHARED = { erp_company: 1, erp_workforce_assets: 1 };
  store.setScope = function (id, canWrite) { building = id; if (canWrite) writable = canWrite; };

  function emit(ev, data) { (listeners[ev] || []).forEach(function (f) { try { f(data); } catch (e) { console.error(e); } }); }
  store.on = function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); };

  function lsGet(k) { try { var v = localStorage.getItem(PREFIX + k); return v === null ? undefined : JSON.parse(v); } catch (e) { return undefined; } }
  function lsSet(k, v) { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); return true; } catch (e) { emit('status', { state: 'error', message: 'Browser storage is full or blocked' }); return false; } }
  function lsKeys() { var out = []; try { for (var i = 0; i < localStorage.length; i++) { var n = localStorage.key(i); if (n && n.indexOf(PREFIX) === 0) out.push(n.slice(PREFIX.length)); } } catch (e) { /* blocked */ } return out; }

  var knownKeys = null;
  function api(path, opts) {
    return fetch(path, opts).then(function (r) {
      if (r.status === 401 && !window.__erp401 && path.indexOf('/api/login') < 0 && path.indexOf('/api/me') < 0) { window.__erp401 = true; location.reload(); } // B 4.5.22: session ended (server restart or 12 h): back to the sign-in screen
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, ok: r.ok, body: j }; });
    });
  }

  store.init = function () {
    if (location.protocol === 'file:') { return Promise.resolve(useLocal()); }
    return api('/api/health').then(function (h) {
      if (!h.ok || !h.body.ok) return useLocal();
      store.mode = 'server'; store.serverVersion = h.body.version;
      return api('/api/keys').then(function (k) {
        knownKeys = {}; (k.body.keys || []).forEach(function (x) { knownKeys[x] = 1; }); // B 4.5.22: remember which keys exist so refresh() never asks for a missing one
        var mine = (k.body.keys || []).filter(function (key) { var m = /^(b\d+)__/.exec(key); return SHARED[key] || (m ? m[1] : 'b1') === building; });
        return Promise.all(mine.map(function (key) {
          return api('/api/data/' + key).then(function (r) { if (r.ok) { cache[key] = r.body.value; versions[key] = r.body.version; snap(key, r.body.value); } });
        }));
      }).then(function () { emit('status', { state: 'server' }); return store.mode; });
    }).catch(function () { return useLocal(); });
  };

  function useLocal() {
    store.mode = 'local';
    lsKeys().forEach(function (k) { cache[k] = lsGet(k); });
    emit('status', { state: 'local' });
    return store.mode;
  }

  store.refresh = function (key) {
    if (store.mode !== 'server') return Promise.resolve(store.get(key));
    if (!/^[a-z0-9_-]{1,64}$/.test(key)) return Promise.reject(new Error('Bad key: ' + key));
    if (pending) return Promise.resolve(store.get(key));
    if (knownKeys && !knownKeys[key] && !(key in versions)) return Promise.resolve(store.get(key)); // B 4.5.22: key not created yet: no request, no 404 in the console
    return api('/api/data/' + key).then(function (r) {
      if (r.ok) { cache[key] = r.body.value; versions[key] = r.body.version; snap(key, r.body.value); emit('status', { state:'server', key:key, version:r.body.version }); return cache[key]; }
      if (r.status === 404) { delete cache[key]; delete versions[key]; return undefined; }
      throw new Error((r.body && r.body.error) || ('Refresh failed (' + r.status + ')'));
    });
  };
  store.get = function (key, fallback) { return key in cache ? cache[key] : fallback; };
  store.keys = function () { return Object.keys(cache); };

  store.set = function (key, value, opts) {
    var force = !!(opts && opts.force);
    if (!/^[a-z0-9_-]{1,64}$/.test(key)) return Promise.reject(new Error('Bad key: ' + key));
    cache[key] = value;
    if (store.mode !== 'server') { lsSet(key, value); return Promise.resolve({ key: key, local: true }); }
    // B 4.9.0: the server copy changed meanwhile: combine both sets of changes when they do not clash.
    // versions[key] is left old on purpose: this screen has not seen the server's change, so later saves merge again instead of undoing it.
    var mergeSave = function (mine, tries) {
      if (!global.ApexMerge || !(key in bases) || tries > 2) return Promise.resolve(null);
      return api('/api/data/' + key).then(function (cur) {
        if (!cur.ok) return null;
        var m = global.ApexMerge.three(JSON.parse(bases[key]), mine, cur.body.value);
        if (!m.ok) return null;
        return api('/api/data/' + key, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: m.value, baseVersion: cur.body.version }) }).then(function (r) {
          if (r.status === 409) return mergeSave(mine, tries + 1);
          if (!r.ok) return null;
          snap(key, mine); emit('status', { state: 'server', key: key, version: r.body.version }); return r.body;
        });
      });
    };
    var run = function () {
      var mine = cache[key];
      return api('/api/data/' + key, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(force ? { value: mine } : { value: mine, baseVersion: key in versions ? versions[key] : 0 })
      }).then(function (r) {
        if (r.ok) { versions[key] = r.body.version; snap(key, mine); if (knownKeys) knownKeys[key] = 1; emit('status', { state: 'server', key: key, version: r.body.version }); return r.body; }
        if (r.status === 409) return mergeSave(mine, 0).then(function (done) {
          if (done) return done;
          emit('status', { state: 'conflict', key: key, current: r.body.current }); var e = new Error('Data was changed elsewhere. Reload before saving.'); e.conflict = true; throw e;
        });
        throw new Error((r.body && r.body.error) || ('Save failed (' + r.status + ')'));
      });
    };
    pending++;
    queue[key] = (queue[key] || Promise.resolve()).catch(function () {}).then(run);
    queue[key].then(function () { pending--; }, function (e) {
      pending--;
      emit('status', { state: e.conflict ? 'conflict' : 'error', message: e.message });
    });
    return queue[key];
  };

  // One-time move of old localStorage keys (from the single-file versions) to the server.
  // Pass the old key names you want moved, e.g. migrateFromLocalStorage({ 'muscatErpProject': 'project' }).
  store.migrateFromLocalStorage = function (map) {
    var moved = [];
    var chain = Promise.resolve();
    Object.keys(map).forEach(function (oldKey) {
      var raw; try { raw = localStorage.getItem(oldKey); } catch (e) { raw = null; }
      if (raw === null || map[oldKey] in cache) return;
      var val; try { val = JSON.parse(raw); } catch (e) { val = raw; }
      chain = chain.then(function () { return store.set(map[oldKey], val); }).then(function () { moved.push(oldKey); });
    });
    return chain.then(function () { return moved; });
  };

  store.pending = function () { return pending; };
  // Resolves to a list of error messages. An empty list means every pending save reached the server.
  store.flush = function () {
    return Promise.all(Object.keys(queue).map(function (k) {
      return queue[k].then(function () { return null; }, function (e) { return k + ': ' + e.message; });
    })).then(function (list) { return list.filter(Boolean); });
  };

  // Synchronous string key-value view with the same method names as localStorage.
  // Lets the older app code keep calling getItem/setItem/removeItem while the data
  // really lives on the server. removeItem stores null (nothing is ever deleted from disk).
  function norm(name) { var k = String(name).toLowerCase().replace(/[^a-z0-9_-]/g, '_'); if (building !== 'b1' && !SHARED[k]) k = building + '__' + k; return k.slice(0, 64); }
  store.version = function (k) { return versions[k] || 0; };
  store.kv = {
    getItem: function (name) {
      var v = store.get(norm(name));
      return (v === undefined || v === null) ? null : (typeof v === 'string' ? v : JSON.stringify(v));
    },
    setItem: function (name, val) {
      var k = norm(name), str = String(val);
      if (!writable(k)) return;
      if (cache[k] === str && (store.mode !== 'server' || k in versions)) return; // unchanged, skip the write
      store.set(k, str).catch(function () { /* reported through the 'status' event */ });
    },
    removeItem: function (name) {
      var k = norm(name);
      if (!writable(k)) return;
      if (cache[k] === null || !(k in cache)) return;
      store.set(k, null, { force: true }).catch(function () {});
    }
  };

  store.createBackup = function () { return api('/api/backups', { method: 'POST' }).then(function (r) { return r.body; }); };
  store.listBackups = function () { return api('/api/backups').then(function (r) { return r.body.backups || []; }); };

  global.ErpStore = store;
  global.ErpKV = store.kv;
})(window);
