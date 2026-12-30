/* 4.10.0 - the ten work statuses and the progress rules that go with them.
   Completed = 100. Not Started and Cancelled = 0. The waiting/stopped statuses keep the real percentage.
   Cancelled work is left out of floor averages. 'In-Progress' keeps its old stored spelling so saved data still loads. */
(function (root) {
  'use strict';
  var LIST = ['Not Started', 'In-Progress', 'Pending Inspection', 'Pending Approval', 'On Hold', 'Stopped / Suspended', 'Delayed', 'Blocked', 'Completed', 'Cancelled'];
  var HELD = ['Pending Inspection', 'Pending Approval', 'On Hold', 'Stopped / Suspended', 'Delayed', 'Blocked'];
  var key = function (s) { return String(s || '').toLowerCase().replace(/[^a-z]/g, ''); };
  var ALIAS = { stopped: 'Stopped / Suspended', suspended: 'Stopped / Suspended', hold: 'On Hold', canceled: 'Cancelled', done: 'Completed', complete: 'Completed', finished: 'Completed', ongoing: 'In-Progress', wip: 'In-Progress' };
  function parse(text) { var k = key(text); if (!k) return ''; return LIST.filter(function (s) { return key(s) === k; })[0] || ALIAS[k] || ''; }
  var pct = function (v) { return Math.max(0, Math.min(100, Number(v) || 0)); };
  // progress to store when a status is chosen
  function progressFor(status, current) {
    var p = pct(current);
    if (status === 'Completed') return 100;
    if (status === 'Not Started' || status === 'Cancelled') return 0;
    if (status === 'In-Progress') return p > 0 && p < 100 ? p : 50;
    return p;
  }
  // status to store when a percentage is typed or calculated
  function statusFor(progress, current) {
    var p = pct(progress), c = parse(current);
    if (HELD.indexOf(c) > -1) return c;
    if (c === 'Cancelled' && p <= 0) return c;
    return p >= 100 ? 'Completed' : p <= 0 ? 'Not Started' : 'In-Progress';
  }
  function overall(tasks) {
    var live = (tasks || []).filter(function (t) { return parse(t.status) !== 'Cancelled'; });
    return live.length ? Math.round(live.reduce(function (a, t) { return a + pct(t.progress); }, 0) / live.length) : 0;
  }
  var api = { LIST: LIST, HELD: HELD, parse: parse, progressFor: progressFor, statusFor: statusFor, overall: overall, label: function (s) { return s === 'In-Progress' ? 'In Progress' : s; } };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.ApexStatus = api;
})(typeof self !== 'undefined' ? self : this);
