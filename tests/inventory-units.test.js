'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../public/js/inventory-units.js');
test('rebar kg converts to tonnes and tonne remains tonnes',()=>{assert.equal(U.toStockQty('rebar','kg',1250),1.25);assert.equal(U.toStockQty('rebar','tonnes',2.5),2.5);});
test('cement kg converts to 50kg bags and bags remain bags',()=>{assert.equal(U.toStockQty('cement','kg',250),5);assert.equal(U.toStockQty('cement','bags',10),10);});
test('volume, area, length and count units are accepted only for compatible BOQ groups',()=>{assert.equal(U.toStockQty('concrete','m³',12),12);assert.equal(U.toStockQty('tiles','m2',25),25);assert.equal(U.toStockQty('conduit','metres',80),80);assert.equal(U.toStockQty('blocks','pcs',100),100);assert.equal(U.toStockQty('concrete','pcs',100),null);assert.equal(U.toStockQty('rebar','pcs',100),null);});
test('paint litres and millilitres convert to litres',()=>{assert.equal(U.toStockQty('paint','ml',1500),1.5);assert.equal(U.toStockQty('paint','litres',2),2);});

test('BOQ category inference assigns overlapping material names to one most-specific category',()=>{assert.equal(U.inferBoqCategory('Steel door frame'),'doors');assert.equal(U.inferBoqCategory('Aluminium window frame'),'windows');assert.equal(U.inferBoqCategory('Concrete blocks'),'blocks');assert.equal(U.inferBoqCategory('Reinforcement steel bar'),'rebar');assert.equal(U.inferBoqCategory('Unknown item'),'');});
