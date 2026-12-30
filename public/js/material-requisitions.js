/* Multi-item office requisition submission and Owner/Admin decision inbox. */
(function (w,d) {
  'use strict';
  var $ = function (id) { return d.getElementById(id); };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]); }); }
  function note(t) { var n=$('office-mr-note'); if(n) n.textContent=t||''; }
  function collect() {
    var lines=[], name=$('erp-mr-item'), qty=$('erp-mr-qty');
    if(name && name.value.trim() && qty && qty.value.trim()) {
      var q=Number(String(qty.value).trim().replace(/[^0-9.\-]/g,''));
      var unit=(String(qty.value).trim().match(/[A-Za-z][A-Za-z0-9³²/_-]*/g)||[]).pop()||'';
      lines.push({name:name.value.trim(),qty:q,unit:unit});
    }
    var extra=$('erp-mr-extra-lines'); if(extra) extra.querySelectorAll('.erp-form-grid').forEach(function(row){
      var n=row.querySelector('[data-mr-extra="item"]'), u=row.querySelector('[data-mr-extra="unit"]'), q=row.querySelector('[data-mr-extra="qty"]');
      if(n && n.value.trim() && q && q.value.trim()) lines.push({name:n.value.trim(),unit:u?u.value.trim():'',qty:Number(q.value)});
    });
    return lines;
  }
  function refresh() {
    var body=$('office-mr-tbody'); if(!body) return Promise.resolve();
    body.innerHTML='<tr><td colspan="7" class="empty-state">Loading requisitions…</td></tr>';
    return fetch('/api/material-requisitions?building='+encodeURIComponent(w.ERPBuilding||'b1'),{credentials:'same-origin'}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Could not load requisitions');return j;});}).then(function(j){
      var rows=j.requests||[], users=j.approverUsers||[]; body.innerHTML=rows.length?rows.map(function(r){var items=(r.items||[]).map(function(i){return esc(i.name)+' · '+esc(i.qty)+' '+esc(i.unit||'');}).join('<br>'); var actions=''; if(r.status==='Pending' && r.canApprove) actions='<button class="btn btn-primary" data-mr-decision="Approved" data-id="'+esc(r.id)+'">Approve</button> <button class="btn" data-mr-decision="Rejected" data-id="'+esc(r.id)+'">Reject</button>'; if(r.status==='Pending' && j.canAssign) actions+='<div style="display:flex;gap:4px;margin-top:5px"><select class="select-input" data-mr-approver="'+esc(r.id)+'"><option value="">Assign approver…</option>'+users.map(function(u){return '<option value="'+esc(u.id)+'" '+(r.approverId===u.id?'selected':'')+'>'+esc(u.name)+' · '+esc(u.role)+'</option>';}).join('')+'</select><button class="btn" data-mr-assign="'+esc(r.id)+'">Assign</button></div>'; if(r.status!=='Pending') actions=esc(r.decidedBy||''); return '<tr><td class="mono">'+esc(r.id)+'</td><td>'+esc((r.createdAt||'').replace('T',' ').slice(0,16))+'</td><td>'+items+'</td><td>'+esc((r.stage==='stage2Floors'?'Stage 2 — Finishing':'Stage 1 — Civil')+' · '+(r.floor||''))+'</td><td>'+esc(r.createdBy||'')+'<br><small>Approver: '+esc(r.approverName||'Not assigned')+'</small></td><td>'+esc(r.status||'Pending')+'</td><td style="white-space:nowrap">'+(actions|| (r.status==='Pending'?'Waiting for assigned approver':'—'))+'</td></tr>';}).join(''):'<tr><td colspan="7" class="empty-state">No material requisitions have been submitted.</td></tr>';
      note('Showing '+rows.length+' requisition(s). Approval does not increase stock; stock is updated only when a delivery is received.');
    }).catch(function(e){body.innerHTML='<tr><td colspan="7" class="empty-state">'+esc(e.message)+'</td></tr>';note('Sign in with an authorised account to view requisitions.');});
  }
  function submit() {
    var items=collect(); if(!items.length) { note('Enter at least one material name and positive quantity.'); return; }
    var floor=$('erp-mr-floor'); var btn=$('erp-submit-mr-btn'); if(btn)btn.disabled=true;
    fetch('/api/material-requisitions',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:items,floor:floor?floor.value:'',stage:$('erp-mr-stage')?$('erp-mr-stage').value:'stage1Floors',building:w.ERPBuilding||'b1',notes:''})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Submission failed');return j;});}).then(function(j){note('Submitted '+j.request.id+'. Owner/Admin can assign its approver.');return refresh();}).catch(function(e){note(e.message);}).finally(function(){if(btn)btn.disabled=false;});
  }
  function decide(id,status) {
    return fetch('/api/material-requisitions',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,status:status,building:w.ERPBuilding||'b1'})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Decision failed');return j;});}).then(function(){note('Requisition '+status.toLowerCase()+'.');return refresh();});
  }
  function assign(id, approverId){return fetch('/api/material-requisitions',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'assign',id:id,approverId:approverId,building:w.ERPBuilding||'b1'})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Assignment failed');return j;});}).then(function(){note('Approver assigned.');return refresh();});}
  function bodySelect(id){return d.querySelector('[data-mr-approver="'+String(id).replace(/"/g,'')+'"]');}
  function init(){if(!$('office-mr-tbody'))return; $('erp-submit-mr-btn')?.addEventListener('click',submit); $('office-mr-refresh')?.addEventListener('click',refresh); $('office-mr-tbody').addEventListener('click',function(ev){var a=ev.target.closest&&ev.target.closest('[data-mr-assign]');if(a){var sel=bodySelect(a.dataset.mrAssign);if(!sel||!sel.value){note('Choose an approver first.');return;}a.disabled=true;assign(a.dataset.mrAssign,sel.value).catch(function(e){note(e.message);}).finally(function(){a.disabled=false;});return;}var b=ev.target.closest&&ev.target.closest('[data-mr-decision]');if(!b)return;b.disabled=true;decide(b.dataset.id,b.dataset.mrDecision).catch(function(e){note(e.message);}).finally(function(){b.disabled=false;});}); var tab=d.querySelector('.nav-tab[data-tab="site"]');if(tab)tab.addEventListener('click',refresh);d.addEventListener('visibilitychange',function(){if(!d.hidden)refresh();});w.setInterval(function(){if(!d.hidden&&w.navigator.onLine)refresh();},30000);refresh();}
  if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',init);else init();
})(window,document);
