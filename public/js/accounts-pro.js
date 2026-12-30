/* accounts-pro.js - full Accounts suite on top of the OMR double-entry ledger. v4.5.4
   Adds: Receipt Vouchers, Journal Entries, Chart of Accounts, General Ledger, Trial Balance,
   Profit & Loss, Balance Sheet, Bank Reconciliation, Payables Aging, VAT summary, CSV export.
   Money is integer baisa (1 OMR = 1000 baisa). Payment vouchers stay in accounting.js / muscat-erp.js.
   Saved under key muscat_erp_ledger_pro (Owner-only write, like the ledger). */
(function (root) {
  'use strict';
  var KEY = 'muscat_erp_ledger_pro';
  var BASE = { 1010: 'Bank', 1020: 'Cash / Petty Cash', 1030: 'Cheques Issued (uncleared)', 1200: 'Accounts Receivable', 1300: 'VAT Input (5%)',
    2000: 'Accounts Payable', 2100: 'Retention Payable', 3000: "Owner's Capital", 3100: 'Retained Earnings / Drawings', 4000: 'Income / Receipts', 4100: 'Other Income',
    5100: 'Materials', 5200: 'Contractor 1 - Civil & Steel', 5210: 'Contractor 2 - Finishing', 5220: 'Contractor 3 - Aluminium/UPVC/Wood', 5230: 'Masonry Contractor',
    5300: 'Salaried Payroll', 5400: 'Per-Visit Engineers', 5500: 'Compliance & Authority Fees', 5600: 'Bank Charges', 5900: 'Other Expenses' };
  var TYPES = ['Asset', 'Liability', 'Equity', 'Income', 'Expense'];
  function typeOf(code, extra) { if (extra && extra[code]) return extra[code].type; var f = String(code)[0]; return f === '1' ? 'Asset' : f === '2' ? 'Liability' : f === '3' ? 'Equity' : f === '4' ? 'Income' : 'Expense'; }

  function toB(x) { return Math.round(Number(x) * 1000); }
  function fmt(b) { var n = (Number(b) || 0) / 1000; return n.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function today() { try { return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' }); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function validDate(d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d; }

  // ---------- data ----------
  var D = { accounts: {}, journals: [], receipts: [], bank: { stmt: [], cleared: {}, closing: 0, recs: [] } };
  function load() { try { var r = root.ErpStore && root.ErpStore.kv.getItem(KEY); if (r) { var p = JSON.parse(r); D.accounts = p.accounts || {}; D.journals = p.journals || []; D.receipts = p.receipts || []; D.bank = Object.assign({ stmt: [], cleared: {}, closing: 0, recs: [] }, p.bank || {}); } } catch (e) { /* start empty */ } }
  function save() { try { root.ErpStore && root.ErpStore.kv.setItem(KEY, JSON.stringify(D)); } catch (e) { /* ignore */ } }
  function ledger() { return root.MuscatERP && root.MuscatERP.getLedger ? root.MuscatERP.getLedger() : null; }
  function chart() { var c = Object.assign({}, BASE); Object.keys(D.accounts).forEach(function (k) { c[k] = D.accounts[k].name; }); return c; }
  var MODE_ACCT = { Bank: 1010, Cash: 1020, Cheque: 1010 };

  // all posted entries: voucher engine + receipts + journals
  function entries() {
    var L = ledger(), out = [];
    if (L) L.entries.forEach(function (e, i) { out.push({ id: 'V' + i, date: e.date, ref: e.ref, memo: e.memo, lines: e.lines, src: 'Voucher' }); });
    D.receipts.forEach(function (r) { out.push({ id: 'R' + r.no, date: r.date, ref: r.no, memo: 'Receipt: ' + r.from + (r.memo ? ' - ' + r.memo : ''), lines: [{ acct: MODE_ACCT[r.mode] || 1010, dr: r.amount }, { acct: r.acct, cr: r.amount }], src: 'Receipt' }); });
    D.journals.forEach(function (j) { out.push({ id: 'J' + j.no, date: j.date, ref: j.no, memo: j.memo, lines: j.lines, src: 'Journal' }); });
    return out.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
  }
  function balances(upTo) {
    var b = {}; entries().forEach(function (e) { if (upTo && e.date > upTo) return; e.lines.forEach(function (l) { var o = b[l.acct] || (b[l.acct] = { dr: 0, cr: 0 }); o.dr += l.dr || 0; o.cr += l.cr || 0; }); }); return b;
  }
  function trial() {
    var b = balances(), C = chart(), rows = [], tD = 0, tC = 0;
    Object.keys(b).sort().forEach(function (a) { var o = b[a], net = o.dr - o.cr; rows.push({ code: a, name: C[a] || ('Account ' + a), type: typeOf(a, D.accounts), dr: net > 0 ? net : 0, cr: net < 0 ? -net : 0 }); tD += net > 0 ? net : 0; tC += net < 0 ? -net : 0; });
    return { rows: rows, dr: tD, cr: tC, ok: tD === tC };
  }
  function ledgerOf(acct, from, to) {
    var run = 0, rows = [], dr = 0, cr = 0, open = 0;
    entries().forEach(function (e) { e.lines.forEach(function (l) { if (String(l.acct) !== String(acct)) return;
      var d = l.dr || 0, c = l.cr || 0; if (from && e.date < from) { open += d - c; return; } if (to && e.date > to) return; rows.push({ date: e.date, ref: e.ref, memo: e.memo, dr: d, cr: c, src: e.src, id: e.id }); }); });
    run = open; rows.forEach(function (r) { run += r.dr - r.cr; r.bal = run; dr += r.dr; cr += r.cr; });
    return { rows: rows, opening: open, dr: dr, cr: cr, closing: run };
  }

  // ---------- posting ----------
  function nextNo(prefix, list) { var y = (today() || '2026').slice(0, 4); return prefix + '-' + y + '-' + String(list.length + 1).padStart(3, '0'); }
  function addReceipt(o) {
    var amt = toB(o.amount); if (!(amt > 0) || !isFinite(amt)) throw new Error('Amount must be more than zero');
    if (!String(o.from || '').trim()) throw new Error('Enter who the money was received from');
    if (!validDate(o.date)) throw new Error('Date must be valid');
    if (!String(o.no || '').trim()) throw new Error('Receipt number is required');
    if (D.receipts.some(function (r) { return r.no === o.no; })) throw new Error('Duplicate receipt number ' + o.no);
    if (!chart()[o.acct]) throw new Error('Choose the account that is credited');
    var r = { no: o.no, date: o.date, from: o.from.trim(), acct: +o.acct, mode: o.mode, amount: amt, ref: o.ref || '', memo: o.memo || '' };
    D.receipts.push(r); save(); return r;
  }
  function addJournal(o) {
    if (!validDate(o.date)) throw new Error('Date must be valid');
    var lines = (o.lines || []).filter(function (l) { return l.acct && (l.dr || l.cr); }).map(function (l) { return { acct: +l.acct, dr: toB(l.dr || 0) || undefined, cr: toB(l.cr || 0) || undefined }; });
    if (lines.length < 2) throw new Error('A journal needs at least two lines');
    var C = chart(); for (var i = 0; i < lines.length; i++) if (!C[lines[i].acct]) throw new Error('Unknown account ' + lines[i].acct);
    var dr = lines.reduce(function (a, l) { return a + (l.dr || 0); }, 0), cr = lines.reduce(function (a, l) { return a + (l.cr || 0); }, 0);
    if (dr !== cr) throw new Error('Not balanced: Dr ' + fmt(dr) + ' and Cr ' + fmt(cr));
    if (!String(o.memo || '').trim()) throw new Error('Write a narration');
    var j = { no: o.no || nextNo('JV', D.journals), date: o.date, memo: o.memo.trim(), lines: lines };
    if (D.journals.some(function (x) { return x.no === j.no; })) throw new Error('Duplicate journal number ' + j.no);
    D.journals.push(j); save(); return j;
  }
  function addAccount(code, name, type) {
    code = String(code).trim(); name = String(name || '').trim();
    if (!/^\d{4}$/.test(code)) throw new Error('Account code must be 4 digits'); if (!name) throw new Error('Account name is required');
    if (chart()[code]) throw new Error('Account ' + code + ' already exists'); if (TYPES.indexOf(type) < 0) throw new Error('Choose a type');
    D.accounts[code] = { name: name, type: type }; save();
  }

  // ---------- reports ----------
  function pnl(from, to) {
    var C = chart(), inc = [], exp = [], ti = 0, te = 0, seen = {};
    entries().forEach(function (e) { if ((from && e.date < from) || (to && e.date > to)) return; e.lines.forEach(function (l) { var t = typeOf(l.acct, D.accounts); if (t !== 'Income' && t !== 'Expense') return; var o = seen[l.acct] || (seen[l.acct] = { dr: 0, cr: 0 }); o.dr += l.dr || 0; o.cr += l.cr || 0; }); });
    Object.keys(seen).sort().forEach(function (a) { var t = typeOf(a, D.accounts), o = seen[a]; if (t === 'Income') { var v = o.cr - o.dr; inc.push([a, C[a], v]); ti += v; } else { var w = o.dr - o.cr; exp.push([a, C[a], w]); te += w; } });
    return { inc: inc, exp: exp, ti: ti, te: te, net: ti - te };
  }
  function balanceSheet(upTo) {
    var C = chart(), b = balances(upTo), A = [], Li = [], Eq = [], ta = 0, tl = 0, te = 0, pl = 0;
    Object.keys(b).sort().forEach(function (a) { var t = typeOf(a, D.accounts), net = b[a].dr - b[a].cr;
      if (t === 'Asset') { A.push([a, C[a], net]); ta += net; } else if (t === 'Liability') { Li.push([a, C[a], -net]); tl += -net; } else if (t === 'Equity') { Eq.push([a, C[a], -net]); te += -net; } else pl += -net; });
    return { A: A, L: Li, E: Eq, ta: ta, tl: tl, te: te, pl: pl, check: ta - (tl + te + pl) };
  }
  function aging() {
    var L = ledger(), now = Date.parse(today()), b = { cur: 0, d30: 0, d60: 0, d90: 0 }, rows = [];
    if (L) L.vouchers.forEach(function (v) { if (v.status !== 'APPROVED') return; var d = Math.floor((now - Date.parse(v.history[v.history.length - 1].date)) / 864e5), k = d <= 30 ? 'cur' : d <= 60 ? 'd30' : d <= 90 ? 'd60' : 'd90'; b[k] += v.net; rows.push({ no: v.no, payee: v.payee, date: v.history[v.history.length - 1].date, days: d, net: v.net }); });
    return { rows: rows, b: b };
  }
  function bankBook() {   // every movement on the Bank account (1010) that has to be matched with the bank statement
    var rows = []; entries().forEach(function (e) { e.lines.forEach(function (l, i) { if (l.acct !== 1010) return; rows.push({ key: e.id + ':' + i, date: e.date, ref: e.ref, memo: e.memo, dr: l.dr || 0, cr: l.cr || 0 }); }); }); return rows;
  }
  function recon() {
    var rows = bankBook(), bookBal = 0, clearedBal = 0, unDr = 0, unCr = 0;
    rows.forEach(function (r) { var n = r.dr - r.cr; bookBal += n; if (D.bank.cleared[r.key]) clearedBal += n; else if (n > 0) unDr += n; else unCr += -n; });
    var stmtAdj = 0; D.bank.stmt.forEach(function (s) { if (!s.posted) stmtAdj += (s.dr || 0) - (s.cr || 0); });
    var closing = D.bank.closing || 0, diff = closing - (clearedBal + stmtAdj);
    return { rows: rows, bookBal: bookBal, clearedBal: clearedBal, unDr: unDr, unCr: unCr, stmtAdj: stmtAdj, closing: closing, diff: diff, expected: bookBal - unDr + unCr };
  }

  var API = { D: D, fmt: fmt, toB: toB, entries: entries, balances: balances, trial: trial, ledgerOf: ledgerOf, addReceipt: addReceipt, addJournal: addJournal, addAccount: addAccount, pnl: pnl, balanceSheet: balanceSheet, aging: aging, recon: recon, bankBook: bankBook, chart: chart, load: load, save: save, typeOf: typeOf, _reset: function () { D.accounts = {}; D.journals = []; D.receipts = []; D.bank = { stmt: [], cleared: {}, closing: 0, recs: [] }; } };
  root.AccountsPro = API;
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; }
  if (!root.document) return;

  // ---------- UI ----------
  var $ = function (s, r) { return (r || root.document).querySelector(s); };
  var tab = 'receipt', host = null;
  var TABS = [['receipt', 'Receipts'], ['journal', 'Journal'], ['coa', 'Chart of Accounts'], ['gl', 'General Ledger'], ['tb', 'Trial Balance'], ['pl', 'Profit & Loss'], ['bs', 'Balance Sheet'], ['rec', 'Bank Reconciliation'], ['age', 'Payables Aging'], ['vat', 'VAT']];
  function toast(m) { try { root.toast ? root.toast(m) : null; } catch (e) { /* ignore */ } }
  function who() { try { return root.ERPUser ? root.ERPUser.name : ''; } catch (e) { return ''; } }
  function canWrite() { try { return !(root.MuscatERP && root.MuscatERP.canPerform) || root.MuscatERP.canPerform('accounts', 'work', true) !== false; } catch (e) { return true; } }
  function acctOptions(types, sel) { var C = chart(); return Object.keys(C).sort().filter(function (a) { return !types || types.indexOf(typeOf(a, D.accounts)) > -1; }).map(function (a) { return '<option value="' + a + '"' + (String(sel) === a ? ' selected' : '') + '>' + a + ' · ' + esc(C[a]) + '</option>'; }).join(''); }
  function tbl(head, rows, numCols) { return '<div class="table-wrap"><table><thead><tr>' + head.map(function (h, i) { return '<th' + (numCols && numCols.indexOf(i) > -1 ? ' class="num"' : '') + '>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + (rows.length ? rows.join('') : '<tr><td colspan="' + head.length + '" class="empty-state">Nothing here yet.</td></tr>') + '</tbody></table></div>'; }
  function tr(cells, numCols, cls) { return '<tr' + (cls ? ' class="' + cls + '"' : '') + '>' + cells.map(function (c, i) { return '<td' + (numCols && numCols.indexOf(i) > -1 ? ' class="num mono"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }
  function csv(name, rows) {
    var q = function (s) { var t = String(s == null ? '' : s); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    var blob = new Blob(['\uFEFF' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = root.document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.csv'; root.document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function field(id, label, html) { return '<div class="erp-field"><label for="' + id + '">' + label + '</label>' + html + '</div>'; }
  var inp = function (id, type, val, ph, extra) { return '<input id="' + id + '" class="search-input' + (type === 'number' || type === 'date' ? ' mono' : '') + '" type="' + type + '" value="' + esc(val == null ? '' : val) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + (extra || '') + ' />'; };
  var msgBox = '<div id="ap-msg" role="alert" style="min-height:1.3em;font-size:.82rem;margin-top:6px"></div>';
  function say(t, bad) { var m = $('#ap-msg'); if (m) { m.textContent = t; m.style.color = bad ? '#ef4444' : '#22c55e'; } }
  function val(id) { var e = $('#' + id); return e ? e.value : ''; }

  function viewReceipt() {
    var h = '<h3 class="card-heading" style="font-size:.95rem">New Receipt Voucher (money received)</h3><div class="erp-form-grid">' +
      field('ap-r-no', 'Receipt No.', inp('ap-r-no', 'text', nextNo('RV', D.receipts))) + field('ap-r-date', 'Date', inp('ap-r-date', 'date', today())) +
      field('ap-r-from', 'Received from', inp('ap-r-from', 'text', '', 'Name')) + field('ap-r-acct', 'Credit account', '<select id="ap-r-acct" class="select-input">' + acctOptions(['Income', 'Equity', 'Liability', 'Asset'], 4000) + '</select>') +
      field('ap-r-mode', 'Received through', '<select id="ap-r-mode" class="select-input"><option>Bank</option><option>Cash</option><option>Cheque</option></select>') + field('ap-r-amt', 'Amount (OMR)', inp('ap-r-amt', 'number', '', '0.000', ' step="0.001" min="0"')) +
      field('ap-r-ref', 'Bank / cheque reference', inp('ap-r-ref', 'text', '')) + field('ap-r-memo', 'Narration', inp('ap-r-memo', 'text', '')) + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn" id="ap-r-save">Post receipt</button><button type="button" class="btn" id="ap-r-save-print">Post and print</button></div>' + msgBox +
      '<h3 class="card-heading" style="font-size:.95rem;margin-top:14px">Receipts posted</h3>' +
      tbl(['No.', 'Date', 'From', 'Account', 'Mode', 'Amount (OMR)', ''], D.receipts.slice().reverse().map(function (r) { return tr([esc(r.no), r.date, esc(r.from), r.acct + ' ' + esc(chart()[r.acct] || ''), r.mode, fmt(r.amount), '<button type="button" class="btn" data-print="' + esc(r.no) + '">Print</button>'], [5]); }), [5]);
    return h;
  }
  function viewJournal() {
    var rowsH = ''; for (var i = 0; i < 4; i++) rowsH += '<tr><td><select class="select-input ap-ja">' + '<option value="">Account</option>' + acctOptions() + '</select></td><td><input class="search-input mono ap-jd" type="number" step="0.001" min="0" placeholder="Debit"></td><td><input class="search-input mono ap-jc" type="number" step="0.001" min="0" placeholder="Credit"></td></tr>';
    return '<h3 class="card-heading" style="font-size:.95rem">Journal Entry (adjustments, opening balances, transfers)</h3><div class="erp-form-grid">' + field('ap-j-no', 'Journal No.', inp('ap-j-no', 'text', nextNo('JV', D.journals))) + field('ap-j-date', 'Date', inp('ap-j-date', 'date', today())) + field('ap-j-memo', 'Narration', inp('ap-j-memo', 'text', '')) + '</div>' +
      '<div class="table-wrap"><table><thead><tr><th>Account</th><th class="num">Debit (OMR)</th><th class="num">Credit (OMR)</th></tr></thead><tbody id="ap-jl">' + rowsH + '</tbody></table></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:center"><button type="button" class="btn" id="ap-j-more">Add line</button><button type="button" class="btn" id="ap-j-save">Post journal</button><span id="ap-j-tot" class="mono" style="font-size:.8rem"></span></div>' + msgBox +
      '<h3 class="card-heading" style="font-size:.95rem;margin-top:14px">Journals posted</h3>' + tbl(['No.', 'Date', 'Narration', 'Debit (OMR)'], D.journals.slice().reverse().map(function (j) { return tr([esc(j.no), j.date, esc(j.memo), fmt(j.lines.reduce(function (a, l) { return a + (l.dr || 0); }, 0))], [3]); }), [3]);
  }
  function viewCoa() {
    var C = chart(), rows = Object.keys(C).sort().map(function (a) { return tr([a, esc(C[a]), typeOf(a, D.accounts), D.accounts[a] ? 'Added' : 'Standard']); });
    return '<h3 class="card-heading" style="font-size:.95rem">Chart of Accounts</h3><div class="erp-form-grid">' + field('ap-a-code', 'New account code (4 digits)', inp('ap-a-code', 'text', '', '1040', ' maxlength="4"')) + field('ap-a-name', 'Account name', inp('ap-a-name', 'text', '')) +
      field('ap-a-type', 'Type', '<select id="ap-a-type" class="select-input">' + TYPES.map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</select>') + '</div><button type="button" class="btn" id="ap-a-save" style="margin-top:8px">Add account</button>' + msgBox + tbl(['Code', 'Name', 'Type', 'Source'], rows);
  }
  function viewGL() {
    var acct = val('ap-g-acct') || '1010', from = val('ap-g-from'), to = val('ap-g-to'), g = ledgerOf(acct, from, to);
    return '<h3 class="card-heading" style="font-size:.95rem">General Ledger / Cash Book</h3><div class="erp-form-grid">' + field('ap-g-acct', 'Account', '<select id="ap-g-acct" class="select-input">' + acctOptions(null, acct) + '</select>') + field('ap-g-from', 'From', inp('ap-g-from', 'date', from)) + field('ap-g-to', 'To', inp('ap-g-to', 'date', to)) + '</div>' +
      '<div style="margin:8px 0;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" id="ap-g-go">Show</button><button type="button" class="btn" id="ap-g-csv">Export CSV</button></div>' +
      tbl(['Date', 'Ref', 'Narration', 'Source', 'Debit', 'Credit', 'Balance'], [tr(['', '', '<b>Opening balance</b>', '', '', '', fmt(g.opening)], [4, 5, 6])].concat(g.rows.map(function (r) { return tr([r.date, esc(r.ref), esc(r.memo), r.src, r.dr ? fmt(r.dr) : '', r.cr ? fmt(r.cr) : '', fmt(r.bal)], [4, 5, 6]); })).concat([tr(['', '', '<b>Totals / closing</b>', '', fmt(g.dr), fmt(g.cr), fmt(g.closing)], [4, 5, 6], 'total-row')]), [4, 5, 6]);
  }
  function viewTB() {
    var t = trial();
    return '<h3 class="card-heading" style="font-size:.95rem">Trial Balance (all vouchers, receipts and journals)</h3><button type="button" class="btn" id="ap-t-csv">Export CSV</button>' +
      tbl(['Code', 'Account', 'Type', 'Debit (OMR)', 'Credit (OMR)'], t.rows.map(function (r) { return tr([r.code, esc(r.name), r.type, r.dr ? fmt(r.dr) : '', r.cr ? fmt(r.cr) : ''], [3, 4]); }).concat([tr(['', '<b>Total</b>', '', fmt(t.dr), fmt(t.cr)], [3, 4], 'total-row')]), [3, 4]) +
      '<p style="font-weight:700;color:' + (t.ok ? '#22c55e' : '#ef4444') + '">' + (t.ok ? '✔ Trial balance is balanced.' : '✖ NOT balanced. Difference ' + fmt(Math.abs(t.dr - t.cr)) + ' OMR.') + '</p>';
  }
  function viewPL() {
    var from = val('ap-p-from'), to = val('ap-p-to'), p = pnl(from, to);
    return '<h3 class="card-heading" style="font-size:.95rem">Profit &amp; Loss Statement</h3><div class="erp-form-grid">' + field('ap-p-from', 'From', inp('ap-p-from', 'date', from)) + field('ap-p-to', 'To', inp('ap-p-to', 'date', to)) + '</div><button type="button" class="btn" id="ap-p-go" style="margin:8px 0">Show</button>' +
      tbl(['Code', 'Income', 'OMR'], p.inc.map(function (r) { return tr([r[0], esc(r[1]), fmt(r[2])], [2]); }).concat([tr(['', '<b>Total income</b>', fmt(p.ti)], [2], 'total-row')]), [2]) +
      tbl(['Code', 'Expenses', 'OMR'], p.exp.map(function (r) { return tr([r[0], esc(r[1]), fmt(r[2])], [2]); }).concat([tr(['', '<b>Total expenses</b>', fmt(p.te)], [2], 'total-row')]), [2]) +
      '<p style="font-weight:700;color:' + (p.net >= 0 ? '#22c55e' : '#ef4444') + '">' + (p.net >= 0 ? 'Net surplus: ' : 'Net deficit: ') + fmt(Math.abs(p.net)) + ' OMR</p><p class="card-sub">Payment vouchers are owner-side project costs, so a construction owner usually shows a deficit until sales or rent are recorded as income.</p>';
  }
  function viewBS() {
    var to = val('ap-b-to') || today(), s = balanceSheet(to), blk = function (t, r) { return tbl(['Code', t, 'OMR'], r.map(function (x) { return tr([x[0], esc(x[1]), fmt(x[2])], [2]); }), [2]); };
    return '<h3 class="card-heading" style="font-size:.95rem">Balance Sheet</h3><div class="erp-form-grid">' + field('ap-b-to', 'As at', inp('ap-b-to', 'date', to)) + '</div><button type="button" class="btn" id="ap-b-go" style="margin:8px 0">Show</button>' +
      blk('Assets', s.A) + '<p class="mono"><b>Total assets: ' + fmt(s.ta) + '</b></p>' + blk('Liabilities', s.L) + blk('Equity', s.E) +
      '<p class="mono">Profit / (loss) to date: ' + fmt(s.pl) + '</p><p class="mono"><b>Liabilities + equity + profit: ' + fmt(s.tl + s.te + s.pl) + '</b></p>' +
      '<p style="font-weight:700;color:' + (s.check === 0 ? '#22c55e' : '#ef4444') + '">' + (s.check === 0 ? '✔ Assets equal liabilities + equity.' : '✖ Difference ' + fmt(Math.abs(s.check)) + ' OMR.') + '</p>';
  }
  function viewRec() {
    var r = recon(), stm = D.bank.stmt;
    return '<h3 class="card-heading" style="font-size:.95rem">Bank Reconciliation (account 1010 Bank)</h3><p class="card-sub">Tick each book entry that appears on the bank statement. Add statement-only items (bank charges, direct deposits). The difference must be 0.000.</p>' +
      '<div class="erp-form-grid">' + field('ap-c-close', 'Closing balance on bank statement (OMR)', inp('ap-c-close', 'number', (r.closing / 1000).toFixed(3), '', ' step="0.001"')) + '</div>' +
      tbl(['Cleared', 'Date', 'Ref', 'Narration', 'Debit (in)', 'Credit (out)'], r.rows.map(function (x) { return tr(['<input type="checkbox" class="ap-clr" data-k="' + esc(x.key) + '"' + (D.bank.cleared[x.key] ? ' checked' : '') + ' aria-label="Cleared">', x.date, esc(x.ref), esc(x.memo), x.dr ? fmt(x.dr) : '', x.cr ? fmt(x.cr) : ''], [4, 5]); }), [4, 5]) +
      '<h3 class="card-heading" style="font-size:.95rem;margin-top:12px">Items only on the bank statement</h3><div class="erp-form-grid">' + field('ap-s-date', 'Date', inp('ap-s-date', 'date', today())) + field('ap-s-desc', 'Description', inp('ap-s-desc', 'text', '', 'e.g. Bank charges')) +
      field('ap-s-type', 'Type', '<select id="ap-s-type" class="select-input"><option value="cr">Money out (charge)</option><option value="dr">Money in (deposit)</option></select>') + field('ap-s-amt', 'Amount (OMR)', inp('ap-s-amt', 'number', '', '0.000', ' step="0.001" min="0"')) + '</div>' +
      '<button type="button" class="btn" id="ap-s-add" style="margin-top:8px">Add statement item</button>' + msgBox +
      tbl(['Date', 'Description', 'In', 'Out', ''], stm.map(function (s, i) { return tr([s.date, esc(s.desc), s.dr ? fmt(s.dr) : '', s.cr ? fmt(s.cr) : '', s.posted ? 'Posted to books' : '<button type="button" class="btn" data-post="' + i + '">Post to books</button>'], [2, 3]); }), [2, 3]) +
      '<div class="kv-grid" style="margin-top:10px"><div class="kv-item"><span>Book balance</span><b class="mono">' + fmt(r.bookBal) + '</b></div><div class="kv-item"><span>Cleared (ticked) balance</span><b class="mono">' + fmt(r.clearedBal) + '</b></div><div class="kv-item"><span>Statement closing</span><b class="mono">' + fmt(r.closing) + '</b></div><div class="kv-item"><span>Difference</span><b class="mono" style="color:' + (r.diff === 0 ? '#22c55e' : '#ef4444') + '">' + fmt(r.diff) + '</b></div></div>' +
      '<p style="font-weight:700;color:' + (r.diff === 0 ? '#22c55e' : '#ef4444') + '">' + (r.diff === 0 ? '✔ Reconciled.' : '✖ Not reconciled yet. Tick the entries that appear on the statement, or add the missing statement items.') + '</p>' +
      '<button type="button" class="btn" id="ap-c-save">Save reconciliation</button>' +
      (D.bank.recs.length ? tbl(['Saved on', 'Statement closing', 'Difference', 'By'], D.bank.recs.slice().reverse().map(function (x) { return tr([x.date, fmt(x.closing), fmt(x.diff), esc(x.by)], [1, 2]); }), [1, 2]) : '');
  }
  function viewAge() {
    var a = aging();
    return '<h3 class="card-heading" style="font-size:.95rem">Payables Aging (approved, not yet paid)</h3>' + tbl(['Voucher', 'Payee', 'Approved on', 'Days', 'Net (OMR)'], a.rows.map(function (r) { return tr([esc(r.no), esc(r.payee), r.date, r.days, fmt(r.net)], [3, 4]); }), [3, 4]) +
      '<div class="kv-grid" style="margin-top:10px"><div class="kv-item"><span>0-30 days</span><b class="mono">' + fmt(a.b.cur) + '</b></div><div class="kv-item"><span>31-60 days</span><b class="mono">' + fmt(a.b.d30) + '</b></div><div class="kv-item"><span>61-90 days</span><b class="mono">' + fmt(a.b.d60) + '</b></div><div class="kv-item"><span>Over 90 days</span><b class="mono">' + fmt(a.b.d90) + '</b></div></div>';
  }
  function viewVat() {
    var g = ledgerOf(1300); return '<h3 class="card-heading" style="font-size:.95rem">VAT Input (5%) account</h3><p class="mono"><b>VAT input balance: ' + fmt(g.closing) + ' OMR</b></p>' + tbl(['Date', 'Ref', 'Narration', 'Debit', 'Credit'], g.rows.map(function (r) { return tr([r.date, esc(r.ref), esc(r.memo), r.dr ? fmt(r.dr) : '', r.cr ? fmt(r.cr) : ''], [3, 4]); }), [3, 4]);
  }
  var VIEWS = { receipt: viewReceipt, journal: viewJournal, coa: viewCoa, gl: viewGL, tb: viewTB, pl: viewPL, bs: viewBS, rec: viewRec, age: viewAge, vat: viewVat };

  function render() {
    if (!host) return; var keep = root.document.activeElement && root.document.activeElement.id;
    host.querySelector('#ap-body').innerHTML = VIEWS[tab]();
    host.querySelectorAll('.ap-tab').forEach(function (b) { var on = b.dataset.t === tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    wire(); if (keep) { var e = $('#' + keep, host); if (e && e.focus) try { e.focus(); } catch (x) { /* ignore */ } }
  }
  function guard(fn) { return function () { if (!canWrite()) { say('You do not have rights to post accounting entries.', true); return; } try { fn(); } catch (e) { say(e.message, true); } }; }
  function wire() {
    var b = host, on = function (id, fn) { var e = $('#' + id, b); if (e) e.addEventListener('click', fn); };
    var postR = function (print) { return guard(function () { var r = addReceipt({ no: val('ap-r-no'), date: val('ap-r-date'), from: val('ap-r-from'), acct: val('ap-r-acct'), mode: val('ap-r-mode'), amount: val('ap-r-amt'), ref: val('ap-r-ref'), memo: val('ap-r-memo') }); render(); say('Receipt ' + r.no + ' posted.'); if (print) printReceipt(r.no); }); };
    on('ap-r-save', postR(false)); on('ap-r-save-print', postR(true));
    b.querySelectorAll('[data-print]').forEach(function (x) { x.addEventListener('click', function () { printReceipt(x.dataset.print); }); });
    on('ap-j-more', function () { var t = $('#ap-jl', b), r = t.rows[0].cloneNode(true); r.querySelectorAll('input').forEach(function (i) { i.value = ''; }); t.appendChild(r); wireJ(); });
    on('ap-j-save', guard(function () { var lines = []; b.querySelectorAll('#ap-jl tr').forEach(function (r) { lines.push({ acct: r.querySelector('.ap-ja').value, dr: r.querySelector('.ap-jd').value, cr: r.querySelector('.ap-jc').value }); }); var j = addJournal({ no: val('ap-j-no'), date: val('ap-j-date'), memo: val('ap-j-memo'), lines: lines }); render(); say('Journal ' + j.no + ' posted.'); }));
    wireJ();
    on('ap-a-save', guard(function () { addAccount(val('ap-a-code'), val('ap-a-name'), val('ap-a-type')); render(); say('Account added.'); }));
    on('ap-g-go', render); on('ap-p-go', render); on('ap-b-go', render);
    on('ap-g-csv', function () { var g = ledgerOf(val('ap-g-acct') || '1010', val('ap-g-from'), val('ap-g-to')); csv('ledger-' + (val('ap-g-acct') || '1010'), [['Date', 'Ref', 'Narration', 'Source', 'Debit OMR', 'Credit OMR', 'Balance OMR']].concat(g.rows.map(function (r) { return [r.date, r.ref, r.memo, r.src, (r.dr / 1000).toFixed(3), (r.cr / 1000).toFixed(3), (r.bal / 1000).toFixed(3)]; }))); });
    on('ap-t-csv', function () { var t = trial(); csv('trial-balance', [['Code', 'Account', 'Type', 'Debit OMR', 'Credit OMR']].concat(t.rows.map(function (r) { return [r.code, r.name, r.type, (r.dr / 1000).toFixed(3), (r.cr / 1000).toFixed(3)]; }))); });
    b.querySelectorAll('.ap-clr').forEach(function (c) { c.addEventListener('change', guard(function () { if (c.checked) D.bank.cleared[c.dataset.k] = true; else delete D.bank.cleared[c.dataset.k]; save(); render(); })); });
    var cl = $('#ap-c-close', b); if (cl) cl.addEventListener('change', guard(function () { D.bank.closing = toB(cl.value || 0); save(); render(); }));
    on('ap-s-add', guard(function () { var amt = toB(val('ap-s-amt')); if (!(amt > 0)) throw new Error('Enter the amount'); if (!validDate(val('ap-s-date'))) throw new Error('Date must be valid'); if (!val('ap-s-desc').trim()) throw new Error('Enter a description'); var t = val('ap-s-type'); D.bank.stmt.push({ date: val('ap-s-date'), desc: val('ap-s-desc').trim(), dr: t === 'dr' ? amt : 0, cr: t === 'cr' ? amt : 0, posted: false }); save(); render(); }));
    b.querySelectorAll('[data-post]').forEach(function (x) { x.addEventListener('click', guard(function () { var s = D.bank.stmt[+x.dataset.post]; if (!s || s.posted) return;
      var j = addJournal({ date: s.date, memo: 'Bank statement: ' + s.desc, lines: s.dr ? [{ acct: 1010, dr: s.dr / 1000 }, { acct: 4100, cr: s.dr / 1000 }] : [{ acct: 5600, dr: s.cr / 1000 }, { acct: 1010, cr: s.cr / 1000 }] });
      s.posted = true; s.jv = j.no; var row = bankBook().filter(function (r) { return r.ref === j.no && r.key.charAt(0) === 'J'; })[0]; if (row) D.bank.cleared[row.key] = true; save(); render(); say('Posted as ' + j.no + ' (' + (s.dr ? 'Bank / Other Income' : 'Bank Charges / Bank') + ').'); })); });
    on('ap-c-save', guard(function () { var r = recon(); D.bank.recs.push({ date: today(), closing: r.closing, diff: r.diff, by: who() }); save(); render(); say(r.diff === 0 ? 'Reconciliation saved. Reconciled.' : 'Saved, but the difference is not zero.', r.diff !== 0); }));
  }
  function wireJ() { var upd = function () { var d = 0, c = 0; host.querySelectorAll('#ap-jl tr').forEach(function (r) { d += toB(r.querySelector('.ap-jd').value || 0); c += toB(r.querySelector('.ap-jc').value || 0); }); var t = $('#ap-j-tot', host); if (t) { t.textContent = 'Dr ' + fmt(d) + '  |  Cr ' + fmt(c) + (d === c && d ? '  ✔' : ''); t.style.color = d === c && d ? '#22c55e' : ''; } };
    host.querySelectorAll('#ap-jl input').forEach(function (i) { i.oninput = upd; }); upd(); }
  function printReceipt(no) {
    var r = D.receipts.filter(function (x) { return x.no === no; })[0]; if (!r || !root.PrintHelper) return;
    root.PrintHelper.printReceipt({ no: r.no, date: r.date, from: r.from, account: chart()[r.acct] || '', mode: r.mode, ref: r.ref, amount: r.amount, memo: r.memo }, { preparedBy: who() });
  }
  function mount() {
    var panel = $('#tab-accounts'); if (!panel || $('#accpro-card')) return; load();
    host = root.document.createElement('div'); host.id = 'accpro-card'; host.className = 'glass-card card-pad';
    host.innerHTML = '<div class="toolbar" style="margin-bottom:8px"><div><h2 class="card-heading">Accounts Suite</h2><p class="card-sub">Receipts, journals, ledger, trial balance, profit &amp; loss, balance sheet, bank reconciliation, aging and VAT. Everything posts to one double-entry book in OMR (3 decimals).</p></div></div>' +
      '<div role="tablist" aria-label="Accounts suite" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' + TABS.map(function (t) { return '<button type="button" role="tab" class="btn ap-tab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="ap-body"></div>';
    var wrap = panel.firstElementChild; var cards = wrap ? wrap.children : []; if (cards.length > 1) wrap.insertBefore(host, cards[1]); else (wrap || panel).appendChild(host);
    host.querySelectorAll('.ap-tab').forEach(function (b) { b.addEventListener('click', function () { tab = b.dataset.t; render(); }); });
    render();
  }
  function boot() { var tries = 0, t = setInterval(function () { tries++; if (root.MuscatERP && root.MuscatERP.getLedger && root.MuscatERP.getLedger()) { clearInterval(t); mount(); } else if (tries > 80) clearInterval(t); }, 400); }
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', boot); else boot();
  root.AccountsPro.refresh = function () { if (host) render(); };
})(typeof window !== 'undefined' ? window : globalThis);
