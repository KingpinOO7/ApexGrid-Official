/* ===== accounting.js (inlined: single-file build) ===== */
// accounting.js  -  Step 1 core: OMR double-entry engine. Money is stored as integer BAISA (1 OMR = 1000 baisa).
const toB = x => Math.round(Number(x) * 1000);
const toOMR = b => (b / 1000).toFixed(3);

const CHART = {            // Chart of accounts (owner-side, owner buys all materials)
  1010: "Bank", 1020: "Cash / Petty Cash", 1030: "Cheques Issued (uncleared)", 1300: "VAT Input (5%)",
  2000: "Accounts Payable", 2100: "Retention Payable",
  5100: "Materials", 5200: "Contractor 1 - Civil & Steel", 5210: "Contractor 2 - Finishing",
  5220: "Contractor 3 - Aluminium/UPVC/Wood", 5230: "Masonry Contractor", 5300: "Salaried Payroll",
  5400: "Per-Visit Engineers", 5500: "Compliance & Authority Fees"
};
const CATEGORY_TO_EXPENSE = { SUPPLIER: 5100, CONTRACTOR_CIVIL: 5200, CONTRACTOR_FINISHING: 5210,
  CONTRACTOR_ALUM_WOOD: 5220, CONTRACTOR_MASONRY: 5230, SALARIED_PAYROLL: 5300,
  PER_VISIT_ENGINEER: 5400, COMPLIANCE_FEE: 5500 };
const MODE_TO_ACCOUNT = { BANK_TRANSFER: 1010, CHEQUE: 1030, CASH: 1020 };

class Ledger {
  constructor(data) { this.entries = (data && data.entries) || []; this.vouchers = (data && data.vouchers) || []; }
  _post(date, ref, memo, lines) {
    const dr = lines.reduce((a, l) => a + (l.dr || 0), 0), cr = lines.reduce((a, l) => a + (l.cr || 0), 0);
    if (dr !== cr) throw new Error(`Unbalanced entry ${ref}: Dr ${toOMR(dr)} <> Cr ${toOMR(cr)}`);
    this.entries.push({ date, ref, memo, lines: lines.filter(l => l.dr || l.cr) });
  }
  createVoucher({ no, date, payee, category, mode, gross, vat = false, retentionPct = 0, refNo = "", by = "" }) {
    if (!String(no == null ? "" : no).trim()) throw new Error("Voucher number is required");
    if (!payee || !String(payee).trim() || !(gross > 0) || !isFinite(gross)) throw new Error("Payee and gross amount are required");
    this._chkDate(date);
    if (!(category in CATEGORY_TO_EXPENSE)) throw new Error("Unknown category " + category);
    if (!(mode in MODE_TO_ACCOUNT)) throw new Error("Unknown payment mode " + mode);
    if (!(retentionPct >= 0 && retentionPct <= 20)) throw new Error("Retention must be 0-20%");
    if (this.vouchers.some(v => v.no === no)) throw new Error("Duplicate voucher " + no);
    const g = toB(gross), vatB = vat ? Math.round(g * 0.05) : 0, ret = Math.round(g * retentionPct / 100);
    const v = { no, date, payee, category, mode, refNo, gross: g, vat: vatB, retention: ret,
                net: g + vatB - ret, status: "PENDING", history: [{ s: "PENDING", date, by }] };
    this.vouchers.push(v); return v;
  }
  approve(no, date, by = "") {
    this._chkDate(date);
    const v = this._get(no); if (v.status !== "PENDING") throw new Error(`${no} is ${v.status}, cannot approve`);
    this._post(date, no, `Approved: ${v.payee}`, [
      { acct: CATEGORY_TO_EXPENSE[v.category], dr: v.gross }, { acct: 1300, dr: v.vat },
      { acct: 2100, cr: v.retention }, { acct: 2000, cr: v.net }]);
    v.status = "APPROVED"; v.history.push({ s: "APPROVED", date, by }); return v;
  }
  pay(no, date, by = "") {
    this._chkDate(date);
    const v = this._get(no); if (v.status !== "APPROVED") throw new Error(`${no} is ${v.status}, must be APPROVED first`);
    this._post(date, no, `Paid (${v.mode}): ${v.payee}`, [{ acct: 2000, dr: v.net }, { acct: MODE_TO_ACCOUNT[v.mode], cr: v.net }]);
    v.status = "PAID"; v.history.push({ s: "PAID", date, by }); return v;
  }
  _chkDate(d) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d)) || isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d) throw new Error("Date must be a valid YYYY-MM-DD"); }
  voidVoucher(no, date, by = "", reason = "") {
    this._chkDate(date); const v = this._get(no);
    if (v.status === "PAID") throw new Error(`${no} is already PAID and cannot be voided`);
    if (v.status === "VOID") throw new Error(`${no} is already VOID`);
    if (v.status === "APPROVED") { const e = this.entries.find(x => x.ref === no && String(x.memo).startsWith("Approved")); if (e) this._post(date, no, `Void reversal: ${v.payee}`, e.lines.map(l => ({ acct: l.acct, dr: l.cr || 0, cr: l.dr || 0 }))); }
    v.status = "VOID"; v.history.push({ s: "VOID", date, by, reason }); return v;
  }
  _get(no) { const v = this.vouchers.find(x => x.no === no); if (!v) throw new Error("No voucher " + no); return v; }
  balance(acct) { let d = 0, c = 0; this.entries.forEach(e => e.lines.forEach(l => { if (l.acct === acct) { d += l.dr || 0; c += l.cr || 0; } })); return { dr: d, cr: c, net: d - c }; }
  trialBalance() { const out = []; let D = 0, C = 0;
    Object.keys(CHART).forEach(a => { const b = this.balance(+a); if (b.dr || b.cr) { out.push([a, CHART[a], toOMR(b.dr), toOMR(b.cr)]); D += b.dr; C += b.cr; } });
    return { rows: out, totalDr: toOMR(D), totalCr: toOMR(C), balanced: D === C }; }
  overview(budgetOMR) {          // the 6 dashboard tiles the handoff spec requires
    const exp = Object.keys(CATEGORY_TO_EXPENSE).reduce((a, k) => a + this.balance(CATEGORY_TO_EXPENSE[k]).net, 0);
    const cashOut = [1010, 1020, 1030].reduce((a, x) => a - this.balance(x).net, 0);
    const budget = toB(budgetOMR);
    return { budget: toOMR(budget), spent: toOMR(exp), paid: toOMR(cashOut), pending: toOMR(-this.balance(2000).net),
             retention: toOMR(-this.balance(2100).net), balance: toOMR(budget - exp) };
  }
  toCSV() {   // opens in Excel and Google Sheets; BOM keeps Arabic text correct
    const q = s => { let t = String(s == null ? "" : s); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
    const rows = [["Voucher","Date","Payee","Category","Mode","Ref","Gross OMR","VAT OMR","Retention OMR","Net OMR","Status"]];
    this.vouchers.forEach(v => rows.push([v.no, v.date, v.payee, v.category, v.mode, v.refNo, toOMR(v.gross), toOMR(v.vat), toOMR(v.retention), toOMR(v.net), v.status]));
    return "\uFEFF" + rows.map(r => r.map(q).join(",")).join("\r\n");
  }
}
if (typeof module !== "undefined") module.exports = { Ledger, CHART, toB, toOMR };
// expose to other scripts (class/const are not window properties)
window.Ledger = Ledger; window.toOMR = toOMR; window.toB = toB;

