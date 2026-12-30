// print-helper.js — prints the exact A5 templates in public/forms filled with ERP data.
// Templates are static HTML: each fill-in field is a <span class="field-line"></span>
// next to a <span class="field-label">Label:</span>. We set the text of the field-line
// following a given label, tick the matching payment-mode / priority checkbox,
// fill the first items-table row and totals, and name the Prepared/Requested/Approved boxes.
(function () {
  'use strict';

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Baisa -> OMR string with thousands commas, 3 decimals and the OMR sign,
  // e.g. 120000000 -> "120,000.000 OMR" (as used on the payment voucher).
  function omr(baisa) {
    var n = Number(baisa) || 0;
    return (n / 1000).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' OMR';
  }

  // Official Accounts department account names by voucher category (matches CHART in accounting.js).
  var CATEGORY_LABELS = {
    SUPPLIER: 'Materials',
    CONTRACTOR_CIVIL: 'Contractor 1 - Civil & Steel',
    CONTRACTOR_FINISHING: 'Contractor 2 - Finishing',
    CONTRACTOR_ALUM_WOOD: 'Contractor 3 - Aluminium/UPVC/Wood',
    CONTRACTOR_MASONRY: 'Masonry Contractor',
    SALARIED_PAYROLL: 'Salaried Payroll',
    PER_VISIT_ENGINEER: 'Per-Visit Engineers',
    COMPLIANCE_FEE: 'Compliance & Authority Fees'
  };
  function categoryLabel(category) {
    return CATEGORY_LABELS[category] || category || '';
  }

  // Integer OMR amount -> English words (for "In Words:"), e.g. 4725 -> "Four Thousand Seven Hundred Twenty Five".
  function amountInWords(omrValue) {
    var n = Math.floor(Math.abs(Number(omrValue) || 0));
    if (!n) return 'Zero';
    var ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
      'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    var tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    function under1000(x) {
      var parts = [];
      var h = Math.floor(x / 100), r = x % 100;
      if (h) parts.push(ones[h] + ' Hundred');
      if (r >= 20) parts.push(tens[Math.floor(r / 10)] + (r % 10 ? ' ' + ones[r % 10] : ''));
      else if (r) parts.push(ones[r]);
      return parts.join(' ');
    }
    var scales = [[1000000000, 'Billion'], [1000000, 'Million'], [1000, 'Thousand']];
    var out = [];
    scales.forEach(function (sc) {
      var q = Math.floor(n / sc[0]);
      if (q) { out.push(under1000(q) + ' ' + sc[1]); n -= q * sc[0]; }
    });
    if (n) out.push(under1000(n));
    return out.join(' ');
  }

  function setField(doc, labelText, value) {
    var labels = doc.querySelectorAll('.field-label');
    for (var i = 0; i < labels.length; i++) {
      if (labels[i].textContent.trim() === labelText) {
        var row = labels[i].closest('.field-row');
        var line = row ? row.querySelector('.field-line') : null;
        if (line) line.textContent = value == null ? '' : String(value);
        return true;
      }
    }
    return false;
  }

  function setTick(doc, optionText) {
    var opts = doc.querySelectorAll('.pay-opts > span, .priority-opts > span');
    for (var i = 0; i < opts.length; i++) {
      if (opts[i].textContent.trim() === optionText) {
        var box = opts[i].querySelector('.chk-box');
        if (box) box.textContent = '✓';
        return true;
      }
    }
    return false;
  }

  function setSignName(doc, titleText, name) {
    if (!name) return;
    var boxes = doc.querySelectorAll('.sig-box');
    for (var i = 0; i < boxes.length; i++) {
      var t = boxes[i].querySelector('.sig-title');
      if (t && t.textContent.trim() === titleText) {
        var div = doc.createElement('div');
        div.style.cssText = 'margin-top:6mm;font-weight:600;text-align:center;';
        div.textContent = name;
        boxes[i].appendChild(div);
        return;
      }
    }
  }

  function openPrint(html, onFilled) {
    var win = window.open('', '_blank');
    if (!win) {
      if (window.toast) window.toast('Pop-up blocked: allow pop-ups to print the form.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    // Fill after the template renders in the new window.
    setTimeout(function () {
      try { onFilled(win.document); } catch (e) { console.error('[print-helper]', e); }
      setTimeout(function () { try { win.print(); } catch (e) { console.error('[print-helper]', e); } }, 300);
    }, 350);
  }

  function loadTemplate(path) {
    return fetch(path).then(function (r) {
      if (!r.ok) throw new Error('Template ' + path + ' returned ' + r.status);
      return r.text();
    });
  }

  // ---- voucher templates (Payment / Receipt): fields are <... data-f="name"> ----
  function setF(doc, name, value) { var e = doc.querySelector('[data-f="' + name + '"]'); if (e) e.textContent = value == null ? '' : String(value); return e; }
  function ddmmyyyy(d) { var m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(d || ''); }
  function setLines(doc, left, right) {
    var L = doc.querySelector('[data-f="lines"]'), R = doc.querySelector('[data-f="alines"]'); if (!L || !R) return;
    L.innerHTML = ''; R.innerHTML = '';
    left.forEach(function (t, i) {
      var a = doc.createElement('div'); a.className = 'l'; a.textContent = t; L.appendChild(a);
      var b = doc.createElement('div'); b.className = 'l'; b.textContent = right[i] || ''; R.appendChild(b);
    });
  }
  var MODE_LABEL = { BANK_TRANSFER: 'Bank Transfer', CHEQUE: 'Cheque', CASH: 'Cash' };
  function fillVoucher(doc, voucher, extra) {
    brand(doc);
    extra = extra || {};
    var netOMR = Number(voucher.net) / 1000, histDate = voucher.date || (voucher.history && voucher.history[0] && voucher.history[0].date) || '';
    setF(doc, 'no', voucher.no); setF(doc, 'date', ddmmyyyy(histDate));
    setF(doc, 'payee', voucher.payee || '');
    var desc = [categoryLabel(voucher.category), voucher.refNo ? '(' + voucher.refNo + ')' : ''].filter(Boolean).join(' ');
    var L = [desc], R = [omr(voucher.gross)];
    if (Number(voucher.vat) > 0) { L.push('VAT 5%'); R.push(omr(voucher.vat)); }
    if (Number(voucher.retention) > 0) { L.push('Retention deducted'); R.push('- ' + omr(voucher.retention)); }
    if (extra.project) { L.push('Project: ' + extra.project); R.push(''); }
    setLines(doc, L, R);
    setF(doc, 'through', MODE_LABEL[voucher.mode] || '');
    setF(doc, 'bank', extra.bankInfo || '');
    setF(doc, 'words', amountInWords(netOMR) + ' OMR Only');
    setF(doc, 'total', omr(voucher.net));
    setF(doc, 'prepared', extra.preparedBy || '');
  }
  // receipt: { no, date (YYYY-MM-DD), from, account, mode, ref, amount (baisa), memo }
  function fillReceipt(doc, r, extra) {
    brand(doc);
    extra = extra || {};
    setF(doc, 'no', r.no); setF(doc, 'date', ddmmyyyy(r.date)); setF(doc, 'payee', r.from || '');
    var L = [r.account || ''], R = [omr(r.amount)]; if (r.memo) { L.push(r.memo); R.push(''); }
    setLines(doc, L, R);
    setF(doc, 'through', r.mode || ''); setF(doc, 'bank', r.ref || '');
    setF(doc, 'words', amountInWords(Number(r.amount) / 1000) + ' OMR Only'); setF(doc, 'total', omr(r.amount));
    setF(doc, 'prepared', extra.preparedBy || '');
  }

  // B 4.5.7: form header follows the company saved under Setup; "ZAK Corp" until one is saved.
  function brand(doc) {
    var c = {}; try { c = JSON.parse(window.ErpKV.getItem('erp_company') || '{}') || {}; } catch (e) { c = {}; }
    var n = doc.querySelector('[data-co="name"]'), i = doc.querySelector('[data-co="info"]');
    if (n) n.textContent = String(c.name || '').trim() || 'ZAK Corp';
    if (i) i.textContent = [c.address, c.phone && 'Tel: ' + c.phone, c.email, c.cr && 'C.R. ' + c.cr, c.vat && 'VAT ' + c.vat].filter(Boolean).join('\n');
  }

  // Fill a material-requisition document (used by print and by the live A5 preview).
  function fillRequisition(doc, mr, extra) {
    brand(doc);
    setField(doc, 'Project / Site:', extra.project || '');
    setField(doc, 'Flat / Shop:', mr.floor || '');
    setTick(doc, 'Normal');
    const rows = Array.from(doc.querySelectorAll('.items-table tbody tr'));
    const items = Array.isArray(mr.items) ? mr.items.filter(x => x && String(x.item || '').trim()) : [];
    if (!items.length) items.push({ item: mr.item || '', qty: mr.qty || '' });
    rows.forEach((row, index) => {
      const item = items[index] || {}, cells = row.children;
      const qtyStr = String(item.qty || '').trim(), m = qtyStr.match(/^([\d.,]+)\s*(.*)$/);
      if (cells[0]) cells[0].textContent = String(index + 1);
      if (cells[2]) cells[2].textContent = item.item || '';
      if (cells[3]) cells[3].textContent = item.unit || (m && m[2]) || '';
      if (cells[4]) cells[4].textContent = m ? m[1] : qtyStr;
    });
    setSignName(doc, 'Requested By', extra.requestedBy || '');
  }

  window.PrintHelper = {
    fillVoucher: fillVoucher,
    fillReceipt: fillReceipt,
    fillRequisition: fillRequisition,
    // voucher: ledger voucher object (amounts in baisa) + { project, preparedBy }
    printVoucher: function (voucher, extra) {
      if (!voucher) return;
      extra = extra || {};
      loadTemplate('/forms/payment-voucher.html').then(function (html) {
        openPrint(html, function (doc) { fillVoucher(doc, voucher, extra); });
      }).catch(function (err) {
        console.error('[print-helper] voucher', err);
        if (window.toast) window.toast('Voucher template could not be loaded (' + err.message + ').');
      });
    },

    printReceipt: function (receipt, extra) {
      if (!receipt) return;
      loadTemplate('/forms/receipt-voucher.html').then(function (html) {
        openPrint(html, function (doc) { fillReceipt(doc, receipt, extra || {}); });
      }).catch(function (err) { if (window.toast) window.toast('Receipt template could not be loaded (' + err.message + ').'); });
    },

    // mr: { item, qty, floor } requisition data + { project, requestedBy }
    printRequisition: function (mr, extra) {
      if (!mr) return;
      extra = extra || {};
      loadTemplate('/forms/material-requisition.html').then(function (html) {
        openPrint(html, function (doc) { fillRequisition(doc, mr, extra); });
      }).catch(function (err) {
        console.error('[print-helper] requisition', err);
        if (window.toast) window.toast('Requisition template could not be loaded (' + err.message + ').');
      });
    }
  };
})();
