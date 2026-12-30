/* Explicit conversions from Stock Items Register units to the fixed BOQ summary units. */
(function (root) {
  'use strict';
  function toStockQty(id, unit, qty) {
    var u = String(unit || '').toLowerCase().replace(/[\s._-]/g, ''), n = Number(qty) || 0;
    if (id === 'rebar') return ['kg','kgs','kilogram','kilograms'].includes(u) ? n / 1000 : ['tonne','tonnes','t','mt'].includes(u) ? n : null;
    if (id === 'concrete' || id === 'sand') return ['m3','m³','cubicmeter','cubicmeters'].includes(u) ? n : null;
    if (id === 'cement') return ['bag','bags'].includes(u) ? n : ['kg','kgs','kilogram','kilograms'].includes(u) ? n / 50 : null;
    if (id === 'blocks' || id === 'windows' || id === 'doors') return ['pc','pcs','piece','pieces','no','nos','unit','units'].includes(u) ? n : null;
    if (id === 'tiles') return ['m2','m²','sqm','squaremeter','squaremeters'].includes(u) ? n : null;
    if (id === 'paint') return ['l','lt','liter','liters','litre','litres'].includes(u) ? n : ['ml','milliliter','milliliters','millilitre','millilitres'].includes(u) ? n / 1000 : null;
    if (id === 'conduit') return ['m','meter','meters','metre','metres'].includes(u) ? n : null;
    return null;
  }
  function inferBoqCategory(name) {
    var s = String(name || '');
    var rules = [
      ['doors', /door/i], ['windows', /window|alumin/i], ['blocks', /block/i],
      ['tiles', /tile/i], ['paint', /paint/i], ['conduit', /conduit|pipe|cable|piping/i],
      ['cement', /\bcement\b/i], ['concrete', /ready.?mix|concrete(?!\s*blocks?)/i],
      ['rebar', /rebar|reinforc|steel/i], ['sand', /sand/i]
    ];
    for (var i = 0; i < rules.length; i++) if (rules[i][1].test(s)) return rules[i][0];
    return '';
  }
  root.InventoryUnits = { toStockQty: toStockQty, inferBoqCategory: inferBoqCategory };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.InventoryUnits;
})(typeof window !== 'undefined' ? window : globalThis);
