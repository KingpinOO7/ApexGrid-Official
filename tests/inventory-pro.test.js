globalThis.window = globalThis;
const test = require('node:test'); const assert = require('node:assert'); const I = require('../public/js/inventory-pro.js');
test('add many products with quantity', () => {
  I._reset(); const r = I.addMany('Binding wire, kg, 120, 30, 0.850\nPVC pipe 4 inch, pcs, 40, 10, 2.400\nSand, m3, 0, 5, 7');
  assert.strictEqual(r.added.length, 3); assert.strictEqual(r.bad.length, 0); assert.strictEqual(I.items().length, 3);
});
test('receive and issue change quantity; cannot issue more than stock', () => {
  const w = I.find('Binding wire'.length && I.items()[0].id); I.move(w.id, 'IN', 20); assert.strictEqual(w.qty, 140); I.move(w.id, 'OUT', 40); assert.strictEqual(w.qty, 100);
  assert.throws(() => I.move(w.id, 'OUT', 1000), /Only 100/);
});
test('status and totals', () => {
  const t = I.totals(); assert.strictEqual(t.items, 3); assert.strictEqual(t.out, 1);   // Sand qty 0
  const p = I.items()[1]; I.move(p.id, 'OUT', 31); assert.strictEqual(I.status(p), 'Low');
  assert.ok(Math.abs(I.totals().value - (100 * 0.85 + 9 * 2.4)) < 1e-9);
});
test('duplicates and bad numbers rejected', () => { assert.throws(() => I.addItem({ name: 'sand', unit: 'm3' }), /already exists/); assert.throws(() => I.addItem({ name: 'Cable', qty: -3 }), /zero or more/); });

test('archiving retains movement history and does not reuse the product code', () => { I._reset(); const first = I.addItem({ name:'Safety gloves', qty:10 }); I.move(first.id,'OUT',2,'Issued to site'); assert.equal(I.remove(first.id),true); assert.equal(I.items().length,0); assert.equal(I.D.moves.length,2); assert.equal(I.D.items[0].active,false); const second=I.addItem({name:'Safety boots'}); assert.notEqual(second.code,first.code); assert.throws(()=>I.move(first.id,'OUT',1),/Active item/); });
test('legacy opening quantities and snapshot differences are reconciled without duplicate movements', () => {
  let stored = JSON.stringify({items:[
    {id:'legacy-1',code:'OLD001',name:'Legacy cement',unit:'bags',qty:12,min:2,price:1,active:true},
    {id:'legacy-2',code:'OLD002',name:'Legacy steel',unit:'kg',qty:8,min:1,price:1,active:true}
  ],moves:[{date:'2026-12-01',id:'legacy-2',type:'IN',qty:5,note:'Old receipt'}]});
  globalThis.ErpStore = { kv:{ getItem:()=>stored, setItem:(key,value)=>{stored=value;} } };
  I.load();
  assert.equal(I.D.moves.length,3);
  assert.equal(I.D.moves[0].note,'Old receipt');
  assert.equal(I.D.moves[1].type,'IN'); assert.equal(I.D.moves[1].qty,12);
  assert.equal(I.D.moves[2].type,'IN'); assert.equal(I.D.moves[2].qty,3);
  I.load();
  assert.equal(I.D.moves.length,3,'reloading the same legacy snapshot does not duplicate reconciliation movements');
  I.save();
  const persisted = JSON.parse(stored);
  assert.equal(persisted.moves.length,3,'the reconciliation is persisted with the next normal stock save');
  delete globalThis.ErpStore;
});
test('remote stock movement persists its idempotency key across a reload and refresh failure', async () => {
  const modulePath=require.resolve('../public/js/inventory-pro'), oldModule=require.cache[modulePath], oldApi=globalThis.InventoryPro;
  const oldStore=globalThis.ErpStore, oldFetch=globalThis.fetch, oldBuilding=globalThis.ERPBuilding, oldSession=globalThis.sessionStorage;
  let stored='', refreshFails=true, serverQty=0, serverMoves=[], seenIds=[];
  const session={}; globalThis.sessionStorage={getItem:k=>session[k]||null,setItem:(k,v)=>{session[k]=v;},removeItem:k=>{delete session[k];}};
  globalThis.ERPBuilding='b2';
  globalThis.ErpStore={mode:'server',kv:{getItem:()=>stored,setItem:(k,v)=>{stored=v;}},refresh:async key=>{assert.equal(key,'b2__erp_inventory_pro'); if(refreshFails){refreshFails=false; throw new Error('temporary refresh failure');} return true;}};
  globalThis.fetch=async (url,options)=>{
    assert.equal(url,'/api/inventory/move'); const body=JSON.parse(options.body); seenIds.push(body.movementId);
    const db=JSON.parse(stored); const item=db.items.find(x=>x.id===body.itemId);
    const existing=serverMoves.find(x=>x.movementId===body.movementId);
    if(!existing){serverQty+=body.qty;serverMoves.push({movementId:body.movementId,id:item.id,type:body.type,qty:body.qty});}
    item.qty=serverQty; db.moves=serverMoves; stored=JSON.stringify(db);
    return {ok:true,status:existing?200:201,json:async()=>({item,duplicate:!!existing})};
  };
  try {
    I._reset(); const item=I.addItem({name:'Remote cement',unit:'bags',qty:5}); serverQty=5;
    await assert.rejects(I.moveRemote(item.id,'IN',3,'Delivery'),/temporary refresh failure/);
    delete require.cache[modulePath]; const Reloaded=require('../public/js/inventory-pro'); Reloaded.load();
    const result=await Reloaded.moveRemote(item.id,'IN',3,'Delivery');
    assert.equal(result.qty,8);
    assert.equal(serverMoves.length,1,'retry does not create a second server movement');
    assert.equal(seenIds[0],seenIds[1],'the retry reuses the same idempotency key after reload');
    assert.equal(Object.keys(session).length,0,'successful retry clears the saved pending movement');
  } finally {
    delete require.cache[modulePath]; if(oldModule) require.cache[modulePath]=oldModule;
    globalThis.InventoryPro=oldApi;
    if(oldStore===undefined) delete globalThis.ErpStore; else globalThis.ErpStore=oldStore;
    if(oldFetch===undefined) delete globalThis.fetch; else globalThis.fetch=oldFetch;
    if(oldBuilding===undefined) delete globalThis.ERPBuilding; else globalThis.ERPBuilding=oldBuilding;
    if(oldSession===undefined) delete globalThis.sessionStorage; else globalThis.sessionStorage=oldSession;
  }
});
