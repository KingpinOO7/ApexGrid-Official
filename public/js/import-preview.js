/* 4.11.0 - Excel import preview: see what was understood, match columns, check repeated rows, then import or cancel.
   Nothing changes until "Import" is pressed. */
(function (root) {
  'use strict';
  var ROLES = [['', 'Do not use'], ['floor', 'Floor'], ['flat', 'Flat / unit'], ['work', 'Work item'], ['status', 'Status'], ['progress', 'Progress %'], ['material', 'Material'], ['qty', 'Quantity'], ['received', 'Received'], ['uom', 'Unit'], ['supplier', 'Supplier'], ['date', 'Date'], ['start', 'Start date'], ['end', 'End date'], ['engineer', 'Engineer'], ['team', 'Team'], ['result', 'Remarks']];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function matrixOf(wb, name) { return root.XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' }); }

  function open(wb, fileName, isKnown, current, go) {
    var SX = root.SmartExcel; if (!SX) return go();
    var maps = {}, dedupe = true;
    var sheets = wb.SheetNames.map(function (n) { var m = matrixOf(wb, n); var known = false; try { known = !!isKnown(m, n); } catch (e) { known = false; } return { name: n, matrix: m, known: known }; });
    var box = document.createElement('div'); box.id = 'imp-preview'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Excel import preview');
    function draw() {
      var rows = sheets.map(function (s, i) {
        var rep = SX.analyze(s.matrix, s.name, maps[s.name]);
        var head = rep.header ? (s.matrix[rep.header.row - 1] || []) : [];
        var used = rep.columns || {};
        var roleAt = function (c) { return Object.keys(used).filter(function (r) { return used[r] === c; })[0] || ''; };
        var cols = s.known || !rep.header ? '' : '<div class="imp-cols">' + head.map(function (h, c) { return String(h).trim() === '' ? '' : '<label>' + esc(String(h).slice(0, 24)) + '<select data-i="' + i + '" data-c="' + c + '">' + ROLES.map(function (r) { return '<option value="' + r[0] + '"' + (roleAt(c) === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select></label>'; }).join('') + '</div>';
        var dup = rep.duplicates.length ? '<p class="imp-dup">' + rep.duplicates.length + ' repeated row(s): ' + esc(rep.duplicates.slice(0, 3).map(function (d) { return 'row ' + d.row + ' (' + d.text + ')'; }).join(', ')) + '</p>' : '';
        return '<section><h4>' + esc(s.name) + '</h4><p>' + (s.known ? 'Known template. Read automatically.' : 'Understood as: <b>' + esc(rep.kind) + '</b> · ' + rep.used + ' item(s) from ' + rep.rowsRead + ' rows') + '</p>' + cols + (s.known ? '' : dup) + '</section>';
      }).join('');
      box.innerHTML = '<div class="imp-card"><h3>Check before importing: ' + esc(fileName) + '</h3>' +
        (current ? '<p class="imp-warn">Importing replaces the current project data (' + current + ' floor(s) now). Nothing changes if you cancel.</p>' : '') +
        '<div class="imp-list">' + rows + '</div>' +
        '<label class="imp-check"><input type="checkbox" id="imp-dedupe"' + (dedupe ? ' checked' : '') + '> Skip repeated rows (keep the first one)</label>' +
        '<div class="imp-actions"><button type="button" class="btn" id="imp-cancel">Cancel</button><button type="button" class="btn btn-primary" id="imp-go">Import</button></div></div>';
    }
    box.addEventListener('change', function (e) {
      var t = e.target;
      if (t.id === 'imp-dedupe') { dedupe = t.checked; return; }
      if (t.tagName !== 'SELECT') return;
      var s = sheets[+t.getAttribute('data-i')], rep = SX.analyze(s.matrix, s.name, maps[s.name]), m = Object.assign({}, rep.columns);
      Object.keys(m).forEach(function (r) { if (m[r] === +t.getAttribute('data-c')) delete m[r]; });
      if (t.value) m[t.value] = +t.getAttribute('data-c');
      maps[s.name] = m; draw();
    });
    box.addEventListener('click', function (e) {
      if (e.target.id === 'imp-cancel') box.remove();
      if (e.target.id === 'imp-go') { box.remove(); SX.setChoices(maps, dedupe); go(); }
    });
    draw(); document.body.appendChild(box);
  }
  root.ImportPreview = { open: open };
})(typeof self !== 'undefined' ? self : this);
