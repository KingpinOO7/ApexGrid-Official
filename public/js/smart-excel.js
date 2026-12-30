/* ApexGrid 4.6.0 - Smart Excel reader.
   Reads every cell of every sheet, works out what each sheet is from its CONTENT (not from fixed template banners),
   and fills the same data lists the dashboard and Data Sheet already use. English and Arabic headers.
   The old template parsers still run first; this only handles what they did not recognise,
   and it writes a plain report of what it found and what it could not read. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.SmartExcel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const AR_DIGITS = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9 };
  const ascii = s => String(s).replace(/[٠-٩]/g, d => AR_DIGITS[d]);
  const T = v => ascii(String(v == null ? '' : v).replace(/^\uFEFF/, '').replace(/\s+/g, ' ').trim());
  const low = v => T(v).toLowerCase();
  const num = v => { const s = T(v).replace(/[, ]/g, '').replace('%', ''); if (s === '' || !/^-?\d+(\.\d+)?$/.test(s)) return null; return parseFloat(s); };

  // ---------- floors ----------
  const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
    'الأول': 1, 'الاول': 1, 'الثاني': 2, 'الثالث': 3, 'الرابع': 4, 'الخامس': 5, 'السادس': 6, 'السابع': 7, 'الثامن': 8, 'التاسع': 9, 'العاشر': 10 };
  function floorTitle(text) {
    const raw = T(text), t = raw.toLowerCase();
    if (!t || t.length > 48) return null;
    if (/\bground\b|\bg\.?\s?f\b|^gf$|الأرضي|الارضي|أرضي|ارضي/.test(t)) return 'GROUND FLOOR';
    if (/penthouse|بنتهاوس|بنت هاوس/.test(t)) return 'PENTHOUSE';
    if (/roof|terrace|السطح|سطح/.test(t)) return 'ROOF TOP';
    if (/basement|بدروم|قبو/.test(t)) return 'BASEMENT';
    if (/mezzanine|ميزانين/.test(t)) return 'MEZZANINE';
    if (/podium|بوديوم/.test(t)) return 'PODIUM';
    let m = t.match(/(?:floor|level|storey|story|flr|\bfl\b|الطابق|طابق|الدور|دور|مستوى)\s*[-#.:]?\s*(\d+)/);
    if (m) return 'FLOOR ' + parseInt(m[1], 10);
    m = t.match(/(\d+)\s*(?:st|nd|rd|th)?\s*(?:floor|level|storey|story)\b/);
    if (m) return 'FLOOR ' + parseInt(m[1], 10);
    m = t.match(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+(?:floor|level|storey|story)/);
    if (m) return 'FLOOR ' + ORD[m[1]];
    m = raw.match(/(?:الطابق|الدور)\s+(الأول|الاول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر)/);
    if (m) return 'FLOOR ' + ORD[m[1]];
    return null;
  }

  // ---------- column roles (English + Arabic) ----------
  const ROLES = [
    ['start', /\b(start|begin|commenc\w*|from)\b|بداية|بدء|البدء/],
    ['end', /\b(end|finish\w*|due|target|deadline|handover)\b|completion date|نهاية|الانتهاء|انتهاء|تسليم/],
    ['date', /\bdate\b|تاريخ/],
    ['floor', /\b(floor|level|storey|story)\b|طابق|الطابق|الدور|مستوى/],
    ['flat', /\b(flat|apartment|apt|shop|villa|room)\b|\bunit\s*(no|number|#)\b|شقة|الشقة|محل|وحدة رقم|غرفة/],
    ['uom', /\b(uom|unit of measure\w*|measure)\b|وحدة القياس/],
    ['qty', /\b(qty|quantity|required|needed|ordered|boq)\b|كمية|الكمية|المطلوب/],
    ['received', /\b(received|delivered|supplied|issued|in stock)\b|مستلم|المستلم|الوارد/],
    ['supplier', /\b(supplier|vendor|source)\b|مورد|المورد/],
    ['cost', /\b(cost|amount|price|rate|value)\b|تكلفة|المبلغ|السعر|القيمة/],
    ['engineer', /\b(engineer|inspector|visited by|supervisor)\b|مهندس|المهندس|مشرف/],
    ['team', /\b(team|contractor|subcontractor|crew|assigned|responsible)\b|فريق|مقاول|المقاول|المسؤول/],
    ['result', /\b(result|remarks?|notes?|comments?|observations?|findings?)\b|ملاحظات|ملاحظة|النتيجة/],
    ['status', /\b(status|state|condition)\b|حالة|الحالة/],
    ['progress', /progress|complet|done|achiev|percent|%|\bactual\b|انجاز|إنجاز|الإنجاز|نسبة|تقدم|التقدم|منجز/],
    ['material', /\b(material|product|goods)\b|مادة|المادة|صنف|الصنف/],
    ['work', /\b(work|task|activity|description|scope|trade|particulars|item)\b|عمل|العمل|بند|نشاط|النشاط|مهمة|المهمة|الوصف|وصف/],
    ['unitAmb', /\bunit\b|وحدة|الوحدة/],
    ['no', /^(no\.?|#|sr\.?( no\.?)?|s\.?n\.?|م|الرقم|رقم)$/]
  ];
  function roleOf(cell) {
    const t = low(cell);
    if (!t || t.length > 40) return null;
    for (const [role, re] of ROLES) if (re.test(t)) return role;
    return null;
  }

  function findHeader(matrix) {
    const limit = Math.min(matrix.length, 40);
    let best = null;
    for (let r = 0; r < limit; r++) {
      const row = matrix[r] || [], cols = {}, labels = {}; let score = 0;
      row.forEach((c, i) => { const role = roleOf(c); if (role && cols[role] === undefined) { cols[role] = i; labels[role] = T(c); score++; } });
      if (cols.unitAmb !== undefined) {   // plain "Unit": measure unit when a quantity column exists, otherwise a flat/unit number
        if (cols.qty !== undefined || cols.material !== undefined) { cols.uom = cols.uom === undefined ? cols.unitAmb : cols.uom; labels.uom = labels.uom || labels.unitAmb; } else if (cols.flat === undefined) { cols.flat = cols.unitAmb; labels.flat = labels.unitAmb; }
        delete cols.unitAmb; delete labels.unitAmb;
      }
      const dataBelow = matrix.slice(r + 1, r + 6).some(rw => (rw || []).filter(x => T(x) !== '').length >= 2);
      if (score >= 2 && dataBelow && (!best || score > best.score)) best = { row: r, cols, labels, score };
      if (best && best.score >= 3) break;
    }
    return best;
  }

  // ---------- status / progress ----------
  const AS = () => (typeof module === 'object' && module.exports) ? require('./work-status.js') : window.ApexStatus; // B 4.10.0
  function statusOf(text, progress) {
    const t = low(text);
    const known = AS() && AS().parse(text); if (known) return known;
    if (/complet|done|finish|closed|handed|تم|مكتمل|منتهي|منجز/.test(t)) return 'Completed';
    if (/progress|ongoing|working|started|partial|running|جاري|قيد/.test(t)) return 'In-Progress';
    if (/not started|pending|waiting|todo|to do|لم|معلق/.test(t)) return 'Not Started';
    if (progress >= 100) return 'Completed';
    if (progress > 0) return 'In-Progress';
    return 'Not Started';
  }
  function pctOf(v, fractionsAllowed) {
    const raw = T(v); if (raw === '') return null;
    const n = num(raw); if (n === null) return null;
    if (raw.indexOf('%') > -1) return Math.max(0, Math.min(100, Math.round(n)));
    if (fractionsAllowed && n > 0 && n <= 1) return Math.round(n * 100);
    return Math.max(0, Math.min(100, Math.round(n)));
  }
  function progressFromStatus(text) { const s = statusOf(text, null); return s === 'Completed' ? 100 : s === 'In-Progress' ? 50 : 0; }
  const STAGE1 = /excav|backfill|foundation|footing|raft|pile|blinding|column|beam|slab|shutter|formwork|rebar|reinforc|steel|concrete|pour|cast|block ?work|brick|masonry|structur|plinth|حفر|أساس|اساس|قواعد|أعمدة|اعمدة|سقف|بلاطة|خرسانة|حديد|طابوق|بلوك|هيكل/i;
  const stageOfWork = w => STAGE1.test(w) ? 1 : 2;

  // ---------- project details found anywhere near the top ----------
  const DETAIL_KEYS = [
    ['projectName', /^(project( name)?|name of project|اسم المشروع|المشروع)$/],
    ['plotNo', /^(plot( no\.?| number)?|رقم القطعة|القطعة)$/],
    ['location', /^(location|site( address)?|address|الموقع|العنوان)$/],
    ['ownerClient', /^(owner( \/ client)?|client|owner name|المالك|العميل)$/],
    ['siteManager', /^(site manager|project manager|مدير المشروع|مدير الموقع)$/],
    ['consultant', /^(consultant|site engineer|الاستشاري|المهندس الاستشاري)$/],
    ['buildingType', /^(building type|type|نوع المبنى)$/],
    ['projectStartDate', /^(project start date|start date|commencement date|تاريخ البدء)$/],
    ['targetCompletion', /^(target completion|completion date|end date|handover date|تاريخ الانتهاء|تاريخ التسليم)$/]
  ];
  function findDetails(matrix) {
    const out = {};
    for (let r = 0; r < Math.min(matrix.length, 30); r++) {
      const row = matrix[r] || [];
      for (let c = 0; c < Math.min(row.length, 6); c++) {
        let label = low(row[c]), value = '';
        const colon = T(row[c]).indexOf(':');
        if (colon > 0 && colon < 40) { label = low(T(row[c]).slice(0, colon)); value = T(T(row[c]).slice(colon + 1)); }
        label = label.replace(/[:：]$/, '').trim();
        const hit = DETAIL_KEYS.find(k => k[1].test(label));
        if (!hit || out[hit[0]]) continue;
        if (!value) for (let v = c + 1; v <= c + 2 && v < row.length; v++) { const t = T(row[v]); if (t !== '') { value = t; break; } }
        if (value && !/^\[.*\]$/.test(value) && value.length < 120 && !roleOf(value)) out[hit[0]] = value;
      }
    }
    return out;
  }

  // ---------- table readers ----------
  function readProgressTable(matrix, hdr, sheetName, rep) {
    const { cols } = hdr, rows = [], sheetFloor = floorTitle(sheetName);
    let current = sheetFloor, fractions = false, seenFloat = false;
    for (let r = hdr.row - 1; r >= 0 && r >= hdr.row - 4; r--) { const above = (matrix[r] || []).map(T).filter(Boolean); if (above.length && above.length <= 2 && floorTitle(above[0])) { current = floorTitle(above[0]); break; } }
    if (cols.progress !== undefined) matrix.slice(hdr.row + 1).forEach(rw => { const raw = T((rw || [])[cols.progress]); const n = num(raw); if (n !== null && raw.indexOf('%') < 0 && n > 0 && n < 1) seenFloat = true; });
    fractions = seenFloat;
    for (let r = hdr.row + 1; r < matrix.length; r++) {
      const row = matrix[r] || [], filled = row.filter(x => T(x) !== '');
      if (!filled.length) continue;
      const first = T(row.find(x => T(x) !== ''));
      if (filled.length <= 2 && floorTitle(first) && (cols.work === undefined || T(row[cols.work]) === '' || floorTitle(T(row[cols.work])))) { current = floorTitle(first); continue; }   // a floor heading row
      const work = T(row[cols.work]);
      if (!work) { rep.skipped.push({ row: r + 1, why: 'no work name' }); continue; }
      if (/^(total|overall|sub ?total|المجموع|الاجمالي|الإجمالي)\b/i.test(work)) { rep.skipped.push({ row: r + 1, why: 'total row' }); continue; }
      if (roleOf(work) === 'work' && work.length < 14 && /^(work|task|activity)$/i.test(work)) continue;   // repeated header
      let floor = cols.floor !== undefined ? floorTitle(row[cols.floor]) || (T(row[cols.floor]) ? T(row[cols.floor]).toUpperCase() : null) : null;
      floor = floor || current || 'GENERAL';
      if (floor === 'GENERAL' && rep.notes.indexOf('Some rows have no floor name; they are listed under GENERAL.') < 0) rep.notes.push('Some rows have no floor name; they are listed under GENERAL.');
      let progress = cols.progress !== undefined ? pctOf(row[cols.progress], fractions) : null;
      const statusText = cols.status !== undefined ? T(row[cols.status]) : '';
      if (progress === null && statusText) progress = progressFromStatus(statusText);
      if (progress === null) progress = 0;
      rows.push({ floor, work, status: statusOf(statusText, progress), progress, flat: cols.flat !== undefined ? T(row[cols.flat]) : '',
        team: cols.team !== undefined ? T(row[cols.team]) : '', startDate: cols.start !== undefined ? T(row[cols.start]) : '',
        finishDate: cols.end !== undefined ? T(row[cols.end]) : '', remarks: cols.result !== undefined ? T(row[cols.result]) : '' });
    }
    return rows;
  }

  function readWide(matrix, sheetName, rep) {   // floors down the side, one column per work item
    for (let r = 0; r < Math.min(matrix.length, 30); r++) {
      const row = matrix[r] || [];
      const heads = row.map((c, i) => ({ i, t: T(c) })).filter(h => h.t && h.i > 0);
      if (heads.length < 3 || heads.some(h => roleOf(h.t) && roleOf(h.t) !== 'work')) continue;
      const body = [];
      for (let b = r + 1; b < matrix.length; b++) { const rw = matrix[b] || []; const fl = floorTitle(rw[0]); if (fl) body.push({ fl, rw, b }); }
      if (body.length < 1) continue;
      const out = [];
      body.forEach(({ fl, rw, b }) => heads.forEach(h => {
        const raw = T(rw[h.i]); if (raw === '') return;
        const n = num(raw); const progress = n !== null ? pctOf(raw, n <= 1 && raw.indexOf('%') < 0) : progressFromStatus(raw);
        out.push({ floor: fl, work: h.t, status: statusOf(n === null ? raw : '', progress), progress, flat: '', team: '', startDate: '', finishDate: '', remarks: '' });
      }));
      if (out.length) { rep.header = { row: r + 1, mapped: { floor: 'first column' }, wide: true }; rep.unmapped = heads.map(h => h.t); return out; }
    }
    return [];
  }

  function addFloorRows(nextData, rows, helpers) {
    const byFloor = {};
    rows.forEach(rw => { (byFloor[rw.floor] = byFloor[rw.floor] || { 1: [], 2: [] })[stageOfWork(rw.work)].push({ work: rw.work, status: rw.status, progress: rw.progress }); });
    let used = 0;
    Object.keys(byFloor).forEach(title => {
      [1, 2].forEach(stage => {
        const tasks = byFloor[title][stage]; if (!tasks.length) return;
        const list = stage === 1 ? nextData.stage1Floors : nextData.stage2Floors, key = helpers.normalizeFloorKey(title);
        let block = list.find(b => b.key === key);
        if (!block) { block = { key, title, shortLabel: helpers.shortFloorLabel(title), overall: 0, tasks: [] }; list.push(block); }
        tasks.forEach(t => { if (!block.tasks.some(x => x.work === t.work)) { block.tasks.push(t); used++; } });
        block.overall = Math.round(block.tasks.reduce((a, t) => a + t.progress, 0) / block.tasks.length);
      });
    });
    const rank = k => k === 'GROUND FLOOR' ? 0 : /^FLOOR (\d+)/.test(k) ? parseInt(k.slice(6), 10) : k === 'PENTHOUSE' ? 900 : k === 'ROOF TOP' ? 950 : 1000;
    [nextData.stage1Floors, nextData.stage2Floors].forEach(l => l.sort((a, b) => rank(a.key) - rank(b.key)));
    return used;
  }

  // ---------- one sheet ----------
  // 4.11.0: choices made in the import preview
  let choices = {}, skipDup = false;
  function setChoices(maps, dedupe) { choices = maps || {}; skipDup = !!dedupe; }
  function findDuplicates(matrix, hdr, cols) {
    const keys = cols.material !== undefined ? ['material', 'floor', 'flat'] : cols.engineer !== undefined ? ['date', 'engineer', 'floor'] : cols.work !== undefined ? ['floor', 'flat', 'work'] : [];
    const seen = {}, out = [];
    if (!keys.length) return out;
    let heading = '';
    for (let r = hdr.row + 1; r < matrix.length; r++) {
      const row = matrix[r] || [], filled = row.filter(x => T(x) !== '');
      if (filled.length && filled.length <= 2 && floorTitle(filled[0])) { heading = floorTitle(filled[0]); continue; }
      const main = cols[keys[keys.length - 1] === 'work' ? 'work' : keys[0] === 'date' ? 'engineer' : 'material'];
      if (T(row[main]) === '') continue;
      const id = heading + '|' + keys.map(k => cols[k] === undefined ? '' : low(row[cols[k]])).join('|');
      if (seen[id]) out.push({ row: r + 1, text: T(row[main]).slice(0, 30) }); else seen[id] = true;
    }
    return out;
  }
  function analyze(matrix, sheetName, override) {
    const rep = { sheet: sheetName, kind: 'not recognised', confidence: 0, header: null, unmapped: [], rowsRead: 0, cellsRead: 0, used: 0, skipped: [], notes: [], data: {} };
    matrix.forEach(r => { if ((r || []).some(c => T(c) !== '')) rep.rowsRead++; rep.cellsRead += (r || []).filter(c => T(c) !== '').length; });
    rep.data.details = findDetails(matrix);
    let hdr = findHeader(matrix);
    override = override || choices[sheetName];
    if (hdr && override) { const labels = {}; Object.keys(override).forEach(k => { labels[k] = T((matrix[hdr.row] || [])[override[k]]); }); hdr = { row: hdr.row, cols: Object.assign({}, override), labels: labels }; }
    const c = hdr ? hdr.cols : {};
    rep.columns = Object.assign({}, c);
    rep.duplicates = hdr ? findDuplicates(matrix, hdr, c) : [];
    if (skipDup && rep.duplicates.length) { const drop = new Set(rep.duplicates.map(d => d.row - 1)); matrix = matrix.map((r, i) => drop.has(i) ? [] : r); }
    if (hdr) {
      rep.header = { row: hdr.row + 1, mapped: hdr.labels };
      rep.unmapped = (matrix[hdr.row] || []).map(T).filter((t, i) => t && !Object.values(c).includes(i));
    }
    if (hdr && c.material !== undefined && (c.qty !== undefined || c.received !== undefined)) {
      rep.kind = 'materials';
      const rows = [];
      for (let r = hdr.row + 1; r < matrix.length; r++) {
        const row = matrix[r] || [], item = T(row[c.material]);
        if (!item) { if (row.some(x => T(x) !== '')) rep.skipped.push({ row: r + 1, why: 'no material name' }); continue; }
        if (/^(total|المجموع)/i.test(item)) { rep.skipped.push({ row: r + 1, why: 'total row' }); continue; }
        const req = c.qty !== undefined ? num(row[c.qty]) || 0 : 0, rec = c.received !== undefined ? num(row[c.received]) || 0 : 0;
        rows.push({ no: c.no !== undefined ? T(row[c.no]) : String(rows.length + 1), floor: c.floor !== undefined ? T(row[c.floor]) : '', flat: c.flat !== undefined ? T(row[c.flat]) : '',
          workCategory: c.work !== undefined ? T(row[c.work]) : '', itemMaterial: item, unit: c.uom !== undefined ? T(row[c.uom]) : '', qtyRequired: req, qtyReceived: rec,
          balance: req - rec, status: c.status !== undefined ? T(row[c.status]) : '', supplier: c.supplier !== undefined ? T(row[c.supplier]) : '', expectedDate: '', remarks: c.result !== undefined ? T(row[c.result]) : '' });
      }
      rep.data.materials = rows; rep.used = rows.length;
    } else if (hdr && c.engineer !== undefined && (c.date !== undefined || c.result !== undefined)) {
      rep.kind = 'engineer visits';
      const rows = [];
      for (let r = hdr.row + 1; r < matrix.length; r++) {
        const row = matrix[r] || []; if (!row.some(x => T(x) !== '')) continue;
        rows.push({ no: c.no !== undefined ? T(row[c.no]) : String(rows.length + 1), visitDate: c.date !== undefined ? T(row[c.date]) : '', engineerName: T(row[c.engineer]),
          floorArea: c.floor !== undefined ? T(row[c.floor]) : '', stage: '', workInspected: c.work !== undefined ? T(row[c.work]) : '', result: c.status !== undefined ? T(row[c.status]) : '',
          remarks: c.result !== undefined ? T(row[c.result]) : '', nextVisit: '' });
      }
      rep.data.engineerVisits = rows; rep.used = rows.length;
    } else if (hdr && c.work !== undefined && (c.progress !== undefined || c.status !== undefined)) {
      rep.kind = c.flat !== undefined ? 'flat / work progress' : 'work progress by floor';
      const rows = readProgressTable(matrix, hdr, sheetName, rep);
      rep.data.progressRows = rows; rep.used = rows.length;
    } else if (hdr && c.work !== undefined && c.start !== undefined && c.end !== undefined) {
      rep.kind = 'schedule / milestones';
      const rows = [];
      for (let r = hdr.row + 1; r < matrix.length; r++) {
        const row = matrix[r] || [], m = T(row[c.work]); if (!m) continue;
        rows.push({ phase: '', milestone: m, plannedStart: T(row[c.start]), plannedEnd: T(row[c.end]), actualStart: '', actualEnd: '', status: c.status !== undefined ? T(row[c.status]) || 'Not Started' : 'Not Started', progress: 0 });
      }
      rep.data.milestones = rows; rep.used = rows.length;
    } else {
      const wide = readWide(matrix, sheetName, rep);
      if (wide.length) { rep.kind = 'floors by work item (grid)'; rep.data.progressRows = wide; rep.used = wide.length; }
    }
    if (rep.kind === 'not recognised' && Object.keys(rep.data.details).length) { rep.kind = 'project details'; rep.used = Object.keys(rep.data.details).length; }
    const expect = { materials: 3, 'engineer visits': 3, 'flat / work progress': 4, 'work progress by floor': 3, 'schedule / milestones': 3, 'floors by work item (grid)': 2, 'project details': 1 }[rep.kind] || 1;
    const mapped = hdr ? Object.keys(c).length : (rep.kind === 'floors by work item (grid)' ? 2 : rep.kind === 'project details' ? 1 : 0);
    rep.confidence = rep.kind === 'not recognised' ? 0 : Math.round(Math.min(1, mapped / expect) * 60 + (rep.rowsRead ? Math.min(1, rep.used / Math.max(1, rep.rowsRead - 1)) : 0) * 40);
    return rep;
  }

  // ---------- the hooks used by the app ----------
  let reports = [];
  function begin(fileName) { reports = []; return fileName; }
  function note(matrix, sheetName, kind) {   // sheets the old parsers already handled: count them so the report still covers every row
    const rep = analyze(matrix, sheetName); rep.kind = kind + ' (known template)'; rep.known = true; reports.push(rep); return rep;
  }
  function apply(nextData, matrix, sheetName, helpers) {
    const rep = analyze(matrix, sheetName); reports.push(rep);
    const d = rep.data;
    if (d.details && Object.keys(d.details).length) nextData.projectDetails = Object.assign({}, d.details, nextData.projectDetails);
    if (d.materials && d.materials.length) nextData.materials = (nextData.materials || []).concat(d.materials);
    if (d.engineerVisits && d.engineerVisits.length) nextData.engineerVisits = (nextData.engineerVisits || []).concat(d.engineerVisits);
    if (d.milestones && d.milestones.length) nextData.milestones = (nextData.milestones || []).concat(d.milestones);
    if (d.progressRows && d.progressRows.length) {
      rep.used = addFloorRows(nextData, d.progressRows, helpers);
      if (d.progressRows.some(x => x.flat)) nextData.flatTracker = (nextData.flatTracker || []).concat(d.progressRows.filter(x => x.flat).map(x => ({ floor: x.floor, flat: x.flat, stage: stageOfWork(x.work) === 1 ? 'Stage 1' : 'Stage 2', work: x.work, status: x.status, progress: x.progress, team: x.team, startDate: x.startDate, finishDate: x.finishDate, remarks: x.remarks })));
    }
    return rep.kind === 'not recognised' ? null : rep.kind;
  }
  function lastReports() { return reports.slice(); }

  function finish(nextData, doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d || !reports.length) return;
    const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const old = d.getElementById('smx-report'); if (old) old.remove();
    const box = d.createElement('div'); box.id = 'smx-report';
    box.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:12px;';
    const rows = reports.map(r => '<tr><td>' + esc(r.sheet) + '</td><td>' + esc(r.kind) + '</td><td>' + r.confidence + '%</td><td>' + r.rowsRead + ' / ' + r.cellsRead + '</td><td>' + r.used + '</td><td>' + esc((r.unmapped || []).slice(0, 6).join(', ') || '-') + '</td></tr>').join('');
    const skipped = reports.reduce((n, r) => n + r.skipped.length, 0), notes = reports.reduce((a, r) => a.concat(r.notes), []);
    box.innerHTML = '<style>#smx-report,#smx-report *{color:#f3e7c8 !important}#smx-report table{background:transparent !important}#smx-report th{background:#2b2417 !important}#smx-report td{background:transparent !important}#smx-report .btn{background:#b8923a !important;color:#16130d !important}</style><div style="background:#16130d;color:#f3e7c8;border:1px solid #b8923a;border-radius:14px;max-width:760px;width:100%;max-height:86vh;overflow:auto;padding:16px;font-size:13px;">' +
      '<h3 style="margin:0 0 6px;">Excel read report</h3><p style="margin:0 0 10px;opacity:.85;">Every sheet, row and cell was read. This is what the ERP understood. Check it, then close.</p>' +
      '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;" border="1" cellpadding="5"><thead><tr><th>Sheet</th><th>Understood as</th><th>Sure</th><th>Rows / cells</th><th>Items used</th><th>Words not matched</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (skipped ? '<p>Rows skipped: ' + skipped + ' (totals, blanks or rows with no name).</p>' : '') + notes.map(n => '<p>' + esc(n) + '</p>').join('') +
      '<p style="opacity:.8;">Sheets marked "not recognised" were kept as raw data and not used. Automatic backups are in Data Manager &gt; Backups if you need to go back.</p>' +
      '<button type="button" id="smx-close" class="btn" style="margin-top:6px;">Close</button></div>';
    d.body.appendChild(box); d.getElementById('smx-close').onclick = () => box.remove();
    try {   // the header still says "No building yet": the data just loaded is that first building
      const opt = d.querySelector('#tm-building option[value=b1]');
      if (opt && opt.textContent === 'No building yet' && nextData && (nextData.stage1Floors.length || nextData.stage2Floors.length || (nextData.projectDetails || {}).projectName)) opt.textContent = (nextData.projectDetails || {}).projectName || 'Building 1';
    } catch (e) { /* label only */ }
  }

  return { analyze, setChoices, begin, note, apply, finish, lastReports, floorTitle, roleOf, statusOf };
});
