globalThis.window = globalThis;
const test = require('node:test'); const assert = require('node:assert');
const { Ledger } = require('../public/js/accounting.js');
const L = new Ledger({});
L.createVoucher({ no: 'PV-1', date: '2026-12-01', payee: 'Al Maha', category: 'SUPPLIER', mode: 'BANK_TRANSFER', gross: 1000, vat: true });
L.approve('PV-1', '2026-12-02'); L.pay('PV-1', '2026-12-03');
globalThis.MuscatERP = { getLedger: () => L };
const A = require('../public/js/accounts-pro.js');
test('receipt posts Dr bank Cr income', () => {
  A._reset(); A.addReceipt({ no: 'RV-1', date: '2026-12-05', from: 'Client', acct: 4000, mode: 'Bank', amount: '500.000' });
  assert.strictEqual(A.ledgerOf(4000).closing, -500000);
  assert.strictEqual(A.ledgerOf(1010).closing, 500000 - 1050000);
});
test('trial balance stays balanced with vouchers, receipts and journals', () => {
  A.addJournal({ date: '2026-12-06', memo: 'Opening capital', lines: [{ acct: 1010, dr: 100 }, { acct: 3000, cr: 100 }] });
  assert.ok(A.trial().ok);
});
test('unbalanced journal rejected', () => { assert.throws(() => A.addJournal({ date: '2026-12-06', memo: 'x', lines: [{ acct: 1010, dr: 10 }, { acct: 3000, cr: 9 }] }), /Not balanced/); });
test('duplicate receipt and bad amount rejected', () => {
  assert.throws(() => A.addReceipt({ no: 'RV-1', date: '2026-12-05', from: 'C', acct: 4000, mode: 'Bank', amount: '5' }), /Duplicate/);
  assert.throws(() => A.addReceipt({ no: 'RV-9', date: '2026-12-05', from: 'C', acct: 4000, mode: 'Bank', amount: '-5' }), /more than zero/);
});
test('add account and use it', () => { A.addAccount('1040', 'Petty Bank 2', 'Asset'); assert.strictEqual(A.chart()[1040], 'Petty Bank 2'); assert.throws(() => A.addAccount('1040', 'x', 'Asset'), /exists/); });
test('P&L and balance sheet balance', () => {
  const p = A.pnl(); assert.strictEqual(p.ti, 500000); const s = A.balanceSheet('2026-12-31'); assert.strictEqual(s.check, 0);
});
test('bank reconciliation reaches zero difference', () => {
  const r = A.recon(); A.bankBook().forEach(x => { A.D.bank.cleared[x.key] = true; });
  const book = A.recon().bookBal; A.D.bank.closing = book; assert.strictEqual(A.recon().diff, 0);
  A.D.bank.closing = book + 1000; assert.strictEqual(A.recon().diff, 1000);
});
