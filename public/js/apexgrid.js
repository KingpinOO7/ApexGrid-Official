/* apexgrid.js - Apexgrid voice + text assistant (English and Arabic). Offline, no API key.
   Local command parser + Web Speech API (mic en-US / ar-OM). v4.5.2
   Commands: set floor progress, audit Accounts budget (OMR, 3 decimals), check stock, order material,
   switch 3D view / camera, open a tab. Replies in the language of the command. */
(function (root) {
  'use strict';

  // ---------- text helpers ----------
  var AR_DIG = '٠١٢٣٤٥٦٧٨٩', FA_DIG = '۰۱۲۳۴۵۶۷۸۹';
  function norm(s) {
    s = String(s || '').toLowerCase();
    s = s.replace(/[٠-٩]/g, function (d) { return AR_DIG.indexOf(d); }).replace(/[۰-۹]/g, function (d) { return FA_DIG.indexOf(d); });
    s = s.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/٪/g, '%').replace(/٫/g, '.');
    return s.replace(/['’]/g, '').replace(/[؟?!،,;:]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function isArabic(s) { return /[\u0600-\u06FF]/.test(String(s || '')); }

  var EN_NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  var AR_NUM = { صفر: 0, واحد: 1, واحده: 1, اثنين: 2, اثنان: 2, اتنين: 2, ثلاثه: 3, ثلاث: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5, سته: 6, ست: 6, سبعه: 7, سبع: 7, ثمانيه: 8, ثماني: 8, ثمان: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10, عشرين: 20, ثلاثين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, ثمانين: 80, تسعين: 90, ميه: 100, مايه: 100, مائه: 100, مئه: 100 };

  // number words -> digits ("twenty five" -> 25, "خمسه وعشرين" -> 25)
  function wordsToDigits(s) {
    var t = s.split(' '), out = [], i = 0;
    function val(tok) { if (EN_NUM.hasOwnProperty(tok)) return EN_NUM[tok]; var w = tok.replace(/^و(?=\S)/, ''); if (AR_NUM.hasOwnProperty(w)) return AR_NUM[w]; return null; }
    while (i < t.length) {
      if (t[i] === 'hundred') { out.push('100'); i++; continue; }
      if (t[i] === 'percent') { out.push('%'); i++; continue; }
      var v = val(t[i]);
      if (v == null) { out.push(t[i]); i++; continue; }
      var tot = v, j = i + 1;
      while (j < t.length) {
        var nv = val(t[j]);
        if (nv == null) break;
        if (tot >= 20 && tot % 10 === 0 && nv > 0 && nv < 10) { tot += nv; j++; }
        else if (tot > 0 && tot < 10 && nv >= 20 && nv % 10 === 0 && /^و/.test(t[j])) { tot = nv + tot; j++; }
        else break;
      }
      out.push(String(tot)); i = j;
    }
    return out.join(' ');
  }

  // ---------- vocab ----------
  var ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, الاول: 1, الثاني: 2, الثالث: 3, الرابع: 4, الخامس: 5, السادس: 6, السابع: 7 };
  var VIEWS = [
    ['progress', /(live progress|progress view|4d|التقدم المباشر|تقدم مباشر|مباشر)/],
    ['complete', /(complete|full model|finished|مكتمل|كامل)/],
    ['blueprint', /(blueprint|مخطط|بلوبرنت)/],
    ['hologram', /(hologram|holographic|هولوجرام|هولوغرام)/]
  ];
  var CAMS = [['iso', /(\biso\b|isometric|default|ايزو|افتراضي)/], ['front', /(\bfront\b|امامي|الواجهه)/], ['top', /(\btop\b|plan view|علوي|من فوق)/]];
  var TABS = [
    ['dashboard', /(command cent|dashboard|مركز القياده|لوحه)/], ['floors', /(\bfloors\b|الطوابق)/], ['stages', /(\bstages\b|المراحل)/], ['timeline', /(timeline|الجدول الزمني)/],
    ['accounts', /(accounts|accounting|الحسابات)/], ['site', /(inventory|\bsite\b|المخزون|المخزن|الموقع)/], ['datasheet', /(data sheet|datasheet|ورقه البيانات|جدول البيانات)/],
    ['manager', /(data manager|مدير البيانات)/], ['tasks', /(\btasks\b|المهام)/], ['buildings', /(buildings|المباني)/], ['users', /(\busers\b|المستخدمين)/], ['setup', /(\bsetup\b|settings|الاعدادات)/]
  ];

  function floorFrom(s) {
    if (/(penthouse|\bph\b|بنت هاوس|بنتهاوس|الملحق)/.test(s)) return 'FLOOR 8';
    if (/(roof|السطح)/.test(s)) return 'ROOF TOP';
    if (/(ground|\bgf\b|\bg-f\b|الارضي|الارضيه)/.test(s)) return 'GROUND FLOOR';
    var m = s.match(/(?:floor|level|الطابق|الدور|طابق)\s*-?\s*(\d)\b/) || s.match(/\bf\s?(\d)\b/);
    if (m) { var n = +m[1]; return n === 0 ? 'GROUND FLOOR' : 'FLOOR ' + n; }
    if (/(floor|flat|الطابق|الدور|طابق)/.test(s)) {
      for (var k in ORD) { if (ORD.hasOwnProperty(k) && new RegExp('(^|\\s)' + k + '(\\s|$)').test(s)) return 'FLOOR ' + ORD[k]; }
    }
    return null;
  }
  function stageFrom(s) {
    if (/(stage ?1|stage one|civil|structure|المرحله الاولي|المرحله 1|الهيكل|الانشائي)/.test(s)) return 1;
    if (/(stage ?2|stage two|finishing|finish|المرحله الثانيه|المرحله 2|التشطيب)/.test(s)) return 2;
    return 0;
  }

  // ---------- parser (pure) ----------
  function parse(text) {
    var lang = isArabic(text) ? 'ar' : 'en';
    var s = wordsToDigits(norm(text));
    var r = { lang: lang, intent: 'unknown', raw: String(text || ''), s: s };
    if (!s) { r.intent = 'empty'; return r; }
    if (/^(help|what can you do|commands|مساعده|ساعدني|ماذا تستطيع|اوامر)$/.test(s)) { r.intent = 'help'; return r; }

    // 1) set floor progress: needs a floor, a number and a "set" word
    var floor = floorFrom(s);
    var stripped = s.replace(/(?:floor|level|الطابق|الدور|طابق)\s*-?\s*\d\b/g, ' ').replace(/\bf\s?\d\b/g, ' ').replace(/stage ?[12]|المرحله [12]/g, ' ');
    var vals = stripped.match(/\d{1,3}(?:\.\d+)?/g);
    var setVerb = /(\bset\b|update|change|mark|make|put|\bto\b|\bat\b|ضع|حدث|غير|اجعل|سجل|خلي|وصل|على|الي)/.test(s);
    if (floor && vals && setVerb && !/(status|how much|what is|كم)/.test(s)) {
      r.intent = 'setProgress'; r.floor = floor; r.value = Math.max(0, Math.min(100, Math.round(+vals[vals.length - 1]))); r.stage = stageFrom(s); return r;
    }
    // 2) order
    if (/(\border\b|requisition|reorder|اطلب|طلب شراء|طلب مواد|اوردر)/.test(s)) {
      r.intent = 'order'; r.item = s.replace(/(\border\b|requisition|reorder|material|materials|for|me|please|اطلب|طلب شراء|طلب مواد|اوردر|من فضلك)/g, ' ').replace(/\s+/g, ' ').trim(); return r;
    }
    // 3) stock
    if (/(stock|inventory|materials?|supplies|cement|steel|rebar|مخزون|المخزون|مواد|المواد|الاسمنت|اسمنت|حديد|الحديد|نواقص)/.test(s) && !/(open|go to|take me|افتح|اذهب|خذني)/.test(s)) {
      r.intent = 'stock'; r.low = /(low|short|shortage|need|reorder|running out|out of|قليل|ناقص|الناقصه|نواقص|نفد|يحتاج)/.test(s); return r;
    }
    // 4) budget audit
    if (/(budget|cost|variance|spent|spend|overrun|\bcpi\b|earned|audit|ميزانيه|الميزانيه|تكلفه|التكلفه|انحراف|صرف|المصروف|تدقيق)/.test(s)) { r.intent = 'budget'; return r; }
    // 5) 3D view / camera / orbit
    var hasViewWord = /(view|mode|show|switch|3d|4d|model|عرض|وضع|اظهر|بدل|غير|مجسم)/.test(s);
    for (var i = 0; i < VIEWS.length; i++) if (VIEWS[i][1].test(s) && (hasViewWord || s.split(' ').length <= 3)) { r.intent = 'view'; r.view = VIEWS[i][0]; return r; }
    for (var c = 0; c < CAMS.length; c++) if (CAMS[c][1].test(s) && /(view|camera|angle|show|switch|عرض|زاويه|كاميرا|اظهر)/.test(s)) { r.intent = 'camera'; r.cam = CAMS[c][0]; return r; }
    if (/(orbit|rotate|spin|دوران)/.test(s)) { r.intent = 'orbit'; return r; }
    // 6) floor status
    if (floor && /(status|progress|how|where|what|تقدم|كم|ما هي|وضع|حاله)/.test(s)) { r.intent = 'floorStatus'; r.floor = floor; return r; }
    // 7) open a tab
    if (/(open|go to|goto|show|take me|افتح|اذهب|اعرض|خذني)/.test(s)) {
      for (var t = 0; t < TABS.length; t++) if (TABS[t][1].test(s)) { r.intent = 'tab'; r.tab = TABS[t][0]; return r; }
    }
    if (/(language|arabic|english|عربي|انجليزي|اللغه)/.test(s) && /(switch|change|toggle|بدل|غير)/.test(s)) { r.intent = 'lang'; return r; }
    return r;
  }

  // ---------- replies ----------
  var T = {
    en: {
      help: 'I can:\n• Set progress: "set floor 3 to 60%" or "GF stage 2 to 80"\n• Audit budget: "budget status"\n• Check stock: "stock" or "low stock"\n• Order: "order cement"\n• Views: "blueprint", "hologram", "live progress", "complete", "front view", "top view"\n• Open tabs: "open accounts"\n• Floor status: "status of floor 2"',
      unknown: 'I did not understand that. Type "help" to see what I can do.',
      noApp: 'The ERP is still loading. Try again in a moment.', noFloor: 'That floor was not found.', noRights: 'You do not have rights to change progress.',
      setDone: function (f, v, st) { return 'Done. ' + f + (st ? ' stage ' + st : '') + ' is now ' + v + '%. 3D, Floor Matrix and Data Sheet are updated.'; },
      view: function (v) { return 'Switched the 3D view to ' + v + '.'; }, cam: function (v) { return 'Camera set to ' + v + ' view.'; },
      tab: function (t) { return 'Opened ' + t + '.'; }, orbit: 'Auto-orbit toggled.', lang: 'Language switched.',
      order: function (n, q) { return 'Requisition form pre-filled: ' + n + ' · ' + q + '. Check it and save.'; }, orderNone: 'I could not find that material. Say "stock" to see the list.',
      stockHead: 'Stock (received / used / left):', stockLow: 'Low or out of stock:', stockOk: 'No item is low right now.',
      budgetNone: 'No budget data yet. Open Accounts first.'
    },
    ar: {
      help: 'أستطيع:\n• تحديث التقدم: "ضع الطابق 3 على 60%"\n• تدقيق الميزانية: "حالة الميزانية"\n• المخزون: "المخزون" أو "المواد الناقصة"\n• طلب مواد: "اطلب اسمنت"\n• العرض: "مخطط" ، "هولوجرام" ، "تقدم مباشر" ، "مكتمل"\n• فتح الصفحات: "افتح الحسابات"\n• حالة طابق: "حالة الطابق 2"',
      unknown: 'لم أفهم الطلب. اكتب "مساعدة" لمعرفة ما أستطيع فعله.',
      noApp: 'النظام ما زال قيد التحميل. حاول بعد لحظة.', noFloor: 'لم أجد هذا الطابق.', noRights: 'ليس لديك صلاحية تغيير التقدم.',
      setDone: function (f, v, st) { return 'تم. ' + f + (st ? ' المرحلة ' + st : '') + ' أصبح ' + v + '%. تم تحديث المجسم 3D والجداول.'; },
      view: function (v) { return 'تم تبديل العرض إلى ' + v + '.'; }, cam: function (v) { return 'تم ضبط الكاميرا: ' + v + '.'; },
      tab: function (t) { return 'تم فتح ' + t + '.'; }, orbit: 'تم تبديل الدوران التلقائي.', lang: 'تم تبديل اللغة.',
      order: function (n, q) { return 'تمت تعبئة نموذج الطلب: ' + n + ' · ' + q + '. راجعه ثم احفظ.'; }, orderNone: 'لم أجد هذه المادة. قل "المخزون" لعرض القائمة.',
      stockHead: 'المخزون (مستلم / مستخدم / متبقي):', stockLow: 'مواد قليلة أو نافدة:', stockOk: 'لا توجد مادة ناقصة الآن.',
      budgetNone: 'لا توجد بيانات ميزانية بعد. افتح الحسابات أولاً.'
    }
  };
  var VIEW_NAME = { en: { complete: 'Complete', blueprint: 'Blueprint', hologram: 'Hologram', progress: 'Live Progress' }, ar: { complete: 'مكتمل', blueprint: 'مخطط', hologram: 'هولوجرام', progress: 'تقدم مباشر' } };
  var CAM_NAME = { en: { iso: 'default 3D', front: 'front', top: 'top' }, ar: { iso: 'ثلاثي الأبعاد', front: 'أمامي', top: 'علوي' } };
  var TAB_NAME = { en: { dashboard: 'Command Center', floors: 'Floors', stages: 'Stages', timeline: 'Timeline', accounts: 'Accounts', site: 'Inventory', datasheet: 'Data Sheet', manager: 'Data Manager', tasks: 'Tasks', buildings: 'Buildings', users: 'Users', setup: 'Setup' }, ar: { dashboard: 'مركز القيادة', floors: 'الطوابق', stages: 'المراحل', timeline: 'الجدول الزمني', accounts: 'الحسابات', site: 'المخزون', datasheet: 'ورقة البيانات', manager: 'مدير البيانات', tasks: 'المهام', buildings: 'المباني', users: 'المستخدمون', setup: 'الإعدادات' } };

  function omr(n) { return (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }); }
  function num(n) { return (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 1 }); }

  function floorLabelOf(key) {
    var f = null; try { f = root.__erpBridge.getFloorSummaries().find(function (x) { return x.key === key; }); } catch (e) { /* ignore */ }
    return key === 'GROUND FLOOR' ? 'GF' : key === 'FLOOR 8' ? 'PH' : (f && f.shortLabel) || key;
  }
  function canEdit() { try { return !(root.MuscatERP && root.MuscatERP.canPerform) || root.MuscatERP.canPerform('datasheet', 'work', true) !== false; } catch (e) { return true; } }   // same rule as the Data Sheet floor % cells

  // ---------- actions ----------
  function run(cmd) {
    var L = T[cmd.lang], doc = root.document;
    switch (cmd.intent) {
      case 'empty': return '';
      case 'help': return L.help;
      case 'setProgress': {
        if (!root.BIMOPS || !root.__erpBridge) return L.noApp;
        if (!canEdit()) return L.noRights;
        var exists = (root.__erpBridge.getFloorSummaries() || []).some(function (f) { return f.key === cmd.floor; });
        if (!exists) return L.noFloor;
        root.BIMOPS.setFloorProgress(cmd.floor, cmd.stage === 2 ? null : cmd.value, cmd.stage === 1 ? null : cmd.value);
        return L.setDone(floorLabelOf(cmd.floor), cmd.value, cmd.stage || 0);
      }
      case 'floorStatus': {
        if (!root.__erpBridge) return L.noApp;
        var fs = (root.__erpBridge.getFloorSummaries() || []).find(function (f) { return f.key === cmd.floor; });
        if (!fs) return L.noFloor;
        return cmd.lang === 'ar' ? floorLabelOf(cmd.floor) + ': المرحلة 1 = ' + fs.s1Pct + '% ، المرحلة 2 = ' + fs.s2Pct + '% ، الإجمالي = ' + fs.combinedPct + '%'
          : floorLabelOf(cmd.floor) + ': Stage 1 = ' + fs.s1Pct + '%, Stage 2 = ' + fs.s2Pct + '%, overall = ' + fs.combinedPct + '%';
      }
      case 'budget': {
        if (!root.BIM3D || !root.BIM3D.boq) return L.noApp;
        var boq; try { boq = root.BIM3D.boq(); } catch (e) { return L.noApp; }
        var ov = (root.MuscatERP && root.MuscatERP.getOverview && root.MuscatERP.getOverview()) || null;
        if (!ov) return L.budgetNone;
        var Tt = boq.totals, ac = ov.spent || 0, ev = Tt.earned, cpi = ac > 0 ? ev / ac : 0, bv = ov.budget - Tt.bac, cv = ev - ac, flag = cv < 0 || bv < 0;
        if (cmd.lang === 'ar') return 'تدقيق الميزانية (ر.ع):\n• الميزانية المعتمدة: ' + omr(ov.budget) + '\n• ميزانية المجسم (BAC): ' + omr(Tt.bac) + '\n• القيمة المكتسبة: ' + omr(ev) + '\n• المصروف الفعلي: ' + omr(ac) + '\n• انحراف الميزانية: ' + omr(bv) + '\n• انحراف التكلفة: ' + omr(cv) + '\n• CPI: ' + (ac > 0 ? cpi.toFixed(2) : '—') + (flag ? '\n⚠ يوجد تجاوز أو عجز يحتاج مراجعة.' : '\n✔ ضمن الميزانية.');
        return 'Budget audit (OMR):\n• Approved budget: ' + omr(ov.budget) + '\n• 3D BOQ budget (BAC): ' + omr(Tt.bac) + '\n• Earned value: ' + omr(ev) + '\n• Actual spent: ' + omr(ac) + '\n• Budget variance: ' + omr(bv) + '\n• Cost variance: ' + omr(cv) + '\n• CPI: ' + (ac > 0 ? cpi.toFixed(2) : '—') + (flag ? '\n⚠ Over budget or behind value. Please review.' : '\n✔ Within budget.');
      }
      case 'stock': {
        if (!root.BIMOPS) return L.noApp;
        var rows = root.BIMOPS.stockSummary() || [];
        var lowRows = rows.filter(function (r) { return /low|out|order|short/i.test(r.status || '') || r.left <= 0; });
        var q = cmd.s, hit = rows.filter(function (r) { var w = norm(r.name).split(' ')[0]; return w && q.indexOf(w) > -1; });
        if (cmd.low && !lowRows.length) return L.stockOk;
        var list = cmd.low ? lowRows : (hit.length ? hit : rows);
        return (cmd.low ? L.stockLow : L.stockHead) + '\n' + list.slice(0, 14).map(function (r) { return '• ' + r.name + ': ' + num(r.received) + ' / ' + num(r.used) + ' / ' + num(r.left) + ' ' + (r.unit || '') + (r.status ? ' (' + r.status + ')' : ''); }).join('\n');
      }
      case 'order': {
        if (!root.BIMOPS) return L.noApp;
        var all = root.BIMOPS.stockSummary() || [], it = cmd.item, found = null;
        function pick(re) { return all.find(function (r) { return re.test(r.name); }); }
        if (/(cement|اسمنت)/.test(cmd.s)) found = pick(/cement|اسمنت/i);
        else if (/(steel|rebar|حديد)/.test(cmd.s)) found = pick(/steel|rebar|حديد/i);
        if (!found && it) found = all.find(function (r) { var n = norm(r.name); return n.indexOf(it) > -1 || it.indexOf(n.split(' ')[0]) > -1; });
        if (!found) return L.orderNone;
        try { var tab = doc.querySelector('.nav-tab[data-tab="site"]'); if (tab) tab.click(); } catch (e) { /* ignore */ }
        root.BIMOPS.orderRow(found.id);
        return L.order(found.name, found.orderQty + ' ' + (found.pack || ''));
      }
      case 'view': {
        if (!root.BIM3D) return L.noApp;
        try { var d0 = doc.querySelector('.nav-tab[data-tab="dashboard"]'); if (d0 && !d0.classList.contains('active')) d0.click(); } catch (e) { /* ignore */ }
        root.BIM3D.setView(cmd.view); return L.view(VIEW_NAME[cmd.lang][cmd.view]);
      }
      case 'camera': { var b = doc.querySelector('[data-cam-preset="' + cmd.cam + '"]'); if (!b) return L.noApp; b.click(); return L.cam(CAM_NAME[cmd.lang][cmd.cam]); }
      case 'orbit': { var o = doc.getElementById('vp-orbit-btn'); if (!o) return L.noApp; o.click(); return L.orbit; }
      case 'tab': { var tb = doc.querySelector('.nav-tab[data-tab="' + cmd.tab + '"]'); if (!tb) return L.noApp; tb.click(); return L.tab(TAB_NAME[cmd.lang][cmd.tab]); }
      case 'lang': { var lb = doc.getElementById('erp-rtl-btn'); if (!lb) return L.noApp; lb.click(); return L.lang; }
      default: return L.unknown;
    }
  }

  // ================= v4.5.4: small talk, typo tolerance, ERP knowledge, new ERP commands =================
  var VOCAB = ('budget stock inventory material materials order progress floor ground penthouse blueprint hologram complete camera accounts account timeline status update open show cement steel receipt journal ledger balance reconciliation aging payables voucher requisition item product products add receive issue profit loss trial bank cash vat retention report dashboard settings language arabic english help tasks users buildings').split(' ');
  function lev(a, b) { var m = a.length, n = b.length, d = [], i, j; for (i = 0; i <= m; i++) { d[i] = [i]; } for (j = 1; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[m][n]; }
  function fixTypos(s) {
    return s.split(' ').map(function (w) {
      if (w.length < 4 || /[^a-z]/.test(w) || VOCAB.indexOf(w) > -1) return w;
      var best = null, bd = 9; VOCAB.forEach(function (v) { if (Math.abs(v.length - w.length) > 2) return; var d = lev(w, v); if (d < bd) { bd = d; best = v; } });
      return best && bd <= (w.length > 7 ? 2 : 1) ? best : w;
    }).join(' ');
  }
  function pickLang(s) { return /[\u0600-\u06FF]/.test(s) ? 'ar' : 'en'; }   // Hindi (Devanagari) and Hinglish are answered in English
  function hasAny(s, arr) { for (var i = 0; i < arr.length; i++) { if (typeof arr[i] === 'string' ? (' ' + s + ' ').indexOf(' ' + arr[i] + ' ') > -1 : arr[i].test(s)) return true; } return false; }
  var HOWRU = ['how are you', 'how r u', 'how are u', 'how do you do', 'how is it going', 'how are you doing', 'whats up', 'what s up', 'كيف حالك', 'كيفك', 'شلونك', 'اخبارك', 'कैसे हो', 'कैसे हैं', 'कैसी हो', 'kaise ho', 'kese ho', 'kaisa hai', 'kya haal hai', 'क्या हाल है'];
  var HELLO = ['hello', 'hi', 'hey', 'hii', 'hiya', 'good morning', 'good afternoon', 'good evening', 'salam', 'assalam alaikum', 'salaam', 'السلام عليكم', 'مرحبا', 'اهلا', 'صباح الخير', 'مساء الخير', 'नमस्ते', 'नमस्कार', 'हैलो', 'namaste'];
  var FINE = ['i am fine', 'i am good', 'i am great', 'i am well', 'im fine', 'im good', 'i m fine', 'i m good', 'fine thanks', 'doing well', 'all good', 'not bad', 'تمام', 'بخير', 'الحمد لله', 'ठीक हूं', 'मैं ठीक हूँ', 'मैं ठीक हूं', 'badhiya', 'mast', 'theek hu'];
  var THANKS = ['thanks', 'thank you', 'thx', 'thankyou', 'cheers', 'شكرا', 'شكراً', 'مشكور', 'धन्यवाद', 'शुक्रिया', 'shukriya', 'dhanyawad'];
  var BYE = ['bye', 'goodbye', 'see you', 'good night', 'see ya', 'مع السلامه', 'الى اللقاء', 'تصبح على خير', 'अलविदा', 'टाटा', 'alvida'];
  var WHO = ['who are you', 'what are you', 'what is your name', 'your name', 'who made you', 'who created you', 'من انت', 'ما اسمك', 'تعريف', 'तुम कौन हो', 'आप कौन हैं', 'तुम्हारा नाम'];
  var JOKE = ['joke', 'tell me a joke', 'make me laugh', 'something funny', 'نكته', 'نكتة', 'चुटकुला'];
  var SORRY = ['sorry', 'my bad', 'apologies', 'اسف', 'آسف', 'माफ़ करना', 'सॉरी'];
  var OK = ['ok', 'okay', 'k', 'alright', 'cool', 'nice', 'good', 'great', 'ممتاز', 'حسنا', 'اوكي', 'ठीक है', 'अच्छा'];
  var JOKES = ['Why did the builder bring a ladder to the meeting? Because the budget was going through the roof.', 'A concrete joke: it is hard to get a reaction, but once it sets, it stays.', 'My favourite floor is the ground floor. It never lets me down.'];
  var jokeI = 0;
  function muscatNow() { var d = new Date(); try { return { t: d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Muscat', hour: '2-digit', minute: '2-digit' }), d: d.toLocaleDateString('en-GB', { timeZone: 'Asia/Muscat', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) }; } catch (e) { return { t: d.toTimeString().slice(0, 5), d: d.toDateString() }; } }
  function smalltalk(raw, s, lang) {
    var one = s.split(' ').length <= 6;
    if (hasAny(s, HOWRU)) return lang === 'ar' ? 'أنا بخير، شكراً. وأنت؟ كيف أستطيع مساعدتك اليوم؟' : "I'm good, what about you? How can I help you today?";
    if (hasAny(s, FINE) && one) return lang === 'ar' ? 'يسعدني سماع ذلك. ماذا نفعل اليوم؟' : 'Glad to hear that. What shall we work on today?';
    if (hasAny(s, THANKS) && one) return lang === 'ar' ? 'على الرحب والسعة! هل تريد شيئاً آخر؟' : "You're welcome! Anything else?";
    if (hasAny(s, BYE) && one) return lang === 'ar' ? 'مع السلامة! أنا هنا متى احتجتني.' : 'Goodbye! I am here whenever you need me.';
    if (hasAny(s, WHO)) return lang === 'ar' ? 'أنا أبيكسجريد، مساعد نظام ERP من ZAK Corp. أفهم الأوامر النصية والصوتية وأنفذها داخل النظام.' : 'I am Apexgrid, the assistant inside the ZAK Corp ERP. I take typed or spoken commands and do the work in the system. I also chat a little.';
    if (hasAny(s, JOKE)) { var j = JOKES[jokeI++ % JOKES.length]; return lang === 'ar' ? 'نكتة بالإنجليزية: ' + j : j; }
    if (/(what|ما|كم|क्या).*(time|الساعه|वक्त|समय)|^time$|current time/.test(s)) return (lang === 'ar' ? 'الساعة الآن في مسقط ' : 'It is ') + muscatNow().t + (lang === 'ar' ? '' : ' in Muscat.');
    if (/(what|ما|कौन|आज).*(date|day|today|التاريخ|اليوم|तारीख)|^date$|today s date/.test(s)) return (lang === 'ar' ? 'اليوم ' : 'Today is ') + muscatNow().d + '.';
    if (hasAny(s, SORRY) && one) return lang === 'ar' ? 'لا بأس إطلاقاً.' : 'No problem at all.';
    if (hasAny(s, HELLO) && one) { var hr = +muscatNow().t.slice(0, 2), g = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'; return lang === 'ar' ? 'مرحباً! كيف أستطيع مساعدتك اليوم؟' : (/good morning/.test(s) ? 'Good morning' : /good afternoon/.test(s) ? 'Good afternoon' : /good evening/.test(s) ? 'Good evening' : 'Hello') + '! How can I help you today?'; }
    if (hasAny(s, OK) && one) return lang === 'ar' ? 'حسناً. أخبرني بما تريد.' : 'Alright. Tell me what you need.';
    return null;
  }
  // ERP knowledge: short answers to "what is / how do I" questions
  var KB = [
    [/retention/, 'Retention is a part of each contractor payment (0 to 20%) kept back until the work is accepted. It is posted to Retention Payable (2100) when the voucher is approved.'],
    [/\bvat\b/, 'VAT in Oman is 5%. On a payment voucher tick VAT and the system posts it to VAT Input (1300). The VAT tab in the Accounts Suite shows the balance.'],
    [/reconcil/, 'Bank reconciliation matches the bank book with the bank statement. Open Accounts, Accounts Suite, Bank Reconciliation. Tick what appears on the statement, add statement-only items, and make the difference 0.000.'],
    [/trial balance/, 'The trial balance lists every account with debit and credit. Both totals must be equal. Open Accounts, Accounts Suite, Trial Balance.'],
    [/receipt/, 'A receipt voucher records money received. Accounts, Accounts Suite, Receipts. Fill in who paid, the account, mode and amount, then Post and print.'],
    [/(payment voucher|voucher)/, 'A payment voucher goes through three steps: Pending, Approved (posts expense, VAT and retention), then Paid (clears payable against bank, cash or cheque). Create it in the Accounts tab.'],
    [/requisition/, 'A material requisition asks for materials for a site. In Inventory, press Order on an item or fill the form, then print it on A5.'],
    [/(journal)/, 'A journal entry is a manual adjustment with debit and credit lines that must balance. Use it for opening balances or corrections.'],
    [/(aging|payables)/, 'Payables aging lists approved vouchers not yet paid, grouped by age: 0-30, 31-60, 61-90 and over 90 days.'],
    [/(5d|boq|cost)/, '5D links the 3D model to cost. Quantities come from the model and are priced with the unit rates. Earned value follows the floor progress.'],
    [/(4d|live progress)/, '4D shows the building filling up as floor progress is updated. Choose Live Progress in the 3D view.'],
    [/(backup|restore)/, 'Use the Data Manager tab for backups and restore. Backups are also kept on the server.'],
    [/(role|permission|rights|access)/, 'Roles decide what each user can do, for example only the Owner can post accounting entries. Set users in the Users tab.'],
    [/(low stock|minimum level|reorder)/, 'Each item has a minimum level. When quantity reaches it, the status turns Low, and at zero it turns Out. Press Order to pre-fill a requisition.'],
    [/(add|new).*(item|product)/, 'To add products open Inventory. Use Add a product for one, or Add many products at once with one line each: name, unit, quantity, minimum, price.'],
    [/(update|set|change).*(progress)|how.*progress/, 'To update progress say or type, for example, "set floor 3 to 60%". You can also edit the Data Sheet or move the floor slider.']
  ];
  function kbAnswer(s) { if (!/(what|how|why|explain|meaning|mean|define|help|where|كيف|ما هو|ما هي|ماذا|معنى|क्या|कैसे)/.test(s) && s.split(' ').length > 3) return null; for (var i = 0; i < KB.length; i++) if (KB[i][0].test(s)) return KB[i][1]; return null; }

  function ip() { return root.InventoryPro; }
  function ap() { return root.AccountsPro; }
  function findItem(q) {
    var items = ip() ? ip().items() : [], best = null, bs = 0; q = norm(q);
    items.forEach(function (i) { var n = norm(i.name), sc = n === q ? 100 : (q.indexOf(n) > -1 || n.indexOf(q) > -1 ? 50 + Math.min(n.length, q.length) : 0);
      if (!sc) n.split(' ').forEach(function (w) { if (w.length > 2 && q.split(' ').some(function (x) { return x === w || (x.length > 3 && lev(x, w) <= 1); })) sc += 10; });
      if (sc > bs) { bs = sc; best = i; } }); return bs >= 10 ? best : null;
  }
  var UNITS = 'kg|g|tonne|tonnes|ton|bags|bag|pcs|pc|pieces|piece|nos|no|m2|m3|m|litre|litres|l|rolls|roll|boxes|box|sheets|sheet|sets|set|units|unit';
  // new ERP commands (inventory register, accounts). Returns reply text or null.
  function erpExtra(s, lang) {
    var m;
    if (!ip() && !ap()) return null;
    if (ip() && (m = s.match(new RegExp('^(?:add|create|new|register)\\s+(?:a |an |new )?(?:item|product|material|stock item)s?\\s+(.+?)(?:\\s+(\\d+(?:\\.\\d+)?)\\s*(' + UNITS + ')?)?$')))) {
      try { var it = ip().addItem({ name: m[1].trim(), unit: m[3] || 'pcs', qty: m[2] || 0 }); return 'Added ' + it.name + ' (' + it.code + ') with ' + it.qty + ' ' + it.unit + '. Set minimum level and price in Inventory, Stock Items Register.'; } catch (e) { return e.message + '.'; }
    }
    if (ip() && (m = s.match(new RegExp('^(?:receive|received|add stock|stock in|got|delivered)\\s+(\\d+(?:\\.\\d+)?)\\s*(' + UNITS + ')?\\s*(?:of\\s+)?(.+)$')))) {
      var it2 = findItem(m[3]); if (!it2) return 'I could not find "' + m[3] + '" in the Stock Items Register. Say "add item ' + m[3] + ' ' + m[1] + '" to create it.';
      return ip().moveRemote(it2.id, 'IN', m[1], 'Delivery (assistant)').then(function (r) { return 'Received ' + m[1] + ' ' + r.unit + ' of ' + r.name + '. Stock now ' + r.qty + ' ' + r.unit + (root.ErpStore && root.ErpStore.mode === 'server' ? ' (saved to server).' : ' (saved in this browser only).'); }).catch(function (e) { return e.message + '.'; });
    }
    if (ip() && (m = s.match(new RegExp('^(?:issue|issued|use|used|consume|take out|stock out)\\s+(\\d+(?:\\.\\d+)?)\\s*(' + UNITS + ')?\\s*(?:of\\s+)?(.+)$')))) {
      var it3 = findItem(m[3]); if (!it3) return 'I could not find "' + m[3] + '" in the Stock Items Register.';
      return ip().moveRemote(it3.id, 'OUT', m[1], 'Issued (assistant)').then(function (r2) { return 'Issued ' + m[1] + ' ' + r2.unit + ' of ' + r2.name + '. Stock left ' + r2.qty + ' ' + r2.unit + (ip().status(r2) !== 'OK' ? '. Status: ' + ip().status(r2) + '. Say "order ' + r2.name + '" to raise a requisition.' : '.') + (root.ErpStore && root.ErpStore.mode === 'server' ? ' Saved to server.' : ' Saved in this browser only.'); }).catch(function (e) { return e.message + '.'; });
    }
    if (ap() && /(bank|cash) balance|balance (of|in) (the )?(bank|cash)/.test(s)) { var code = /cash/.test(s) ? 1020 : 1010, g = ap().ledgerOf(code); return (code === 1010 ? 'Bank' : 'Cash') + ' book balance is ' + ap().fmt(g.closing) + ' OMR.'; }
    if (ap() && /trial balance/.test(s)) { var t = ap().trial(); return 'Trial balance: debit ' + ap().fmt(t.dr) + ', credit ' + ap().fmt(t.cr) + ' OMR. ' + (t.ok ? 'It is balanced.' : 'It is NOT balanced. Please check.'); }
    if (ap() && /(profit|loss|net surplus|income statement)/.test(s)) { var p = ap().pnl(); return 'Income ' + ap().fmt(p.ti) + ' OMR, expenses ' + ap().fmt(p.te) + ' OMR, ' + (p.net >= 0 ? 'surplus ' : 'deficit ') + ap().fmt(Math.abs(p.net)) + ' OMR.'; }
    if (ap() && /reconcil/.test(s) && !/(what|how|explain|why)/.test(s)) { var rc = ap().recon(); return 'Bank reconciliation: book ' + ap().fmt(rc.bookBal) + ', statement ' + ap().fmt(rc.closing) + ', difference ' + ap().fmt(rc.diff) + ' OMR. ' + (rc.diff === 0 ? 'Reconciled.' : 'Not reconciled yet.'); }
    if (ap() && /(aging|payables|unpaid vouchers|pending payments)/.test(s) && !/(what|how|explain)/.test(s)) { var ag = ap().aging(), tot = ag.b.cur + ag.b.d30 + ag.b.d60 + ag.b.d90; return ag.rows.length + ' approved voucher(s) unpaid, total ' + ap().fmt(tot) + ' OMR. Over 90 days: ' + ap().fmt(ag.b.d90) + ' OMR.'; }
    return null;
  }
  // score-based fallback: which ERP area is the person talking about?
  var AREAS = [
    ['budget', 'The Accounts tab has the budget, vouchers, ledger and reports. Say "budget status" for the audit, or "open accounts".', ['budget', 'cost', 'money', 'spent', 'spend', 'paid', 'payment', 'pay', 'expense', 'invoice', 'bill', 'voucher', 'ledger', 'account', 'accounts', 'omr', 'ميزانيه', 'فاتوره', 'हिसाब', 'बजट']],
    ['stock', 'Inventory shows stock used and left, and the Stock Items Register holds your own products. Say "stock", "low stock" or "add item binding wire 50 kg".', ['stock', 'inventory', 'material', 'materials', 'item', 'items', 'product', 'products', 'warehouse', 'store', 'cement', 'steel', 'sand', 'tiles', 'مخزون', 'مواد', 'स्टॉक', 'सामान']],
    ['progress', 'To update progress say, for example, "set floor 2 to 70%". Ask "status of floor 2" to read it.', ['progress', 'floor', 'floors', 'stage', 'work', 'done', 'finished', 'complete', 'percent', 'تقدم', 'طابق', 'प्रगति', 'मंज़िल']],
    ['view', 'I can change the 3D view: blueprint, hologram, live progress or complete, and the camera: front, top.', ['3d', 'model', 'building', 'view', 'camera', 'angle', 'blueprint', 'hologram', 'مجسم', 'عرض', 'नक्शा']],
    ['tab', 'I can open any tab. Say "open accounts", "open inventory", "open tasks" and so on.', ['open', 'go', 'tab', 'page', 'screen', 'show', 'افتح', 'खोलो']]
  ];
  function areaGuess(s) { var w = s.split(' '), best = null, bs = 0; AREAS.forEach(function (a) { var sc = 0; w.forEach(function (x) { if (a[2].indexOf(x) > -1) sc++; }); if (sc > bs) { bs = sc; best = a; } }); return bs ? best[1] : null; }

  function handle(text) {
    var lang = pickLang(text), s0 = norm(text), s = wordsToDigits(fixTypos(s0)), reply = null, intent = 'unknown';
    if (!s) return { lang: lang, intent: 'empty', reply: '' };
    var pend = root.__apxPending; if (pend) { root.__apxPending = null; if (/^(y|yes|ok|okay|confirm|sure|نعم|اكد|أكد|تأكيد|ايوه|موافق)\b/i.test(String(text).trim())) return { lang: pend.lang, intent: pend.cmd.intent, reply: run(pend.cmd) }; return { lang: lang, intent: 'cancel', reply: lang === 'ar' ? 'تم الإلغاء. لم يتغير شيء.' : 'Cancelled. Nothing was changed.' }; } // B 4.8.0: confirm before changing records
    // 1) ERP commands first (strict parser on the typo-corrected text)
    var cmd = parse(s0 === s ? text : s); if (cmd.intent === 'unknown') cmd = parse(text);
    if (cmd.intent !== 'unknown' && cmd.intent !== 'empty') { cmd.lang = lang; if (cmd.intent === 'setProgress') { root.__apxPending = { cmd: cmd, lang: lang }; reply = lang === 'ar' ? 'يرجى التأكيد: تعيين ' + floorLabelOf(cmd.floor) + ' إلى ' + cmd.value + '%. اكتب "نعم" للتنفيذ أو أي شيء آخر للإلغاء.' : 'Please confirm: set ' + floorLabelOf(cmd.floor) + ' to ' + cmd.value + '%' + (cmd.stage ? ' (stage ' + cmd.stage + ')' : '') + '. Reply "yes" to apply, or anything else to cancel.'; intent = 'confirm'; } else { reply = run(cmd); intent = cmd.intent; }
      if (cmd.intent === 'stock' && ip() && ip().items().length) { var extra = ip().items().filter(function (i) { return cmd.low ? ip().status(i) !== 'OK' : true; }).slice(0, 10); if (extra.length) reply += '\n' + (lang === 'ar' ? 'أصنافك:' : 'Your own items:') + '\n' + extra.map(function (i) { return '• ' + i.name + ': ' + i.qty + ' ' + i.unit + ' (' + ip().status(i) + ')'; }).join('\n'); } }
    // 2) new ERP commands (items, accounts)
    if (reply == null) { reply = erpExtra(s, lang); if (reply != null) intent = 'erp'; }
    // 2b) answers from the saved project records (alerts, summary, workforce, milestones, approvals)
    if (reply == null && root.CCChat) { reply = root.CCChat.answer(s, lang); if (reply != null) intent = 'smart'; } // B 4.8.0
    // 3) what-is / how-do-I questions
    if (reply == null) { reply = kbAnswer(s); if (reply != null) intent = 'kb'; }
    // 3b) install the app on this phone / computer
    if (reply == null && /(install|download|add to home).*(app|apexgrid|screen)|^install$/.test(s)) { if (root.PWA) { root.PWA.install().then(function (m) { var l = root.document && root.document.getElementById('apx-log'); if (l) { var d = root.document.createElement('div'); d.className = 'apx-m apx-a'; d.textContent = m; l.appendChild(d); l.scrollTop = l.scrollHeight; } }); reply = 'Checking if this device can install ApexGrid...'; } else reply = 'Install is not available here.'; intent = 'install'; }
    // 4) small talk (any wording)
    if (reply == null) { reply = smalltalk(text, s, lang); if (reply != null) intent = 'chat'; }
    // 5) fuzzy area guess, then honest fallback
    if (reply == null) { var g = areaGuess(s); if (g) { reply = g; intent = 'area'; } }
    if (reply == null) { reply = lang === 'ar' ? 'لم أفهم تماماً. أستطيع الحديث قليلاً وتنفيذ أوامر النظام: التقدم، الميزانية، المخزون، العرض ثلاثي الأبعاد والحسابات. اكتب "مساعدة".' : 'I did not quite get that. I can chat a little and do ERP work: progress, budget, stock, 3D views and accounts. Type "help" to see examples, or say it another way.'; intent = 'unknown'; }
    return { lang: lang, intent: intent, reply: reply };
  }

  // ---------- UI ----------
  function buildUI() {
    var doc = root.document; if (!doc || doc.getElementById('apx-fab')) return;
    var fab = doc.createElement('button'); fab.id = 'apx-fab'; fab.type = 'button'; fab.setAttribute('aria-label', 'Apexgrid assistant'); fab.textContent = '⚡ Apexgrid';
    var p = doc.createElement('div'); p.id = 'apx-panel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Apexgrid assistant');
    p.innerHTML = '<div class="apx-h"><span>⚡ Apexgrid</span><span><button type="button" class="btn" id="apx-lang" title="Mic language">EN</button> <button type="button" class="btn" id="apx-speak" title="Read replies aloud" aria-pressed="false">🔇</button> <button type="button" class="btn" id="apx-close" aria-label="Close">✕</button></span></div>' +
      '<div class="apx-log" id="apx-log" aria-live="polite"></div><div class="apx-chips" id="apx-chips"></div>' +
      '<div class="apx-in"><input id="apx-input" class="search-input" type="text" autocomplete="off" placeholder="Type or tap 🎙️ · اكتب أو اضغط 🎙️" /><button type="button" class="btn apx-mic" id="apx-mic" title="Voice" aria-label="Voice">🎙️</button><button type="button" class="btn" id="apx-send">➤</button></div>';
    doc.body.appendChild(p); doc.body.appendChild(fab);
    var log = doc.getElementById('apx-log'), inp = doc.getElementById('apx-input'), mic = doc.getElementById('apx-mic'), langBtn = doc.getElementById('apx-lang'), spk = doc.getElementById('apx-speak');
    var MICS = [['en-US', 'EN'], ['ar-OM', 'عربي'], ['hi-IN', 'हिंदी']], micI = 0, micLang = 'en-US', speak = false, rec = null, listening = false;

    function add(cls, txt) { var m = doc.createElement('div'); m.className = 'apx-m ' + cls; m.textContent = txt; if (isArabic(txt)) m.setAttribute('dir', 'rtl'); log.appendChild(m); log.scrollTop = log.scrollHeight; return m; }
    function say(text, lang) {
      if (!speak || !root.speechSynthesis || !text) return;
      try { root.speechSynthesis.cancel(); var u = new root.SpeechSynthesisUtterance(text.replace(/[•✔⚠]/g, ' ')); u.lang = lang === 'ar' ? 'ar-OM' : 'en-US'; root.speechSynthesis.speak(u); } catch (e) { /* ignore */ }
    }
    function submit(text) {
      text = String(text || '').trim(); if (!text) return;
      add('apx-u', text);
      var res; try { res = handle(text); } catch (e) { res = { lang: isArabic(text) ? 'ar' : 'en', reply: (isArabic(text) ? 'حدث خطأ: ' : 'Error: ') + (e && e.message) }; try { console.error('[apexgrid]', e); } catch (x) { /* ignore */ } }
      if (res.reply && typeof res.reply.then === 'function') {
        var pending = add('apx-a', res.lang === 'ar' ? 'جارٍ حفظ حركة المخزون…' : 'Saving stock movement…');
        res.reply.then(function (reply) { pending.textContent = reply; say(reply, res.lang); }).catch(function (e) { var reply = e && e.message ? e.message + '.' : 'Stock movement failed.'; pending.textContent = reply; say(reply, res.lang); });
      } else if (res.reply) { add('apx-a', res.reply); say(res.reply, res.lang); }
    }
    var CH = [['Budget status', 'budget status'], ['Stock', 'stock'], ['Low stock', 'low stock'], ['Blueprint', 'blueprint'], ['Live progress', 'live progress'], ['الميزانية', 'حالة الميزانية'], ['المخزون', 'المخزون']];
    var chips = doc.getElementById('apx-chips');
    CH.forEach(function (c) { var b = doc.createElement('button'); b.type = 'button'; b.textContent = c[0]; b.addEventListener('click', function () { submit(c[1]); }); chips.appendChild(b); });

    function stop() { listening = false; mic.classList.remove('rec'); try { if (rec) rec.stop(); } catch (e) { /* ignore */ } }
    function open(v) {
      p.classList.toggle('open', v);
      if (v) { if (!log.children.length) add('apx-a', 'Hi. I am Apexgrid. Type or speak a command. Say "help" for the list.\nمرحباً، أنا أبيكسجريد. اكتب أو انطق أمراً. قل "مساعدة".'); setTimeout(function () { try { inp.focus(); } catch (e) { /* ignore */ } }, 30); } else stop();
    }
    fab.addEventListener('click', function () { open(!p.classList.contains('open')); });
    doc.getElementById('apx-close').addEventListener('click', function () { open(false); });
    doc.getElementById('apx-send').addEventListener('click', function () { var v = inp.value; inp.value = ''; submit(v); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var v = inp.value; inp.value = ''; submit(v); } });
    langBtn.addEventListener('click', function () { micI = (micI + 1) % MICS.length; micLang = MICS[micI][0]; langBtn.textContent = MICS[micI][1]; if (listening) stop(); });
    spk.addEventListener('click', function () { speak = !speak; spk.textContent = speak ? '🔊' : '🔇'; spk.setAttribute('aria-pressed', String(speak)); if (!speak && root.speechSynthesis) { try { root.speechSynthesis.cancel(); } catch (e) { /* ignore */ } } });

    var SR = root.SpeechRecognition || root.webkitSpeechRecognition;
    mic.addEventListener('click', function () {
      if (!SR) { add('apx-a', 'Voice input is not supported in this browser (use Chrome or Edge). You can type instead.\nالإدخال الصوتي غير مدعوم في هذا المتصفح (استخدم Chrome أو Edge). يمكنك الكتابة.'); return; }
      if (listening) { stop(); return; }
      try {
        rec = new SR(); rec.lang = micLang; rec.interimResults = false; rec.maxAlternatives = 1; rec.continuous = false;
        rec.onresult = function (ev) { var t = ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript; if (t) submit(t); };
        rec.onerror = function (ev) { var er = ev && ev.error; add('apx-a', er === 'not-allowed' || er === 'service-not-allowed' ? 'Microphone is blocked. Allow it in the browser, or type.\nالميكروفون محظور. اسمح به في المتصفح أو اكتب.' : er === 'no-speech' ? 'I heard nothing. Try again.\nلم أسمع شيئاً. حاول مرة أخرى.' : 'Voice error: ' + er); stop(); };
        rec.onend = function () { listening = false; mic.classList.remove('rec'); };
        rec.start(); listening = true; mic.classList.add('rec');
      } catch (e) { add('apx-a', 'Could not start the microphone.'); stop(); }
    });
    root.__apexgridUI = { open: open, submit: submit };
  }

  var API = { smalltalk: smalltalk, fixTypos: fixTypos, kbAnswer: kbAnswer, parse: parse, run: run, handle: handle, norm: norm, wordsToDigits: wordsToDigits, floorFrom: floorFrom, version: '4.5.2' };
  root.Apexgrid = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root.document) { if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', buildUI); else buildUI(); }
})(typeof window !== 'undefined' ? window : globalThis);
