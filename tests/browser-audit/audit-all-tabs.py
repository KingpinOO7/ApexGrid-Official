import subprocess, time, json, os, sys, urllib.request, shutil
from playwright.sync_api import sync_playwright
ROOT='/home/claude/w/ApexGrid_v4_5_21'; D='/home/claude/run'; B='/home/claude/runb'; S='/home/claude/shots'
shutil.rmtree(D,ignore_errors=True); shutil.rmtree(B,ignore_errors=True); os.makedirs(D); os.makedirs(B)
env=dict(os.environ,PORT='8099',DATA_DIR=D,BACKUP_DIR=B)
srv=subprocess.Popen(['node','server.js'],cwd=ROOT,env=env,stdout=open('/home/claude/server.log','w'),stderr=subprocess.STDOUT)
time.sleep(3)
base='http://127.0.0.1:8099'
req=urllib.request.Request(base+'/api/setup',data=json.dumps({'name':'Zafer','username':'admin','password':'Admin#1234'}).encode(),headers={'Content-Type':'application/json'},method='POST')
try: print('setup',urllib.request.urlopen(req).status)
except Exception as e: print('setup err',e)
report={}
def shot(pg,path):
    for i in range(2):
        try: pg.screenshot(path=path,timeout=25000,animations='disabled'); return True
        except Exception as e: print('shot fail',path,str(e)[:60])
    return False
with sync_playwright() as p:
    br=p.chromium.launch(args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    VIEW=sys.argv[1]
    for vn,vp,extra in [x for x in [('desktop',{'width':1440,'height':900},{}),('phone',{'width':390,'height':844},{'is_mobile':True,'has_touch':True,'device_scale_factor':1})] if x[0]==VIEW]:
        ctx=br.new_context(viewport=vp,**extra)
        ctx.route('**/*',lambda r: r.abort() if not r.request.url.startswith('http://127.0.0.1') and not r.request.url.startswith('data:') and not r.request.url.startswith('blob:') else r.continue_())
        pg=ctx.new_page(); pg.set_default_timeout(60000)
        errs=[]; bad=[]
        pg.on('pageerror',lambda e: errs.append('PE '+str(e)[:200]))
        pg.on('console',lambda m: errs.append('CE '+m.text[:200]) if m.type=='error' else None)
        pg.on('response',lambda r: bad.append(f'{r.status} {r.url}') if r.status>=400 else None)
        pg.on('requestfailed',lambda r: bad.append('FAILED '+r.url[:120]) if r.url.startswith('http://127.0.0.1') else None)
        pg.goto(base+'/'); pg.wait_for_selector('#erp-login .lg-card')
        if vn=='phone': pg.add_style_tag(content='*,*::before,*::after{animation:none!important;transition:none!important}')
        shot(pg,f'{S}/{vn}-00-login.png')
        pg.fill('#lg-user','admin'); pg.fill('#lg-pass','Admin#1234')
        with pg.expect_navigation(): pg.click('#lg-go',force=True)
        try: pg.wait_for_function('window.__erpBooted===true',timeout=90000)
        except Exception as e: print(vn,'boot timeout')
        pg.wait_for_timeout(3000)
        tabs=pg.evaluate("[...document.querySelectorAll('.nav-tab')].map(b=>b.dataset.tab)")
        print(vn,'tabs',len(tabs),tabs)
        res={}
        for t in tabs:
            pg.evaluate("t=>{const b=document.querySelector('.nav-tab[data-tab=\"'+t+'\"]'); if(b) b.click();}",t)
            pg.wait_for_timeout(1200)
            m=pg.evaluate("()=>({sh:document.documentElement.scrollHeight,ih:innerHeight,sw:document.documentElement.scrollWidth,iw:innerWidth,canvas:document.querySelectorAll('canvas').length})")
            res[t]=m
            shot(pg,f'{S}/{vn}-{t}.png'); print(vn,t,m,flush=True)
        report[vn]={'tabs':res,'errors':errs[:15],'bad':list(dict.fromkeys(bad))[:15]}
        ctx.close()
    br.close()
srv.terminate()
json.dump(report,open(f'/home/claude/report-{VIEW}.json','w'),indent=1)
print(json.dumps(report,indent=1)[:5000])
