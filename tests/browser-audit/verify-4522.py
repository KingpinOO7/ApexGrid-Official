import subprocess,time,json,os,shutil,sys,urllib.request
from playwright.sync_api import sync_playwright
VIEW=sys.argv[1]; R='/home/claude/w/ApexGrid_v4_5_22'; D='/home/claude/run5'+VIEW; S=R+'/evidence/4.5.22'; os.makedirs(S,exist_ok=True)
shutil.rmtree(D,ignore_errors=True); os.makedirs(D)
srv=subprocess.Popen(['node','server.js'],cwd=R,env=dict(os.environ,PORT='8095' if VIEW=='desktop' else '8094',DATA_DIR=D,BACKUP_DIR=D+'b'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(3)
b='http://127.0.0.1:'+('8095' if VIEW=='desktop' else '8094')
urllib.request.urlopen(urllib.request.Request(b+'/api/setup',data=json.dumps({'name':'Zafer','username':'admin','password':'Admin#1234'}).encode(),headers={'Content-Type':'application/json'},method='POST'))
def shot(pg,n):
    try: pg.screenshot(path=f'{S}/{VIEW}-{n}.png',timeout=25000,animations='disabled')
    except Exception: print('shot fail',n)
with sync_playwright() as p:
    br=p.chromium.launch(args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    vp={'width':1440,'height':900} if VIEW=='desktop' else {'width':390,'height':844}
    ctx=br.new_context(viewport=vp,**({} if VIEW=='desktop' else {'is_mobile':True,'has_touch':True}))
    ctx.route('**/*',lambda r: r.abort() if not r.request.url.startswith('http://127.0.0.1') and r.request.url[:5] not in ('data:','blob:') else r.continue_())
    pg=ctx.new_page(); pg.set_default_timeout(60000); bad=[]; errs=[]
    pg.on('response',lambda r: bad.append(f'{r.status} {r.url}') if r.status>=400 else None)
    pg.on('pageerror',lambda e: errs.append(str(e)[:150]))
    pg.goto(b+'/'); pg.wait_for_selector('#erp-login .lg-card')
    if VIEW=='phone': pg.add_style_tag(content='*,*::before,*::after{animation:none!important;transition:none!important}')
    pg.fill('#lg-user','admin'); pg.fill('#lg-pass','Admin#1234')
    with pg.expect_navigation(): pg.click('#lg-go',force=True)
    pg.wait_for_function('window.__erpBooted===true',timeout=90000); pg.wait_for_timeout(2500)
    def tab(t): pg.evaluate("t=>document.querySelector('.nav-tab[data-tab=\"'+t+'\"]').click()",t); pg.wait_for_timeout(1500)
    shot(pg,'1-dashboard')
    print('voucher note:',pg.evaluate("(document.querySelector('.ck-note.mono')||{}).textContent"))
    tab('accounts'); print('spent card:',pg.evaluate("[...document.querySelectorAll('*')].filter(e=>e.children.length==0&&/Total Spent/.test(e.textContent)).map(e=>e.parentElement.innerText.replace(/\\n/g,' '))[0]"))
    print('BAC:',pg.evaluate("[...document.querySelectorAll('*')].filter(e=>e.children.length==0&&/3D BOQ budget/.test(e.textContent)).map(e=>e.parentElement.innerText.replace(/\\n/g,' '))[0]"))
    shot(pg,'2-accounts')
    tab('site'); pg.evaluate("document.getElementById('erp-letterhead-preview').scrollIntoView()"); pg.wait_for_timeout(800)
    print('dup block visible:',pg.evaluate("[...document.querySelectorAll('.erp-dup-hide')].map(e=>getComputedStyle(e).display)"))
    shot(pg,'3-material-requisition-sheet')
    for t in ['workforce','assets']: tab(t)
    shot(pg,'4-assets')
    # users form: Workforce / Assets tab can be saved
    tab('users'); pg.wait_for_timeout(800); shot(pg,'5-users')
    print('bad responses:',list(dict.fromkeys(bad)),'page errors:',errs[:3])
    br.close()
srv.terminate()
