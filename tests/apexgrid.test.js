const test = require('node:test'); const assert = require('node:assert');
const A = require('../public/js/apexgrid.js');
const cases = [
  ['set floor 3 to 60%', { intent: 'setProgress', floor: 'FLOOR 3', value: 60 }],
  ['update floor three to sixty percent', { intent: 'setProgress', floor: 'FLOOR 3', value: 60 }],
  ['set GF stage 2 to 80', { intent: 'setProgress', floor: 'GROUND FLOOR', value: 80, stage: 2 }],
  ['make penthouse 0%', { intent: 'setProgress', floor: 'FLOOR 8', value: 0 }],
  ['ضع الطابق ٣ على ٦٠%', { intent: 'setProgress', floor: 'FLOOR 3', value: 60, lang: 'ar' }],
  ['حدث الدور الارضي المرحلة الثانية الى 80', { intent: 'setProgress', floor: 'GROUND FLOOR', value: 80, stage: 2 }],
  ['status of floor 2', { intent: 'floorStatus', floor: 'FLOOR 2' }],
  ['حالة الطابق 2', { intent: 'floorStatus', floor: 'FLOOR 2', lang: 'ar' }],
  ['budget status', { intent: 'budget' }], ['حالة الميزانية', { intent: 'budget', lang: 'ar' }],
  ['stock', { intent: 'stock' }], ['low stock', { intent: 'stock', low: true }], ['المواد الناقصة', { intent: 'stock', low: true }], ['المخزون', { intent: 'stock', lang: 'ar' }],
  ['order cement', { intent: 'order' }], ['اطلب اسمنت', { intent: 'order', lang: 'ar' }],
  ['blueprint', { intent: 'view', view: 'blueprint' }], ['show hologram view', { intent: 'view', view: 'hologram' }], ['live progress', { intent: 'view', view: 'progress' }], ['complete', { intent: 'view', view: 'complete' }],
  ['مخطط', { intent: 'view', view: 'blueprint' }], ['عرض هولوجرام', { intent: 'view', view: 'hologram' }],
  ['show front view', { intent: 'camera', cam: 'front' }], ['top view', { intent: 'camera', cam: 'top' }],
  ['open accounts', { intent: 'tab', tab: 'accounts' }], ['افتح الحسابات', { intent: 'tab', tab: 'accounts' }], ['open inventory', { intent: 'tab', tab: 'site' }],
  ['help', { intent: 'help' }], ['مساعدة', { intent: 'help' }], ['blah blah', { intent: 'unknown' }]
];
for (const [t, exp] of cases) test('parse: ' + t, () => { const r = A.parse(t); for (const k in exp) assert.strictEqual(r[k], exp[k], t + ' -> ' + k + ' got ' + JSON.stringify(r)); });
test('number words', () => { assert.strictEqual(A.wordsToDigits('twenty five'), '25'); assert.strictEqual(A.wordsToDigits('خمسه وعشرين'), '25'); });

// ---- v4.5.4: small talk, typos, ERP help ----
const chat = [
  ['how are you', /I'm good, what about you\? How can I help you today\?/], ['How are you doing today?', /I'm good/], ['kaise ho', /I'm good/], ['كيف حالك', /بخير/],
  ['hello', /Hello! How can I help/], ['good morning', /Good morning! How can I help/], ['hi', /How can I help you today/], ['नमस्ते', /How can I help/],
  ["i'm fine", /Glad to hear/], ['thanks', /welcome/i], ['thank you very much', /welcome/i], ['bye', /Goodbye/], ['who are you', /Apexgrid/], ['tell me a joke', /^.{25,}/],
  ['what time is it', /Muscat/], ['what is retention', /Retention/], ['what is bank reconciliation', /Reconciliation|reconciliation/], ['how do I add a product', /Inventory/], ['how to update progress', /set floor/],
];
for (const [t, re] of chat) test('chat: ' + t, () => { const r = A.handle(t); assert.match(r.reply, re, t + ' -> ' + r.reply); });
test('typos still reach ERP intents', () => {
  assert.strictEqual(A.parse(A.fixTypos('bugdet status')).intent, 'budget'); assert.strictEqual(A.parse(A.fixTypos('shwo blueprnt view')).intent, 'view');
});
test('unknown words get an honest fallback, not silence', () => { const r = A.handle('purple elephants dance'); assert.match(r.reply, /did not quite get that/); });
test('loose ERP sentence gets guidance', () => { const r = A.handle('i want to see the money we spent'); assert.ok(r.reply.length > 20); });
