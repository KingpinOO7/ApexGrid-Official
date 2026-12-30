    (function () {
      'use strict';

      // =========================================================================
      // 1. INITIAL DATA — STRICTLY FROM USER'S ATTACHED EXCEL FILES (NO INVENTIONS)
      // =========================================================================
  // only the first building is the reference tower with a penthouse
  const isPenthouse = k => k === 'FLOOR 8' && (!window.ERPBuilding || window.ERPBuilding === 'b1');
      const STAGE_1_TASKS = [
        'Steel Work Column',
        'Column & Concrete Work',
        'Block Work',
        'Steel Work Slab',
        'Concrete Slab'
      ];

      const STAGE_2_TASKS = [
        'Electric Wall Work',
        'Bathroom Wall Piping',
        'Plaster',
        'Bathroom & Kitchen Wall Tile',
        'Bathroom Waterproof',
        'Kitchen Floor Piping',
        'Floor Electrical Piping',
        'Floor Tiles',
        'Paint',
        'Electrical Fitting',
        'Sanitary Ware',
        'Main Electrical Connection',
        'Main Water Connection'
      ];

      const STAGE_2_TEAM_MAP = {
        'Electric Wall Work': 'Own Plumbing & Electrical Team',
        'Bathroom Wall Piping': 'Own Plumbing & Electrical Team',
        'Plaster': 'Contractor 2 - Plaster & Finishing',
        'Bathroom & Kitchen Wall Tile': 'Own Masons',
        'Bathroom Waterproof': 'Own Masons',
        'Kitchen Floor Piping': 'Own Plumbing & Electrical Team',
        'Floor Electrical Piping': 'Own Plumbing & Electrical Team',
        'Floor Tiles': 'Own Masons',
        'Paint': 'Own Painter',
        'Electrical Fitting': 'Own Plumbing & Electrical Team',
        'Sanitary Ware': 'Own Plumbing & Electrical Team',
        'Main Electrical Connection': 'Own Plumbing & Electrical Team',
        'Main Water Connection': 'Own Plumbing & Electrical Team'
      };

      function buildInitialFlatTracker() {
        const rows = [];
        for (let f = 1; f <= 8; f++) {
          const floorName = `Floor ${f}`;
          for (let u = 1; u <= 4; u++) {
            const flatName = `Flat ${f}0${u}`;
            for (let t = 0; t < STAGE_2_TASKS.length; t++) {
              const work = STAGE_2_TASKS[t];
              rows.push({
                floor: floorName,
                flat: flatName,
                stage: 'Stage 2 - Finishing',
                work,
                status: 'Not Started',
                progress: 0,
                team: STAGE_2_TEAM_MAP[work] || '',
                startDate: '',
                finishDate: '',
                remarks: ''
              });
            }
          }
        }
        return rows;
      }

      function buildInitialFlatReport() {
        const rows = [];
        for (let f = 1; f <= 8; f++) {
          for (let u = 1; u <= 4; u++) {
            const values = {};
            STAGE_2_TASKS.forEach(t => { values[t] = 0; });
            rows.push({
              floor: `Floor ${f}`,
              flat: `Flat ${f}0${u}`,
              values,
              overall: 0
            });
          }
        }
        return rows;
      }

      function getInitialExcelData() {
        // Fresh installations start with an empty project. Real project records are
        // created by the user or imported from an approved workbook / data source.
        return {
          sourceLabel: 'No project data loaded',
          projectDetails: {
            projectName: '', plotNo: '', location: '', ownerClient: '',
            siteManager: '', consultant: '', projectStartDate: '', targetCompletion: '',
            daysElapsed: 0, daysRemaining: 0
          },
          milestones: [],
          stage1Floors: [],
          stage2Floors: [],
          flatTracker: [],
          flatReport: [],
          materials: [],
          engineerVisits: [],
          rawSheets: {}
        };
      }

      // =========================================================================
      // 2. APPLICATION STATE & CHART INSTANCES
      // =========================================================================
      const state = {
        data: getInitialExcelData(),
        activeTab: 'dashboard',
        selectedFloorKey: 'FLOOR 1',
        activeDataSheetKey: 'stage1',
        searchQuery: '',
        googleSheets: {
          urlsText: '',
          autoRefresh: true,
          connected: false,
          syncing: false,
          lastSyncedAt: '',
          lastError: '',
          nextRefreshSec: 30,
          timerId: null
        },
        charts: {
          overallDonut: null,
          stage1Donut: null,
          stage2Donut: null,
          floorBars: null,
          stage2Radar: null,
          dashboardRadar: null
        },
        three: {
          renderer: null,
          scene: null,
          camera: null,
          controls: null,
          gridHelper: null,
          buildingGroup: null,
          scanPlane: null,
          lightRefs: null,
          levelRecords: [],
          raycaster: null,
          renderScheduled: false,
          dampingUntil: 0,
          isSoftwareGl: false,
          selectedLevelKey: 'FLOOR 1',
          isolate: false,
          viewMode: 'progress',
          cameraPreset: 'iso',
          autoRotate: true,
          userMovedCamera: false,
          explodeTarget: 0,
          explodeCurrent: 0,
          lastFrameTs: 0,
          scanPhase: 0,
          layers: {
            columns: true,
            slabs: true,
            walls: true,
            openings: true,
            finishing: true,
            labels: true
          }
        }
      };

      // =========================================================================
      // 3. HELPERS (STRICT MATH, DATE PARSING, SAFE TEXT ESCAPING)
      // =========================================================================
      function escapeHtml(val) {
        if (val === null || val === undefined) return '';
        return String(val)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function hasLetter(v) { return /[A-Za-z\u0600-\u06FF]/.test(String(v == null ? '' : v)); }
      function isExampleNo(v) { return /^(ex\.?|example)$/i.test(String(v == null ? '' : v).trim()); }

      function parsePct(val) {
        if (val === null || val === undefined || val === '') return 0;
        if (typeof val === 'number') {
          return val <= 1 && val > 0 ? Math.round(val * 100) : Math.round(val);
        }
        const cleaned = String(val).replace('%', '').trim();
        const num = parseFloat(cleaned);
        if (Number.isNaN(num)) return 0;
        return num <= 1 && String(val).indexOf('%') === -1 && num > 0 ? Math.round(num * 100) : Math.round(num);
      }

      function normalizeFloorKey(title) {
        const up = String(title || '').toUpperCase().trim();
        if (up.includes('GROUND')) return 'GROUND FLOOR';
        const m = up.match(/FLOOR\s*(\d+)/);
        if (m) return `FLOOR ${m[1]}`;
        if (up.includes('PENTHOUSE')) return 'PENTHOUSE';
        if (up.includes('ROOF')) return 'ROOF TOP';
        return up.split('-')[0].trim();
      }

      function shortFloorLabel(titleOrKey) {
        const up = String(titleOrKey || '').toUpperCase();
        if (up.includes('GROUND')) return 'GF';
        const m = up.match(/FLOOR\s*(\d+)/);
        if (m) return `F${m[1]}`;
        if (up.includes('PENTHOUSE')) return 'PH';
        if (up.includes('ROOF')) return 'RF';
        return titleOrKey.slice(0, 4);
      }

      function parseDateFlexible(str) {
        if (!str) return null;
        if (str instanceof Date && !Number.isNaN(str.getTime())) return str;
        let s = String(str).trim();
        if (!s) return null;
        s = s.replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x6F0))
          .replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s+/i, '').replace(/(\d)(st|nd|rd|th)\b/gi, '$1').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
        const months = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
        const make = (y, mo, d) => { if (y < 100) y += 2000; const dt = new Date(y, mo, d); return (dt.getFullYear() === y && dt.getMonth() === mo && dt.getDate() === d) ? dt : null; };
        let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/);
        if (m) return make(+m[1], +m[2] - 1, +m[3]);
        m = s.match(/^(\d{1,2})[-/.\s]([A-Za-z]{3,9})\.?[-/.\s](\d{2,4})$/);
        if (m && months[m[2].slice(0, 3).toLowerCase()] !== undefined) return make(+m[3], months[m[2].slice(0, 3).toLowerCase()], +m[1]);
        m = s.match(/^([A-Za-z]{3,9})\.? (\d{1,2}) (\d{2,4})$/);
        if (m && months[m[1].slice(0, 3).toLowerCase()] !== undefined) return make(+m[3], months[m[1].slice(0, 3).toLowerCase()], +m[2]);
        m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
        if (m) {
          const a = +m[1], b = +m[2];
          if (a > 12 && b <= 12) return make(+m[3], b - 1, a);       // 25/11/2026 -> day first
          if (b > 12 && a <= 12) return make(+m[3], a - 1, b);       // 11/25/2026 -> month first
          return make(+m[3], b - 1, a);                               // ambiguous: day first (Oman / UK)
        }
        return null;
      }

      function formatStatusClass(status) {
        const s = String(status || '').toLowerCase();
        if (s.includes('complete') || s.includes('satisfactory') || s.includes('installed')) return 'status-text-done';
        if (s.includes('progress')) return 'status-text-prog';
        if (s.includes('required') || s.includes('delay') || s.includes('pending')) return 'status-text-warn';
        return 'status-text-idle';
      }

      function showToast(msg) {
        const el = document.getElementById('toast');
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(showToast._t);
        showToast._t = setTimeout(() => el.classList.remove('show'), 3200);
      }

      // Compute unified floor summaries strictly from Stage 1 + Stage 2 data
      function getFloorSummaries() {
        const s1List = state.data.stage1Floors || [];
        const s2List = state.data.stage2Floors || [];
        const keys = [];
        const seen = new Set();
        [...s1List, ...s2List].forEach(f => {
          if (!seen.has(f.key)) {
            seen.add(f.key);
            keys.push(f.key);
          }
        });

        return keys.map(key => {
          const s1 = s1List.find(x => x.key === key);
          const s2 = s2List.find(x => x.key === key);
          const title = (s1 && s1.title) || (s2 && s2.title) || key;
          const shortLabel = (s1 && s1.shortLabel) || (s2 && s2.shortLabel) || shortFloorLabel(key);
          const s1Pct = s1 ? s1.overall : 0;
          const s2Pct = s2 ? s2.overall : 0;
          const hasBoth = Boolean(s1 && s2);
          const combinedPct = hasBoth ? Math.round((s1Pct + s2Pct) / 2) : (s1 ? s1Pct : s2Pct);
          return {
            key,
            title,
            shortLabel,
            s1Pct,
            s2Pct,
            combinedPct,
            s1Tasks: s1 ? s1.tasks : [],
            s2Tasks: s2 ? s2.tasks : []
          };
        });
      }

      function getAggregates() {
        const floors = getFloorSummaries();
        const s1Floors = state.data.stage1Floors || [];
        const s2Floors = state.data.stage2Floors || [];

        const s1Avg = s1Floors.length
          ? Math.round(s1Floors.reduce((acc, f) => acc + f.overall, 0) / s1Floors.length)
          : 0;
        const s2Avg = s2Floors.length
          ? Math.round(s2Floors.reduce((acc, f) => acc + f.overall, 0) / s2Floors.length)
          : 0;

        // Overall building completion = average across Stage 1 and Stage 2 if both present
        const overallPct = (s1Floors.length && s2Floors.length)
          ? Math.round((s1Avg + s2Avg) / 2)
          : (s1Floors.length ? s1Avg : s2Avg);

        let s1Completed = 0, s1Total = 0;
        s1Floors.forEach(f => f.tasks.forEach(t => {
          s1Total++;
          if (t.progress >= 100) s1Completed++;
        }));

        let s2Completed = 0, s2Total = 0;
        s2Floors.forEach(f => f.tasks.forEach(t => {
          s2Total++;
          if (t.progress >= 100) s2Completed++;
        }));

        return { floors, s1Avg, s2Avg, overallPct, s1Completed, s1Total, s2Completed, s2Total };
      }

      function getScheduleAnalysis() {
        const pd = state.data.projectDetails || {};
        const startStr = pd.projectStartDate || '';
        const endStr = pd.targetCompletion || '';
        const startDate = parseDateFlexible(startStr);
        const endDate = parseDateFlexible(endStr);

        let daysElapsed = (pd.daysElapsed !== undefined && pd.daysElapsed !== '') ? Number(pd.daysElapsed) : null;
        let daysLeft = (pd.daysRemaining !== undefined && pd.daysRemaining !== '') ? Number(pd.daysRemaining) : null;
        let totalDays = null;

        if (startDate && endDate) {
          totalDays = Math.round((endDate - startDate) / 86400000);
          if (daysElapsed !== null && daysLeft === null) {
            daysLeft = totalDays - daysElapsed;
          } else if (daysLeft !== null && daysElapsed === null) {
            daysElapsed = totalDays - daysLeft;
          } else if (daysElapsed === null && daysLeft === null) {
            const now = new Date();
            daysElapsed = Math.max(0, Math.round((now - startDate) / 86400000));
            daysLeft = Math.round((endDate - now) / 86400000);
          }
        }

        const aggs = getAggregates();
        let statusLabel = 'No Schedule Data';
        let detailLabel = '—';
        let statusClass = 'status-text-idle';

        if (totalDays && totalDays > 0 && daysElapsed !== null) {
          const elapsedPct = Math.round((daysElapsed / totalDays) * 100);
          const diff = aggs.overallPct - elapsedPct;
          if (diff > 2) {
            statusLabel = `Ahead (${diff > 0 ? '+' : ''}${diff}%)`;
            statusClass = 'status-text-done';
          } else if (diff < -2) {
            statusLabel = `Behind (${diff}%)`;
            statusClass = 'status-text-behind';
          } else {
            statusLabel = 'On Schedule';
            statusClass = 'status-text-done';
          }
          detailLabel = `Work ${aggs.overallPct}% vs Time ${elapsedPct}%`;
        } else if (state.data.milestones && state.data.milestones.length) {
          // Check milestone actual vs planned end dates
          let lagDays = 0;
          state.data.milestones.forEach(m => {
            const pe = parseDateFlexible(m.plannedEnd);
            const ae = parseDateFlexible(m.actualEnd);
            if (pe && ae) lagDays += Math.round((ae - pe) / 86400000);
          });
          if (lagDays > 0) {
            statusLabel = `${lagDays}d Behind`;
            statusClass = 'status-text-behind';
          } else if (lagDays < 0) {
            statusLabel = `${Math.abs(lagDays)}d Ahead`;
            statusClass = 'status-text-done';
          } else {
            statusLabel = 'On Schedule';
            statusClass = 'status-text-done';
          }
          detailLabel = 'Based on milestones';
        }

        return {
          startStr: startStr || '—',
          endStr: endStr || '—',
          daysLeft: daysLeft !== null && !Number.isNaN(daysLeft) ? `${daysLeft} days` : '—',
          statusLabel,
          detailLabel,
          statusClass
        };
      }

      // =========================================================================
      // 4. SHEETJS WORKBOOK PARSER (MULTI-SHEET .XLSX / .XLS OR SINGLE .CSV)
      // =========================================================================
      function parseFloorBlockGrid(matrix) {
        const blocks = [];
        for (let r = 0; r < matrix.length; r++) {
          const row = matrix[r] || [];
          for (let c = 0; c < row.length; c++) {
            const cell = String(row[c] || '').trim();
            if (/^(GROUND FLOOR|FLOOR\s*\d+|PENTHOUSE|ROOF\s*TOP)/i.test(cell) &&
                !cell.includes('FLAT-WISE') && !cell.includes('Overall Progress')) {
              // Look down up to 3 rows for Overall Progress and Work | Status | Progress
              let overall = 0;
              let headerRowIdx = -1;
              for (let rr = r + 1; rr <= Math.min(matrix.length - 1, r + 4); rr++) {
                const subRow = matrix[rr] || [];
                const maybeLabel = String(subRow[c] || '').trim().toLowerCase();
                if (maybeLabel.includes('overall progress')) {
                  for (let cc = c + 1; cc <= c + 3; cc++) {
                    if (subRow[cc] !== undefined && String(subRow[cc]).trim() !== '') {
                      overall = parsePct(subRow[cc]);
                      break;
                    }
                  }
                }
                if (maybeLabel === 'work') {
                  headerRowIdx = rr;
                  break;
                }
              }

              if (headerRowIdx !== -1) {
                const tasks = [];
                for (let tr = headerRowIdx + 1; tr < matrix.length; tr++) {
                  const tRow = matrix[tr] || [];
                  const wName = String(tRow[c] || '').trim();
                  const st = String(tRow[c + 1] || '').trim();
                  const pr = tRow[c + 2];
                  if (!wName || /^(GROUND FLOOR|FLOOR\s*\d+|PENTHOUSE|ROOF\s*TOP)/i.test(wName)) break;
                  tasks.push({
                    work: wName,
                    status: st || 'Not Started',
                    progress: parsePct(pr)
                  });
                }
                if (tasks.length > 0) {
                  if (overall === 0 && tasks.some(t => t.progress > 0)) {
                    overall = Math.round(tasks.reduce((a, b) => a + b.progress, 0) / tasks.length);
                  }
                  blocks.push({
                    key: normalizeFloorKey(cell),
                    title: cell,
                    shortLabel: shortFloorLabel(cell),
                    overall,
                    tasks
                  });
                }
              }
            }
          }
        }
        return blocks;
      }

      function parseProjectInfoSheet(matrix) {
        const details = {};
        const milestones = [];
        const keyMap = {
          'project name': 'projectName', 'plot no': 'plotNo', 'location': 'location', 'owner / client': 'ownerClient',
          'site manager': 'siteManager', 'consultant / site engineer': 'consultant', 'building type': 'buildingType',
          'project start date': 'projectStartDate', 'target completion': 'targetCompletion',
          'days elapsed': 'daysElapsed', 'days remaining': 'daysRemaining'
        };
        const clean = v => String(v == null ? '' : v).replace(/^\uFEFF/, '').trim();
        let hdr = null;
        for (let r = 0; r < matrix.length && !hdr; r++) {
          const row = matrix[r] || [];
          const pc = row.findIndex(c => clean(c).toLowerCase() === 'phase');
          if (pc === -1 || !row.some((c, i) => i > pc && clean(c).toLowerCase().includes('milestone'))) continue;
          const cols = {};
          row.forEach((c, i) => {
            const t = clean(c).toLowerCase();
            if (!t) return;
            if (t === 'phase') cols.phase = i;
            else if (t.includes('milestone')) cols.milestone = i;
            else if (t.includes('planned start')) cols.plannedStart = i;
            else if (t.includes('planned end')) cols.plannedEnd = i;
            else if (t.includes('actual start')) cols.actualStart = i;
            else if (t.includes('actual end')) cols.actualEnd = i;
            else if (t === 'status') cols.status = i;
            else if (t.startsWith('progress')) cols.progress = i;
            else if (t.startsWith('remarks')) cols.remarks = i;
          });
          hdr = { r, cols };
        }
        const stop = hdr ? hdr.r : matrix.length;
        for (let r = 0; r < stop; r++) {
          const row = matrix[r] || [];
          for (let c = 0; c < Math.min(row.length, 4); c++) {
            const lab = clean(row[c]).toLowerCase().replace('.', '');
            const key = Object.keys(keyMap).find(k => lab === k || lab.startsWith(k));
            if (!key) continue;
            let val = '';
            for (let v = c + 1; v <= c + 2 && v < row.length; v++) { const t = clean(row[v]); if (t !== '') { val = t; break; } }   // value sits in the next 1-2 cells; never in another panel
            if (val !== '' && !/^\[.*\]$/.test(val)) details[keyMap[key]] = val;   // skip "[enter ...]" placeholders
            break;
          }
        }
        if (hdr) {
          const g = (row, k) => (hdr.cols[k] === undefined ? '' : clean(row[hdr.cols[k]]));
          for (let r = hdr.r + 1; r < matrix.length; r++) {
            const row = matrix[r] || [];
            const milestone = g(row, 'milestone');
            if (!milestone || !hasLetter(milestone)) continue;
            milestones.push({
              phase: g(row, 'phase'), milestone,
              plannedStart: g(row, 'plannedStart'), plannedEnd: g(row, 'plannedEnd'),
              actualStart: g(row, 'actualStart'), actualEnd: g(row, 'actualEnd'),
              status: g(row, 'status') || 'Not Started',
              progress: parsePct(hdr.cols.progress === undefined ? 0 : row[hdr.cols.progress])
            });
          }
        }
        return { details, milestones };
      }

      function parseFlatTrackerSheet(matrix) {
        const rows = [];
        let activeCols = null;
        for (let r = 0; r < matrix.length; r++) {
          const row = matrix[r] || [];
          const c0 = String(row[0] || '').replace(/^\uFEFF/, '').trim();
          const c1 = String(row[1] || '').trim();
          if (c0.toLowerCase() === 'floor' && c1.toLowerCase() === 'flat') {
            activeCols = true;
            continue;
          }
          if (activeCols && /^(floor|ground)/i.test(c0) && c1 && String(row[3] || '').trim()) {
            rows.push({
              floor: c0,
              flat: c1,
              stage: String(row[2] || '').trim(),
              work: String(row[3] || '').trim(),
              status: String(row[4] || '').trim() || 'Not Started',
              progress: parsePct(row[5]),
              team: String(row[6] || '').trim(),
              startDate: String(row[7] || '').trim(),
              finishDate: String(row[8] || '').trim(),
              remarks: String(row[9] || '').trim()
            });
          }
        }
        return rows;
      }

      function parseFlatReportSheet(matrix) {
        const rows = [];
        let headers = null;
        for (let r = 0; r < matrix.length; r++) {
          const row = matrix[r] || [];
          const c0 = String(row[0] || '').replace(/^\uFEFF/, '').trim();
          if (c0.toLowerCase() === 'floor' &&
              String(row[1] || '').trim().toLowerCase() === 'flat') {
            headers = row.map(h => String(h || '').replace(/^\uFEFF/, '').trim());
            continue;
          }
          if (headers && c0 && hasLetter(c0) && !c0.toLowerCase().includes('average')) {
            const values = {};
            for (let c = 2; c < headers.length - 1; c++) {
              if (headers[c]) values[headers[c]] = parsePct(row[c]);
            }
            rows.push({
              floor: c0,
              flat: String(row[1] || '').trim(),
              values,
              overall: parsePct(row[headers.length - 1])
            });
          }
        }
        return rows;
      }

      function parseMaterialsSheet(matrix) {
        const rows = [];
        let start = -1;
        for (let r = 0; r < matrix.length; r++) {
          const row = matrix[r] || [];
          if (String(row[0] || '').replace(/^\uFEFF/, '').trim().toLowerCase().startsWith('no') &&
              String(row[4] || '').trim().toLowerCase().includes('item')) {
            start = r + 1;
            break;
          }
        }
        if (start !== -1) {
          for (let r = start; r < matrix.length; r++) {
            const row = matrix[r] || [];
            if (!row.some(cell => hasLetter(cell)) || isExampleNo(row[0])) continue;
            rows.push({
              no: String(row[0] || '').trim(),
              floor: String(row[1] || '').trim(),
              flat: String(row[2] || '').trim(),
              workCategory: String(row[3] || '').trim(),
              itemMaterial: String(row[4] || '').trim(),
              unit: String(row[5] || '').trim(),
              qtyRequired: Number(row[6] || 0),
              qtyReceived: Number(row[7] || 0),
              balance: row[8] !== undefined && row[8] !== '' ? Number(row[8]) : (Number(row[6] || 0) - Number(row[7] || 0)),
              status: String(row[9] || '').trim(),
              supplier: String(row[10] || '').trim(),
              expectedDate: String(row[11] || '').trim(),
              remarks: String(row[12] || '').trim()
            });
          }
        }
        return rows;
      }

      function parseVisitsSheet(matrix) {
        const rows = [];
        let start = -1;
        for (let r = 0; r < matrix.length; r++) {
          const row = matrix[r] || [];
          if (String(row[0] || '').replace(/^\uFEFF/, '').trim().toLowerCase().startsWith('no') &&
              String(row[1] || '').trim().toLowerCase().includes('visit date')) {
            start = r + 1;
            break;
          }
        }
        if (start !== -1) {
          for (let r = start; r < matrix.length; r++) {
            const row = matrix[r] || [];
            if (!row.some(cell => hasLetter(cell)) || isExampleNo(row[0])) continue;
            rows.push({
              no: String(row[0] || '').trim(),
              visitDate: String(row[1] || '').trim(),
              engineerName: String(row[2] || '').trim(),
              floorArea: String(row[3] || '').trim(),
              stage: String(row[4] || '').trim(),
              workInspected: String(row[5] || '').trim(),
              result: String(row[6] || '').trim(),
              remarks: String(row[7] || '').trim(),
              nextVisit: String(row[8] || '').trim()
            });
          }
        }
        return rows;
      }

      function classifyAndApplyMatrix(targetData, matrix, sheetName) {
        targetData.rawSheets[sheetName] = matrix;
        const row0Banner = String((matrix[0] || []).join(' ')).replace(/^\uFEFF/, '').toUpperCase();
        const topBanner = matrix.slice(0, 6).map(r => r.join(' ')).join(' ').replace(/^\uFEFF/, '').toUpperCase();
        const nameUp = String(sheetName || '').toUpperCase();

        const detectBanner = t => t.includes('ENGINEER VISITS') ? 'visits' : t.includes('MATERIAL LIST') ? 'materials'
          : t.includes('FLAT REPORT') ? 'flatReport' : t.includes('FLAT TRACKER') ? 'flatTracker'
          : (t.includes('PROJECT DETAILS') || t.includes('PROJECT INFO') || t.includes('PROJECT TIMELINE')) ? 'timeline' : null;
        const detectName = t => t.includes('VISIT') ? 'visits' : t.includes('MATERIAL') ? 'materials'
          : t.includes('FLAT REPORT') ? 'flatReport' : t.includes('FLAT TRACKER') ? 'flatTracker'
          : (t.includes('PROJECT INFO') || t.includes('TIMELINE')) ? 'timeline' : null;
        let kind = detectBanner(row0Banner) || detectName(nameUp);
        if (!kind && !row0Banner.trim() && !nameUp.includes('DASHBOARD')) kind = detectBanner(topBanner);
        if (kind === 'visits') { targetData.engineerVisits = parseVisitsSheet(matrix); return 'visits'; }
        if (kind === 'materials') { targetData.materials = parseMaterialsSheet(matrix); return 'materials'; }
        if (kind === 'flatReport') { targetData.flatReport = parseFlatReportSheet(matrix); return 'flatReport'; }
        if (kind === 'flatTracker') { targetData.flatTracker = parseFlatTrackerSheet(matrix); return 'flatTracker'; }
        if (kind === 'timeline') {
          const info = parseProjectInfoSheet(matrix);
          if (Object.keys(info.details).length) targetData.projectDetails = { ...targetData.projectDetails, ...info.details };
          if (info.milestones.length) targetData.milestones = info.milestones;
          return 'timeline';
        }
        if (row0Banner.includes('STAGE 1') || (topBanner.includes('STAGE 1') && !topBanner.includes('STAGE 2')) || (nameUp.includes('STAGE 1') && !topBanner.includes('STAGE 2'))) {
          const parsed = parseFloorBlockGrid(matrix);
          if (parsed.length) {
            targetData.stage1Floors = parsed;
            return 'stage1';
          }
        }
        if (row0Banner.includes('STAGE 2') || topBanner.includes('STAGE 2 - FINISHING') || (topBanner.includes('STAGE 2') && topBanner.includes('FLOOR-WISE')) || nameUp.includes('STAGE 2')) {
          const parsed = parseFloorBlockGrid(matrix);
          if (parsed.length) {
            targetData.stage2Floors = parsed;
            return 'stage2';
          }
        }
        const blocks = parseFloorBlockGrid(matrix);
        if (blocks.length && blocks[0].tasks.length <= 6) {
          targetData.stage1Floors = blocks;
          return 'stage1';
        }
        if (blocks.length && blocks[0].tasks.length > 6) {
          targetData.stage2Floors = blocks;
          return 'stage2';
        }
        return null;
      }

      function normalizeWorkbookDates(workbook) {
        const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const isDateFmt = f => {
          if (!f || /^general$/i.test(f) || f === '@') return false;
          const s = String(f).replace(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*./g, '');
          return /[dy]/i.test(s);
        };
        const fmt = v => { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000); return String(d.getUTCDate()).padStart(2, '0') + '-' + MON[d.getUTCMonth()] + '-' + d.getUTCFullYear(); };
        (workbook.SheetNames || []).forEach(n => {
          const ws = workbook.Sheets && workbook.Sheets[n];
          if (!ws) return;
          Object.keys(ws).forEach(addr => {
            if (addr[0] === '!') return;
            const c = ws[addr];
            if (c && c.t === 'n' && typeof c.v === 'number' && c.v > 0 && c.v < 2958466 && isDateFmt(c.z)) c.w = fmt(c.v);
          });
        });
      }

      function handleWorkbookUpload(workbook, fileName) {
        try { normalizeWorkbookDates(workbook); } catch (_e) { /* keep default formatting */ }
        if (window.SmartExcel) window.SmartExcel.begin(fileName); // B 4.6.0: Excel read report starts
        const nextData = {
          sourceLabel: fileName,
          projectDetails: {},
          milestones: [],
          stage1Floors: [],
          stage2Floors: [],
          flatTracker: [],
          flatReport: [],
          materials: [],
          engineerVisits: [],
          rawSheets: {}
        };

        let isSingleCsv = workbook.SheetNames.length === 1 && /\.csv$/i.test(fileName);

        workbook.SheetNames.forEach(sheetName => {
          const ws = workbook.Sheets[sheetName];
          const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
          const known = classifyAndApplyMatrix(nextData, matrix, sheetName);
          if (window.SmartExcel) { try { known ? window.SmartExcel.note(matrix, sheetName, known) : window.SmartExcel.apply(nextData, matrix, sheetName, { normalizeFloorKey, shortFloorLabel, parsePct }); } catch (e) { console.warn('smart excel', e); } } // B 4.6.0: unknown templates are read by content
        });

        // If user uploaded a single CSV for one sheet, keep non-present sheets empty rather than mixing stale data
        if (isSingleCsv && !Object.keys(nextData.projectDetails).length) {
          nextData.projectDetails = { projectName: fileName.replace(/\.[^.]+$/, '') };
        }

        const anythingParsed = Object.keys(nextData.projectDetails).length || nextData.milestones.length || nextData.stage1Floors.length || nextData.stage2Floors.length || nextData.flatTracker.length || nextData.flatReport.length || nextData.materials.length || nextData.engineerVisits.length;
        if (!anythingParsed) {
          if (window.SmartExcel) window.SmartExcel.finish(nextData); // B 4.6.0: show what was read even when nothing could be used
          showToast(`Nothing recognised in ${fileName} (sheets: ${workbook.SheetNames.join(', ')}). Existing data kept.`);
          return;
        }
        const prevData = state.data || {};
        const keptStages = [];
        if (!nextData.stage1Floors.length && (prevData.stage1Floors || []).length) { nextData.stage1Floors = prevData.stage1Floors; keptStages.push('Stage 1'); }
        if (!nextData.stage2Floors.length && (prevData.stage2Floors || []).length) { nextData.stage2Floors = prevData.stage2Floors; keptStages.push('Stage 2'); }
        state.data = nextData;
        if (window.SmartExcel) window.SmartExcel.finish(nextData); // B 4.6.0: read report
        const floors = getFloorSummaries();
        if (floors.length && !floors.some(f => f.key === state.selectedFloorKey)) {
          state.selectedFloorKey = floors[0].key;
        }
        state.three.selectedLevelKey = state.selectedFloorKey;
        renderAll();
        if (window.MuscatERP) {
          window.MuscatERP.saveAll(true);
          window.MuscatERP.renderAllErpModules();
        }
        showToast(keptStages.length ? `Loaded ${fileName}, but ${keptStages.join(' & ')} sheet not recognised - previous floors kept.` : `Loaded ${fileName} (${workbook.SheetNames.length} sheet${workbook.SheetNames.length > 1 ? 's' : ''})`);
      }

      // Google Sheets Published CSV Live Sync (Auto-refresh every 30s)
      const GSHEET_STORAGE_KEY = 'muscat_gsheet_sync_v1';

      function normalizeGoogleSheetCsvUrl(rawUrl) {
        const trimmed = String(rawUrl || '').trim();
        if (!trimmed) return '';
        if (/[?&](output|format)=csv/i.test(trimmed)) return trimmed;
        if (/docs\.google\.com\/spreadsheets\/d\/e\/[^/]+\/pub/i.test(trimmed)) {
          return trimmed + (trimmed.includes('?') ? '&' : '?') + 'output=csv';
        }
        const idMatch = trimmed.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/i);
        if (idMatch) {
          const gidMatch = trimmed.match(/[?#&]gid=(\d+)/i);
          const gidPart = gidMatch ? `&gid=${gidMatch[1]}` : '';
          return `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=csv${gidPart}`;
        }
        return trimmed;
      }

      function saveGoogleSheetsConfig() {
        try {
          ErpKV.setItem(GSHEET_STORAGE_KEY, JSON.stringify({
            urlsText: state.googleSheets.urlsText,
            autoRefresh: state.googleSheets.autoRefresh
          }));
        } catch (_e) {}
      }

      function updateGoogleSheetsUi() {
        const gs = state.googleSheets;
        const inlineInput = document.getElementById('gsheet-url-input');
        const inlineChk = document.getElementById('gsheet-autosync-chk');
        const inlineDisc = document.getElementById('gsheet-disconnect-btn');
        const inlineStatus = document.getElementById('gsheet-status-text');
        const modalInput = document.getElementById('gsheet-modal-url');
        const modalChk = document.getElementById('gsheet-modal-autosync');
        const modalDisc = document.getElementById('gsheet-modal-disconnect-btn');
        const modalStatus = document.getElementById('gsheet-modal-status');
        const topBtn = document.getElementById('gsheet-trigger-btn');
        const topBadge = document.getElementById('gsheet-btn-badge');

        if (inlineInput && document.activeElement !== inlineInput) {
          inlineInput.value = gs.urlsText.replace(/\n+/g, ', ');
        }
        if (modalInput && document.activeElement !== modalInput) {
          modalInput.value = gs.urlsText;
        }
        if (inlineChk) inlineChk.checked = gs.autoRefresh;
        if (modalChk) modalChk.checked = gs.autoRefresh;
        if (inlineDisc) inlineDisc.style.display = gs.connected ? 'inline-flex' : 'none';
        if (modalDisc) modalDisc.style.display = gs.connected ? 'inline-flex' : 'none';

        let text = 'Not connected';
        let cls = 'gsheet-status-pill mono';
        if (gs.syncing) {
          text = 'Syncing CSV...';
        } else if (gs.lastError) {
          text = gs.lastError;
          cls += ' err';
        } else if (gs.connected) {
          text = gs.autoRefresh
            ? `Synced ${gs.lastSyncedAt} · Next ${gs.nextRefreshSec}s`
            : `Synced ${gs.lastSyncedAt} · Manual`;
          cls += ' live';
        }

        if (inlineStatus) {
          inlineStatus.textContent = text;
          inlineStatus.className = cls;
        }
        if (modalStatus) {
          modalStatus.textContent = text;
          modalStatus.className = cls;
        }
        if (topBtn) {
          topBtn.style.borderColor = gs.connected ? 'var(--border-glow)' : '';
        }
        if (topBadge) {
          topBadge.style.display = gs.connected ? 'inline' : 'none';
          topBadge.textContent = gs.syncing ? '...' : (gs.autoRefresh ? `${gs.nextRefreshSec}s` : 'Live');
        }
      }

      function stopGoogleSheetsTimer() {
        if (state.googleSheets.timerId) {
          clearInterval(state.googleSheets.timerId);
          state.googleSheets.timerId = null;
        }
      }

      function ensureGoogleSheetsTimer() {
        stopGoogleSheetsTimer();
        if (!state.googleSheets.connected || !state.googleSheets.autoRefresh) return;
        state.googleSheets.nextRefreshSec = 30;
        state.googleSheets.timerId = setInterval(() => {
          const gs = state.googleSheets;
          if (!gs.connected || !gs.autoRefresh) {
            stopGoogleSheetsTimer();
            updateGoogleSheetsUi();
            return;
          }
          if (gs.syncing) return;
          gs.nextRefreshSec -= 1;
          if (gs.nextRefreshSec <= 0) {
            gs.nextRefreshSec = 30;
            syncGoogleSheetsNow({ silent: true });
          } else {
            updateGoogleSheetsUi();
          }
        }, 1000);
      }

      async function syncGoogleSheetsNow(opts = {}) {
        const gs = state.googleSheets;
        const rawList = String(gs.urlsText || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
        if (!rawList.length) {
          gs.lastError = 'Enter a published Google Sheets CSV URL';
          updateGoogleSheetsUi();
          if (!opts.silent) showToast('Paste a published Google Sheets CSV URL first.');
          return;
        }
        if (!window.XLSX) {
          gs.lastError = 'SheetJS unavailable';
          updateGoogleSheetsUi();
          return;
        }

        gs.syncing = true;
        gs.lastError = '';
        updateGoogleSheetsUi();

        try {
          const merged = {
            ...state.data,
            projectDetails: { ...(state.data.projectDetails || {}) },
            rawSheets: { ...(state.data.rawSheets || {}) }
          };

          let updatedCount = 0;
          for (let i = 0; i < rawList.length; i++) {
            const csvUrl = normalizeGoogleSheetCsvUrl(rawList[i]);
            const bustUrl = csvUrl + (csvUrl.includes('?') ? '&' : '?') + `_ts=${Date.now()}`;
            const res = await fetch(bustUrl, { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const csvText = await res.text();
            if (/^\s*<!doctype html/i.test(csvText) || /<html[\s>]/i.test(csvText)) {
              throw new Error('URL returned HTML instead of CSV (use File → Share → Publish to web → CSV)');
            }
            const wb = XLSX.read(csvText, { type: 'string', cellDates: false });
            wb.SheetNames.forEach((sName, idx) => {
              const ws = wb.Sheets[sName];
              const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
              const sheetKey = classifyAndApplyMatrix(merged, matrix, `GSheet_${i + 1}_${idx + 1}`);
              if (sheetKey) updatedCount++;
            });
          }

          if (!updatedCount) {
            throw new Error('Could not recognize sheet columns in CSV');
          }

          const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          merged.sourceLabel = `Google Sheets Live · ${nowStr}`;
          state.data = merged;
          gs.connected = true;
          gs.lastSyncedAt = nowStr;
          gs.nextRefreshSec = 30;
          gs.lastError = '';

          const floors = getFloorSummaries();
          if (floors.length && !floors.some(f => f.key === state.selectedFloorKey)) {
            state.selectedFloorKey = floors[0].key;
          }
          if (state.three.selectedLevelKey !== 'ROOF TOP') {
            state.three.selectedLevelKey = state.selectedFloorKey;
          }

          saveGoogleSheetsConfig();
          ensureGoogleSheetsTimer();
          renderAll();
          if (window.MuscatERP) {
            window.MuscatERP.saveAll(true);
            window.MuscatERP.renderAllErpModules();
          }
          if (!opts.silent) {
            showToast(`Google Sheets synced (${updatedCount} sheet${updatedCount > 1 ? 's' : ''}) · auto-refresh ${gs.autoRefresh ? 'ON (30s)' : 'OFF'}`);
          }
        } catch (err) {
          gs.lastError = err && err.message ? err.message : 'Sync failed (check Publish to web CSV URL)';
          if (!opts.silent) showToast(`Google Sheets sync error: ${gs.lastError}`);
        } finally {
          gs.syncing = false;
          updateGoogleSheetsUi();
        }
      }

      function disconnectGoogleSheets() {
        stopGoogleSheetsTimer();
        state.googleSheets.connected = false;
        state.googleSheets.syncing = false;
        state.googleSheets.lastError = '';
        state.googleSheets.lastSyncedAt = '';
        state.googleSheets.urlsText = '';
        saveGoogleSheetsConfig();
        updateGoogleSheetsUi();
        showToast('Google Sheets live sync disconnected.');
      }

      // =========================================================================
      // 5. THREE.JS 10-LEVEL ARCHITECTURAL BUILDING MODEL (CONFIRMED DIMENSIONS)
      // =========================================================================
      // Units: 1 Three.js unit = 1 meter. Building centered at (0, 0, 0).
      // Overall footprint: 21.050m (West->East, Grids 1-15) x 21.000m (North->South, Grids A-R)
      const BLDG = {
        W: 21.05,
        D: 21.00,
        X: {
          W: 0.00, G1: 0.10, G2: 1.65, G3: 3.35, G4: 6.00, G5: 7.25,
          G6: 8.55, G7: 10.05, G8: 10.35, G9: 12.35, G10: 12.65,
          G11: 15.65, G12: 16.05, G13: 17.85, G14: 20.55, G15: 20.95, E: 21.05
        },
        Z: {
          N: 0.00, GA: 0.10, GB: 0.60, GBP: 2.10, GC: 2.60, GD: 5.00,
          GE: 6.70, GF: 8.10, GG: 8.60, GH: 8.90, GJ: 10.20, GK: 11.50,
          GL: 11.80, GM: 13.70, GMP: 15.20, GN: 15.50, GP: 17.80,
          GPP: 18.90, GQ: 20.40, GR: 20.90, S: 21.00
        },
        gx(x) { return x - 10.525; },
        gz(z) { return z - 10.500; }
      };

      // Confirmed Architectural Opening Schedule (cm converted to meters)
      const OPEN_SPECS = {
        D:   { w: 1.60, h: 2.20, sill: 0.005, kind: 'door' },
        D1:  { w: 1.00, h: 2.20, sill: 0.005, kind: 'door' },
        D2:  { w: 0.80, h: 2.20, sill: 0.005, kind: 'door' },
        SD:  { w: 1.20, h: 2.20, sill: 0.005, kind: 'sliding' },
        SD1: { w: 1.30, h: 2.20, sill: 0.005, kind: 'sliding' },
        FG1: { w: 2.50, h: 2.75, sill: 0.15,  kind: 'shopfront' },
        W0:  { w: 3.20, h: 1.80, sill: 0.60,  kind: 'window' },
        W:   { w: 2.00, h: 1.80, sill: 0.60,  kind: 'window' },
        W1:  { w: 1.60, h: 1.80, sill: 0.60,  kind: 'window' },
        W2:  { w: 1.00, h: 1.80, sill: 0.60,  kind: 'window' },
        W3:  { w: 1.40, h: 1.80, sill: 0.60,  kind: 'window' },
        W4:  { w: 1.10, h: 1.80, sill: 0.60,  kind: 'window' },
        W5:  { w: 1.00, h: 1.80, sill: 0.60,  kind: 'window' },
        V:   { w: 0.50, h: 0.60, sill: 1.60,  kind: 'vent' },
        V1:  { w: 0.60, h: 0.60, sill: 1.60,  kind: 'vent' }
      };

      // Confirmed Structural Column Grid Locations (Grid 1-15 x A-R)
      function getColumnList(variant) {
        const { X, Z } = BLDG;
        const pts = [
          // West perimeter (G1)
          [X.G1 + 0.10, Z.GC], [X.G1 + 0.10, Z.GD], [X.G1 + 0.10, Z.GJ],
          [X.G1 + 0.10, Z.GN], [X.G1 + 0.10, Z.GP],
          // G2 line
          [X.G2, Z.GB], [X.G2, Z.GC], [X.G2, Z.GD], [X.G2, Z.GP], [X.G2, Z.GQ],
          // G3 line
          [X.G3, Z.GB], [X.G3, Z.GD], [X.G3, Z.GE], [X.G3, Z.GJ],
          [X.G3, Z.GM], [X.G3, Z.GN], [X.G3, Z.GQ],
          // G5 line
          [X.G5, Z.GB], [X.G5, Z.GD], [X.G5, Z.GG], [X.G5, Z.GK],
          [X.G5, Z.GN], [X.G5, Z.GQ],
          // Core West (G7/G8)
          [X.G7, Z.GB], [X.G7, Z.GD], [X.G7, Z.GE], [X.G7, Z.GG],
          [X.G7, Z.GL], [X.G7, Z.GN], [X.G7, Z.GQ],
          // Core East (G9/G10)
          [X.G9 + 0.15, Z.GB], [X.G9 + 0.15, Z.GD], [X.G9 + 0.15, Z.GE],
          [X.G9 + 0.15, Z.GG], [X.G9 + 0.15, Z.GL], [X.G9 + 0.15, Z.GN], [X.G9 + 0.15, Z.GQ],
          // G11/G12 line
          [X.G11 + 0.20, Z.GB], [X.G11 + 0.20, Z.GD], [X.G11 + 0.20, Z.GE],
          [X.G11 + 0.20, Z.GJ], [X.G11 + 0.20, Z.GM], [X.G11 + 0.20, Z.GN], [X.G11 + 0.20, Z.GQ],
          // East perimeter (G14/G15)
          [X.G14, Z.GB], [X.G14, Z.GC], [X.G14, Z.GD], [X.G14, Z.GJ],
          [X.G14, Z.GN], [X.G14, Z.GP], [X.G14, Z.GQ],
          [X.G15 - 0.10, Z.GC], [X.G15 - 0.10, Z.GP]
        ];
        if (variant === 'penthouse') {
          // On Penthouse, drop extreme North (GB) and South (GQ) flat corners where terrace steps back, keep central stair columns
          return pts.map(([px, pz]) => {
            if (pz <= Z.GB + 0.05 && (px < X.G7 - 0.2 || px > X.G10 + 0.2)) return [px, Z.GBP];
            if (pz >= Z.GQ - 0.05 && (px < X.G7 - 0.2 || px > X.G10 + 0.2)) return [px, Z.GPP];
            return [px, pz];
          });
        }
        return pts;
      }

      // Reusable Slab Builder: polyPts = [[x,z], ...] in plan meters, holes = [ [[x,z],...], ... ]
      function createSlabGeometry(polyPts, holePolys, thickness) {
        const to2D = (pts) => pts.map(([x, z]) => new THREE.Vector2(BLDG.gx(x), -BLDG.gz(z)));
        const outer = to2D(polyPts);
        if (THREE.ShapeUtils.isClockWise(outer)) outer.reverse();

        const shape = new THREE.Shape(outer);
        (holePolys || []).forEach(hp => {
          const pts2d = to2D(hp);
          if (!THREE.ShapeUtils.isClockWise(pts2d)) pts2d.reverse();
          shape.holes.push(new THREE.Path(pts2d));
        });

        const geom = new THREE.ExtrudeGeometry(shape, {
          depth: thickness,
          bevelEnabled: false,
          curveSegments: 1
        });
        geom.rotateX(-Math.PI / 2);
        return geom;
      }

      // =========================================================================
      // 4B. EXCEL PROGRESS -> 3D COMPONENT MAPPING
      // =========================================================================
      function findExcelTask(tasks, matchNames) {
        const list = tasks || [];
        for (const name of matchNames) {
          const target = name.toLowerCase();
          const exact = list.find(t => String(t.work || '').toLowerCase().trim() === target);
          if (exact) return exact;
        }
        for (const name of matchNames) {
          const target = name.toLowerCase();
          const partial = list.find(t => String(t.work || '').toLowerCase().includes(target));
          if (partial) return partial;
        }
        return null;
      }

      function taskRatio(task) {
        if (!task) return { pct: 0, ratio: 0, status: 'Not Started', isDone: false };
        const pct = Math.max(0, Math.min(100, Number(task.progress) || 0));
        const st = String(task.status || '').trim() || (pct >= 100 ? 'Completed' : (pct > 0 ? 'In-Progress' : 'Not Started'));
        const isDone = pct >= 100 || st.toLowerCase().includes('complete');
        return { pct, ratio: pct / 100, status: st, isDone };
      }

      function getFloorComponentProgress(levelKey) {
        const s1List = state.data.stage1Floors || [];
        const s2List = state.data.stage2Floors || [];

        // Roof Top derives from an explicit ROOF TOP Excel block if present, else from Floor 8 slab cast status
        const isRoof = levelKey === 'ROOF TOP';
        const s1 = s1List.find(f => f.key === levelKey) || (isRoof ? s1List.find(f => f.key === 'FLOOR 8') : null);
        const s2 = s2List.find(f => f.key === levelKey) || (isRoof ? s2List.find(f => f.key === 'FLOOR 8') : null);

        const s1Tasks = s1 ? s1.tasks : [];
        const s2Tasks = s2 ? s2.tasks : [];

        if (isRoof && !s1List.some(f => f.key === 'ROOF TOP')) {
          const f8Slab = taskRatio(findExcelTask(s1Tasks, ['Concrete Slab']));
          const s2Avg = s2 ? (Number(s2.overall) || 0) : 0;
          return {
            colSteel: f8Slab,
            colConcrete: f8Slab,
            blockWork: f8Slab,
            slabSteel: f8Slab,
            slabConcrete: f8Slab,
            isSlabCast: f8Slab.isDone,
            wallMepRatio: 0,
            wallFinishRatio: s2Avg / 100,
            floorFinishRatio: s2Avg / 100,
            mepFixRatio: s2Avg / 100,
            s1Overall: f8Slab.pct,
            s2Overall: s2Avg
          };
        }

        const colSteel = taskRatio(findExcelTask(s1Tasks, ['Steel Work Column']));
        const colConcrete = taskRatio(findExcelTask(s1Tasks, ['Column & Concrete Work', 'Column Concrete']));
        const blockWork = taskRatio(findExcelTask(s1Tasks, ['Block Work', 'Blockwork']));
        const slabSteel = taskRatio(findExcelTask(s1Tasks, ['Steel Work Slab']));
        const slabConcrete = taskRatio(findExcelTask(s1Tasks, ['Concrete Slab']));

        const tElecWall = taskRatio(findExcelTask(s2Tasks, ['Electric Wall Work']));
        const tBathPipe = taskRatio(findExcelTask(s2Tasks, ['Bathroom Wall Piping']));
        const tPlaster = taskRatio(findExcelTask(s2Tasks, ['Plaster']));
        const tWallTile = taskRatio(findExcelTask(s2Tasks, ['Bathroom & Kitchen Wall Tile']));
        const tPaint = taskRatio(findExcelTask(s2Tasks, ['Paint']));
        const tWaterproof = taskRatio(findExcelTask(s2Tasks, ['Bathroom Waterproof']));
        const tKitchenPipe = taskRatio(findExcelTask(s2Tasks, ['Kitchen Floor Piping']));
        const tFloorElec = taskRatio(findExcelTask(s2Tasks, ['Floor Electrical Piping']));
        const tFloorTiles = taskRatio(findExcelTask(s2Tasks, ['Floor Tiles']));
        const tElecFit = taskRatio(findExcelTask(s2Tasks, ['Electrical Fitting']));
        const tSanitary = taskRatio(findExcelTask(s2Tasks, ['Sanitary Ware']));
        const tMainElec = taskRatio(findExcelTask(s2Tasks, ['Main Electrical Connection']));
        const tMainWater = taskRatio(findExcelTask(s2Tasks, ['Main Water Connection']));

        const wallMepRatio = (tElecWall.ratio + tBathPipe.ratio) / 2;
        const wallFinishRatio = (tPlaster.ratio * 0.45 + tWallTile.ratio * 0.25 + tPaint.ratio * 0.30);
        const floorFinishRatio = (tWaterproof.ratio * 0.25 + tKitchenPipe.ratio * 0.20 + tFloorElec.ratio * 0.20 + tFloorTiles.ratio * 0.35);
        const mepFixRatio = (tElecFit.ratio + tSanitary.ratio + tMainElec.ratio + tMainWater.ratio) / 4;

        return {
          colSteel,
          colConcrete,
          blockWork,
          slabSteel,
          slabConcrete,
          isSlabCast: slabConcrete.isDone,
          wallMepRatio,
          wallFinishRatio,
          floorFinishRatio,
          mepFixRatio,
          waterproofRatio: tWaterproof.ratio,
          floorTileRatio: tFloorTiles.ratio,
          mainElecRatio: tMainElec.ratio,
          mainWaterRatio: tMainWater.ratio,
          s1Overall: s1 ? s1.overall : 0,
          s2Overall: s2 ? s2.overall : 0
        };
      }

      // Reusable Wall Builder with True Geometric Cutouts + Bottom-Anchored Scaling & Ghost Outlines
      // yLocal is relative to wallScaleGrp / wallGhostGrp (which sit at floor base elevation def.y)
      function buildWallAndOpenings(x1, z1, x2, z2, yLocal, wallH, thickness, openings, mats, wallScaleGrp, wallGhostGrp, openGrp, openGhostGrp) {
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 0.08) return;

        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(len, 0);
        shape.lineTo(len, wallH);
        shape.lineTo(0, wallH);
        shape.closePath();

        const validOpenings = [];
        (openings || []).forEach(op => {
          const spec = OPEN_SPECS[op.code] || op;
          const w = op.w || spec.w;
          const h = Math.min(op.h || spec.h, wallH - 0.08);
          const sill = op.sill !== undefined ? op.sill : spec.sill;
          const center = op.d !== undefined ? op.d : (op.t !== undefined ? op.t * len : len * 0.5);
          const ox0 = Math.max(0.06, center - w / 2);
          const ox1 = Math.min(len - 0.06, center + w / 2);
          const oy0 = Math.max(0.008, sill);
          const oy1 = Math.min(wallH - 0.05, oy0 + h);
          if (ox1 - ox0 > 0.18 && oy1 - oy0 > 0.25) {
            const hole = new THREE.Path();
            hole.moveTo(ox0, oy0);
            hole.lineTo(ox0, oy1);
            hole.lineTo(ox1, oy1);
            hole.lineTo(ox1, oy0);
            hole.closePath();
            shape.holes.push(hole);
            validOpenings.push({ ox0, ox1, oy0, oy1, kind: spec.kind || 'window' });
          }
        });

        const geom = new THREE.ExtrudeGeometry(shape, {
          depth: thickness,
          bevelEnabled: false,
          curveSegments: 1
        });
        geom.translate(0, 0, -thickness / 2);

        const angle = Math.atan2(-dz, dx);
        const px = BLDG.gx(x1);
        const pz = BLDG.gz(z1);

        const wallMesh = new THREE.Mesh(geom, mats.wall);
        wallMesh.position.set(px, yLocal, pz);
        wallMesh.rotation.y = angle;
        wallScaleGrp.add(wallMesh);

        const wallEdgesGeom = new THREE.EdgesGeometry(geom, 35);
        const activeEdges = new THREE.LineSegments(wallEdgesGeom, mats.edge);
        activeEdges.position.copy(wallMesh.position);
        activeEdges.rotation.copy(wallMesh.rotation);
        wallScaleGrp.add(activeEdges);

        const ghostEdges = new THREE.LineSegments(wallEdgesGeom, mats.ghostEdge);
        ghostEdges.position.copy(wallMesh.position);
        ghostEdges.rotation.copy(wallMesh.rotation);
        wallGhostGrp.add(ghostEdges);

        // Architectural window/door inserts + ghost frame outlines
        validOpenings.forEach(o => {
          const ow = o.ox1 - o.ox0;
          const oh = o.oy1 - o.oy0;
          const cx = (o.ox0 + o.ox1) / 2;
          const cy = (o.oy0 + o.oy1) / 2;
          const isDoor = o.kind === 'door';
          const paneDepth = isDoor ? 0.045 : 0.025;
          const paneGeom = new THREE.BoxGeometry(ow - 0.06, oh - 0.05, paneDepth);
          const paneMesh = new THREE.Mesh(paneGeom, isDoor ? mats.door : mats.glass);

          const cosA = Math.cos(angle);
          const sinA = Math.sin(angle);
          const ox = px + cx * cosA;
          const oy = yLocal + cy;
          const oz = pz - cx * sinA;
          paneMesh.position.set(ox, oy, oz);
          paneMesh.rotation.y = angle;
          openGrp.add(paneMesh);

          const frameEdgeGeom = new THREE.EdgesGeometry(paneGeom);
          const frameEdges = new THREE.LineSegments(frameEdgeGeom, mats.frameEdge);
          frameEdges.position.copy(paneMesh.position);
          frameEdges.rotation.copy(paneMesh.rotation);
          openGrp.add(frameEdges);

          const ghostFrame = new THREE.LineSegments(frameEdgeGeom, mats.ghostEdge);
          ghostFrame.position.copy(paneMesh.position);
          ghostFrame.rotation.copy(paneMesh.rotation);
          openGhostGrp.add(ghostFrame);
        });
      }

      // Build typical floor walls + openings (AR-04 for F1-F3, AR-05 for F4-F7, AR-06 for Penthouse)
      function getTypicalFloorWalls(variant) {
        const { X, Z } = BLDG;
        const isF47 = variant === 'f47';
        const isPH = variant === 'penthouse';
        const southBedroomWin = isF47 ? 'W0' : 'W1';
        const southMajlisWin = isF47 ? 'W0' : 'W';
        const nFront = isPH ? Z.GBP : Z.GA;
        const sFront = isPH ? Z.GPP : Z.GR;

        const walls = [
          // --- NORTH FACADE ---
          // NW Flat north wall
          { x1: X.G1, z1: nFront, x2: X.G7, z2: nFront, t: 0.20, ops: [
            { code: isPH ? 'SD' : 'W1', d: 1.9 },
            { code: 'W1', d: 5.0 },
            { code: isPH ? 'SD' : 'W1', d: 8.2 }
          ]},
          // NE Flat north wall
          { x1: X.G10, z1: nFront, x2: X.G15, z2: nFront, t: 0.20, ops: [
            { code: isPH ? 'SD' : 'W1', d: 2.1 },
            { code: 'W1', d: 5.2 }
          ]},
          // North Stairwell projection (always to GA)
          { x1: X.G8, z1: Z.GA, x2: X.G9, z2: Z.GA, t: 0.20, ops: [{ code: 'W3', t: 0.5 }] },
          { x1: X.G8, z1: Z.GA, x2: X.G8, z2: nFront + 0.1, t: 0.20, ops: [] },
          { x1: X.G9, z1: Z.GA, x2: X.G9, z2: nFront + 0.1, t: 0.20, ops: [] },

          // --- SOUTH FACADE ---
          // SW Flat south wall
          { x1: X.G1, z1: sFront, x2: X.G7, z2: sFront, t: 0.20, ops: [
            { code: isPH ? 'SD' : southBedroomWin, d: 2.1 },
            { code: 'W1', d: 5.4 },
            { code: isPH ? 'SD' : southMajlisWin, d: 8.3 }
          ]},
          // SE Flat south wall
          { x1: X.G10, z1: sFront, x2: X.G15, z2: sFront, t: 0.20, ops: [
            { code: isPH ? 'SD' : southBedroomWin, d: 2.2 },
            { code: isPH ? 'SD' : southMajlisWin, d: 5.6 }
          ]},
          // South Stairwell projection (always to GR)
          { x1: X.G8, z1: Z.GR, x2: X.G9, z2: Z.GR, t: 0.20, ops: [{ code: 'W3', t: 0.5 }] },
          { x1: X.G8, z1: sFront - 0.1, x2: X.G8, z2: Z.GR, t: 0.20, ops: [] },
          { x1: X.G9, z1: sFront - 0.1, x2: X.G9, z2: Z.GR, t: 0.20, ops: [] },

          // --- WEST FACADE (respecting NW & SW OPEN lightwell cutouts) ---
          { x1: X.G1, z1: nFront, x2: X.G1, z2: Z.GD, t: 0.20, ops: [{ code: 'W1', t: 0.5 }] },
          // NW Open Bay recess (x=0.10..3.35, z=5.00..8.10)
          { x1: X.G1, z1: Z.GD, x2: X.G3, z2: Z.GD, t: 0.20, ops: [{ code: 'V1', d: 1.2 }, { code: 'V', d: 2.4 }] },
          { x1: X.G3, z1: Z.GD, x2: X.G3, z2: Z.GF, t: 0.20, ops: [{ code: 'W1', t: 0.5 }] },
          { x1: X.G1, z1: Z.GF, x2: X.G3, z2: Z.GF, t: 0.20, ops: [{ code: 'V', t: 0.5 }] },
          { x1: X.G1, z1: Z.GF, x2: X.G1, z2: Z.GM, t: 0.20, ops: [{ code: 'W1', t: 0.35 }, { code: 'V1', t: 0.8 }] },
          // SW Open Bay recess (x=0.10..1.65, z=13.70..17.80)
          { x1: X.G1, z1: Z.GM, x2: X.G2, z2: Z.GM, t: 0.20, ops: [] },
          { x1: X.G2, z1: Z.GM, x2: X.G2, z2: Z.GP, t: 0.20, ops: [{ code: 'W1', t: 0.5 }] },
          { x1: X.G1, z1: Z.GP, x2: X.G2, z2: Z.GP, t: 0.20, ops: [{ code: 'V', t: 0.5 }] },
          { x1: X.G1, z1: Z.GP, x2: X.G1, z2: sFront, t: 0.20, ops: [{ code: isPH ? 'V1' : 'W1', t: 0.5 }] },

          // --- EAST FACADE ---
          { x1: X.G15, z1: nFront, x2: X.G15, z2: Z.GJ, t: 0.20, ops: [
            { code: 'W4', d: 1.8 }, { code: 'W4', d: 4.5 }, { code: 'V1', d: 6.7 }
          ]},
          { x1: X.G15, z1: Z.GJ, x2: X.G15, z2: sFront, t: 0.20, ops: [
            { code: 'V1', d: 1.8 }, { code: 'W4', d: 4.5 }, { code: 'W4', d: 7.2 }
          ]},

          // --- CENTRAL CORRIDOR, STAIRS, LIFTS & DUCT CORE ---
          // Corridor West Wall (G8) with Flat Entry Doors (D) and Lift openings
          { x1: X.G8, z1: Z.GD, x2: X.G8, z2: Z.GE, t: 0.20, ops: [{ code: 'D', t: 0.5 }] },
          { x1: X.G8, z1: Z.GE, x2: X.G8, z2: Z.GG, t: 0.20, ops: [{ code: 'D1', t: 0.5 }] }, // N Lift door
          { x1: X.G8, z1: Z.GG, x2: X.G8, z2: Z.GL, t: 0.20, ops: [{ code: 'D1', t: 0.5 }] },
          { x1: X.G8, z1: Z.GL, x2: X.G8, z2: Z.GM, t: 0.20, ops: [{ code: 'D1', t: 0.5 }] }, // S Lift door
          { x1: X.G8, z1: Z.GM, x2: X.G8, z2: Z.GN, t: 0.20, ops: [{ code: 'D', t: 0.5 }] },
          // Corridor East Wall (G9) with Flat Entry Doors (D) and East Duct Window
          { x1: X.G9, z1: Z.GD, x2: X.G9, z2: Z.GE, t: 0.20, ops: [{ code: 'D', t: 0.5 }] },
          { x1: X.G9, z1: Z.GE, x2: X.G9, z2: Z.GM, t: 0.20, ops: [{ code: 'W', t: 0.5 }] },
          { x1: X.G9, z1: Z.GM, x2: X.G9, z2: Z.GN, t: 0.20, ops: [{ code: 'D', t: 0.5 }] },
          // Stair separation doors to corridor
          { x1: X.G8, z1: Z.GD, x2: X.G9, z2: Z.GD, t: 0.15, ops: [{ code: 'D', t: 0.5 }] },
          { x1: X.G8, z1: Z.GN, x2: X.G9, z2: Z.GN, t: 0.15, ops: [{ code: 'D', t: 0.5 }] },
          // Lift Shafts & West Duct Enclosure
          { x1: X.G6, z1: Z.GE, x2: X.G7, z2: Z.GE, t: 0.20, ops: [] },
          { x1: X.G6, z1: Z.GE, x2: X.G6, z2: Z.GM, t: 0.20, ops: [{ code: 'W2', t: 0.5 }] },
          { x1: X.G6, z1: Z.GM, x2: X.G7, z2: Z.GM, t: 0.20, ops: [] },
          { x1: X.G7, z1: Z.GG, x2: X.G8, z2: Z.GG, t: 0.20, ops: [] },
          { x1: X.G7, z1: Z.GL, x2: X.G8, z2: Z.GL, t: 0.20, ops: [] },
          // West Duct West wall (x=5.90, z=8.60..11.60)
          { x1: 5.90, z1: Z.GG, x2: 5.90, z2: Z.GL, t: 0.15, ops: [{ code: 'W2', t: 0.5 }] },
          { x1: 5.90, z1: Z.GG, x2: X.G6, z2: Z.GG, t: 0.15, ops: [{ code: 'V1', t: 0.5 }] },
          { x1: 5.90, z1: Z.GL, x2: X.G6, z2: Z.GL, t: 0.15, ops: [{ code: 'V1', t: 0.5 }] },
          // East Duct Enclosure (x=12.65..15.75, z=8.20..12.20)
          { x1: X.G10, z1: 8.20, x2: 15.75, z2: 8.20, t: 0.15, ops: [{ code: 'W5', t: 0.5 }] },
          { x1: 15.75, z1: 8.20, x2: 15.75, z2: 12.20, t: 0.15, ops: [{ code: 'V1', t: 0.25 }, { code: 'V1', t: 0.75 }] },
          { x1: X.G10, z1: 12.20, x2: 15.75, z2: 12.20, t: 0.15, ops: [{ code: 'W5', t: 0.5 }] },

          // --- INTERIOR FLAT PARTITIONS ---
          // NW Flat rooms (Majlis, Kitchen, Bedrooms, Baths)
          { x1: X.G4, z1: nFront, x2: X.G4, z2: Z.GD, t: 0.15, ops: [{ code: 'D1', t: 0.72 }] },
          { x1: X.G3, z1: Z.GD, x2: X.G8, z2: Z.GD, t: 0.15, ops: [{ code: 'D1', d: 1.5 }, { code: 'D1', d: 5.0 }] },
          { x1: X.G4, z1: Z.GD, x2: X.G4, z2: Z.GG, t: 0.15, ops: [{ code: 'D2', t: 0.55 }] },
          { x1: X.G3, z1: Z.GF, x2: X.G6, z2: Z.GF, t: 0.15, ops: [{ code: 'D1', t: 0.55 }] },
          { x1: X.G8, z1: nFront, x2: X.G8, z2: Z.GD, t: 0.20, ops: [] },

          // SW Flat rooms
          { x1: X.G4, z1: Z.GN, x2: X.G4, z2: sFront, t: 0.15, ops: [{ code: 'D1', t: 0.28 }] },
          { x1: X.G2, z1: Z.GN, x2: X.G8, z2: Z.GN, t: 0.15, ops: [{ code: 'D1', d: 1.8 }, { code: 'D1', d: 5.8 }] },
          { x1: X.G4, z1: Z.GL, x2: X.G4, z2: Z.GN, t: 0.15, ops: [{ code: 'D2', t: 0.45 }] },
          { x1: X.G2, z1: Z.GM, x2: X.G6, z2: Z.GM, t: 0.15, ops: [{ code: 'D1', t: 0.55 }] },
          { x1: X.G8, z1: Z.GN, x2: X.G8, z2: sFront, t: 0.20, ops: [] },

          // Dividing line between NW & SW flats
          { x1: X.G1, z1: Z.GJ, x2: 5.90, z2: Z.GJ, t: 0.20, ops: [] },

          // NE Flat rooms
          { x1: X.G12, z1: nFront, x2: X.G12, z2: Z.GD, t: 0.15, ops: [{ code: 'D1', t: 0.72 }] },
          { x1: X.G10, z1: Z.GD, x2: X.G15, z2: Z.GD, t: 0.15, ops: [{ code: 'D1', d: 1.8 }, { code: 'D1', d: 5.5 }] },
          { x1: X.G12, z1: Z.GD, x2: X.G12, z2: 8.20, t: 0.15, ops: [{ code: 'D2', t: 0.5 }] },
          { x1: 15.75, z1: Z.GF, x2: X.G15, z2: Z.GF, t: 0.15, ops: [{ code: 'D2', t: 0.5 }] },
          { x1: X.G9, z1: nFront, x2: X.G9, z2: Z.GD, t: 0.20, ops: [] },

          // SE Flat rooms
          { x1: X.G12, z1: Z.GN, x2: X.G12, z2: sFront, t: 0.15, ops: [{ code: 'D1', t: 0.28 }] },
          { x1: X.G10, z1: Z.GN, x2: X.G15, z2: Z.GN, t: 0.15, ops: [{ code: 'D1', d: 1.8 }, { code: 'D1', d: 5.5 }] },
          { x1: X.G12, z1: 12.20, x2: X.G12, z2: Z.GN, t: 0.15, ops: [{ code: 'D2', t: 0.5 }] },
          { x1: 15.75, z1: Z.GM, x2: X.G15, z2: Z.GM, t: 0.15, ops: [{ code: 'D2', t: 0.5 }] },
          { x1: X.G9, z1: Z.GN, x2: X.G9, z2: sFront, t: 0.20, ops: [] },

          // Dividing line between NE & SE flats
          { x1: 15.75, z1: Z.GJ, x2: X.G15, z2: Z.GJ, t: 0.20, ops: [] }
        ];

        return walls;
      }

      function getGroundFloorWalls() {
        const { X, Z } = BLDG;
        return [
          // North shopfront facade (6 retail bays)
          { x1: X.G1, z1: Z.GA, x2: X.G8, z2: Z.GA, t: 0.20, ops: [
            { code: 'FG1', d: 1.8 }, { code: 'D', d: 3.9 }, { code: 'FG1', d: 6.2 }, { code: 'D1', d: 8.6 }
          ]},
          { x1: X.G9, z1: Z.GA, x2: X.G15, z2: Z.GA, t: 0.20, ops: [
            { code: 'FG1', d: 2.1 }, { code: 'D', d: 4.5 }, { code: 'FG1', d: 6.8 }
          ]},
          { x1: X.G8, z1: Z.GA, x2: X.G9, z2: Z.GA, t: 0.20, ops: [{ code: 'D', t: 0.5 }] }, // North main lobby entrance

          // South shopfront facade
          { x1: X.G1, z1: Z.GR, x2: X.G8, z2: Z.GR, t: 0.20, ops: [
            { code: 'FG1', d: 1.8 }, { code: 'D', d: 3.9 }, { code: 'FG1', d: 6.2 }, { code: 'D1', d: 8.6 }
          ]},
          { x1: X.G9, z1: Z.GR, x2: X.G15, z2: Z.GR, t: 0.20, ops: [
            { code: 'FG1', d: 2.1 }, { code: 'D', d: 4.5 }, { code: 'FG1', d: 6.8 }
          ]},
          { x1: X.G8, z1: Z.GR, x2: X.G9, z2: Z.GR, t: 0.20, ops: [{ code: 'D', t: 0.5 }] }, // South lobby entrance

          // West shopfront facade
          { x1: X.G1, z1: Z.GA, x2: X.G1, z2: Z.GR, t: 0.20, ops: [
            { code: 'FG1', d: 2.6 }, { code: 'D', d: 5.1 }, { code: 'FG1', d: 8.4 },
            { code: 'FG1', d: 12.6 }, { code: 'D', d: 15.8 }, { code: 'FG1', d: 18.4 }
          ]},

          // East shopfront facade
          { x1: X.G15, z1: Z.GA, x2: X.G15, z2: Z.GR, t: 0.20, ops: [
            { code: 'FG1', d: 2.6 }, { code: 'D', d: 5.1 }, { code: 'FG1', d: 8.4 },
            { code: 'FG1', d: 12.6 }, { code: 'D', d: 15.8 }, { code: 'FG1', d: 18.4 }
          ]},

          // Central stair/lift/service core
          { x1: X.G8, z1: Z.GA, x2: X.G8, z2: Z.GR, t: 0.20, ops: [
            { code: 'D1', d: 7.5 }, { code: 'D1', d: 12.7 }
          ]},
          { x1: X.G9, z1: Z.GA, x2: X.G9, z2: Z.GR, t: 0.20, ops: [
            { code: 'D1', d: 10.2 }
          ]},
          { x1: X.G6, z1: Z.GE, x2: X.G8, z2: Z.GE, t: 0.20, ops: [] },
          { x1: X.G6, z1: Z.GE, x2: X.G6, z2: Z.GM, t: 0.20, ops: [] },
          { x1: X.G6, z1: Z.GM, x2: X.G8, z2: Z.GM, t: 0.20, ops: [] },

          // 11-Shop radial dividing partitions around core
          { x1: X.G4, z1: Z.GA, x2: X.G4, z2: Z.GD, t: 0.15, ops: [] },
          { x1: X.G1, z1: Z.GD, x2: X.G8, z2: Z.GD, t: 0.15, ops: [{ code: 'D1', t: 0.85 }] },
          { x1: X.G1, z1: Z.GJ, x2: X.G6, z2: Z.GJ, t: 0.15, ops: [] },
          { x1: X.G1, z1: Z.GN, x2: X.G8, z2: Z.GN, t: 0.15, ops: [{ code: 'D1', t: 0.85 }] },
          { x1: X.G4, z1: Z.GN, x2: X.G4, z2: Z.GR, t: 0.15, ops: [] },
          { x1: X.G12, z1: Z.GA, x2: X.G12, z2: Z.GD, t: 0.15, ops: [] },
          { x1: X.G9, z1: Z.GD, x2: X.G15, z2: Z.GD, t: 0.15, ops: [{ code: 'D1', t: 0.15 }] },
          { x1: X.G10, z1: Z.GJ, x2: X.G15, z2: Z.GJ, t: 0.15, ops: [] },
          { x1: X.G9, z1: Z.GN, x2: X.G15, z2: Z.GN, t: 0.15, ops: [{ code: 'D1', t: 0.15 }] },
          { x1: X.G12, z1: Z.GN, x2: X.G12, z2: Z.GR, t: 0.15, ops: [] }
        ];
      }

      // Create clean stair flight steps inside North & South stairwells
      function addStairFlights(yBase, levelH, mats, stairGrp, stairGhostGrp) {
        const { X, Z } = BLDG;
        const steps = 8;
        const stepH = (levelH - 0.20) / (steps * 2);
        [
          { zStart: Z.GB + 0.6, zEnd: Z.GD - 0.5 },
          { zStart: Z.GN + 0.5, zEnd: Z.GQ - 0.6 }
        ].forEach(st => {
          const runLen = st.zEnd - st.zStart;
          const treadD = runLen / steps;
          for (let i = 0; i < steps; i++) {
            const g1 = new THREE.BoxGeometry(0.92, stepH, treadD * 0.96);
            const m1 = new THREE.Mesh(g1, mats.slab);
            m1.position.set(BLDG.gx(X.G8 + 0.50), yBase + stepH * (i + 0.5), BLDG.gz(st.zStart + treadD * (i + 0.5)));
            stairGrp.add(m1);

            const m2 = new THREE.Mesh(g1, mats.slab);
            m2.position.set(BLDG.gx(X.G9 - 0.50), yBase + stepH * (steps + i + 0.5), BLDG.gz(st.zEnd - treadD * (i + 0.5)));
            stairGrp.add(m2);
          }
          // Mid landing
          const landG = new THREE.BoxGeometry(1.94, 0.14, 0.90);
          const landM = new THREE.Mesh(landG, mats.slab);
          landM.position.set(BLDG.gx((X.G8 + X.G9) / 2), yBase + stepH * steps, BLDG.gz(st.zEnd + 0.25));
          stairGrp.add(landM);
          const landEdgeGeom = new THREE.EdgesGeometry(landG);
          const landE = new THREE.LineSegments(landEdgeGeom, mats.edge);
          landE.position.copy(landM.position);
          stairGrp.add(landE);

          const landGhost = new THREE.LineSegments(landEdgeGeom, mats.ghostEdge);
          landGhost.position.copy(landM.position);
          stairGhostGrp.add(landGhost);
        });
      }

      // Build Stage 2 Architectural Finishing Sub-Layers per Floor
      function buildFinishingLayers(def, mats, finishGrp, finishGhostGrp) {
        const { X, Z } = BLDG;
        const isPH = def.type === 'penthouse';
        const isGF = def.type === 'ground';
        const isRoof = def.type === 'roof';
        const clearH = def.h - 0.20;

        const wallMepGrp = new THREE.Group();
        const wallFinishGrp = new THREE.Group();
        const floorFinishGrp = new THREE.Group();
        const mepFixGrp = new THREE.Group();
        wallFinishGrp.position.y = def.y;

        if (isRoof) {
          finishGrp.add(wallMepGrp, wallFinishGrp, floorFinishGrp, mepFixGrp);
          return { wallMepGrp, wallFinishGrp, floorFinishGrp, mepFixGrp, waterproofDeck: null, tileDeck: null, elecRiser: null, waterRiser: null };
        }

        // 1. Wall MEP Rough-In Conduit Bands (Electric Wall Work + Bathroom Wall Piping)
        const conduitSegs = isGF ? [
          [X.G1 + 0.3, Z.GD, X.G8 - 0.3, Z.GD, 1.15],
          [X.G9 + 0.3, Z.GD, X.G15 - 0.3, Z.GD, 1.15],
          [X.G1 + 0.3, Z.GN, X.G8 - 0.3, Z.GN, 1.15],
          [X.G9 + 0.3, Z.GN, X.G15 - 0.3, Z.GN, 1.15]
        ] : [
          [X.G3 + 0.2, Z.GD, X.G8 - 0.2, Z.GD, 1.15],
          [X.G10 + 0.2, Z.GD, X.G15 - 0.2, Z.GD, 1.15],
          [X.G2 + 0.2, Z.GN, X.G8 - 0.2, Z.GN, 1.15],
          [X.G10 + 0.2, Z.GN, X.G15 - 0.2, Z.GN, 1.15],
          [X.G4, Z.GD + 0.2, X.G4, Z.GG - 0.1, 1.35],
          [X.G12, Z.GD + 0.2, X.G12, 8.10, 1.35]
        ];
        conduitSegs.forEach(([x1, z1, x2, z2, hOff]) => {
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len < 0.2) return;
          const cg = new THREE.BoxGeometry(len, 0.08, 0.24);
          const cm = new THREE.Mesh(cg, mats.finishMep);
          cm.position.set(BLDG.gx((x1 + x2) / 2), def.y + hOff, BLDG.gz((z1 + z2) / 2));
          cm.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
          wallMepGrp.add(cm);
        });

        // 2. Wall Plaster / Wall Tile / Paint Cladding (bottom-anchored at def.y so scale.y grows upward)
        const nFront = isPH ? Z.GBP : Z.GA;
        const sFront = isPH ? Z.GPP : Z.GR;
        const finishWallSegs = isGF ? [
          [X.G1 + 0.12, Z.GA + 0.12, X.G15 - 0.12, Z.GA + 0.12],
          [X.G1 + 0.12, Z.GR - 0.12, X.G15 - 0.12, Z.GR - 0.12],
          [X.G8 - 0.12, Z.GD, X.G8 - 0.12, Z.GN],
          [X.G9 + 0.12, Z.GD, X.G9 + 0.12, Z.GN]
        ] : [
          [X.G8 - 0.12, Z.GD, X.G8 - 0.12, Z.GN],
          [X.G9 + 0.12, Z.GD, X.G9 + 0.12, Z.GN],
          [X.G3 + 0.2, Z.GF, X.G6 - 0.1, Z.GF],
          [X.G2 + 0.2, Z.GM, X.G6 - 0.1, Z.GM],
          [15.75, Z.GF, X.G15 - 0.2, Z.GF],
          [15.75, Z.GM, X.G15 - 0.2, Z.GM],
          [X.G1 + 0.15, nFront + 0.15, X.G7, nFront + 0.15],
          [X.G1 + 0.15, sFront - 0.15, X.G7, sFront - 0.15]
        ];
        finishWallSegs.forEach(([x1, z1, x2, z2]) => {
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len < 0.2) return;
          const fg = new THREE.BoxGeometry(len, clearH - 0.08, 0.06);
          fg.translate(0, (clearH - 0.08) / 2, 0);
          const fm = new THREE.Mesh(fg, mats.finishWall);
          fm.position.set(BLDG.gx((x1 + x2) / 2), 0.02, BLDG.gz((z1 + z2) / 2));
          fm.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
          wallFinishGrp.add(fm);
        });

        // 3. Floor Waterproofing (wet zones) & Floor Tile Screed Deck
        const wetZones = [
          [X.G3 + 0.2, Z.GF + 0.1, X.G6 - 0.2, Z.GG - 0.1],
          [X.G2 + 0.2, Z.GL + 0.1, X.G6 - 0.2, Z.GM - 0.1],
          [15.85, Z.GF + 0.1, X.G15 - 0.3, Z.GG - 0.1],
          [15.85, Z.GL + 0.1, X.G15 - 0.3, Z.GM - 0.1]
        ];
        const waterproofDeck = new THREE.Group();
        wetZones.forEach(([wx1, wz1, wx2, wz2]) => {
          const wg = new THREE.BoxGeometry(wx2 - wx1, 0.04, wz2 - wz1);
          const wm = new THREE.Mesh(wg, mats.finishWater);
          wm.position.set(BLDG.gx((wx1 + wx2) / 2), def.y + 0.03, BLDG.gz((wz1 + wz2) / 2));
          waterproofDeck.add(wm);
        });
        floorFinishGrp.add(waterproofDeck);

        const tileDeck = new THREE.Group();
        const tileRects = isGF
          ? [[X.G1 + 0.25, Z.GA + 0.25, X.G7, Z.GR - 0.25], [X.G10, Z.GA + 0.25, X.G15 - 0.25, Z.GR - 0.25]]
          : [
              [X.G1 + 0.25, nFront + 0.25, X.G7, Z.GD - 0.15],
              [X.G10, nFront + 0.25, X.G15 - 0.25, Z.GD - 0.15],
              [X.G1 + 0.25, Z.GN + 0.15, X.G7, sFront - 0.25],
              [X.G10, Z.GN + 0.15, X.G15 - 0.25, sFront - 0.25],
              [X.G8 + 0.15, Z.GD + 0.15, X.G9 - 0.15, Z.GN - 0.15]
            ];
        tileRects.forEach(([tx1, tz1, tx2, tz2]) => {
          const tg = new THREE.BoxGeometry(tx2 - tx1, 0.035, tz2 - tz1);
          const tm = new THREE.Mesh(tg, mats.finishFloor);
          tm.position.set(BLDG.gx((tx1 + tx2) / 2), def.y + 0.025, BLDG.gz((tz1 + tz2) / 2));
          tileDeck.add(tm);
          const te = new THREE.LineSegments(new THREE.EdgesGeometry(tg), mats.finishEdge);
          te.position.copy(tm.position);
          tileDeck.add(te);
        });
        floorFinishGrp.add(tileDeck);

        // 4. MEP Fixtures & Service-Duct Main Electrical / Water Risers
        wetZones.forEach(([wx1, wz1, wx2, wz2]) => {
          const sg = new THREE.BoxGeometry(0.55, 0.48, 0.42);
          const sm = new THREE.Mesh(sg, mats.finishWall);
          sm.position.set(BLDG.gx(wx1 + 0.5), def.y + 0.26, BLDG.gz((wz1 + wz2) / 2));
          mepFixGrp.add(sm);
        });
        const elecRiserG = new THREE.BoxGeometry(0.28, clearH, 0.28);
        const elecRiser = new THREE.Mesh(elecRiserG, mats.finishMep);
        elecRiser.position.set(BLDG.gx(14.2), def.y + clearH / 2, BLDG.gz(9.3));
        mepFixGrp.add(elecRiser);

        const waterRiserG = new THREE.BoxGeometry(0.24, clearH, 0.24);
        const waterRiser = new THREE.Mesh(waterRiserG, mats.finishWater);
        waterRiser.position.set(BLDG.gx(6.8), def.y + clearH / 2, BLDG.gz(10.1));
        mepFixGrp.add(waterRiser);

        // Ghost outline for incomplete finishing
        tileRects.forEach(([tx1, tz1, tx2, tz2]) => {
          const gBox = new THREE.BoxGeometry(tx2 - tx1, 0.04, tz2 - tz1);
          const gLine = new THREE.LineSegments(new THREE.EdgesGeometry(gBox), mats.ghostEdge);
          gLine.position.set(BLDG.gx((tx1 + tx2) / 2), def.y + 0.03, BLDG.gz((tz1 + tz2) / 2));
          finishGhostGrp.add(gLine);
        });

        finishGrp.add(wallMepGrp, wallFinishGrp, floorFinishGrp, mepFixGrp);
        return { wallMepGrp, wallFinishGrp, floorFinishGrp, mepFixGrp, waterproofDeck, tileDeck, elecRiser, waterRiser };
      }

      // v4.1.0 - photoreal architectural materials. Procedural board-formed concrete bump/roughness (no image files needed).
      const ENT3D = { tex: null, envTex: null };
      function entConcreteTextures() {
        if (ENT3D.tex) return ENT3D.tex;
        const cv = document.createElement('canvas');
        cv.width = cv.height = 256;
        const cx = cv.getContext('2d');
        let seed = 20412;
        const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        cx.fillStyle = '#8c8c8c';
        cx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 5200; i++) {                       // fine aggregate speckle
          const v = 90 + Math.floor(rnd() * 110);
          cx.fillStyle = `rgba(${v},${v},${v},${0.18 + rnd() * 0.35})`;
          const s = 1 + rnd() * 2.4;
          cx.fillRect(rnd() * 256, rnd() * 256, s, s);
        }
        for (let i = 0; i < 46; i++) {                         // blow-holes / pits
          cx.fillStyle = 'rgba(40,40,40,0.55)';
          cx.beginPath(); cx.arc(rnd() * 256, rnd() * 256, 0.8 + rnd() * 1.8, 0, Math.PI * 2); cx.fill();
        }
        cx.strokeStyle = 'rgba(30,30,30,0.28)';                // formwork board joints
        for (let y = 0; y < 256; y += 64) { cx.beginPath(); cx.moveTo(0, y + 0.5); cx.lineTo(256, y + 0.5); cx.stroke(); }
        const mk = (rx, ry) => {
          const t = new THREE.CanvasTexture(cv);
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.repeat.set(rx, ry);
          t.anisotropy = 4;
          return t;
        };
        ENT3D.tex = { box: mk(3, 3), slab: mk(0.30, 0.30) };    // slab UVs are in metres (ExtrudeGeometry)
        return ENT3D.tex;
      }

      function createLevelMaterials(isDark) {
        const tx = entConcreteTextures();
        return {
          slab: new THREE.MeshStandardMaterial({ color: 0xb4b6b8, roughness: 0.90, metalness: 0.02, bumpMap: tx.slab, bumpScale: 1.2, envMapIntensity: 0.55 }),
          col:  new THREE.MeshStandardMaterial({ color: 0xa5a8ab, roughness: 0.84, metalness: 0.02, bumpMap: tx.box, bumpScale: 1.0, envMapIntensity: 0.55 }),
          wall: new THREE.MeshStandardMaterial({ color: 0xcfc9bc, roughness: 0.93, metalness: 0.0, bumpMap: tx.box, bumpScale: 0.6, envMapIntensity: 0.45 }),
          glass: new THREE.MeshPhysicalMaterial({
            color: 0x7fb4d6,
            roughness: 0.04,
            metalness: 0.15,
            clearcoat: 1,
            clearcoatRoughness: 0.04,
            reflectivity: 0.9,
            envMapIntensity: 1.6,
            transparent: true,
            opacity: 0.38,
            side: THREE.DoubleSide,
            depthWrite: false
          }),
          door: new THREE.MeshStandardMaterial({
            color: 0x3b2f27,
            roughness: 0.38,
            metalness: 0.55,
            transparent: true,
            opacity: 0.80
          }),
          edge: new THREE.LineBasicMaterial({
            color: 0x2b2f36,
            transparent: true,
            opacity: 0.22
          }),
          frameEdge: new THREE.LineBasicMaterial({
            color: 0x9fb4c4,
            transparent: true,
            opacity: 0.72
          }),
          ghostEdge: new THREE.LineBasicMaterial({
            color: 0xF5B041,
            transparent: true,
            opacity: 0.30
          }),
          steelEdge: new THREE.LineBasicMaterial({      // exposed reinforcement (rebar)
            color: 0xc8844e,
            transparent: true,
            opacity: 0.92
          }),
          finishWall: new THREE.MeshStandardMaterial({
            color: 0xFF8C00,
            emissive: 0xFF8C00,
            emissiveIntensity: 0.16,
            roughness: 0.6,
            metalness: 0.0,
            transparent: true,
            opacity: 0.50,
            depthWrite: false
          }),
          finishFloor: new THREE.MeshStandardMaterial({
            color: 0xF5B041,
            emissive: 0xF5B041,
            emissiveIntensity: 0.14,
            roughness: 0.5,
            metalness: 0.0,
            transparent: true,
            opacity: 0.46,
            depthWrite: false
          }),
          finishMep: new THREE.MeshStandardMaterial({
            color: 0xF5B041,
            emissive: 0xF5B041,
            emissiveIntensity: 0.30,
            roughness: 0.4,
            metalness: 0.3
          }),
          finishWater: new THREE.MeshStandardMaterial({
            color: 0xFF9F40,
            emissive: 0xFF8C00,
            emissiveIntensity: 0.18,
            roughness: 0.5,
            metalness: 0.0,
            transparent: true,
            opacity: 0.55,
            depthWrite: false
          }),
          finishEdge: new THREE.LineBasicMaterial({
            color: 0xFFB066,
            transparent: true,
            opacity: 0.55
          })
        };
      }

      // Column reinforcement cage: 4 corner bars + stirrups every 0.25 m (shared by every column)
      function createRebarCageGeometry(w, h, d) {
        const pts = [];
        const x = w / 2, z = d / 2;
        const corners = [[-x, -z], [x, -z], [x, z], [-x, z]];
        corners.forEach(([cx, cz]) => { pts.push(new THREE.Vector3(cx, 0, cz), new THREE.Vector3(cx, h, cz)); });
        for (let y = 0.1; y <= h; y += 0.25) {
          for (let i = 0; i < 4; i++) {
            const a = corners[i], b = corners[(i + 1) % 4];
            pts.push(new THREE.Vector3(a[0], y, a[1]), new THREE.Vector3(b[0], y, b[1]));
          }
        }
        return new THREE.BufferGeometry().setFromPoints(pts);
      }

      function buildBuildingModel(scene) {
        const { X, Z } = BLDG;
        const isDark = document.documentElement.classList.contains('dark');

        const buildingGroup = new THREE.Group();
        scene.add(buildingGroup);

        // Architectural slab holes (shared for F1..F8)
        const typicalSlabHoles = [
          [[X.G1, Z.GD], [X.G3, Z.GD], [X.G3, Z.GF], [X.G1, Z.GF]],
          [[X.G1, Z.GM], [X.G2, Z.GM], [X.G2, Z.GP], [X.G1, Z.GP]],
          [[8.45, 6.70], [10.05, 6.70], [10.05, 8.40], [8.45, 8.40]],
          [[8.45, 11.90], [10.05, 11.90], [10.05, 13.60], [8.45, 13.60]],
          [[5.90, 8.60], [10.05, 8.60], [10.05, 11.60], [5.90, 11.60]],
          [[12.65, 8.20], [15.75, 8.20], [15.75, 12.20], [12.65, 12.20]],
          [[X.G8, Z.GB], [X.G9, Z.GB], [X.G9, Z.GD], [X.G8, Z.GD]],
          [[X.G8, Z.GN], [X.G9, Z.GN], [X.G9, Z.GQ], [X.G8, Z.GQ]]
        ];

        const outerRect = [[0, 0], [BLDG.W, 0], [BLDG.W, BLDG.D], [0, BLDG.D]];
        const groundSlabHoles = [
          [[8.45, 6.70], [10.05, 6.70], [10.05, 8.40], [8.45, 8.40]],
          [[8.45, 11.90], [10.05, 11.90], [10.05, 13.60], [8.45, 13.60]],
          [[5.90, 8.60], [10.05, 8.60], [10.05, 11.60], [5.90, 11.60]],
          [[12.65, 8.20], [15.75, 8.20], [15.75, 12.20], [12.65, 12.20]]
        ];

        const roofOuterPoly = [
          [0.00, Z.GBP], [X.G8, Z.GBP], [X.G8, 0.00], [X.G9, 0.00], [X.G9, Z.GBP], [BLDG.W, Z.GBP],
          [BLDG.W, Z.GPP], [X.G9, Z.GPP], [X.G9, BLDG.D], [X.G8, BLDG.D], [X.G8, Z.GPP], [0.00, Z.GPP]
        ];

        const groundSlabGeom = createSlabGeometry(outerRect, groundSlabHoles, 0.20);
        const typicalSlabGeom = createSlabGeometry(outerRect, typicalSlabHoles, 0.20);
        const roofSlabGeom = createSlabGeometry(roofOuterPoly, [
          [[8.45, 6.70], [10.05, 6.70], [10.05, 8.40], [8.45, 8.40]],
          [[8.45, 11.90], [10.05, 11.90], [10.05, 13.60], [8.45, 13.60]],
          [[5.90, 8.60], [10.05, 8.60], [10.05, 11.60], [5.90, 11.60]],
          [[12.65, 8.20], [15.75, 8.20], [15.75, 12.20], [12.65, 12.20]]
        ], 0.20);

        // Level Definitions (10 Levels total: Ground + Typical x7 + Penthouse + Roof Top)
        // Each level 0..8 spans from def.y (floor datum) up to def.y + def.h - 0.20 (walls/cols),
        // with its overhead slab cast at def.y + def.h - 0.20 (Stage 1: Columns -> Walls -> Overhead Slab).
        const levelDefs = [
          { key: 'GROUND FLOOR', label: 'Ground Floor (11 Shops)', y: 0.00,  h: 4.00, type: 'ground' },
          { key: 'FLOOR 1',      label: 'Floor 1 (AR-04)',         y: 4.00,  h: 3.20, type: 'f13' },
          { key: 'FLOOR 2',      label: 'Floor 2 (AR-04)',         y: 7.20,  h: 3.20, type: 'f13' },
          { key: 'FLOOR 3',      label: 'Floor 3 (AR-04)',         y: 10.40, h: 3.20, type: 'f13' },
          { key: 'FLOOR 4',      label: 'Floor 4 (AR-05)',         y: 13.60, h: 3.20, type: 'f47' },
          { key: 'FLOOR 5',      label: 'Floor 5 (AR-05)',         y: 16.80, h: 3.20, type: 'f47' },
          { key: 'FLOOR 6',      label: 'Floor 6 (AR-05)',         y: 20.00, h: 3.20, type: 'f47' },
          { key: 'FLOOR 7',      label: 'Floor 7 (AR-05)',         y: 23.20, h: 3.20, type: 'f47' },
          { key: 'FLOOR 8',      label: 'Penthouse (AR-06)',       y: 26.40, h: 3.20, type: 'penthouse' },
          { key: 'ROOF TOP',     label: 'Roof Top & Bulkhead',     y: 29.60, h: 2.80, type: 'roof' }
        ];

        const records = [];

        levelDefs.forEach(def => {
          const mats = createLevelMaterials(isDark);
          const levelGrp = new THREE.Group();
          levelGrp.userData.levelKey = def.key;
          levelGrp.userData.label = def.label;

          const colGrp = new THREE.Group();
          const colScaleGrp = new THREE.Group();
          colScaleGrp.position.y = def.y;
          colGrp.add(colScaleGrp);

          const colSteelGrp = new THREE.Group();
          colSteelGrp.position.y = def.y;

          const colGhostGrp = new THREE.Group();

          const slabGrp = new THREE.Group();
          const slabSteelGrp = new THREE.Group();
          const slabGhostGrp = new THREE.Group();

          const wallGrp = new THREE.Group();
          const wallScaleGrp = new THREE.Group();
          wallScaleGrp.position.y = def.y;
          wallGrp.add(wallScaleGrp);

          const wallGhostGrp = new THREE.Group();
          wallGhostGrp.position.y = def.y;

          const openGrp = new THREE.Group();
          openGrp.position.y = def.y;
          const openGhostGrp = new THREE.Group();
          openGhostGrp.position.y = def.y;

          const stairGrp = new THREE.Group();
          const stairGhostGrp = new THREE.Group();

          const finishGrp = new THREE.Group();
          const finishGhostGrp = new THREE.Group();

          levelGrp.add(
            slabGrp, slabSteelGrp, slabGhostGrp,
            colGrp, colSteelGrp, colGhostGrp,
            wallGrp, wallGhostGrp,
            openGrp, openGhostGrp,
            stairGrp, stairGhostGrp,
            finishGrp, finishGhostGrp
          );

          // 1. Slabs (Permanent grade plinth under Ground Floor + Floor N's overhead slab at def.y + def.h - 0.20)
          if (def.type === 'ground') {
            const gradeMesh = new THREE.Mesh(groundSlabGeom, mats.slab);
            gradeMesh.position.y = -0.20;
            slabGrp.add(gradeMesh);
            const gradeEdge = new THREE.LineSegments(new THREE.EdgesGeometry(groundSlabGeom, 35), mats.edge);
            gradeEdge.position.y = -0.20;
            slabGrp.add(gradeEdge);
          }

          if (def.type === 'roof') {
            // Roof slab ghost/solid + Parapets + Stair/Lift Bulkheads
            const roofBaseEdge = new THREE.LineSegments(new THREE.EdgesGeometry(roofSlabGeom, 35), mats.ghostEdge);
            roofBaseEdge.position.y = def.y - 0.20;
            slabGhostGrp.add(roofBaseEdge);

            const pH = 1.10;
            const parapetSegs = [
              [X.G1, Z.GBP, X.G8, Z.GBP], [X.G8, Z.GBP, X.G8, Z.GA], [X.G8, Z.GA, X.G9, Z.GA], [X.G9, Z.GA, X.G9, Z.GBP],
              [X.G9, Z.GBP, X.G15, Z.GBP], [X.G15, Z.GBP, X.G15, Z.GPP], [X.G15, Z.GPP, X.G9, Z.GPP],
              [X.G9, Z.GPP, X.G9, Z.GR], [X.G9, Z.GR, X.G8, Z.GR], [X.G8, Z.GR, X.G8, Z.GPP],
              [X.G8, Z.GPP, X.G1, Z.GPP], [X.G1, Z.GPP, X.G1, Z.GBP]
            ];
            parapetSegs.forEach(([x1, z1, x2, z2]) => {
              buildWallAndOpenings(x1, z1, x2, z2, 0, pH, 0.20, [], mats, wallScaleGrp, wallGhostGrp, openGrp, openGhostGrp);
            });

            const bH = 2.60;
            const bulkheads = [
              { x1: X.G8, z1: Z.GA, x2: X.G9, z2: Z.GA, ops: [] },
              { x1: X.G8, z1: Z.GD, x2: X.G9, z2: Z.GD, ops: [{ code: 'D1', t: 0.5 }] },
              { x1: X.G8, z1: Z.GA, x2: X.G8, z2: Z.GD, ops: [] },
              { x1: X.G9, z1: Z.GA, x2: X.G9, z2: Z.GD, ops: [] },
              { x1: X.G8, z1: Z.GN, x2: X.G9, z2: Z.GN, ops: [{ code: 'D1', t: 0.5 }] },
              { x1: X.G8, z1: Z.GR, x2: X.G9, z2: Z.GR, ops: [] },
              { x1: X.G8, z1: Z.GN, x2: X.G8, z2: Z.GR, ops: [] },
              { x1: X.G9, z1: Z.GN, x2: X.G9, z2: Z.GR, ops: [] },
              { x1: 8.45, z1: 6.70, x2: X.G8, z2: 6.70, ops: [] },
              { x1: 8.45, z1: 13.60, x2: X.G8, z2: 13.60, ops: [] },
              { x1: 8.45, z1: 6.70, x2: 8.45, z2: 13.60, ops: [] },
              { x1: X.G8, z1: 6.70, x2: X.G8, z2: 13.60, ops: [{ code: 'D1', t: 0.5 }] }
            ];
            bulkheads.forEach(w => buildWallAndOpenings(w.x1, w.z1, w.x2, w.z2, 0, bH, 0.20, w.ops, mats, wallScaleGrp, wallGhostGrp, openGrp, openGhostGrp));

            [
              [X.G8 - 0.1, Z.GA - 0.1, X.G9 + 0.1, Z.GD + 0.1],
              [X.G8 - 0.1, Z.GN - 0.1, X.G9 + 0.1, Z.GR + 0.1],
              [8.35, 6.60, X.G8 + 0.1, 13.70]
            ].forEach(([rx1, rz1, rx2, rz2]) => {
              const capG = new THREE.BoxGeometry(rx2 - rx1, 0.18, rz2 - rz1);
              const capM = new THREE.Mesh(capG, mats.slab);
              capM.position.set(BLDG.gx((rx1 + rx2) / 2), def.y + bH + 0.09, BLDG.gz((rz1 + rz2) / 2));
              slabGrp.add(capM);
              const capEdgeGeom = new THREE.EdgesGeometry(capG);
              const capE = new THREE.LineSegments(capEdgeGeom, mats.edge);
              capE.position.copy(capM.position);
              slabGrp.add(capE);
              const capGhost = new THREE.LineSegments(capEdgeGeom, mats.ghostEdge);
              capGhost.position.copy(capM.position);
              slabGhostGrp.add(capGhost);
            });
          } else {
            // Overhead slab for Ground / Typical / Penthouse (cast at top of floor: def.y + def.h - 0.20)
            const topSlabY = def.y + def.h - 0.20;
            const sGeom = def.type === 'penthouse' ? roofSlabGeom : typicalSlabGeom;
            const slabMesh = new THREE.Mesh(sGeom, mats.slab);
            slabMesh.position.y = topSlabY;
            slabGrp.add(slabMesh);

            const slabEdgeGeom = new THREE.EdgesGeometry(sGeom, 35);
            const slabEdge = new THREE.LineSegments(slabEdgeGeom, mats.edge);
            slabEdge.position.y = topSlabY;
            slabGrp.add(slabEdge);

            const slabGhost = new THREE.LineSegments(slabEdgeGeom, mats.ghostEdge);
            slabGhost.position.y = topSlabY;
            slabGhostGrp.add(slabGhost);

            // Rebar mesh grid at topSlabY (shown when Steel Work Slab > 0 and Concrete Slab not yet cast)
            const rebarPts = [];
            const zMax = def.type === 'penthouse' ? Z.GPP : BLDG.D;
            const zMin = def.type === 'penthouse' ? Z.GBP : 0;
            for (let rx = 1.0; rx <= BLDG.W - 0.5; rx += 1.5) {
              rebarPts.push(new THREE.Vector3(BLDG.gx(rx), topSlabY + 0.08, BLDG.gz(zMin + 0.2)));
              rebarPts.push(new THREE.Vector3(BLDG.gx(rx), topSlabY + 0.08, BLDG.gz(zMax - 0.2)));
            }
            for (let rz = zMin + 1.0; rz <= zMax - 0.5; rz += 1.5) {
              rebarPts.push(new THREE.Vector3(BLDG.gx(0.2), topSlabY + 0.08, BLDG.gz(rz)));
              rebarPts.push(new THREE.Vector3(BLDG.gx(BLDG.W - 0.2), topSlabY + 0.08, BLDG.gz(rz)));
            }
            const rebarGeom = new THREE.BufferGeometry().setFromPoints(rebarPts);
            slabSteelGrp.add(new THREE.LineSegments(rebarGeom, mats.steelEdge));

            // Structural Columns (bottom-anchored at y=0 inside colScaleGrp at def.y so scale.y scales cleanly upward)
            const colH = def.h - 0.20;
            const colGeom = new THREE.BoxGeometry(0.32, colH, 0.42);
            colGeom.translate(0, colH / 2, 0);
            const colEdgeGeom = new THREE.EdgesGeometry(colGeom);

            const rebarColGeom = new THREE.BoxGeometry(0.20, colH, 0.28);
            rebarColGeom.translate(0, colH / 2, 0);
            const rebarColEdgeGeom = createRebarCageGeometry(0.24, colH, 0.34);

            getColumnList(def.type).forEach(([cx, cz]) => {
              const px = BLDG.gx(cx);
              const pz = BLDG.gz(cz);

              const cMesh = new THREE.Mesh(colGeom, mats.col);
              cMesh.position.set(px, 0, pz);
              colScaleGrp.add(cMesh);

              const cEdge = new THREE.LineSegments(colEdgeGeom, mats.edge);
              cEdge.position.set(px, 0, pz);
              colScaleGrp.add(cEdge);

              const cSteel = new THREE.LineSegments(rebarColEdgeGeom, mats.steelEdge);
              cSteel.position.set(px, 0, pz);
              colSteelGrp.add(cSteel);

              const cGhost = new THREE.LineSegments(colEdgeGeom, mats.ghostEdge);
              cGhost.position.set(px, def.y, pz);
              colGhostGrp.add(cGhost);
            });

            // Walls & Openings (bottom-anchored at y=0 inside wallScaleGrp at def.y)
            const wallH = def.h - 0.20;
            const wallDefs = def.type === 'ground' ? getGroundFloorWalls() : getTypicalFloorWalls(def.type);
            wallDefs.forEach(w => {
              buildWallAndOpenings(w.x1, w.z1, w.x2, w.z2, 0, wallH, w.t, w.ops, mats, wallScaleGrp, wallGhostGrp, openGrp, openGhostGrp);
            });

            if (def.type === 'penthouse') {
              const tLow = [
                [X.G1, Z.GA, X.G8, Z.GA], [X.G1, Z.GA, X.G1, Z.GBP],
                [X.G9, Z.GA, X.G15, Z.GA],
                [X.G1, Z.GR, X.G8, Z.GR], [X.G1, Z.GPP, X.G1, Z.GR],
                [X.G9, Z.GR, X.G15, Z.GR]
              ];
              tLow.forEach(([x1, z1, x2, z2]) => {
                buildWallAndOpenings(x1, z1, x2, z2, 0, 0.90, 0.18, [], mats, wallScaleGrp, wallGhostGrp, openGrp, openGhostGrp);
              });
              buildWallAndOpenings(X.G15, Z.GA, X.G15, Z.GBP, 0, 2.00, 0.20, [], mats, wallScaleGrp, wallGhostGrp, openGrp, openGhostGrp);
              buildWallAndOpenings(X.G15, Z.GPP, X.G15, Z.GR, 0, 2.00, 0.20, [], mats, wallScaleGrp, wallGhostGrp, openGrp, openGhostGrp);
            }

            addStairFlights(def.y, def.h, mats, stairGrp, stairGhostGrp);
          }

          // Stage 2 Architectural Finishing Layers
          const finishParts = buildFinishingLayers(def, mats, finishGrp, finishGhostGrp);

          // Tag all meshes inside this level group for O(1) raycast floor resolution
          levelGrp.traverse(obj => {
            if (obj.isMesh) obj.userData.levelKey = def.key;
          });

          // 3. 3D Floor Label Sprite + Leader Line
          const labelGrp = new THREE.Group();
          const labelCanvas = document.createElement('canvas');
          labelCanvas.width = 512;
          labelCanvas.height = 128;
          const labelTex = new THREE.CanvasTexture(labelCanvas);
          labelTex.minFilter = THREE.LinearFilter;
          labelTex.magFilter = THREE.LinearFilter;
          const labelMat = new THREE.SpriteMaterial({
            map: labelTex,
            transparent: true,
            depthTest: true
          });
          const labelSprite = new THREE.Sprite(labelMat);
          labelSprite.scale.set(7.6, 1.9, 1);
          const lblY = def.y + Math.min(def.h * 0.50, 1.85);
          const lblX = BLDG.gx(-4.5);
          const lblZ = BLDG.gz(BLDG.D);
          labelSprite.position.set(lblX, lblY, lblZ);
          labelSprite.userData.levelKey = def.key;
          labelGrp.add(labelSprite);

          const leaderGeom = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(BLDG.gx(0), def.y + 0.14, lblZ),
            new THREE.Vector3(BLDG.gx(-1.00), lblY, lblZ)
          ]);
          const leaderLine = new THREE.Line(leaderGeom, mats.edge);
          labelGrp.add(leaderLine);

          levelGrp.add(labelGrp);
          buildingGroup.add(levelGrp);

          records.push({
            index: records.length,
            key: def.key,
            label: def.label,
            shortTag: shortFloorLabel(def.key),
            y: def.y,
            h: def.h,
            group: levelGrp,
            colGrp,
            colScaleGrp,
            colSteelGrp,
            colGhostGrp,
            slabGrp,
            slabSteelGrp,
            slabGhostGrp,
            wallGrp,
            wallScaleGrp,
            wallGhostGrp,
            openGrp,
            openGhostGrp,
            stairGrp,
            stairGhostGrp,
            finishGrp,
            finishGhostGrp,
            finishParts,
            labelGrp,
            labelCanvas,
            labelTex,
            mats
          });
        });

        return { buildingGroup, records };
      }

      function drawFloorLabel(rec, pctText, isSelected, isDark) {
        const canvas = rec.labelCanvas;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        const r = 22;
        const pad = 6;
        const bw = w - pad * 2;
        const bh = h - pad * 2;

        ctx.beginPath();
        ctx.moveTo(pad + r, pad);
        ctx.lineTo(pad + bw - r, pad);
        ctx.quadraticCurveTo(pad + bw, pad, pad + bw, pad + r);
        ctx.lineTo(pad + bw, pad + bh - r);
        ctx.quadraticCurveTo(pad + bw, pad + bh, pad + bw - r, pad + bh);
        ctx.lineTo(pad + r, pad + bh);
        ctx.quadraticCurveTo(pad, pad + bh, pad, pad + bh - r);
        ctx.lineTo(pad, pad + r);
        ctx.quadraticCurveTo(pad, pad, pad + r, pad);
        ctx.closePath();

        if (isSelected) {
          ctx.fillStyle = isDark ? 'rgba(8, 51, 82, 0.94)' : 'rgba(224, 242, 254, 0.96)';
          ctx.fill();
          ctx.lineWidth = 5;
          ctx.strokeStyle = isDark ? '#22d3ee' : '#0284c7';
          ctx.stroke();
        } else {
          ctx.fillStyle = isDark ? 'rgba(11, 20, 38, 0.88)' : 'rgba(255, 255, 255, 0.92)';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.42)' : 'rgba(51, 65, 85, 0.30)';
          ctx.stroke();
        }

        const shortCode = rec.key === 'ROOF TOP' ? 'RF' : (rec.key === 'GROUND FLOOR' ? 'GF' : rec.shortTag);
        ctx.fillStyle = isSelected ? (isDark ? '#22d3ee' : '#0284c7') : (isDark ? '#1e3a5f' : '#e2e8f0');
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(18, 22, 86, 84, 14) : ctx.rect(18, 22, 86, 84);
        ctx.fill();

        ctx.fillStyle = isSelected ? (isDark ? '#041221' : '#ffffff') : (isDark ? '#e2e8f0' : '#0f172a');
        ctx.font = '700 36px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(shortCode, 61, 65);

        const mainName = rec.key === 'GROUND FLOOR'
          ? 'Ground Floor'
          : (isPenthouse(rec.key) ? 'Penthouse (F8)' : (rec.key === 'ROOF TOP' ? 'Roof Top' : rec.key.replace('FLOOR ', 'Floor ')));
        ctx.textAlign = 'left';
        ctx.fillStyle = isDark ? '#f1f5f9' : '#0f172a';
        ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(mainName, 122, 48);

        ctx.fillStyle = isSelected ? (isDark ? '#67e8f9' : '#0369a1') : (isDark ? '#94a3b8' : '#475569');
        ctx.font = '600 24px "JetBrains Mono", monospace';
        const subText = pctText ? `EL +${rec.y.toFixed(1)}m · ${pctText}` : `EL +${rec.y.toFixed(1)}m`;
        ctx.fillText(subText, 122, 88);

        rec.labelTex.needsUpdate = true;
      }

      function setMatProps(mat, props) {
        if (!mat) return;
        if (props.color !== undefined) mat.color.setHex(props.color);
        if (props.emissive !== undefined && mat.emissive) mat.emissive.setHex(props.emissive);
        if (props.emissiveIntensity !== undefined && 'emissiveIntensity' in mat) mat.emissiveIntensity = props.emissiveIntensity;
        let dirty = false;
        if (props.transparent !== undefined && mat.transparent !== props.transparent) {
          mat.transparent = props.transparent;
          dirty = true;
        }
        if (props.depthWrite !== undefined && mat.depthWrite !== props.depthWrite) {
          mat.depthWrite = props.depthWrite;
          dirty = true;
        }
        if (props.opacity !== undefined) mat.opacity = props.opacity;
        if (dirty) mat.needsUpdate = true;
      }

      const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      function requestThreeRender(dampingMs) {
        const t = state.three;
        if (!t.renderer || !t.scene || !t.camera) return;
        if (dampingMs) {
          t.dampingUntil = Math.max(t.dampingUntil || 0, performance.now() + dampingMs);
        }
        if (t.renderScheduled) return;
        t.renderScheduled = true;
        requestAnimationFrame((now) => {
          t.renderScheduled = false;
          if (!t.renderer || !t.scene || !t.camera) return;

          const dt = t.lastFrameTs ? Math.min(0.05, (now - t.lastFrameTs) / 1000) : 0.016;
          t.lastFrameTs = now;

          let animatingExplode = false;
          const diff = t.explodeTarget - t.explodeCurrent;
          if (Math.abs(diff) > 0.002) {
            const prevExplode = t.explodeCurrent;
            const alpha = 1 - Math.exp(-11 * dt);
            t.explodeCurrent += diff * alpha;
            if (Math.abs(t.explodeTarget - t.explodeCurrent) <= 0.002) {
              t.explodeCurrent = t.explodeTarget;
            } else {
              animatingExplode = true;
            }
            const deltaY = 4.5 * (t.explodeCurrent - prevExplode);
            (t.levelRecords || []).forEach(rec => {
              rec.group.position.y = rec.index * t.explodeCurrent;
            });
            if (t.controls) {
              t.controls.target.y += deltaY;
              t.camera.position.y += deltaY;
            }
          } else if (t.explodeCurrent !== t.explodeTarget) {
            const prevExplode = t.explodeCurrent;
            t.explodeCurrent = t.explodeTarget;
            const deltaY = 4.5 * (t.explodeCurrent - prevExplode);
            (t.levelRecords || []).forEach(rec => {
              rec.group.position.y = rec.index * t.explodeCurrent;
            });
            if (t.controls) {
              t.controls.target.y += deltaY;
              t.camera.position.y += deltaY;
            }
          }

          const scanAnimating = t.scanPlane && t.viewMode === 'hologram' && !t.isSoftwareGl && !prefersReducedMotion;
          if (scanAnimating) {
            const maxH = 32.4 + 9 * t.explodeCurrent;
            t.scanPhase = (t.scanPhase + dt * 5.2) % maxH;
            t.scanPlane.position.y = t.scanPhase;
          } else if (t.scanPlane && t.viewMode === 'hologram') {
            const activeRec = (t.levelRecords || []).find(r => r.key === (t.selectedLevelKey || state.selectedFloorKey));
            t.scanPlane.position.y = activeRec ? activeRec.y + activeRec.index * t.explodeCurrent + 0.5 : 16;
          }

          if (t.controls) t.controls.update();
          t.renderer.render(t.scene, t.camera);

          const orbitAnimating = t.autoRotate && !t.isSoftwareGl && !prefersReducedMotion;
          if (animatingExplode || orbitAnimating || scanAnimating || (t.controls && t.controls.enableDamping && now < t.dampingUntil)) {
            requestThreeRender(0);
          } else {
            t.lastFrameTs = 0;
          }
        });
      }

      function applyThreeVisualState() {
        if (state.three.bim) { window.BIM3D.apply(); return; }
        const t = state.three;
        if (!t.levelRecords || !t.levelRecords.length) return;
        const isDark = document.documentElement.classList.contains('dark');
        const activeKey = t.selectedLevelKey || state.selectedFloorKey;
        const floorMap = new Map(getFloorSummaries().map(f => [f.key, f]));
        const mode = t.viewMode || 'progress';
        const isProgressMode = mode === 'progress';

        const neonMode = mode === 'hologram' || mode === 'blueprint';
        if (t.lightRefs) {
          if (mode === 'hologram') {
            t.lightRefs.hemi.intensity = 0.65;
            t.lightRefs.key.intensity = 0.45;
            t.lightRefs.key.color.setHex(0xbfefff);
            t.lightRefs.fill.color.setHex(0x00d2ff);
            t.lightRefs.fill.intensity = 0.95;
          } else if (mode === 'blueprint') {
            t.lightRefs.hemi.intensity = 0.80;
            t.lightRefs.key.intensity = 0.55;
            t.lightRefs.key.color.setHex(0xdff6ff);
            t.lightRefs.fill.color.setHex(0x7fe9ff);
            t.lightRefs.fill.intensity = 0.50;
          } else {
            // golden-hour sun + cool sky fill (photoreal modes)
            t.lightRefs.hemi.intensity = 0.42;
            t.lightRefs.key.intensity = 2.1;
            t.lightRefs.key.color.setHex(0xffc98a);
            t.lightRefs.fill.color.setHex(0x8fb4ff);
            t.lightRefs.fill.intensity = 0.38;
          }
          // soft shadows only in the photoreal modes (and never on software GL)
          t.lightRefs.key.castShadow = !neonMode && !t.isSoftwareGl;
        }
        if (t.renderer) {
          // ACES filmic for photoreal; flat tone mapping keeps the neon modes saturated (glow is confined to Hologram / Blueprint)
          const wantTone = neonMode ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
          if (t.renderer.toneMapping !== wantTone) t.renderer.toneMapping = wantTone;
          t.renderer.toneMappingExposure = neonMode ? 1 : 1.05;
        }
        if (t.scene) {
          const wantEnv = neonMode ? null : (t.envTex || null);
          if (t.scene.environment !== wantEnv) t.scene.environment = wantEnv;
        }
        if (t.terrain) {
          t.terrain.material.color.setHex(neonMode ? 0x3a4a55 : 0xd8d4cc);
          t.terrain.material.opacity = neonMode ? 0.55 : 1;
        }

        if (t.scanPlane) {
          t.scanPlane.visible = mode === 'hologram';
        }

        t.levelRecords.forEach(rec => {
          const isSelected = rec.key === activeKey;
          const isolateHide = t.isolate && !isSelected;
          const prog = isProgressMode ? getFloorComponentProgress(rec.key) : {
            colSteel: { ratio: 1, pct: 100 },
            colConcrete: { ratio: 1, pct: 100 },
            blockWork: { ratio: 1, pct: 100 },
            slabSteel: { ratio: 1, pct: 100 },
            slabConcrete: { ratio: 1, pct: 100, isDone: true },
            isSlabCast: true,
            wallMepRatio: 1,
            wallFinishRatio: 1,
            floorFinishRatio: 1,
            mepFixRatio: 1,
            waterproofRatio: 1,
            floorTileRatio: 1,
            mainElecRatio: 1,
            mainWaterRatio: 1
          };

          const colRatio = prog.colConcrete.ratio;
          const colSteelRatio = prog.colSteel.ratio;
          const wallRatio = prog.blockWork.ratio;
          const slabSteelRatio = prog.slabSteel.ratio;
          const isSlabCast = prog.isSlabCast;

          rec.colGrp.visible = t.layers.columns && !isolateHide && colRatio > 0.01;
          rec.colScaleGrp.scale.y = Math.max(0.01, colRatio);
          rec.colSteelGrp.visible = t.layers.columns && !isolateHide && isProgressMode && colSteelRatio > colRatio + 0.01;
          rec.colSteelGrp.scale.y = Math.max(0.01, colSteelRatio);
          rec.colGhostGrp.visible = t.layers.columns && (isolateHide || (isProgressMode && colRatio < 0.99));

          rec.wallGrp.visible = t.layers.walls && !isolateHide && wallRatio > 0.01;
          rec.wallScaleGrp.scale.y = Math.max(0.01, wallRatio);
          rec.wallGhostGrp.visible = t.layers.walls && (isolateHide || (isProgressMode && wallRatio < 0.99));

          rec.openGrp.visible = t.layers.openings && !isolateHide && wallRatio >= 0.90;
          rec.openGhostGrp.visible = t.layers.openings && (isolateHide || (isProgressMode && wallRatio < 0.90));

          rec.slabGrp.visible = t.layers.slabs && !isolateHide && (rec.key === 'GROUND FLOOR' ? (!isProgressMode || isSlabCast || colRatio > 0 || wallRatio > 0) : isSlabCast);
          if (rec.key === 'GROUND FLOOR' && isProgressMode && !isSlabCast) {
            if (rec.slabGrp.children[2]) rec.slabGrp.children[2].visible = false;
            if (rec.slabGrp.children[3]) rec.slabGrp.children[3].visible = false;
          } else if (rec.key === 'GROUND FLOOR') {
            if (rec.slabGrp.children[2]) rec.slabGrp.children[2].visible = true;
            if (rec.slabGrp.children[3]) rec.slabGrp.children[3].visible = true;
          }
          rec.slabSteelGrp.visible = t.layers.slabs && !isolateHide && isProgressMode && !isSlabCast && slabSteelRatio > 0.01;
          rec.slabGhostGrp.visible = t.layers.slabs && (isolateHide || (isProgressMode && !isSlabCast));

          rec.stairGrp.visible = t.layers.slabs && !isolateHide && (colRatio >= 0.85 || isSlabCast);
          rec.stairGhostGrp.visible = t.layers.slabs && (isolateHide || (isProgressMode && colRatio < 0.85 && !isSlabCast));

          const fp = rec.finishParts;
          const hasAnyFinish = isProgressMode
            ? (prog.wallMepRatio > 0.01 || prog.wallFinishRatio > 0.01 || prog.floorFinishRatio > 0.01 || prog.mepFixRatio > 0.01)
            : (mode === 'complete');
          rec.finishGrp.visible = t.layers.finishing && !isolateHide && hasAnyFinish;
          if (fp) {
            fp.wallMepGrp.visible = prog.wallMepRatio > 0.01;
            fp.wallFinishGrp.visible = prog.wallFinishRatio > 0.01;
            fp.wallFinishGrp.scale.y = Math.max(0.05, prog.wallFinishRatio);
            fp.floorFinishGrp.visible = prog.floorFinishRatio > 0.01;
            if (fp.waterproofDeck) fp.waterproofDeck.visible = (prog.waterproofRatio || prog.floorFinishRatio) > 0.01;
            if (fp.tileDeck) fp.tileDeck.visible = (prog.floorTileRatio || 0) > 0.01;
            fp.mepFixGrp.visible = prog.mepFixRatio > 0.01;
            if (fp.elecRiser) fp.elecRiser.visible = (prog.mainElecRatio || 0) > 0.01;
            if (fp.waterRiser) fp.waterRiser.visible = (prog.mainWaterRatio || 0) > 0.01;
          }
          rec.finishGhostGrp.visible = t.layers.finishing && !isolateHide && isProgressMode && isSlabCast && prog.floorFinishRatio < 0.99;

          if (rec.labelGrp) {
            rec.labelGrp.visible = t.layers.labels && !isolateHide;
          }

          const { mats } = rec;
          if (isolateHide) {
            setMatProps(mats.ghostEdge, { color: isDark ? 0x334155 : 0x94a3b8, opacity: 0.10 });
          } else if (mode === 'blueprint') {
            setMatProps(mats.slab, {
              color: isSelected ? 0x00b8e6 : (isDark ? 0x0c4a6e : 0x00d2ff),
              emissive: isSelected ? 0x00d2ff : 0x0369a1,
              emissiveIntensity: isSelected ? 0.38 : 0.10,
              transparent: true,
              opacity: isSelected ? 0.42 : 0.20,
              depthWrite: false
            });
            setMatProps(mats.col, {
              color: isSelected ? 0x00d2ff : (isDark ? 0x00d2ff : 0x0284c7),
              emissive: isSelected ? 0x00b8e6 : 0x000000,
              emissiveIntensity: isSelected ? 0.30 : 0,
              transparent: true,
              opacity: isSelected ? 0.56 : 0.34,
              depthWrite: false
            });
            setMatProps(mats.wall, {
              color: isSelected ? 0x0284c7 : (isDark ? 0x0f172a : 0xe0f2fe),
              emissive: isSelected ? 0x00b8e6 : 0x000000,
              emissiveIntensity: isSelected ? 0.25 : 0,
              transparent: true,
              opacity: isSelected ? 0.26 : 0.14,
              depthWrite: false
            });
            setMatProps(mats.edge, {
              color: isSelected ? 0x7fe9ff : (isDark ? 0x00d2ff : 0x0284c7),
              opacity: isSelected ? 0.98 : 0.72
            });
            setMatProps(mats.ghostEdge, { color: isDark ? 0x00d2ff : 0x0284c7, opacity: 0.32 });
            setMatProps(mats.glass, { color: 0x00d2ff, opacity: 0.18 });
            setMatProps(mats.door, { opacity: 0.28 });
          } else if (mode === 'hologram') {
            setMatProps(mats.slab, {
              color: isSelected ? 0xFF8C00 : 0x0ea5e9,
              emissive: isSelected ? 0xFF8C00 : 0x00b8e6,
              emissiveIntensity: isSelected ? 0.72 : 0.38,
              transparent: true,
              opacity: isSelected ? 0.52 : 0.30,
              depthWrite: false
            });
            setMatProps(mats.col, {
              color: isSelected ? 0xF5B041 : 0x00d2ff,
              emissive: isSelected ? 0xFF8C00 : 0x0284c7,
              emissiveIntensity: isSelected ? 0.75 : 0.45,
              transparent: true,
              opacity: isSelected ? 0.65 : 0.42,
              depthWrite: false
            });
            setMatProps(mats.wall, {
              color: isSelected ? 0xF5B041 : 0x0284c7,
              emissive: isSelected ? 0xFF8C00 : 0x00b8e6,
              emissiveIntensity: isSelected ? 0.48 : 0.26,
              transparent: true,
              opacity: isSelected ? 0.34 : 0.20,
              depthWrite: false
            });
            setMatProps(mats.edge, {
              color: isSelected ? 0xFFD580 : 0x7fe9ff,
              opacity: isSelected ? 0.98 : 0.78
            });
            setMatProps(mats.ghostEdge, { color: 0x00d2ff, opacity: 0.36 });
            setMatProps(mats.glass, { color: 0x7fe9ff, opacity: 0.26 });
            setMatProps(mats.door, { opacity: 0.36 });
          } else {
            // 'complete' and 'progress' (Live Progress): photoreal concrete + tinted glass.
            // Active floor gets a subtle orange rim (#FF8C00); finishing layers are translucent orange/gold (see createLevelMaterials).
            const orange = isSelected ? 0.20 : 0;
            setMatProps(mats.slab, { color: 0xb4b6b8, emissive: 0xFF8C00, emissiveIntensity: orange, transparent: false, opacity: 1, depthWrite: true });
            setMatProps(mats.col,  { color: 0xa5a8ab, emissive: 0xFF8C00, emissiveIntensity: orange, transparent: false, opacity: 1, depthWrite: true });
            setMatProps(mats.wall, { color: 0xcfc9bc, emissive: 0xFF8C00, emissiveIntensity: orange * 0.8, transparent: false, opacity: 1, depthWrite: true });
            setMatProps(mats.edge, { color: isSelected ? 0xFF8C00 : 0x2b2f36, opacity: isSelected ? 0.70 : 0.20 });
            setMatProps(mats.ghostEdge, { color: 0xF5B041, opacity: 0.32 });
            setMatProps(mats.steelEdge, { color: 0xc8844e, opacity: 0.92 });
            setMatProps(mats.glass, { color: 0x7fb4d6, opacity: isSelected ? 0.46 : 0.38 });
            setMatProps(mats.door, { opacity: 0.80 });
          }

          const neon = mode === 'hologram' || mode === 'blueprint';
          [mats.edge, mats.ghostEdge].forEach(lm => {
            const want = neon ? THREE.AdditiveBlending : THREE.NormalBlending;
            if (lm.blending !== want) { lm.blending = want; lm.needsUpdate = true; }
          });

          const flInfo = floorMap.get(rec.key);
          const pctText = flInfo ? `${flInfo.combinedPct}%` : (rec.key === 'ROOF TOP' ? (isSlabCast ? 'Cast' : 'Ghost') : '');
          drawFloorLabel(rec, pctText, isSelected, isDark);
        });

        // Update UI button states
        document.querySelectorAll('[data-view-mode]').forEach(btn => {
          btn.classList.toggle('active', btn.getAttribute('data-view-mode') === mode);
        });
        document.querySelectorAll('[data-cam-preset]').forEach(btn => {
          btn.classList.toggle('active', btn.getAttribute('data-cam-preset') === (t.cameraPreset || 'iso'));
        });
        const orbitBtn = document.getElementById('vp-orbit-btn');
        if (orbitBtn) orbitBtn.classList.toggle('active', Boolean(t.autoRotate));
        const isolateBtn = document.getElementById('vp-isolate-btn');
        if (isolateBtn) isolateBtn.classList.toggle('active', t.isolate);
        const roofBtn = document.getElementById('vp-roof-btn');
        if (roofBtn) roofBtn.classList.toggle('active', activeKey === 'ROOF TOP');
        document.querySelectorAll('[data-layer]').forEach(btn => {
          const layer = btn.getAttribute('data-layer');
          btn.classList.toggle('active', Boolean(t.layers && t.layers[layer]));
        });

        if (t.gridHelper) {
          t.gridHelper.visible = mode === 'blueprint';
          t.gridHelper.material.opacity = mode === 'blueprint' ? 0.55 : 0.30;
        }

        const legendEl = document.getElementById('viewport-legend-badge');
        if (legendEl) {
          if (mode === 'blueprint') {
            legendEl.innerHTML = `
              <span class="vp-leg-item"><span class="vp-leg-swatch" style="background:#00D2FF;"></span>Blueprint Grid</span>
              <span class="vp-leg-item"><span class="vp-leg-swatch" style="background:#7fe9ff;"></span>Active Level</span>
            `;
          } else if (mode === 'hologram') {
            legendEl.innerHTML = `
              <span class="vp-leg-item"><span class="vp-leg-swatch" style="background:#00D2FF;"></span>Holo Shell</span>
              <span class="vp-leg-item"><span class="vp-leg-swatch" style="background:#FF8C00;"></span>Focus Floor</span>
            `;
          } else if (mode === 'complete') {
            legendEl.innerHTML = `
              <span class="vp-leg-item"><span class="vp-leg-swatch" style="background:#b4b6b8;"></span>Complete 3D</span>
              <span class="vp-leg-item"><span class="vp-leg-swatch" style="background:#FF8C00;"></span>Selected Floor</span>
            `;
          } else {
            legendEl.innerHTML = `
              <span class="vp-leg-item"><span class="vp-leg-swatch" style="background:#00D2FF;"></span>Live</span>
              <span class="vp-leg-item"><span class="vp-leg-swatch" style="background:#b4b6b8;"></span>Civil Built</span>
              <span class="vp-leg-item"><span class="vp-leg-swatch" style="background:#FF8C00;"></span>Finishing</span>
              <span class="vp-leg-item"><span class="vp-leg-swatch" style="border:1px dashed #C8844E;background:transparent;"></span>Rebar / Ghost</span>
            `;
          }
        }

        requestThreeRender();
      }

      function setCameraPreset(preset) {
        const t = state.three;
        t.cameraPreset = preset || 'iso';
        t.userMovedCamera = false;
        if (!t.camera || !t.controls) return;
        const spread = t.explodeCurrent || 0;
        const midY = 15.8 + 4.5 * spread;
        const aspect = Math.max(0.55, t.camera.aspect || 1.45);
        const narrowScale = aspect < 1.25 ? Math.min(1.85, 1.25 / aspect) : 1;

        if (preset === 'front') {
          t.controls.target.set(-1.0, midY, 0);
          t.camera.position.set(-1.0, 16.8 + 4.5 * spread, (72 + spread * 4.4) * narrowScale);
        } else if (preset === 'top') {
          t.controls.target.set(-1.0, midY, 0);
          t.camera.position.set(-1.0 - 0.30, (86 + spread * 6.5) * narrowScale, 0);
        } else {
          t.controls.target.set(-1.5, midY, 0);
          const ox = (49.5 + spread * 3.4) * narrowScale;
          const oy = (18.2 + spread * 2.1) * narrowScale;
          const oz = (52 + spread * 3.4) * narrowScale;
          t.camera.position.set(-1.5 + ox, midY + oy, oz);
        }
        t.controls.update();
        document.querySelectorAll('[data-cam-preset]').forEach(btn => {
          btn.classList.toggle('active', btn.getAttribute('data-cam-preset') === t.cameraPreset);
        });
        requestThreeRender(350);
      }

      function resetThreeCamera() {
        const t = state.three;
        t.viewMode = 'progress';
        t.isolate = false;
        t.autoRotate = true;
        if (t.controls) {
          t.controls.autoRotate = true;
        }
        t.layers = {
          columns: true,
          slabs: true,
          walls: true,
          openings: true,
          finishing: true,
          labels: true
        };

        const summaries = getFloorSummaries();
        const defaultFloor = summaries.some(f => f.key === 'FLOOR 1')
          ? 'FLOOR 1'
          : (summaries.length ? summaries[0].key : 'FLOOR 1');
        state.selectedFloorKey = defaultFloor;
        t.selectedLevelKey = defaultFloor;

        t.explodeTarget = 0;
        t.explodeCurrent = 0;
        (t.levelRecords || []).forEach(rec => {
          rec.group.position.y = 0;
        });
        const explodeSliderEl = document.getElementById('vp-explode-slider');
        const explodeValEl = document.getElementById('vp-explode-value');
        if (explodeSliderEl) explodeSliderEl.value = '0';
        if (explodeValEl) explodeValEl.textContent = '+0.0m / flr';

        setCameraPreset('iso');
        renderAll();
      }

      function initThreeViewport() {
        const container = document.getElementById('three-container');
        const canvas = document.getElementById('three-canvas');
        if (!window.THREE || !container || !canvas) return;
        // v4.5.2 ApexGrid: the Command Center viewport engine (js/bim3d.js) replaces the old scene.
        // It keeps this file's state.three contract, so every existing control keeps working.
        if (window.BIM3D && typeof window.BIM3D.init === 'function') {
          state.three.bim = true;
          if (window.BIM3D.init({ state, getFloorSummaries, getFloorComponentProgress, renderAll, requestRender: requestThreeRender, setCameraPreset, showToast })) return;
          state.three.bim = false;
        }

        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
        let isSoftwareGl = false;
        try {
          const gl = renderer.getContext();
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          if (dbg) {
            const renName = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '';
            isSoftwareGl = /SwiftShader|llvmpipe|Software Rasterizer/i.test(renName);
          }
        } catch (_e) {}

        renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
        // v4.1.0 photoreal pipeline: soft shadows + ACES filmic tone mapping (neon modes switch tone mapping off, see applyThreeVisualState)
        renderer.shadowMap.enabled = !isSoftwareGl;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        if ('outputColorSpace' in renderer) {
          renderer.outputColorSpace = THREE.SRGBColorSpace;
        } else {
          renderer.outputEncoding = THREE.sRGBEncoding;
        }

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(38, 1, 0.2, 420);
        camera.position.set(48, 34, 52);

        // Golden-hour lighting: low warm sun (soft PCF shadows) + cool sky hemisphere + cool fill
        const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x3a2f24, 0.42);
        scene.add(hemi);

        const keyLight = new THREE.DirectionalLight(0xffc98a, 2.1);
        keyLight.position.set(46, 30, 44);
        keyLight.target.position.set(0, 10, 0);
        scene.add(keyLight.target);
        keyLight.castShadow = !isSoftwareGl;
        keyLight.shadow.mapSize.set(2048, 2048);
        keyLight.shadow.camera.left = -46;
        keyLight.shadow.camera.right = 46;
        keyLight.shadow.camera.top = 46;
        keyLight.shadow.camera.bottom = -46;
        keyLight.shadow.camera.near = 10;
        keyLight.shadow.camera.far = 200;
        keyLight.shadow.bias = -0.0004;
        keyLight.shadow.normalBias = 0.04;
        keyLight.shadow.radius = 3;
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0x8fb4ff, 0.38);
        fillLight.position.set(-28, 22, -24);
        scene.add(fillLight);

        // Sky/sun environment for reflections on glass and concrete (procedural, no image files)
        let envTex = null;
        try {
          const ec = document.createElement('canvas');
          ec.width = 512; ec.height = 256;
          const eg = ec.getContext('2d');
          const sky = eg.createLinearGradient(0, 0, 0, 256);
          sky.addColorStop(0, '#27456e'); sky.addColorStop(0.40, '#d79a68'); sky.addColorStop(0.49, '#ffd7a0');
          sky.addColorStop(0.51, '#3a3026'); sky.addColorStop(1, '#14110d');
          eg.fillStyle = sky; eg.fillRect(0, 0, 512, 256);
          const sunG = eg.createRadialGradient(384, 112, 2, 384, 112, 70);
          sunG.addColorStop(0, 'rgba(255,244,214,1)'); sunG.addColorStop(1, 'rgba(255,200,120,0)');
          eg.fillStyle = sunG; eg.fillRect(0, 0, 512, 256);
          const eTex = new THREE.CanvasTexture(ec);
          eTex.mapping = THREE.EquirectangularReflectionMapping;
          if ('colorSpace' in eTex && THREE.SRGBColorSpace) eTex.colorSpace = THREE.SRGBColorSpace; else if (THREE.sRGBEncoding) eTex.encoding = THREE.sRGBEncoding;
          if (THREE.PMREMGenerator) {
            const pm = new THREE.PMREMGenerator(renderer);
            envTex = pm.fromEquirectangular(eTex).texture;
            eTex.dispose(); pm.dispose();
          }
        } catch (_e) { envTex = null; }
        if (envTex) scene.environment = envTex;

        // Ground datum grid: now shown in Blueprint mode only (the aerial terrain replaces it elsewhere)
        const gridHelper = new THREE.GridHelper(34, 34, 0x00d2ff, 0x1e3a5f);
        gridHelper.position.y = -0.02;
        gridHelper.material.opacity = 0.30;
        gridHelper.material.transparent = true;
        gridHelper.visible = false;
        scene.add(gridHelper);

        // Plot 412 aerial terrain. Orientation follows the site map: Front (red arrow, inner road) = +Z, Back (green, warehouse) = -Z,
        // Left (yellow, roundabout side) = +X, Right (white) = -X. Image "up" (north) = +X, image "right" (east) = +Z.
        const PLOT = { w: 170, markerU: 0.613, markerVTop: 0.626, aspect: 1024 / 854, bx: 0, bz: 0 };
        PLOT.h = PLOT.w / PLOT.aspect;
        let terrain = null;
        try {
          const vc = document.createElement('canvas');            // radial black-edge vignette centred on the building, as an alpha map
          vc.width = 512; vc.height = Math.round(512 / PLOT.aspect);
          const vg = vc.getContext('2d');
          vg.fillStyle = '#000'; vg.fillRect(0, 0, vc.width, vc.height);
          const vx = PLOT.markerU * vc.width, vy = PLOT.markerVTop * vc.height, vr = 0.30 * vc.width;
          const rad = vg.createRadialGradient(vx, vy, vr * 0.30, vx, vy, vr);
          rad.addColorStop(0, '#fff'); rad.addColorStop(0.55, '#9a9a9a'); rad.addColorStop(1, '#000');
          vg.fillStyle = rad; vg.fillRect(0, 0, vc.width, vc.height);
          const alphaTex = new THREE.CanvasTexture(vc);
          const loader = new THREE.TextureLoader();
          const aerial = loader.load('assets/plot-412-aerial.png', () => requestThreeRender());
          if ('colorSpace' in aerial && THREE.SRGBColorSpace) aerial.colorSpace = THREE.SRGBColorSpace; else if (THREE.sRGBEncoding) aerial.encoding = THREE.sRGBEncoding;
          aerial.anisotropy = 8;
          const tGeom = new THREE.PlaneGeometry(PLOT.w, PLOT.h);
          tGeom.rotateX(-Math.PI / 2);   // u -> +X, v -> -Z
          tGeom.rotateY(-Math.PI / 2);   // u -> +Z (east/front), v -> +X (north/left)
          terrain = new THREE.Mesh(tGeom, new THREE.MeshStandardMaterial({
            map: aerial, alphaMap: alphaTex, transparent: true, color: 0xd8d4cc, roughness: 1, metalness: 0, depthWrite: false, envMapIntensity: 0.25
          }));
          // put the building marker of the photo under the building footprint
          terrain.position.set(PLOT.bx + (0.5 - (1 - PLOT.markerVTop)) * PLOT.h, -0.45, PLOT.bz - (PLOT.markerU - 0.5) * PLOT.w);
          terrain.receiveShadow = true;
          terrain.renderOrder = -1;
          scene.add(terrain);
        } catch (_e) { terrain = null; }

        const { buildingGroup, records } = buildBuildingModel(scene);

        // Photoreal shadows: solid structure casts and receives; glass, finishing overlays and labels do not cast
        buildingGroup.traverse(o => {
          if (!o.isMesh || !o.material) return;
          o.receiveShadow = true;
          const m = o.material;
          o.castShadow = Boolean(m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.transparent);
        });

        // Hologram horizontal scan plane
        const scanPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(25, 25),
          new THREE.MeshBasicMaterial({
            color: 0x22d3ee,
            transparent: true,
            opacity: 0.18,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        scanPlane.rotation.x = -Math.PI / 2;
        scanPlane.position.y = 14.0;
        scanPlane.visible = false;
        buildingGroup.add(scanPlane);

        let controls = null;
        if (THREE.OrbitControls) {
          controls = new THREE.OrbitControls(camera, canvas);
          controls.enableRotate = true;
          controls.enableZoom = true;
          controls.enablePan = true;
          controls.screenSpacePanning = true;
          controls.enableDamping = !isSoftwareGl;
          controls.dampingFactor = 0.08;
          controls.autoRotate = Boolean(state.three.autoRotate);
          controls.autoRotateSpeed = 0.65;
          controls.minDistance = 12;
          controls.maxDistance = 240;
          controls.maxPolarAngle = Math.PI * 0.495;
          controls.target.set(-1.5, 15.8, 0);
          controls.update();
          controls.addEventListener('start', () => {
            state.three.userMovedCamera = true;
          });
          controls.addEventListener('change', () => requestThreeRender(isSoftwareGl ? 0 : 350));
        }

        const raycaster = new THREE.Raycaster();
        let downPos = null;

        canvas.addEventListener('pointerdown', (e) => {
          downPos = { x: e.clientX, y: e.clientY };
        });

        canvas.addEventListener('pointerup', (e) => {
          if (!downPos) return;
          const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
          downPos = null;
          if (dist > 5) return; // Ignore orbit/pan drag gestures

          const rect = canvas.getBoundingClientRect();
          const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
          raycaster.setFromCamera(ndc, camera);
          const hits = raycaster.intersectObjects(buildingGroup.children, true).filter(h => {
            let cur = h.object;
            while (cur) {
              if (!cur.visible) return false;
              cur = cur.parent;
            }
            return (h.object.isMesh || h.object.isSprite) && h.object.userData.levelKey;
          });
          if (hits.length) {
            const hitKey = hits[0].object.userData.levelKey;
            state.three.selectedLevelKey = hitKey;
            if (hitKey !== 'ROOF TOP') {
              state.selectedFloorKey = hitKey;
            }
            renderAll();
          }
        });

        canvas.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
        });
        canvas.addEventListener('webglcontextrestored', () => {
          requestThreeRender();
        });

        state.three = {
          ...state.three,
          renderer,
          scene,
          camera,
          controls,
          gridHelper,
          buildingGroup,
          scanPlane,
          lightRefs: { hemi, key: keyLight, fill: fillLight },
          terrain,
          envTex,
          levelRecords: records,
          raycaster,
          isSoftwareGl,
          selectedLevelKey: state.selectedFloorKey
        };

        resizeThreeViewport();
        updateThreeTheme();
        applyThreeVisualState();
        window.addEventListener('resize', resizeThreeViewport);
        if (typeof ResizeObserver !== 'undefined') {
          if (state.three._resizeObserver) {
            try { state.three._resizeObserver.disconnect(); } catch (_e) {}
          }
          const ro = new ResizeObserver(() => resizeThreeViewport());
          ro.observe(container);
          state.three._resizeObserver = ro;
        }
      }

      function resizeThreeViewport() {
        if (state.three.bim) { window.BIM3D.resize(); return; }
        const container = document.getElementById('three-container');
        const { renderer, camera } = state.three;
        if (!container || !renderer || !camera) return;
        const w = Math.max(1, container.clientWidth || 560);
        const h = Math.max(1, container.clientHeight || 435);
        const canvas = renderer.domElement;
        if (canvas && canvas.width === w && canvas.height === h && Math.abs((camera.aspect || 0) - (w / h)) < 0.0001) {
          return;
        }
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        if (!state.three.userMovedCamera) {
          setCameraPreset(state.three.cameraPreset || 'iso');
          return;
        }
        requestThreeRender();
      }

      function updateThreeTheme() {
        if (state.three.bim) { window.BIM3D.updateTheme(); return; }
        const { gridHelper } = state.three;
        if (!gridHelper) return;
        const isDark = document.documentElement.classList.contains('dark');
        gridHelper.material.opacity = isDark ? 0.30 : 0.20;
        applyThreeVisualState();
      }

      // =========================================================================
      // 6. CHART.JS RENDERERS (DONUTS WITH CENTER TOTAL, HIGHLIGHTED BAR, RADAR)
      // =========================================================================
      function getThemeColors() {
        const cs = getComputedStyle(document.documentElement);
        return {
          cyan: cs.getPropertyValue('--accent-cyan').trim(),
          blue: cs.getPropertyValue('--accent-blue').trim(),
          teal: cs.getPropertyValue('--accent-teal').trim(),
          primary: cs.getPropertyValue('--accent-primary').trim(),
          empty: cs.getPropertyValue('--chart-empty').trim(),
          grid: cs.getPropertyValue('--chart-grid').trim(),
          tick: cs.getPropertyValue('--chart-tick').trim(),
          mutedBar: cs.getPropertyValue('--bar-muted').trim(),
          text: cs.getPropertyValue('--text-primary').trim()
        };
      }

      function buildOrUpdateDonut(chartKey, canvasId, pct, activeColor, colors) {
        const ctx = document.getElementById(canvasId);
        if (!ctx || !window.Chart) return;
        const clamped = Math.max(0, Math.min(100, pct));
        const dataset = [clamped, Math.max(0, 100 - clamped)];

        if (state.charts[chartKey]) {
          const ch = state.charts[chartKey];
          ch.data.datasets[0].data = dataset;
          ch.data.datasets[0].backgroundColor = [activeColor, colors.empty];
          ch.update();
          return;
        }

        state.charts[chartKey] = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: ['Completed', 'Remaining'],
            datasets: [{
              data: dataset,
              backgroundColor: [activeColor, colors.empty],
              borderWidth: 0,
              borderRadius: clamped > 0 && clamped < 100 ? 6 : 0
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '76%',
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: (c) => ` ${c.label}: ${c.raw}%`
                }
              }
            }
          }
        });
      }

      function renderRightCharts() {
        const aggs = getAggregates();
        const colors = getThemeColors();

        // Overall Donut
        document.getElementById('overall-pct-text').textContent = `${aggs.overallPct}%`;
        buildOrUpdateDonut('overallDonut', 'chart-overall-donut', aggs.overallPct, colors.cyan, colors);

        const pd = state.data.projectDetails || {};
        document.getElementById('overall-plot-label').textContent = pd.plotNo ? `Plot ${String(pd.plotNo).replace(/^plot\s*/i, '')}` : '';
        document.getElementById('overall-stats-lines').innerHTML = `
          <div class="stat-line">
            <span style="color:var(--text-muted);">Stage 1 Avg</span>
            <span class="mono" style="font-weight:700;color:var(--accent-blue);">${aggs.s1Avg}%</span>
          </div>
          <div class="stat-line">
            <span style="color:var(--text-muted);">Stage 2 Avg</span>
            <span class="mono" style="font-weight:700;color:var(--accent-teal);">${aggs.s2Avg}%</span>
          </div>
          <div class="stat-line">
            <span style="color:var(--text-muted);">Floors Tracked</span>
            <span class="mono" style="font-weight:700;">${aggs.floors.length}</span>
          </div>
        `;

        // Stage 1 & Stage 2 Donuts
        document.getElementById('stage1-pct-text').textContent = `${aggs.s1Avg}%`;
        document.getElementById('stage1-count-text').textContent = `${aggs.s1Completed} / ${aggs.s1Total} tasks`;
        buildOrUpdateDonut('stage1Donut', 'chart-stage1-donut', aggs.s1Avg, colors.blue, colors);

        document.getElementById('stage2-pct-text').textContent = `${aggs.s2Avg}%`;
        document.getElementById('stage2-count-text').textContent = `${aggs.s2Completed} / ${aggs.s2Total} tasks`;
        buildOrUpdateDonut('stage2Donut', 'chart-stage2-donut', aggs.s2Avg, colors.teal, colors);

        // Floor-wise Bar Chart (highlighting selected floor)
        const labels = aggs.floors.map(f => f.shortLabel);
        const values = aggs.floors.map(f => f.combinedPct);
        const bgColors = aggs.floors.map(f => f.key === state.selectedFloorKey ? colors.cyan : colors.mutedBar);
        const borderColors = aggs.floors.map(f => f.key === state.selectedFloorKey ? colors.primary : 'transparent');

        const activeFloor = aggs.floors.find(f => f.key === state.selectedFloorKey) || aggs.floors[0];
        document.getElementById('bar-selected-label').textContent = activeFloor ? activeFloor.title : 'No floor data';
        document.getElementById('bar-selected-pct').textContent = activeFloor ? `${activeFloor.combinedPct}%` : '—';

        const barCtx = document.getElementById('chart-floor-bars');
        if (barCtx && window.Chart) {
          if (state.charts.floorBars) {
            const ch = state.charts.floorBars;
            ch.data.labels = labels;
            ch.data.datasets[0].data = values;
            ch.data.datasets[0].backgroundColor = bgColors;
            ch.data.datasets[0].borderColor = borderColors;
            ch.options.scales.x.ticks.color = colors.tick;
            ch.options.scales.y.ticks.color = colors.tick;
            ch.options.scales.y.grid.color = colors.grid;
            ch.update();
          } else {
            state.charts.floorBars = new Chart(barCtx, {
              type: 'bar',
              data: {
                labels,
                datasets: [{
                  label: 'Overall %',
                  data: values,
                  backgroundColor: bgColors,
                  borderColor: borderColors,
                  borderWidth: 1.5,
                  borderRadius: 6,
                  borderSkipped: false
                }]
              },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                onClick: (_evt, els) => {
                  if (els && els.length) {
                    const idx = els[0].index;
                    const target = getFloorSummaries()[idx];
                    if (target) {
                      state.selectedFloorKey = target.key;
                      state.three.selectedLevelKey = target.key;
                      renderAll();
                    }
                  }
                },
                plugins: {
                  legend: { display: false },
                  tooltip: {
                    callbacks: {
                      title: (items) => {
                        const f = getFloorSummaries()[items[0].dataIndex];
                        return f ? f.title : items[0].label;
                      },
                      label: (c) => {
                        const f = getFloorSummaries()[c.dataIndex];
                        return f ? ` Overall: ${f.combinedPct}% (S1: ${f.s1Pct}% · S2: ${f.s2Pct}%)` : `${c.raw}%`;
                      }
                    }
                  }
                },
                scales: {
                  x: {
                    grid: { display: false },
                    ticks: { color: colors.tick, font: { family: 'JetBrains Mono', size: 10 } }
                  },
                  y: {
                    min: 0,
                    max: 100,
                    grid: { color: colors.grid },
                    ticks: {
                      color: colors.tick,
                      stepSize: 25,
                      callback: (v) => `${v}%`,
                      font: { family: 'JetBrains Mono', size: 10 }
                    }
                  }
                }
              }
            });
          }
        }

        // Dashboard Panel 9: Stage 2 Finishing Radar Chart
        renderRadarChart('dashboardRadar', 'chart-dashboard-radar', true);
      }

      function renderRadarChart(chartKey, canvasId, compactLabels) {
        const s2Floors = state.data.stage2Floors || [];
        const ctx = document.getElementById(canvasId);
        if (!ctx || !window.Chart) return;

        const taskNames = s2Floors.length ? s2Floors[0].tasks.map(t => t.work) : STAGE_2_TASKS;
        const shortNames = taskNames.map(n =>
          n.replace('Bathroom & Kitchen ', 'Bath/Kit ')
           .replace('Bathroom ', 'Bath ')
           .replace('Connection', 'Conn.')
           .replace('Electrical', 'Elec.')
           .replace('Electric ', 'Elec. ')
           .replace('Waterproofing', 'W-Proof')
           .replace('Aluminium', 'Alum.')
           .replace('Gypsum Board', 'Gypsum')
        );
        const avgs = taskNames.map(name => {
          if (!s2Floors.length) return 0;
          const vals = s2Floors.map(f => {
            const found = f.tasks.find(t => t.work === name);
            return found ? found.progress : 0;
          });
          return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
        });

        if (chartKey === 'dashboardRadar') {
          const overallAvg = avgs.length ? Math.round(avgs.reduce((a, b) => a + b, 0) / avgs.length) : 0;
          const avgEl = document.getElementById('dashboard-radar-avg');
          if (avgEl) avgEl.textContent = `${overallAvg}% Avg`;
        }

        const colors = getThemeColors();
        if (state.charts[chartKey]) {
          const ch = state.charts[chartKey];
          ch.data.labels = shortNames;
          ch.data.datasets[0].data = avgs;
          ch.data.datasets[0].borderColor = colors.cyan;
          ch.data.datasets[0].pointBackgroundColor = colors.cyan;
          ch.options.scales.r.grid.color = colors.grid;
          ch.options.scales.r.angleLines.color = colors.grid;
          ch.options.scales.r.pointLabels.color = colors.tick;
          ch.options.scales.r.ticks.color = colors.tick;
          ch.update();
          return;
        }

        state.charts[chartKey] = new Chart(ctx, {
          type: 'radar',
          data: {
            labels: shortNames,
            datasets: [{
              label: 'Building Average %',
              data: avgs,
              borderColor: colors.cyan,
              backgroundColor: 'rgba(34, 211, 238, 0.16)',
              borderWidth: 2,
              pointBackgroundColor: colors.cyan,
              pointRadius: compactLabels ? 2.5 : 3
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              r: {
                min: 0,
                max: 100,
                ticks: { stepSize: 25, backdropColor: 'transparent', color: colors.tick, font: { size: compactLabels ? 8 : 10 } },
                grid: { color: colors.grid },
                angleLines: { color: colors.grid },
                pointLabels: { color: colors.tick, font: { size: compactLabels ? 8.5 : 10 } }
              }
            }
          }
        });
      }

      function renderStage2Radar() {
        renderRadarChart('stage2Radar', 'chart-stage2-radar', false);
      }

      // =========================================================================
      // 7. VIEW RENDERERS (DASHBOARD, FLOORS, STAGES, TIMELINE, DATA SHEET)
      // =========================================================================
      function renderLeftPanel() {
        const aggs = getAggregates();
        const sched = getScheduleAnalysis();
        const pd = state.data.projectDetails || {};

        // Left Panel 1: Project Health Hero Summary
        document.getElementById('hero-overall-pct').textContent = `${aggs.overallPct}%`;
        const heroBadge = document.getElementById('hero-schedule-badge');
        heroBadge.textContent = sched.statusLabel;
        heroBadge.style.color = sched.statusClass === 'status-text-behind' ? '#FF3B30' : (sched.statusClass === 'status-text-warn' ? '#fbbf24' : '#22d3ee');
        document.getElementById('hero-s1-pct').textContent = `${aggs.s1Avg}%`;
        document.getElementById('hero-s1-bar').style.width = `${aggs.s1Avg}%`;
        document.getElementById('hero-s1-tasks').textContent = `${aggs.s1Completed} / ${aggs.s1Total} tasks`;
        document.getElementById('hero-s2-pct').textContent = `${aggs.s2Avg}%`;
        document.getElementById('hero-s2-bar').style.width = `${aggs.s2Avg}%`;
        document.getElementById('hero-s2-tasks').textContent = `${aggs.s2Completed} / ${aggs.s2Total} tasks`;
        document.getElementById('hero-plot-meta').textContent = pd.plotNo ? `Plot ${String(pd.plotNo).replace(/^plot\s*/i, '')}` : (pd.location || 'Excel Linked');
        document.getElementById('hero-levels-meta').textContent = `${aggs.floors.length + 1} Levels`;

        // Left Panel 2: Floor Matrix
        const floors = aggs.floors;
        document.getElementById('floor-count-label').textContent = String(floors.length);
        const container = document.getElementById('left-floor-cards');

        if (!floors.length) {
          container.innerHTML = '<div class="empty-state" style="padding:12px;">No floors in file</div>';
        } else {
          container.innerHTML = floors.map(f => {
            const active = f.key === state.selectedFloorKey ? 'selected' : '';
            return `
              <button type="button" class="floor-mini-card ${active}" data-floor-key="${escapeHtml(f.key)}">
                <div class="floor-mini-top">
                  <span class="floor-badge mono">${escapeHtml(f.shortLabel)}</span>
                  <span class="floor-mini-name">${escapeHtml(f.shortLabel === 'GF' ? 'Ground Floor' : (isPenthouse(f.key) ? 'Penthouse (F8)' : f.key.replace('FLOOR ', 'Floor ')))}</span>
                  <span class="floor-mini-pct mono">${f.combinedPct}%</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${f.combinedPct}%;"></div>
                </div>
                <div class="floor-mini-sub mono">S1 ${f.s1Pct}% · S2 ${f.s2Pct}%</div>
              </button>
            `;
          }).join('');

          container.querySelectorAll('[data-floor-key]').forEach(btn => {
            btn.addEventListener('click', () => {
              const fk = btn.getAttribute('data-floor-key');
              state.selectedFloorKey = fk;
              state.three.selectedLevelKey = fk;
              renderAll();
            });
          });
        }

        // Left Panel 3: Timeline Card
        document.getElementById('tl-start').textContent = sched.startStr;
        document.getElementById('tl-end').textContent = sched.endStr;
        document.getElementById('tl-days-left').textContent = sched.daysLeft;
        const stEl = document.getElementById('tl-schedule-status');
        stEl.textContent = sched.statusLabel;
        stEl.className = `tl-status-text ${sched.statusClass}`;
        document.getElementById('tl-schedule-detail').textContent = sched.detailLabel;
      }

      function renderCenterBottomPanels() {
        // Panel 5: Selected Floor Work Breakdown (strictly from Stage 1 & Stage 2 Excel rows)
        const floors = getFloorSummaries();
        const active = floors.find(f => f.key === state.selectedFloorKey) || floors[0];
        const titleEl = document.getElementById('center-floor-tasks-title');
        const pctEl = document.getElementById('center-floor-tasks-pct');
        const bodyEl = document.getElementById('center-floor-tasks-body');

        if (!active) {
          titleEl.textContent = 'Selected Floor Breakdown';
          pctEl.textContent = '—';
          bodyEl.innerHTML = '<div class="empty-state" style="padding:12px;">No floor work items in loaded Excel.</div>';
        } else {
          titleEl.textContent = `${active.shortLabel} · Stage 1 & 2 Breakdown`;
          pctEl.textContent = `${active.combinedPct}%`;
          const s1Tasks = active.s1Tasks || [];
          const s2Done = (active.s2Tasks || []).filter(t => t.progress >= 100).length;
          const s2Prog = (active.s2Tasks || []).filter(t => t.progress > 0 && t.progress < 100).length;
          const s2Total = (active.s2Tasks || []).length;
          bodyEl.innerHTML = `
            <div class="mini-task-grid">
              ${s1Tasks.map(t => `
                <div class="mini-task-item">
                  <div class="mini-task-top">
                    <span class="mini-task-name">${escapeHtml(t.work)}</span>
                    <span class="mono" style="font-weight:700;color:var(--accent-cyan);">${t.progress}%</span>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${t.progress}%;"></div></div>
                </div>
              `).join('')}
              <div class="mini-task-item">
                <div class="mini-task-top">
                  <span class="mini-task-name">Stage 2 Finishing (${s2Done}/${s2Total} done${s2Prog ? `, ${s2Prog} active` : ''})</span>
                  <span class="mono" style="font-weight:700;color:var(--accent-teal);">${active.s2Pct}%</span>
                </div>
                <div class="progress-track"><div class="progress-fill" style="width:${active.s2Pct}%;background:linear-gradient(90deg,var(--accent-teal),var(--accent-cyan));"></div></div>
              </div>
            </div>
          `;
        }
        if (window.MuscatERP) window.MuscatERP.renderDashboardSliders();

        // Panel 6: Engineer Visits & Material List Snapshot (strictly from Excel)
        const visits = state.data.engineerVisits || [];
        const mats = state.data.materials || [];
        const ms = state.data.milestones || [];
        const latestVisit = visits.length ? visits[visits.length - 1] : null;
        const matReq = mats.filter(m => String(m.status || '').toLowerCase().includes('req') || Number(m.balance || 0) > 0).length;
        const msDone = ms.filter(m => Number(m.progress || 0) >= 100).length;

        document.getElementById('center-site-log-count').textContent = `${visits.length} Visit${visits.length === 1 ? '' : 's'} · ${mats.length} Material${mats.length === 1 ? '' : 's'}`;
        document.getElementById('center-site-log-body').innerHTML = `
          <div class="site-kv-list">
            <div class="site-kv-row">
              <span style="color:var(--text-muted);">Latest Inspection</span>
              <span class="mono" style="font-weight:600;">${latestVisit ? `${escapeHtml(latestVisit.visitDate)} · ${escapeHtml(latestVisit.floorArea)}` : 'None logged'}</span>
            </div>
            <div class="site-kv-row">
              <span style="color:var(--text-muted);">Work &amp; Result</span>
              <span class="${latestVisit ? formatStatusClass(latestVisit.result) : ''}">${latestVisit ? `${escapeHtml(latestVisit.workInspected)} (${escapeHtml(latestVisit.result)})` : '—'}</span>
            </div>
            <div class="site-kv-row">
              <span style="color:var(--text-muted);">Materials Tracked</span>
              <span class="mono" style="font-weight:600;">${mats.length} rows · ${matReq} pending balance</span>
            </div>
            <div class="site-kv-row">
              <span style="color:var(--text-muted);">Milestones Done</span>
              <span class="mono" style="font-weight:600;color:var(--accent-cyan);">${msDone} / ${ms.length} completed</span>
            </div>
          </div>
        `;
      }

      function renderViewportHeader() {
        const pd = state.data.projectDetails || {};
        const projectTitleEl = document.getElementById('project-title');
        if (projectTitleEl) projectTitleEl.textContent = 'ApexGrid'; // B 4.8.0: the header shows the product name only (the project name is in Project Details)

        const headingEl = document.getElementById('viewport-floor-heading');
        const metaEl = document.getElementById('viewport-floor-meta');
        const sourceEl = document.getElementById('viewport-source-meta');
        const badgeEl = document.getElementById('viewport-dims-badge');
        const activeKeyForBadge = state.three.selectedLevelKey === 'ROOF TOP' ? 'ROOF TOP' : state.selectedFloorKey;
        const compProg = getFloorComponentProgress(activeKeyForBadge);

        if (state.three.selectedLevelKey === 'ROOF TOP') {
          if (headingEl) headingEl.textContent = 'ROOF TOP — Slab, Parapet & Bulkhead';
          if (metaEl) {
            metaEl.innerHTML = `
              <span>Elevation <strong class="mono">+29.60m to +32.40m</strong></span>
              <span aria-hidden="true">·</span>
              <span>Status: <strong class="mono">${compProg.isSlabCast ? 'Cast' : 'Ghost (Pending F8 Slab)'}</strong></span>
            `;
          }
        } else {
          const floors = getFloorSummaries();
          const active = floors.find(f => f.key === state.selectedFloorKey) || floors[0];
          if (active) {
            const lvl = (state.three.levelRecords || []).find(r => r.key === active.key);
            const titleSuffix = isPenthouse(active.key) ? ' (Penthouse AR-06)' : '';
            if (headingEl) headingEl.textContent = `${active.title}${titleSuffix}`;
            if (metaEl) {
              metaEl.innerHTML = `
                <span>Overall <strong class="mono">${active.combinedPct}%</strong></span>
                <span aria-hidden="true">·</span>
                <span>Stage 1 Civil <strong class="mono">${active.s1Pct}%</strong></span>
                <span aria-hidden="true">·</span>
                <span>Stage 2 Finishing <strong class="mono">${active.s2Pct}%</strong></span>
                ${lvl ? `<span aria-hidden="true">·</span><span class="mono">EL +${lvl.y.toFixed(2)}m</span>` : ''}
              `;
            }
          } else {
            if (headingEl) headingEl.textContent = '3D Building Viewport';
            if (metaEl) metaEl.textContent = 'No floor records loaded';
          }
        }
        if (badgeEl) {
          const slabTag = compProg.isSlabCast ? 'Cast (100%)' : (compProg.slabSteel.pct > 0 ? `Rebar ${compProg.slabSteel.pct}% / Slab ${compProg.slabConcrete.pct}%` : `Uncast (${compProg.slabConcrete.pct}%)`);
          badgeEl.textContent = `Cols ${compProg.colConcrete.pct}% · Walls ${compProg.blockWork.pct}% · Slab ${slabTag} · Finish ${compProg.s2Overall}%`;
        }
        if (sourceEl) sourceEl.textContent = state.data.sourceLabel || '';
      }

      function renderFloorsTab() {
        const floors = getFloorSummaries();
        const selector = document.getElementById('floors-tab-selector');
        selector.innerHTML = floors.map(f => `
          <button type="button" class="seg-btn ${f.key === state.selectedFloorKey ? 'active' : ''}" data-floor-sel="${escapeHtml(f.key)}">
            ${escapeHtml(f.title)}
          </button>
        `).join('');

        selector.querySelectorAll('[data-floor-sel]').forEach(b => {
          b.addEventListener('click', () => {
            const fk = b.getAttribute('data-floor-sel');
            state.selectedFloorKey = fk;
            state.three.selectedLevelKey = fk;
            renderAll();
          });
        });

        const active = floors.find(f => f.key === state.selectedFloorKey) || floors[0];
        if (!active) {
          document.getElementById('floors-summary-panel').innerHTML = '<div class="empty-state">No floor data present in loaded file.</div>';
          document.getElementById('floors-stage1-panel').innerHTML = '';
          document.getElementById('floors-stage2-panel').innerHTML = '';
          document.getElementById('floors-flats-panel').innerHTML = '';
          return;
        }

        document.getElementById('floors-summary-panel').innerHTML = `
          <h2 class="card-heading">${escapeHtml(active.title)}</h2>
          <p class="card-sub">Combined floor metrics from Excel</p>
          <div class="kv-grid" style="grid-template-columns:1fr;">
            <div class="kv-item">
              <div class="kv-k">Combined Floor Progress</div>
              <div class="kv-v mono" style="font-size:1.35rem;color:var(--accent-cyan);">${active.combinedPct}%</div>
            </div>
            <div class="kv-item">
              <div class="kv-k">Stage 1 — Civil Work</div>
              <div class="kv-v mono">${active.s1Pct}%</div>
            </div>
            <div class="kv-item">
              <div class="kv-k">Stage 2 — Finishing</div>
              <div class="kv-v mono">${active.s2Pct}%</div>
            </div>
          </div>
        `;

        document.getElementById('floors-stage1-panel').innerHTML = `
          <h3 class="card-heading">Stage 1 — Civil Work (${active.s1Pct}%)</h3>
          <div class="task-list">
            ${active.s1Tasks.length ? active.s1Tasks.map(t => `
              <div class="task-row">
                <div>
                  <div class="task-row-title">${escapeHtml(t.work)}</div>
                  <div class="task-row-meta ${formatStatusClass(t.status)}">${escapeHtml(t.status)}</div>
                </div>
                <div class="mono" style="font-weight:700;align-self:center;">${t.progress}%</div>
              </div>
            `).join('') : '<div class="empty-state">No Stage 1 tasks for this floor.</div>'}
          </div>
        `;

        document.getElementById('floors-stage2-panel').innerHTML = `
          <h3 class="card-heading">Stage 2 — Finishing (${active.s2Pct}%)</h3>
          <div class="task-list">
            ${active.s2Tasks.length ? active.s2Tasks.map(t => `
              <div class="task-row">
                <div>
                  <div class="task-row-title">${escapeHtml(t.work)}</div>
                  <div class="task-row-meta ${formatStatusClass(t.status)}">${escapeHtml(t.status)}</div>
                </div>
                <div class="mono" style="font-weight:700;align-self:center;">${t.progress}%</div>
              </div>
            `).join('') : '<div class="empty-state">No Stage 2 tasks for this floor.</div>'}
          </div>
        `;
        if (window.MuscatERP) window.MuscatERP.renderFloorsTabSliders();

        // Flats for this floor from Stage 2 Flat Report + Flat Tracker
        const floorMatch = active.key.match(/FLOOR\s*(\d+)/);
        const flatFloorName = floorMatch ? `Floor ${floorMatch[1]}` : active.key;
        const flatRows = (state.data.flatReport || []).filter(r => r.floor.toUpperCase() === flatFloorName.toUpperCase());
        const trackerRows = (state.data.flatTracker || []).filter(r => r.floor.toUpperCase() === flatFloorName.toUpperCase());

        if (!flatRows.length && !trackerRows.length) {
          document.getElementById('floors-flats-panel').innerHTML = `
            <h3 class="card-heading">Unit-level Tracker (${escapeHtml(active.title)})</h3>
            <div class="empty-state">No individual unit/flat rows present in the Flat Tracker or Flat Report sheets for ${escapeHtml(active.title)}.</div>
          `;
        } else {
          const flatList = flatRows.length ? flatRows : Array.from(new Set(trackerRows.map(r => r.flat))).map(fl => ({ flat: fl, overall: 0 }));
          document.getElementById('floors-flats-panel').innerHTML = `
            <h3 class="card-heading">Unit-level Stage 2 Flat Report (${escapeHtml(flatFloorName)})</h3>
            <p class="card-sub">Values directly from Flat Tracker / Stage 2 Flat Report sheets</p>
            <div class="kv-grid">
              ${flatList.map(fl => `
                <div class="kv-item">
                  <div class="kv-k">${escapeHtml(fl.flat)}</div>
                  <div class="kv-v mono">${fl.overall}%</div>
                </div>
              `).join('')}
            </div>
            ${trackerRows.length ? `
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Flat</th><th>Work</th><th>Status</th><th class="num">Progress</th><th>Team</th><th>Start Date</th><th>Finish Date</th><th>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${trackerRows.map(r => `
                      <tr>
                        <td>${escapeHtml(r.flat)}</td>
                        <td>${escapeHtml(r.work)}</td>
                        <td class="${formatStatusClass(r.status)}">${escapeHtml(r.status)}</td>
                        <td class="num">${r.progress}%</td>
                        <td>${escapeHtml(r.team)}</td>
                        <td class="mono">${escapeHtml(r.startDate || '—')}</td>
                        <td class="mono">${escapeHtml(r.finishDate || '—')}</td>
                        <td>${escapeHtml(r.remarks || '—')}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : ''}
          `;
        }
      }

      function renderStagesTab() {
        const aggs = getAggregates();
        document.getElementById('stages-s1-avg').textContent = `${aggs.s1Avg}%`;
        document.getElementById('stages-s2-avg').textContent = `${aggs.s2Avg}%`;

        const s1Floors = state.data.stage1Floors || [];
        const s1Names = s1Floors.length ? s1Floors[0].tasks.map(t => t.work) : STAGE_1_TASKS;
        document.getElementById('stages-s1-list').innerHTML = s1Names.map(name => {
          const vals = s1Floors.map(f => {
            const found = f.tasks.find(t => t.work === name);
            return found ? found.progress : 0;
          });
          const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
          const doneFloors = vals.filter(v => v >= 100).length;
          return `
            <div class="task-row" style="display:block;">
              <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">
                <span class="task-row-title">${escapeHtml(name)}</span>
                <span class="mono" style="font-weight:700;font-size:0.84rem;">${avg}%</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${avg}%;"></div>
              </div>
              <div class="task-row-meta mono">${doneFloors} / ${s1Floors.length} floors completed</div>
            </div>
          `;
        }).join('');

        const s2Floors = state.data.stage2Floors || [];
        const s2Names = s2Floors.length ? s2Floors[0].tasks.map(t => t.work) : STAGE_2_TASKS;
        document.getElementById('stages-s2-list').innerHTML = s2Names.map(name => {
          const vals = s2Floors.map(f => {
            const found = f.tasks.find(t => t.work === name);
            return found ? found.progress : 0;
          });
          const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
          const doneFloors = vals.filter(v => v >= 100).length;
          return `
            <div class="task-row" style="display:block;">
              <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">
                <span class="task-row-title">${escapeHtml(name)}</span>
                <span class="mono" style="font-weight:700;font-size:0.84rem;">${avg}%</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${avg}%;"></div>
              </div>
              <div class="task-row-meta mono">${doneFloors} / ${s2Floors.length} floors completed</div>
            </div>
          `;
        }).join('');

        renderStage2Radar();
      }

      function renderTimelineTab() {
        const pd = state.data.projectDetails || {};
        const entries = [
          ['Project Name', pd.projectName],
          ['Plot No.', pd.plotNo],
          ['Location', pd.location],
          ['Owner / Client', pd.ownerClient],
          ['Site Manager', pd.siteManager],
          ['Consultant / Site Engineer', pd.consultant],
          ['Project Start Date', pd.projectStartDate],
          ['Target Completion', pd.targetCompletion],
          ['Days Elapsed', pd.daysElapsed],
          ['Days Remaining', pd.daysRemaining]
        ].filter(([, v]) => v !== undefined && v !== '');

        document.getElementById('timeline-project-details').innerHTML = entries.length
          ? entries.map(([k, v]) => `
              <div class="kv-item">
                <div class="kv-k">${escapeHtml(k)}</div>
                <div class="kv-v mono">${escapeHtml(v)}</div>
              </div>
            `).join('')
          : '<div class="empty-state">No Project Details present in loaded file.</div>';

        const ms = state.data.milestones || [];
        document.getElementById('timeline-milestones-table').innerHTML = ms.length ? `
          <table>
            <thead>
              <tr>
                <th>Phase</th><th>Milestone</th><th>Planned Start</th><th>Planned End</th><th>Actual Start</th><th>Actual End</th><th>Status</th><th class="num">Progress</th><th>Variance</th>
              </tr>
            </thead>
            <tbody>
              ${ms.map(m => {
                const pe = parseDateFlexible(m.plannedEnd);
                const ae = parseDateFlexible(m.actualEnd);
                let variance = '—';
                if (pe && ae) {
                  const d = Math.round((ae - pe) / 86400000);
                  variance = d === 0 ? 'On time' : (d > 0 ? `+${d}d behind` : `${Math.abs(d)}d ahead`);
                }
                return `
                  <tr>
                    <td>${escapeHtml(m.phase)}</td>
                    <td style="font-weight:600;">${escapeHtml(m.milestone)}</td>
                    <td class="mono">${escapeHtml(m.plannedStart || '—')}</td>
                    <td class="mono">${escapeHtml(m.plannedEnd || '—')}</td>
                    <td class="mono">${escapeHtml(m.actualStart || '—')}</td>
                    <td class="mono">${escapeHtml(m.actualEnd || '—')}</td>
                    <td class="${formatStatusClass(m.status)}">${escapeHtml(m.status)}</td>
                    <td class="num">${m.progress}%</td>
                    <td class="mono">${escapeHtml(variance)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        ` : '<div class="empty-state">No Project Timeline milestones present in loaded file.</div>';

        const visits = state.data.engineerVisits || [];
        document.getElementById('timeline-visits-table').innerHTML = visits.length ? `
          <table>
            <thead>
              <tr>
                <th>No.</th><th>Visit Date</th><th>Engineer Name</th><th>Floor / Area</th><th>Stage</th><th>Work Inspected</th><th>Result</th><th>Remarks / Instructions</th><th>Next Visit</th>
              </tr>
            </thead>
            <tbody>
              ${visits.map(v => `
                <tr>
                  <td class="mono">${escapeHtml(v.no)}</td>
                  <td class="mono">${escapeHtml(v.visitDate || '—')}</td>
                  <td>${escapeHtml(v.engineerName || '—')}</td>
                  <td>${escapeHtml(v.floorArea || '—')}</td>
                  <td>${escapeHtml(v.stage || '—')}</td>
                  <td>${escapeHtml(v.workInspected || '—')}</td>
                  <td class="${formatStatusClass(v.result)}">${escapeHtml(v.result || '—')}</td>
                  <td>${escapeHtml(v.remarks || '—')}</td>
                  <td class="mono">${escapeHtml(v.nextVisit || '—')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : '<div class="empty-state">No Engineer Visits logged in loaded file.</div>';
      }

      function refreshDashboardFromSheetEdit() {
        if (!String(state.data.sourceLabel || '').includes('Edited')) {
          state.data.sourceLabel = state.googleSheets.connected
            ? `${state.data.sourceLabel} (Edited)`
            : 'Live Spreadsheet Edit';
        }
        renderLeftPanel();
        renderViewportHeader();
        renderCenterBottomPanels();
        applyThreeVisualState();
        renderRightCharts();
        if (state.activeTab === 'floors') renderFloorsTab();
        if (state.activeTab === 'stages') renderStagesTab();
        if (state.activeTab === 'timeline') renderTimelineTab();
        if (window.MuscatERP) {
          window.MuscatERP.saveAll(true);
          window.MuscatERP.renderDashboardSliders();
          window.MuscatERP.renderFloorsTabSliders();
        }
        const metaEl = document.getElementById('datasheet-meta');
        if (metaEl && metaEl.dataset.rowCount !== undefined) {
          metaEl.textContent = `Source: ${state.data.sourceLabel} · Showing ${metaEl.dataset.filteredCount} of ${metaEl.dataset.rowCount} rows (Click any cell to edit live)`;
        }
      }

      function syncFloorOverallFromTasks(floorObj) {
        if (!floorObj || !floorObj.tasks || !floorObj.tasks.length) return 0;
        floorObj.overall = ApexStatus.overall(floorObj.tasks); // B 4.10.0: cancelled work is not counted
        return floorObj.overall;
      }

      function statusFromProgress(pct, current) { return ApexStatus.statusFor(pct, current); } // B 4.10.0

      function progressFromStatus(status, current) { return ApexStatus.progressFor(ApexStatus.parse(status) || status, current); } // B 4.10.0

      function buildCurrentSheetAoa(sheetKey) {
        if (sheetKey === 'bimfloors' && window.BIMOPS) return window.BIMOPS.floorAoa();
        if (sheetKey === 'stage1' || sheetKey === 'stage2') {
          const list = sheetKey === 'stage1' ? (state.data.stage1Floors || []) : (state.data.stage2Floors || []);
          const aoa = [['Floor', 'Overall %', 'Work', 'Status', 'Progress']];
          list.forEach(f => f.tasks.forEach(t => aoa.push([f.title, `${f.overall}%`, t.work, t.status, `${t.progress}%`])));
          return aoa;
        }
        if (sheetKey === 'flatReport') {
          const aoa = [['Floor', 'Flat', ...STAGE_2_TASKS, 'Flat Overall']];
          (state.data.flatReport || []).forEach(r => {
            aoa.push([r.floor, r.flat, ...STAGE_2_TASKS.map(c => `${r.values[c] !== undefined ? r.values[c] : 0}%`), `${r.overall}%`]);
          });
          return aoa;
        }
        if (sheetKey === 'flatTracker') {
          const aoa = [['Floor', 'Flat', 'Stage', 'Work', 'Status', 'Progress', 'Team', 'Start Date', 'Finish Date', 'Remarks']];
          (state.data.flatTracker || []).forEach(r => {
            aoa.push([r.floor, r.flat, r.stage, r.work, r.status, `${r.progress}%`, r.team, r.startDate, r.finishDate, r.remarks]);
          });
          return aoa;
        }
        if (sheetKey === 'materials') {
          const aoa = [['No.', 'Floor', 'Flat', 'Work Category', 'Item / Material', 'Unit', 'Qty Required', 'Qty Received', 'Balance', 'Status', 'Supplier', 'Expected Date', 'Remarks']];
          (state.data.materials || []).forEach(m => {
            aoa.push([m.no, m.floor, m.flat, m.workCategory, m.itemMaterial, m.unit, m.qtyRequired, m.qtyReceived, m.balance, m.status, m.supplier, m.expectedDate, m.remarks]);
          });
          return aoa;
        }
        if (sheetKey === 'visits') {
          const aoa = [['No.', 'Visit Date', 'Engineer Name', 'Floor / Area', 'Stage', 'Work Inspected', 'Result', 'Remarks / Instructions', 'Next Visit']];
          (state.data.engineerVisits || []).forEach(v => {
            aoa.push([v.no, v.visitDate, v.engineerName, v.floorArea, v.stage, v.workInspected, v.result, v.remarks, v.nextVisit]);
          });
          return aoa;
        }
        const aoa = [['Phase', 'Milestone', 'Planned Start', 'Planned End', 'Actual Start', 'Actual End', 'Status', 'Progress']];
        (state.data.milestones || []).forEach(m => {
          aoa.push([m.phase, m.milestone, m.plannedStart, m.plannedEnd, m.actualStart, m.actualEnd, m.status, `${m.progress}%`]);
        });
        return aoa;
      }

      function renderDataSheetTab() {
        const canEditSheet = !window.MuscatERP || window.MuscatERP.canPerform('datasheet', 'work', true);
        const origRenderDataSheetBody = () => {
        const sheets = [
          { key: 'stage1', label: 'Stage 1 — Civil' },
          { key: 'stage2', label: 'Stage 2 — Finishing' },
          { key: 'bimfloors', label: 'Floor % (GF–PH)' },
          { key: 'flatReport', label: 'Stage 2 Flat Report' },
          { key: 'flatTracker', label: 'Flat Tracker' },
          { key: 'materials', label: 'Material List' },
          { key: 'visits', label: 'Engineer Visits' },
          { key: 'timeline', label: 'Project Timeline' }
        ];

        const sw = document.getElementById('datasheet-switcher');
        sw.innerHTML = sheets.map(s => `
          <button type="button" class="seg-btn ${state.activeDataSheetKey === s.key ? 'active' : ''}" data-sheet-key="${s.key}">
            ${escapeHtml(s.label)}
          </button>
        `).join('');
        sw.querySelectorAll('[data-sheet-key]').forEach(b => {
          b.addEventListener('click', () => {
            state.activeDataSheetKey = b.getAttribute('data-sheet-key');
            renderDataSheetTab();
          });
        });

        const addRowBtn = document.getElementById('datasheet-add-row-btn');
        if (addRowBtn) {
          addRowBtn.style.display = ['materials', 'visits', 'timeline'].includes(state.activeDataSheetKey) ? 'inline-flex' : 'none';
        }

        const extraTop = document.getElementById('datasheet-extra-top');
        if (extraTop) {
          if (state.activeDataSheetKey === 'timeline') {
            const pd = state.data.projectDetails || {};
            const pdFields = [
              ['projectName', 'Project Name'],
              ['plotNo', 'Plot No.'],
              ['location', 'Location'],
              ['ownerClient', 'Owner / Client'],
              ['siteManager', 'Site Manager'],
              ['consultant', 'Consultant / Engineer'],
              ['projectStartDate', 'Project Start Date'],
              ['targetCompletion', 'Target Completion'],
              ['daysElapsed', 'Days Elapsed'],
              ['daysRemaining', 'Days Remaining']
            ];
            extraTop.innerHTML = `
              <div class="sheet-project-grid">
                ${pdFields.map(([k, lbl]) => `
                  <div class="sheet-kv-edit">
                    <label for="pd-edit-${k}">${escapeHtml(lbl)}</label>
                    <input id="pd-edit-${k}" type="${k === 'daysElapsed' || k === 'daysRemaining' ? 'number' : 'text'}" class="sheet-cell-input mono" data-pd-key="${k}" value="${escapeHtml(pd[k] !== undefined ? pd[k] : '')}" />
                  </div>
                `).join('')}
              </div>
            `;
            extraTop.querySelectorAll('[data-pd-key]').forEach(inp => {
              inp.addEventListener('input', () => {
                const key = inp.getAttribute('data-pd-key');
                state.data.projectDetails = state.data.projectDetails || {};
                state.data.projectDetails[key] = inp.type === 'number' && inp.value !== '' ? Number(inp.value) : inp.value;
                refreshDashboardFromSheetEdit();
              });
            });
          } else {
            extraTop.innerHTML = '';
          }
        }

        const q = state.searchQuery.trim().toLowerCase();
        const wrap = document.getElementById('datasheet-table-wrap');
        const metaEl = document.getElementById('datasheet-meta');
        const sheetKey = state.activeDataSheetKey;

        const statusOptions = (cur) => ApexStatus.LIST.map(opt => // B 4.10.0: ten statuses
          `<option value="${opt}" ${(ApexStatus.parse(cur) || 'Not Started') === opt ? 'selected' : ''}>${ApexStatus.label(opt)}</option>`
        ).join('');
        const matStatusOptions = (cur) => ['Required', 'Ordered', 'Received', 'Installed'].map(opt =>
          `<option value="${opt}" ${String(cur || '').toLowerCase() === opt.toLowerCase() ? 'selected' : ''}>${opt}</option>`
        ).join('');
        const resultOptions = (cur) => ['Satisfactory', 'Pending', 'Hold / Action Required'].map(opt =>
          `<option value="${opt}" ${String(cur || '').toLowerCase() === opt.toLowerCase() ? 'selected' : ''}>${opt}</option>`
        ).join('');

        let totalRows = 0;
        let filteredCount = 0;

        if (sheetKey === 'bimfloors' && window.BIMOPS) { window.BIMOPS.renderFloorSheet(wrap, metaEl, canEditSheet); return; }

        if (sheetKey === 'stage1' || sheetKey === 'stage2') {
          const list = sheetKey === 'stage1' ? (state.data.stage1Floors || []) : (state.data.stage2Floors || []);
          const items = [];
          list.forEach((f, fi) => {
            f.tasks.forEach((t, ti) => {
              totalRows++;
              if (!q || `${f.title} ${f.overall}% ${t.work} ${t.status} ${t.progress}%`.toLowerCase().includes(q)) {
                items.push({ f, fi, t, ti });
              }
            });
          });
          filteredCount = items.length;
          metaEl.dataset.rowCount = String(totalRows);
          metaEl.dataset.filteredCount = String(filteredCount);
          metaEl.textContent = `Source: ${state.data.sourceLabel} · Showing ${filteredCount} of ${totalRows} rows (Click any cell to edit live)`;

          if (!items.length) {
            wrap.innerHTML = '<div class="empty-state">No rows match this sheet or filter.</div>';
            return;
          }

          wrap.innerHTML = `
            <table>
              <thead>
                <tr><th>Floor</th><th class="num">Floor Avg</th><th>Work</th><th>Status</th><th class="num">Progress %</th></tr>
              </thead>
              <tbody>
                ${items.map(({ f, fi, t, ti }) => `
                  <tr>
                    <td style="font-weight:600;">${escapeHtml(f.title)}</td>
                    <td class="num" data-floor-avg="${sheetKey}-${fi}">${f.overall}%</td>
                    <td><input type="text" class="sheet-cell-input" data-s-work="${fi}:${ti}" value="${escapeHtml(t.work)}" /></td>
                    <td>
                      <select class="sheet-cell-select" data-s-status="${fi}:${ti}">${statusOptions(t.status)}</select>
                    </td>
                    <td class="num"><input type="number" min="0" max="100" step="1" class="sheet-cell-input sheet-cell-num" data-s-pct="${fi}:${ti}" value="${t.progress}" /></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `;

          wrap.querySelectorAll('[data-s-work]').forEach(inp => {
            inp.addEventListener('input', () => {
              const [fi, ti] = inp.getAttribute('data-s-work').split(':').map(Number);
              list[fi].tasks[ti].work = inp.value;
              refreshDashboardFromSheetEdit();
            });
          });
          wrap.querySelectorAll('[data-s-status]').forEach(sel => {
            sel.addEventListener('change', () => {
              const [fi, ti] = sel.getAttribute('data-s-status').split(':').map(Number);
              const task = list[fi].tasks[ti];
              task.status = sel.value;
              task.progress = progressFromStatus(sel.value, task.progress);
              const pctInp = wrap.querySelector(`[data-s-pct="${fi}:${ti}"]`);
              if (pctInp) pctInp.value = String(task.progress);
              const avg = syncFloorOverallFromTasks(list[fi]);
              wrap.querySelectorAll(`[data-floor-avg="${sheetKey}-${fi}"]`).forEach(el => { el.textContent = `${avg}%`; });
              refreshDashboardFromSheetEdit();
            });
          });
          wrap.querySelectorAll('[data-s-pct]').forEach(inp => {
            inp.addEventListener('input', () => {
              const [fi, ti] = inp.getAttribute('data-s-pct').split(':').map(Number);
              const val = Math.max(0, Math.min(100, Math.round(Number(inp.value) || 0)));
              const task = list[fi].tasks[ti];
              task.progress = val;
              task.status = statusFromProgress(val, task.status);
              const sel = wrap.querySelector(`[data-s-status="${fi}:${ti}"]`);
              if (sel) sel.value = task.status;
              const avg = syncFloorOverallFromTasks(list[fi]);
              wrap.querySelectorAll(`[data-floor-avg="${sheetKey}-${fi}"]`).forEach(el => { el.textContent = `${avg}%`; });
              refreshDashboardFromSheetEdit();
            });
          });
          return;
        }

        if (sheetKey === 'flatReport') {
          const list = state.data.flatReport || [];
          const items = [];
          list.forEach((r, ri) => {
            totalRows++;
            const rowTxt = `${r.floor} ${r.flat} ${STAGE_2_TASKS.map(c => r.values[c] || 0).join(' ')} ${r.overall}%`;
            if (!q || rowTxt.toLowerCase().includes(q)) items.push({ r, ri });
          });
          filteredCount = items.length;
          metaEl.dataset.rowCount = String(totalRows);
          metaEl.dataset.filteredCount = String(filteredCount);
          metaEl.textContent = `Source: ${state.data.sourceLabel} · Showing ${filteredCount} of ${totalRows} rows (Click any cell to edit live)`;

          if (!items.length) {
            wrap.innerHTML = '<div class="empty-state">No rows match this sheet or filter.</div>';
            return;
          }

          wrap.innerHTML = `
            <table>
              <thead>
                <tr><th>Floor</th><th>Flat</th>${STAGE_2_TASKS.map(c => `<th class="num">${escapeHtml(c)}</th>`).join('')}<th class="num">Flat Overall</th></tr>
              </thead>
              <tbody>
                ${items.map(({ r, ri }) => `
                  <tr>
                    <td>${escapeHtml(r.floor)}</td>
                    <td style="font-weight:600;">${escapeHtml(r.flat)}</td>
                    ${STAGE_2_TASKS.map((c, ci) => `
                      <td class="num"><input type="number" min="0" max="100" step="1" class="sheet-cell-input sheet-cell-num" data-fr="${ri}:${ci}" value="${r.values[c] !== undefined ? r.values[c] : 0}" /></td>
                    `).join('')}
                    <td class="num" data-fr-overall="${ri}">${r.overall}%</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `;

          wrap.querySelectorAll('[data-fr]').forEach(inp => {
            inp.addEventListener('input', () => {
              const [ri, ci] = inp.getAttribute('data-fr').split(':').map(Number);
              const taskName = STAGE_2_TASKS[ci];
              const val = Math.max(0, Math.min(100, Math.round(Number(inp.value) || 0)));
              const row = list[ri];
              row.values[taskName] = val;
              row.overall = Math.round(STAGE_2_TASKS.reduce((acc, c) => acc + (Number(row.values[c]) || 0), 0) / STAGE_2_TASKS.length);
              const ovEl = wrap.querySelector(`[data-fr-overall="${ri}"]`);
              if (ovEl) ovEl.textContent = `${row.overall}%`;
              refreshDashboardFromSheetEdit();
            });
          });
          return;
        }

        if (sheetKey === 'flatTracker') {
          const list = state.data.flatTracker || [];
          const items = [];
          list.forEach((r, ri) => {
            totalRows++;
            if (!q || Object.values(r).some(v => String(v || '').toLowerCase().includes(q))) {
              items.push({ r, ri });
            }
          });
          filteredCount = items.length;
          metaEl.dataset.rowCount = String(totalRows);
          metaEl.dataset.filteredCount = String(filteredCount);
          metaEl.textContent = `Source: ${state.data.sourceLabel} · Showing ${filteredCount} of ${totalRows} rows (Click any cell to edit live)`;

          if (!items.length) {
            wrap.innerHTML = '<div class="empty-state">No rows match this sheet or filter.</div>';
            return;
          }

          wrap.innerHTML = `
            <table>
              <thead>
                <tr><th>Floor</th><th>Flat</th><th>Stage</th><th>Work</th><th>Status</th><th class="num">Progress %</th><th>Team</th><th>Start Date</th><th>Finish Date</th><th>Remarks</th></tr>
              </thead>
              <tbody>
                ${items.map(({ r, ri }) => `
                  <tr>
                    <td>${escapeHtml(r.floor)}</td>
                    <td style="font-weight:600;">${escapeHtml(r.flat)}</td>
                    <td>${escapeHtml(r.stage)}</td>
                    <td>${escapeHtml(r.work)}</td>
                    <td><select class="sheet-cell-select" data-ft-status="${ri}">${statusOptions(r.status)}</select></td>
                    <td class="num"><input type="number" min="0" max="100" step="1" class="sheet-cell-input sheet-cell-num" data-ft-pct="${ri}" value="${r.progress}" /></td>
                    <td><input type="text" class="sheet-cell-input" data-ft-field="${ri}:team" value="${escapeHtml(r.team)}" /></td>
                    <td><input type="text" class="sheet-cell-input mono" data-ft-field="${ri}:startDate" value="${escapeHtml(r.startDate)}" /></td>
                    <td><input type="text" class="sheet-cell-input mono" data-ft-field="${ri}:finishDate" value="${escapeHtml(r.finishDate)}" /></td>
                    <td><input type="text" class="sheet-cell-input" data-ft-field="${ri}:remarks" value="${escapeHtml(r.remarks)}" /></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `;

          const syncTrackerToReport = (row) => {
            const rep = (state.data.flatReport || []).find(fr =>
              String(fr.floor).toLowerCase() === String(row.floor).toLowerCase() &&
              String(fr.flat).toLowerCase() === String(row.flat).toLowerCase()
            );
            if (rep) {
              rep.values[row.work] = row.progress;
              rep.overall = Math.round(STAGE_2_TASKS.reduce((acc, c) => acc + (Number(rep.values[c]) || 0), 0) / STAGE_2_TASKS.length);
            }
          };

          wrap.querySelectorAll('[data-ft-status]').forEach(sel => {
            sel.addEventListener('change', () => {
              const ri = Number(sel.getAttribute('data-ft-status'));
              const row = list[ri];
              row.status = sel.value;
              row.progress = progressFromStatus(sel.value, row.progress);
              const pctEl = wrap.querySelector(`[data-ft-pct="${ri}"]`);
              if (pctEl) pctEl.value = String(row.progress);
              syncTrackerToReport(row);
              refreshDashboardFromSheetEdit();
            });
          });
          wrap.querySelectorAll('[data-ft-pct]').forEach(inp => {
            inp.addEventListener('input', () => {
              const ri = Number(inp.getAttribute('data-ft-pct'));
              const val = Math.max(0, Math.min(100, Math.round(Number(inp.value) || 0)));
              const row = list[ri];
              row.progress = val;
              row.status = statusFromProgress(val, row.status);
              const sel = wrap.querySelector(`[data-ft-status="${ri}"]`);
              if (sel) sel.value = row.status;
              syncTrackerToReport(row);
              refreshDashboardFromSheetEdit();
            });
          });
          wrap.querySelectorAll('[data-ft-field]').forEach(inp => {
            inp.addEventListener('input', () => {
              const [riStr, field] = inp.getAttribute('data-ft-field').split(':');
              list[Number(riStr)][field] = inp.value;
              refreshDashboardFromSheetEdit();
            });
          });
          return;
        }

        if (sheetKey === 'materials') {
          const list = state.data.materials || [];
          const items = [];
          list.forEach((m, ri) => {
            totalRows++;
            if (!q || Object.values(m).some(v => String(v || '').toLowerCase().includes(q))) items.push({ m, ri });
          });
          filteredCount = items.length;
          metaEl.dataset.rowCount = String(totalRows);
          metaEl.dataset.filteredCount = String(filteredCount);
          metaEl.textContent = `Source: ${state.data.sourceLabel} · Showing ${filteredCount} of ${totalRows} rows (Click any cell to edit live)`;

          if (!items.length) {
            wrap.innerHTML = '<div class="empty-state">No material rows yet. Click "+ Add Row" to add one.</div>';
            return;
          }

          wrap.innerHTML = `
            <table>
              <thead>
                <tr><th>No.</th><th>Floor</th><th>Flat</th><th>Work Category</th><th>Item / Material</th><th>Unit</th><th class="num">Req</th><th class="num">Rec</th><th class="num">Balance</th><th>Status</th><th>Supplier</th><th>Expected</th><th>Remarks</th><th></th></tr>
              </thead>
              <tbody>
                ${items.map(({ m, ri }) => { const managed = !!m.requestId; const lock = managed ? ' disabled title="Managed by the approved requisition and stock receipt ledger"' : ''; return `
                  <tr>
                    <td><input type="text" class="sheet-cell-input mono" style="width:52px;" data-mat="${ri}:no" value="${escapeHtml(m.no)}"${lock} /></td>
                    <td><input type="text" class="sheet-cell-input" data-mat="${ri}:floor" value="${escapeHtml(m.floor)}"${lock} /></td>
                    <td><input type="text" class="sheet-cell-input" data-mat="${ri}:flat" value="${escapeHtml(m.flat)}" /></td>
                    <td><input type="text" class="sheet-cell-input" data-mat="${ri}:workCategory" value="${escapeHtml(m.workCategory)}" /></td>
                    <td><input type="text" class="sheet-cell-input" style="min-width:140px;" data-mat="${ri}:itemMaterial" value="${escapeHtml(m.itemMaterial)}"${lock} /></td>
                    <td><input type="text" class="sheet-cell-input" style="width:56px;" data-mat="${ri}:unit" value="${escapeHtml(m.unit)}"${lock} /></td>
                    <td class="num"><input type="number" class="sheet-cell-input sheet-cell-num" data-mat-num="${ri}:qtyRequired" value="${m.qtyRequired}"${lock} /></td>
                    <td class="num"><input type="number" class="sheet-cell-input sheet-cell-num" data-mat-num="${ri}:qtyReceived" value="${m.qtyReceived}"${lock} /></td>
                    <td class="num"><input type="number" class="sheet-cell-input sheet-cell-num" data-mat-bal="${ri}" value="${m.balance}"${lock} /></td>
                    <td><select class="sheet-cell-select" data-mat-sel="${ri}:status"${lock}>${matStatusOptions(m.status)}</select></td>
                    <td><input type="text" class="sheet-cell-input" data-mat="${ri}:supplier" value="${escapeHtml(m.supplier)}" /></td>
                    <td><input type="text" class="sheet-cell-input mono" data-mat="${ri}:expectedDate" value="${escapeHtml(m.expectedDate)}" /></td>
                    <td><input type="text" class="sheet-cell-input" data-mat="${ri}:remarks" value="${escapeHtml(m.remarks)}" /></td>
                    <td><button type="button" class="sheet-del-btn" data-mat-del="${ri}" title="Remove row"${managed ? ' disabled' : ''}>×</button></td>
                  </tr>
                `; }).join('')}
              </tbody>
            </table>
          `;

          wrap.querySelectorAll('[data-mat]').forEach(inp => {
            inp.addEventListener('input', () => {
              const [riStr, f] = inp.getAttribute('data-mat').split(':');
              list[Number(riStr)][f] = inp.value;
              refreshDashboardFromSheetEdit();
            });
          });
          wrap.querySelectorAll('[data-mat-num]').forEach(inp => {
            inp.addEventListener('input', () => {
              const [riStr, f] = inp.getAttribute('data-mat-num').split(':');
              const ri = Number(riStr);
              list[ri][f] = Number(inp.value) || 0;
              list[ri].balance = Math.max(0, (Number(list[ri].qtyRequired) || 0) - (Number(list[ri].qtyReceived) || 0));
              const balEl = wrap.querySelector(`[data-mat-bal="${ri}"]`);
              if (balEl) balEl.value = String(list[ri].balance);
              refreshDashboardFromSheetEdit();
            });
          });
          wrap.querySelectorAll('[data-mat-bal]').forEach(inp => {
            inp.addEventListener('input', () => {
              list[Number(inp.getAttribute('data-mat-bal'))].balance = Number(inp.value) || 0;
              refreshDashboardFromSheetEdit();
            });
          });
          wrap.querySelectorAll('[data-mat-sel]').forEach(sel => {
            sel.addEventListener('change', () => {
              const [riStr, f] = sel.getAttribute('data-mat-sel').split(':');
              list[Number(riStr)][f] = sel.value;
              refreshDashboardFromSheetEdit();
            });
          });
          wrap.querySelectorAll('[data-mat-del]').forEach(btn => {
            btn.addEventListener('click', () => {
              list.splice(Number(btn.getAttribute('data-mat-del')), 1);
              refreshDashboardFromSheetEdit();
              renderDataSheetTab();
            });
          });
          return;
        }

        if (sheetKey === 'visits') {
          const list = state.data.engineerVisits || [];
          const items = [];
          list.forEach((v, ri) => {
            totalRows++;
            if (!q || Object.values(v).some(x => String(x || '').toLowerCase().includes(q))) items.push({ v, ri });
          });
          filteredCount = items.length;
          metaEl.dataset.rowCount = String(totalRows);
          metaEl.dataset.filteredCount = String(filteredCount);
          metaEl.textContent = `Source: ${state.data.sourceLabel} · Showing ${filteredCount} of ${totalRows} rows (Click any cell to edit live)`;

          if (!items.length) {
            wrap.innerHTML = '<div class="empty-state">No engineer visits yet. Click "+ Add Row" to add one.</div>';
            return;
          }

          wrap.innerHTML = `
            <table>
              <thead>
                <tr><th>No.</th><th>Visit Date</th><th>Engineer Name</th><th>Floor / Area</th><th>Stage</th><th>Work Inspected</th><th>Result</th><th>Remarks / Instructions</th><th>Next Visit</th><th></th></tr>
              </thead>
              <tbody>
                ${items.map(({ v, ri }) => `
                  <tr>
                    <td><input type="text" class="sheet-cell-input mono" style="width:52px;" data-vis="${ri}:no" value="${escapeHtml(v.no)}" /></td>
                    <td><input type="text" class="sheet-cell-input mono" data-vis="${ri}:visitDate" value="${escapeHtml(v.visitDate)}" /></td>
                    <td><input type="text" class="sheet-cell-input" data-vis="${ri}:engineerName" value="${escapeHtml(v.engineerName)}" /></td>
                    <td><input type="text" class="sheet-cell-input" data-vis="${ri}:floorArea" value="${escapeHtml(v.floorArea)}" /></td>
                    <td><input type="text" class="sheet-cell-input" data-vis="${ri}:stage" value="${escapeHtml(v.stage)}" /></td>
                    <td><input type="text" class="sheet-cell-input" data-vis="${ri}:workInspected" value="${escapeHtml(v.workInspected)}" /></td>
                    <td><select class="sheet-cell-select" data-vis-sel="${ri}:result">${resultOptions(v.result)}</select></td>
                    <td><input type="text" class="sheet-cell-input" style="min-width:170px;" data-vis="${ri}:remarks" value="${escapeHtml(v.remarks)}" /></td>
                    <td><input type="text" class="sheet-cell-input mono" data-vis="${ri}:nextVisit" value="${escapeHtml(v.nextVisit)}" /></td>
                    <td><button type="button" class="sheet-del-btn" data-vis-del="${ri}" title="Remove row">×</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `;

          wrap.querySelectorAll('[data-vis]').forEach(inp => {
            inp.addEventListener('input', () => {
              const [riStr, f] = inp.getAttribute('data-vis').split(':');
              list[Number(riStr)][f] = inp.value;
              refreshDashboardFromSheetEdit();
            });
          });
          wrap.querySelectorAll('[data-vis-sel]').forEach(sel => {
            sel.addEventListener('change', () => {
              const [riStr, f] = sel.getAttribute('data-vis-sel').split(':');
              list[Number(riStr)][f] = sel.value;
              refreshDashboardFromSheetEdit();
            });
          });
          wrap.querySelectorAll('[data-vis-del]').forEach(btn => {
            btn.addEventListener('click', () => {
              list.splice(Number(btn.getAttribute('data-vis-del')), 1);
              refreshDashboardFromSheetEdit();
              renderDataSheetTab();
            });
          });
          return;
        }

        // 'timeline' milestones
        const list = state.data.milestones || [];
        const items = [];
        list.forEach((m, ri) => {
          totalRows++;
          if (!q || Object.values(m).some(v => String(v || '').toLowerCase().includes(q))) items.push({ m, ri });
        });
        filteredCount = items.length;
        metaEl.dataset.rowCount = String(totalRows);
        metaEl.dataset.filteredCount = String(filteredCount);
        metaEl.textContent = `Source: ${state.data.sourceLabel} · Showing ${filteredCount} of ${totalRows} milestones (Edit dates, status, or % live)`;

        if (!items.length) {
          wrap.innerHTML = '<div class="empty-state">No milestones match. Click "+ Add Row" to add one.</div>';
          return;
        }

        wrap.innerHTML = `
          <table>
            <thead>
              <tr><th>Phase</th><th>Milestone</th><th>Planned Start</th><th>Planned End</th><th>Actual Start</th><th>Actual End</th><th>Status</th><th class="num">Progress %</th><th></th></tr>
            </thead>
            <tbody>
              ${items.map(({ m, ri }) => `
                <tr>
                  <td><input type="text" class="sheet-cell-input" data-ms="${ri}:phase" value="${escapeHtml(m.phase)}" /></td>
                  <td><input type="text" class="sheet-cell-input" style="min-width:190px;" data-ms="${ri}:milestone" value="${escapeHtml(m.milestone)}" /></td>
                  <td><input type="text" class="sheet-cell-input mono" data-ms="${ri}:plannedStart" value="${escapeHtml(m.plannedStart)}" /></td>
                  <td><input type="text" class="sheet-cell-input mono" data-ms="${ri}:plannedEnd" value="${escapeHtml(m.plannedEnd)}" /></td>
                  <td><input type="text" class="sheet-cell-input mono" data-ms="${ri}:actualStart" value="${escapeHtml(m.actualStart)}" /></td>
                  <td><input type="text" class="sheet-cell-input mono" data-ms="${ri}:actualEnd" value="${escapeHtml(m.actualEnd)}" /></td>
                  <td><select class="sheet-cell-select" data-ms-status="${ri}">${statusOptions(m.status)}</select></td>
                  <td class="num"><input type="number" min="0" max="100" step="1" class="sheet-cell-input sheet-cell-num" data-ms-pct="${ri}" value="${m.progress}" /></td>
                  <td><button type="button" class="sheet-del-btn" data-ms-del="${ri}" title="Remove milestone">×</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;

        wrap.querySelectorAll('[data-ms]').forEach(inp => {
          inp.addEventListener('input', () => {
            const [riStr, f] = inp.getAttribute('data-ms').split(':');
            list[Number(riStr)][f] = inp.value;
            refreshDashboardFromSheetEdit();
          });
        });
        wrap.querySelectorAll('[data-ms-status]').forEach(sel => {
          sel.addEventListener('change', () => {
            const ri = Number(sel.getAttribute('data-ms-status'));
            const m = list[ri];
            m.status = sel.value;
            m.progress = progressFromStatus(sel.value, m.progress);
            const pctEl = wrap.querySelector(`[data-ms-pct="${ri}"]`);
            if (pctEl) pctEl.value = String(m.progress);
            refreshDashboardFromSheetEdit();
          });
        });
        wrap.querySelectorAll('[data-ms-pct]').forEach(inp => {
          inp.addEventListener('input', () => {
            const ri = Number(inp.getAttribute('data-ms-pct'));
            const val = Math.max(0, Math.min(100, Math.round(Number(inp.value) || 0)));
            list[ri].progress = val;
            list[ri].status = statusFromProgress(val, list[ri].status);
            const sel = wrap.querySelector(`[data-ms-status="${ri}"]`);
            if (sel) sel.value = list[ri].status;
            refreshDashboardFromSheetEdit();
          });
        });
        wrap.querySelectorAll('[data-ms-del]').forEach(btn => {
          btn.addEventListener('click', () => {
            list.splice(Number(btn.getAttribute('data-ms-del')), 1);
            refreshDashboardFromSheetEdit();
            renderDataSheetTab();
          });
        });
        };
        origRenderDataSheetBody();
        if (!canEditSheet) {
          const dsPanel = document.getElementById('tab-datasheet');
          if (dsPanel) {
            dsPanel.querySelectorAll('.sheet-cell-input, .sheet-cell-select, .sheet-del-btn, #datasheet-add-row-btn').forEach(el => {
              el.disabled = true;
              el.title = 'Read-only for current role';
            });
          }
        }
      }

      function renderAll() {
        renderLeftPanel();
        renderViewportHeader();
        renderCenterBottomPanels();
        applyThreeVisualState();
        renderRightCharts();
        if (state.activeTab === 'floors') renderFloorsTab();
        if (state.activeTab === 'stages') renderStagesTab();
        if (state.activeTab === 'timeline') renderTimelineTab();
        if (window.MuscatERP) {
          window.MuscatERP.renderDashboardSliders();
          window.MuscatERP.renderFloorsTabSliders();
        }
        if (state.activeTab === 'datasheet') renderDataSheetTab();
      }

      // =========================================================================
      // 8. EVENT WIRING (TABS, THEME TOGGLE, SHEETJS FILE UPLOAD)
      // =========================================================================
      document.querySelectorAll('.nav-tab').forEach(btn => {
        btn.addEventListener('click', () => {
          const nextTab = btn.getAttribute('data-tab');
          state.activeTab = nextTab;
          document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('active', t === btn));
          document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${nextTab}`));

          if (nextTab === 'dashboard') {
            setTimeout(() => {
              resizeThreeViewport();
              renderRightCharts();
            }, 30);
          } else if (nextTab === 'floors') {
            renderFloorsTab();
          } else if (nextTab === 'stages') {
            renderStagesTab();
          } else if (nextTab === 'timeline') {
            renderTimelineTab();
          } else if (nextTab === 'accounts') {
            if (window.MuscatERP) window.MuscatERP.renderAccountsTab();
          } else if (nextTab === 'site') {
            if (window.MuscatERP) window.MuscatERP.renderSiteTab();
          } else if (nextTab === 'datasheet') {
            renderDataSheetTab();
          } else if (nextTab === 'setup') {
            if (window.MuscatERP) window.MuscatERP.renderSetupTab();
          }
        });
      });

      // SheetJS File Upload
      const fileInput = document.getElementById('excel-upload-input');
      document.getElementById('upload-trigger-btn').addEventListener('click', () => {
        if (window.MuscatERP && !window.MuscatERP.canPerform('datasheet', 'work')) return;
        fileInput.click();
      });
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        if (!window.XLSX) {
          showToast('SheetJS library not loaded. Check network connection.');
          return;
        }
        const reader = new FileReader();
        reader.onload = (ev) => {
          try {
            const wb = XLSX.read(ev.target.result, { type: 'array', cellDates: false });
            const run = () => handleWorkbookUpload(wb, file.name); // B 4.11.0: preview first, nothing changes until Import
            if (window.ImportPreview) window.ImportPreview.open(wb, file.name, (m, n) => classifyAndApplyMatrix({ projectDetails: {}, milestones: [], stage1Floors: [], stage2Floors: [], flatTracker: [], flatReport: [], materials: [], engineerVisits: [], rawSheets: {} }, m, n), ((state.data && state.data.stage1Floors) || []).length, run);
            else run();
          } catch (err) {
            showToast('Could not parse Excel file. Please check file format.');
          }
        };
        reader.readAsArrayBuffer(file);
        fileInput.value = '';
      });

      // 3D Viewport Controls (View Modes, Camera Presets, Auto-Orbit, Reset, Isolate, Roof Top, Layer Toggles)
      function bindViewportClick(id, handler) {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', handler);
        return el;
      }

      document.querySelectorAll('[data-view-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          const mode = btn.getAttribute('data-view-mode');
          if (!mode) return;
          state.three.viewMode = mode;
          applyThreeVisualState();
        });
      });

      document.querySelectorAll('[data-cam-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
          const preset = btn.getAttribute('data-cam-preset');
          if (!preset) return;
          setCameraPreset(preset);
        });
      });

      bindViewportClick('vp-orbit-btn', () => {
        state.three.autoRotate = !state.three.autoRotate;
        if (state.three.controls) {
          state.three.controls.autoRotate = state.three.autoRotate;
        }
        applyThreeVisualState();
        requestThreeRender(0);
      });

      bindViewportClick('vp-reset-btn', resetThreeCamera);

      bindViewportClick('vp-isolate-btn', () => {
        state.three.isolate = !state.three.isolate;
        applyThreeVisualState();
      });

      bindViewportClick('vp-roof-btn', () => {
        if (state.three.selectedLevelKey === 'ROOF TOP') {
          state.three.selectedLevelKey = state.selectedFloorKey;
        } else {
          state.three.selectedLevelKey = 'ROOF TOP';
        }
        renderViewportHeader();
        applyThreeVisualState();
      });

      document.querySelectorAll('[data-layer]').forEach(btn => {
        btn.addEventListener('click', () => {
          const layer = btn.getAttribute('data-layer');
          if (!layer || !state.three.layers || !(layer in state.three.layers)) return;
          state.three.layers[layer] = !state.three.layers[layer];
          btn.classList.toggle('active', state.three.layers[layer]);
          applyThreeVisualState();
        });
      });

      // Vertical Floor Separation Slider (0..100 -> 0.0m..4.5m gap per floor)
      const explodeSlider = document.getElementById('vp-explode-slider');
      const explodeValEl = document.getElementById('vp-explode-value');
      function setFloorSeparationPct(pctVal) {
        const clamped = Math.max(0, Math.min(100, Number(pctVal) || 0));
        if (explodeSlider) explodeSlider.value = String(clamped);
        const gapMeters = (clamped / 100) * 4.5;
        state.three.explodeTarget = gapMeters;
        if (explodeValEl) explodeValEl.textContent = `+${gapMeters.toFixed(1)}m / flr`;
        requestThreeRender(0);
      }
      if (explodeSlider) {
        explodeSlider.addEventListener('input', (e) => setFloorSeparationPct(e.target.value));
        explodeSlider.addEventListener('change', (e) => setFloorSeparationPct(e.target.value));
      }
      bindViewportClick('vp-explode-close-btn', () => setFloorSeparationPct(0));
      bindViewportClick('vp-explode-open-btn', () => setFloorSeparationPct(100));

      // Data Sheet search, Add Row, Export CSV & Google Sheets Sync Wiring
      document.getElementById('datasheet-search').addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        renderDataSheetTab();
      });

      document.getElementById('datasheet-add-row-btn').addEventListener('click', () => {
        if (window.MuscatERP && !window.MuscatERP.canPerform('datasheet', 'work')) return;
        const k = state.activeDataSheetKey;
        if (k === 'materials') {
          state.data.materials.push({
            no: String(state.data.materials.length + 1),
            floor: 'Floor 1',
            flat: 'Flat 101',
            workCategory: '',
            itemMaterial: '',
            unit: 'Nos',
            qtyRequired: 1,
            qtyReceived: 0,
            balance: 1,
            status: 'Required',
            supplier: '',
            expectedDate: '',
            remarks: ''
          });
        } else if (k === 'visits') {
          state.data.engineerVisits.push({
            no: String(state.data.engineerVisits.length + 1),
            visitDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-'),
            engineerName: '',
            floorArea: 'Floor 1',
            stage: 'Stage 1 - Civil Work',
            workInspected: '',
            result: 'Satisfactory',
            remarks: '',
            nextVisit: ''
          });
        } else if (k === 'timeline') {
          state.data.milestones.push({
            phase: 'Construction',
            milestone: 'New Milestone',
            plannedStart: '',
            plannedEnd: '',
            actualStart: '',
            actualEnd: '',
            status: 'Not Started',
            progress: 0
          });
        }
        refreshDashboardFromSheetEdit();
        renderDataSheetTab();
      });

      document.getElementById('datasheet-export-btn').addEventListener('click', () => {
        if (!window.XLSX) {
          showToast('SheetJS library not loaded.');
          return;
        }
        const aoa = buildCurrentSheetAoa(state.activeDataSheetKey);
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, state.activeDataSheetKey);
        XLSX.writeFile(wb, `Muscat_ERP_${state.activeDataSheetKey}.csv`, { bookType: 'csv' });
        showToast(`Exported ${state.activeDataSheetKey}.csv`);
      });

      const gsheetModal = document.getElementById('gsheet-modal');
      document.getElementById('gsheet-trigger-btn').addEventListener('click', () => {
        updateGoogleSheetsUi();
        gsheetModal.classList.add('open');
      });
      document.getElementById('gsheet-modal-close-btn').addEventListener('click', () => gsheetModal.classList.remove('open'));
      gsheetModal.addEventListener('click', (e) => {
        if (e.target === gsheetModal) gsheetModal.classList.remove('open');
      });

      document.getElementById('gsheet-url-input').addEventListener('input', (e) => {
        state.googleSheets.urlsText = e.target.value;
      });
      document.getElementById('gsheet-modal-url').addEventListener('input', (e) => {
        state.googleSheets.urlsText = e.target.value;
      });

      const handleAutoToggle = (checked) => {
        state.googleSheets.autoRefresh = Boolean(checked);
        saveGoogleSheetsConfig();
        ensureGoogleSheetsTimer();
        updateGoogleSheetsUi();
      };
      document.getElementById('gsheet-autosync-chk').addEventListener('change', (e) => handleAutoToggle(e.target.checked));
      document.getElementById('gsheet-modal-autosync').addEventListener('change', (e) => handleAutoToggle(e.target.checked));

      document.getElementById('gsheet-sync-now-btn').addEventListener('click', () => {
        state.googleSheets.urlsText = document.getElementById('gsheet-url-input').value;
        syncGoogleSheetsNow({ silent: false });
      });
      document.getElementById('gsheet-modal-connect-btn').addEventListener('click', () => {
        state.googleSheets.urlsText = document.getElementById('gsheet-modal-url').value;
        syncGoogleSheetsNow({ silent: false }).then(() => {
          if (state.googleSheets.connected) gsheetModal.classList.remove('open');
        });
      });
      document.getElementById('gsheet-disconnect-btn').addEventListener('click', disconnectGoogleSheets);
      document.getElementById('gsheet-modal-disconnect-btn').addEventListener('click', disconnectGoogleSheets);

      // =========================================================================
      // 9. BOOTSTRAP & MUSCAT ERP BRIDGE
      // =========================================================================
      window.__erpBridge = {
        getState: () => state,
        setData: (nextData, nextFloorKey) => {
          state.data = nextData;
          const floors = getFloorSummaries();
          if (nextFloorKey && floors.some(f => f.key === nextFloorKey)) {
            state.selectedFloorKey = nextFloorKey;
          } else if (floors.length && !floors.some(f => f.key === state.selectedFloorKey)) {
            state.selectedFloorKey = floors[0].key;
          }
          state.three.selectedLevelKey = state.selectedFloorKey;
        },
        renderAll,
        refreshFromEdit: refreshDashboardFromSheetEdit,
        updateThreeTheme,
        showToast,
        // v4.5.2 ApexGrid hooks (used by bim-ops.js, bim-builder.js, apexgrid.js)
        getFloorSummaries,
        getFloorComponentProgress,
        getAggregates,
        requestThreeRender,
        setCameraPreset,
        normalizeFloorKey,
        isPenthouse,
        buildSheetAoa: buildCurrentSheetAoa,
        renderDataSheet: () => renderDataSheetTab(),
        STAGE_1_TASKS,
        STAGE_2_TASKS
      };

      window.__erpRenderAll = renderAll;
      window.__erpUpdateThreeTheme = updateThreeTheme;

      if (!window.THREE) {
        console.error('[MuscatERP] Three.js failed to load. Ensure lib/three.min.js is present beside this HTML.');
        if (typeof showToast === 'function') {
          showToast('3D library missing — check lib/three.min.js');
        }
      } else if (!THREE.OrbitControls) {
        console.warn('[MuscatERP] OrbitControls missing — camera orbit/zoom may be limited.');
      }

      try {
        initThreeViewport();
      } catch (err) {
        console.error('[MuscatERP] 3D viewport init failed:', err);
        if (typeof showToast === 'function') showToast('3D viewport failed to start');
      }

      try {
        if (window.MuscatERP) {
          window.MuscatERP.init(window.__erpBridge);
        } else {
          /* muscat-erp is inlined further down; the bottom script initialises it */
        }
      } catch (err) {
        console.error('[MuscatERP] ERP module init failed:', err);
      }

      try {
        renderAll();
      } catch (err) {
        console.error('[MuscatERP] Initial render failed:', err);
      }

      // Google Sheets auto-sync is switched off: the built-in Data Manager is the data source.
    })();
