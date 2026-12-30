const path=require('path'),os=require('os'),fs=require('fs');const {chromium}=require('playwright');
const root=path.join(__dirname,'..');const {createApp}=require(path.join(root,'server.js'));
(async()=>{const t=fs.mkdtempSync(os.tmpdir()+'/s-');const app=createApp({dataDir:t+'/d',backupDir:t+'/b'});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${app.server.address().port}/`;const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{});let bad=0;
const sizes=[[1024,768],[1280,720],[1280,1024],[1366,768],[1440,900],[1536,864],[1600,900],[1920,1080],[2560,1080],[2560,1440],[3440,1440],[3840,2160],[1080,1920]];
for(const rtl of [false,true]) for(const [w,h] of sizes){const c=await b.newContext({viewport:{width:w,height:h}});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route(/^https?:\/\/(?!127)/,r=>r.abort());await p.goto(base);await p.waitForFunction(()=>window.__erpBooted);await p.waitForTimeout(5200);
if(rtl){await p.click('#erp-rtl-btn');await p.waitForTimeout(700);}
for(const d of ['progress','overview','trends','charts','calendar','site']){await p.click(`[data-deck="${d}"]`);await p.waitForTimeout(250);
const r=await p.evaluate(()=>{const de=document.documentElement;window.scrollTo(500,500);const sc=[scrollX,scrollY];const W=innerWidth,H=innerHeight;
const out=[];document.querySelectorAll('#cockpit button,#cockpit .ck-panel,#cockpit .viewport-card,.ck-deck,.nav-tab,.topbar button,.topbar select').forEach(e=>{const q=e.getBoundingClientRect();if(!q.width||getComputedStyle(e).visibility==='hidden')return;if(q.right>W+1.5||q.bottom>H+1.5||q.left<-1.5||q.top<-1.5)out.push(e.id||e.className||e.textContent)});
const clip=[];document.querySelectorAll('#cockpit .ck-body,#cockpit .floor-stack,#ck-project,.ck-page>.glass-card,.ck-page .ov-tile').forEach(e=>{if(e.offsetParent&&e.scrollHeight>e.clientHeight+3)clip.push((e.id||e.parentElement.id||e.textContent.slice(0,20))+' '+(e.scrollHeight-e.clientHeight))});
document.querySelectorAll('.floor-mini-card').forEach(e=>{const n=e.querySelector('.floor-mini-name');if(e.offsetHeight<15||n.offsetHeight>e.clientHeight+1)clip.push('floor-row '+e.offsetHeight)});
return{sc,sw:de.scrollWidth-W,sh:de.scrollHeight-H,out:[...new Set(out)].slice(0,6),clip}});
const ok=!r.sc[0]&&!r.sc[1]&&!r.out.length&&!r.clip.length&&!errs.length;if(!ok){bad++;console.log(w,h,rtl?'AR':'EN',d,JSON.stringify(r),errs.slice(0,2))}
}
await c.close()}
console.log('layout problems:',bad,'of',sizes.length*12);process.exitCode=bad?1:0;await b.close();app.server.close()})();
