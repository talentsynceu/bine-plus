"""Browser integration tests. All collector requests are intercepted; no live data is sent."""
import json, os, re, sys
from pathlib import Path
from datetime import datetime, timezone
from urllib.parse import urlparse, parse_qs
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / 'index.html').read_text()
ENDPOINT = re.search(r"const STATS_ENDPOINT='([^']+)'", HTML)[1]
ORIGIN = 'https://qa.bine.test/'
TOKEN = 'a' * 64  # Deliberately fake. Requests never leave the test browser.
PREFIX = 'bineplus.visit.v2.'
TODAY = datetime.now(ZoneInfo('Europe/Chisinau')).date().isoformat()
NOW = int(datetime.now(timezone.utc).timestamp() * 1000)

def fixture(id, **values):
    row = dict(id=id, day=TODAY, branch='F43', start=NOW-100000,
        lastActive=NOW-20000, pages={'imunitate':1}, products={'105760':1},
        queries={'alte căutări':1}, starts=1, finished=1, referrals=0,
        handoffs=1, firstMs=10000)
    row.update(values)
    return row

def run(engine='chromium'):
    checks = 0
    def check(value, message):
        nonlocal checks
        assert value, message
        checks += 1
    with sync_playwright() as pw:
        kwargs = {}
        if engine == 'chromium':
            kwargs = {'executable_path':os.environ.get('BINE_QA_CHROMIUM','/tmp/bine-stats-sheet/chromium'),
                      'args':['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process','--disable-gpu','--disable-webgl']}
        browser = getattr(pw,engine).launch(**kwargs)
        context = browser.new_context(viewport={'width':1366,'height':1024}, timezone_id='America/Los_Angeles')
        posts, errors = [], []
        mode = {'accepted':True}
        def route(req):
            if req.request.url.startswith(ORIGIN):
                req.fulfill(status=200, content_type='text/html', body=HTML)
            elif req.request.url.startswith(ENDPOINT):
                if req.request.method == 'POST':
                    posts.append(json.loads(req.request.post_data))
                    req.fulfill(status=200, content_type='application/json',body='{"accepted":true}')
                else:
                    q=parse_qs(urlparse(req.request.url).query)
                    check(bool(re.fullmatch(r'bpReceipt_[a-f0-9]{24}',q['callback'][0])), 'receipt callback format')
                    req.fulfill(status=200,content_type='text/javascript',
                        body=q['callback'][0]+'('+json.dumps({'accepted':mode['accepted']})+');')
            else:
                req.fulfill(status=200, content_type='text/css',body='')
        context.route('**/*',route)
        page=context.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(ORIGIN)
        page.wait_for_timeout(1700)
        check(len(posts)==0,'ordinary website visitors must not be uploaded')
        records=[fixture('qa-1',allergyDetails='PRIVATE MEDICAL NOTE'),
                 fixture('qa-2',starts=0,finished=0,firstMs=20000),
                 fixture('qa-other',branch='F31')]
        page.evaluate('(rows)=>rows.forEach(r=>localStorage.setItem("bineplus.visit.v2."+r.id,JSON.stringify(r)))',records)
        page.goto(ORIGIN+'?filiala=F43#conectare='+TOKEN)
        page.wait_for_function("statsLastSent>0 && !statsSyncBusy")
        check(page.url.endswith('#statistica'),'remove the private activation fragment')
        check(page.locator('#branch').input_value()=='F43','register the requested branch')
        check(len(posts)==1,'one cumulative snapshot at registration')
        packet=posts[-1]
        check(packet['m']==[2,2,1,1,0,2,2,2,2,30],'sum only this branch; preserve weighted timing')
        check(set(packet)=={'v','branch','device','day','m','p','c','active','token','receipt'},'allowed aggregate fields only')
        check('PRIVATE' not in json.dumps(packet) and 'queries' not in packet,'no medical notes or search phrases')
        check(packet['p']=={'105760':2} and packet['c']=={'imunitate':2},'product and category counters')
        check(page.evaluate("dateKey(new Date('2026-12-08T22:30:00Z'))")=='2026-12-09','Chișinău day boundary, independent of browser time zone')
        device=packet['device']
        await_count=len(posts)
        page.evaluate('syncStatistics(false)')
        check(len(posts)==await_count,'skip an unchanged acknowledged snapshot')
        page.locator('[data-sync-stats]').click()
        page.wait_for_function('!statsSyncBusy')
        check(len(posts)==await_count+1 and posts[-1]['m']==packet['m'],'manual heartbeat resends cumulative counters, never increments them')
        page.reload()
        page.wait_for_function('statsLastSent>0 && !statsSyncBusy')
        check(page.evaluate('statsConnection.device')==device,'keep the same device across reloads')
        page.wait_for_timeout(1700)
        mode['accepted']=False
        page.evaluate("(()=>{const r=JSON.parse(localStorage.getItem('bineplus.visit.v2.qa-1'));r.products['105760']++;localStorage.setItem('bineplus.visit.v2.qa-1',JSON.stringify(r));})()")
        old_ack=page.evaluate("localStorage.getItem(ACK_KEY)")
        page.evaluate('syncStatistics(false)')
        check(page.evaluate('statsSyncState')=='waiting','unconfirmed opaque POST must stay pending')
        check(page.evaluate('localStorage.getItem(ACK_KEY)')==old_ack,'never acknowledge an unconfirmed send')
        mode['accepted']=True
        page.evaluate('syncStatistics(false)')
        check(page.evaluate('statsSyncState')=='sent' and posts[-1]['p']['105760']==3,'retry pending data successfully')
        context.set_offline(True)
        before=len(posts)
        page.evaluate('syncStatistics(true)')
        check(page.evaluate('statsSyncState')=='waiting' and len(posts)==before,'offline data is retained')
        context.set_offline(False)
        page.wait_for_function("statsSyncState==='sent' && !statsSyncBusy")
        check(len(posts)>before,'reconnect triggers a retry')
        page.locator('#branch').fill('F31');page.locator('[data-branch]').click()
        before=len(posts);page.evaluate('syncStatistics(true)')
        check(len(posts)==before and page.locator('[data-sync-stats]').count()==0,'do not send another branch under the old credential')
        page.locator('#branch').fill('F43');page.locator('[data-branch]').click()
        for width in [375,768,1024,1366]:
            page.set_viewport_size({'width':width,'height':1024})
            for lang in ['ro','ru','en']:
                page.evaluate('(lang)=>{state.lang=lang;render(false)}',lang)
                panel=page.locator('.stats-sync')
                check(panel.is_visible() and page.locator('[data-sync-stats]').is_visible(),f'sync controls at {width}/{lang}')
                box=panel.bounding_box()
                check(box['x']>=0 and box['x']+box['width']<=width+1,f'sync panel fits {width}/{lang}')
        page.evaluate("state.lang='ro';nav('acasa')")
        page.locator('.featured [data-goal="somn"]').click()
        page.locator('[data-qa="M"]').click()
        page.locator('[data-adult-band="18–50"]').click()
        page.locator('[data-qa="allergy-no"]').click()
        page.locator('[data-qa="next"]').first.click()
        page.locator('[data-condition="none"]').check()
        page.locator('[data-qa="next"]').first.click()
        page.locator('.rec-menu summary').click()
        page.locator('.rec-menu [data-browse-all]').click()
        page.locator('a[href="#categorie-imunitate"]').first.click()
        page.locator('a[href="#produs-105760"]').first.click()
        page.evaluate('syncStatistics(false)')
        check(posts[-1]['p']['105760']==4 and posts[-1]['c']['imunitate']==3,'real category and product UI clicks are counted')
        check(not errors,'no JavaScript page errors: '+repr(errors))
        browser.close()
    print(json.dumps({'browser':engine,'assertions':checks,'network':'mock collector only'}))

if __name__=='__main__':run(sys.argv[1] if len(sys.argv)>1 else 'chromium')
