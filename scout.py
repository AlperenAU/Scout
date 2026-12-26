"""Scout — local job search dashboard. Python 3.10+, standard library."""
import json, sqlite3, sys, os, time, threading, webbrowser, subprocess, hashlib
from contextlib import contextmanager
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
from urllib.request import urlopen
from datetime import date
import feeds, alert_mail, cv_reader, tracker

HERE=Path(__file__).resolve().parent
DATA=Path(os.environ.get('SCOUT_DATA',HERE/'data'))
PORT=int(os.environ.get('SCOUT_PORT','52743'))
HOST='127.0.0.1:'+str(PORT)
URL='http://'+HOST
lock=threading.Lock()
pack=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
now=lambda:int(time.time())
def init():
    DATA.mkdir(exist_ok=True,parents=True)
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT);
        CREATE TABLE IF NOT EXISTS cache(k TEXT PRIMARY KEY,good INT,checked INT,error TEXT,data TEXT);
        CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,data TEXT,first INT,active INT,manual INT,status TEXT);
        CREATE TABLE IF NOT EXISTS applications(id TEXT PRIMARY KEY,applied_on TEXT NOT NULL,notes TEXT NOT NULL,snapshot TEXT NOT NULL,created INT NOT NULL);
        CREATE TABLE IF NOT EXISTS mailseen(board TEXT,key TEXT,ts INTEGER,PRIMARY KEY(board,key));
        CREATE TABLE IF NOT EXISTS candidate(id INTEGER PRIMARY KEY,details BLOB,attachment BLOB);
        """)
        tracker.init(c)
@contextmanager
def db():
    c=sqlite3.connect(DATA/'scout.db',timeout=15)
    try:
        with c:yield c
    finally:c.close()

def get(c,key,default=None):
    row=c.execute('SELECT v FROM settings WHERE k=?',(key,)).fetchone()
    return json.loads(row[0]) if row else default

def put(c,key,value):
    c.execute('INSERT OR REPLACE INTO settings VALUES (?,?)',(key,pack(value)))

def listing_key(url):
    return hashlib.sha256(feeds.identity(url).encode()).hexdigest()[:24]

def save_job(c,j,manual=False,only_new=False):
    key=listing_key(j['url'])
    if only_new:
        return c.execute("INSERT OR IGNORE INTO jobs VALUES (?,?,?,1,1,'inbox')",
                         (key,pack(j),now())).rowcount
    c.execute("""INSERT INTO jobs VALUES (?,?,?,1,?,'inbox')
        ON CONFLICT(id) DO UPDATE SET data=excluded.data, active=1,manual=MAX(manual,excluded.manual)
        WHERE jobs.manual<=excluded.manual""",(key,pack(j),now(),int(manual)))

def update_source(pair,force):
    b,t=pair
    key=pack(pair)
    with db() as c:
        old=c.execute('SELECT good,checked,error FROM cache WHERE k=?',(key,)).fetchone()
    if b=='remotive' and old and now()-old[1]<28800:return
    if old and not old[2] and now()-old[0]<(3600 if b=='remote' else 300 if force else 1800):return
    try:
        rows=feeds.fetch(b,t)
        with db() as c:
            c.execute('INSERT OR REPLACE INTO cache VALUES (?,?,?,?,?)',(key,now(),now(),'',pack(rows)))
    except Exception as ex:
        reason='HTTP '+str(ex.code) if isinstance(ex,HTTPError) else ('Connection failed' if isinstance(ex,OSError) else 'Unexpected response')
        with db() as c:
            c.execute("""INSERT INTO cache VALUES (?,0,?,?,'[]') ON CONFLICT(k) DO UPDATE SET
                checked=excluded.checked,error=excluded.error""",(key,now(),reason))
        print('Source failed',b,t,repr(ex),flush=True)

def check_mail(board,action='daily',options=None):
    """Serialize each mailbox across Scout and the independent scheduled worker."""
    if board not in ('hand','li') or action not in ('daily','connect','check','disconnect'):
        raise ValueError('Unknown email action.')
    options=options or {}
    name='mail_'+board
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        old=get(c,name,{})
        prefs=get(c,'prefs',feeds.DEFAULT)
        if action=='daily':
            if not old or not prefs['daily'] or board not in prefs['boards']:return
            if old.get('day')==date.today().isoformat():return
        if get(c,name+'_busy',0)>now()-420:
            if action=='daily':return
            raise ValueError('Scout is already checking this account.')
        if action=='connect':
            if board not in prefs['boards']:raise ValueError('Enable this board under Preferences first.')
            if old:raise ValueError('Disconnect your current account before switching.')
            if board=='hand' and not options.get('agree'):raise ValueError('Review the Microsoft terms before connecting.')
            address=alert_mail.address_for(options.get('address',''))
        elif not old:raise ValueError('Connect this account first.')
        else:address=old['address']
        seen={r[0] for r in c.execute('SELECT key FROM mailseen WHERE board=? AND ts>?',(board,now()-10*86400))}
        put(c,name+'_busy',now())
    try:
        if action=='disconnect':
            if board=='li':alert_mail.keypath(DATA).unlink(missing_ok=True)
            with db() as c:
                c.execute('DELETE FROM mailseen WHERE board=?',(board,))
                put(c,name,{})
                put(c,'receipts_'+board,{})
                c.execute('UPDATE receipts SET review=NULL WHERE board=?',(board,))
            return
        messages,limited=alert_mail.fetch(DATA,board,address,seen,action,options.get('secret',''))
        jobs={}
        skipped=0
        for key,raw,eml in messages:
            try:rows=[j for j in feeds.alerts(raw,eml) if j['board']==board]
            except Exception:rows=[]
            if not rows:skipped+=1
            for j in rows:
                if not j['title']:
                    j['title']=feeds.SOURCES[board]+' job #'+feeds.identity(j['url']).split('/')[1]
                    j['untitled']=True
                j['alert']=True
                if j['url'] not in jobs or jobs[j['url']].get('untitled'):jobs[j['url']]=j
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            p=get(c,'prefs',feeds.DEFAULT)
            count=sum(save_job(c,feeds.score(j,p,True),True,True) for j in jobs.values())
            c.executemany('INSERT OR IGNORE INTO mailseen VALUES (?,?,?)',[(board,k,now()) for k,_,_ in messages])
            c.execute('DELETE FROM mailseen WHERE ts<?',(now()-10*86400,))
            put(c,name,dict(address=address,checked=now(),day=date.today().isoformat(),
                            added=count,skipped=skipped,limited=limited,messages=len(messages),
                            total=old.get('total',0)+count,error=''))
    except Exception as err:
        message=str(err) if isinstance(err,alert_mail.MailError) else 'Could not check this account. Reconnect or retry later.'
        if old:
            with db() as c:put(c,name,dict(old,error=message,day=date.today().isoformat()))
        if action!='daily':raise ValueError(message) from None
    finally:
        with db() as c:
            put(c,name+'_busy',0)
            put(c,'mail_revision',get(c,'mail_revision',0)+1)

def check_confirmations(board,action='daily'):
    if board not in ('hand','li') or action not in ('enable','pause','daily','check'):raise ValueError('Unknown account or action.')
    name='receipts_'+board
    busy='mail_'+board+'_busy'
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        account=get(c,'mail_'+board,{})
        config=get(c,name,{})
        prefs=get(c,'prefs',feeds.DEFAULT)
        if action in ('daily','check') and (not config.get('enabled') or board not in prefs['boards']):return
        if action=='daily' and (not prefs['daily'] or now()-config.get('attempt',0)<3600):return
        if get(c,busy,0)>now()-420:
            if action=='daily':return
            raise ValueError('Scout is checking this account. Try again shortly.')
        if action=='pause':
            put(c,name,dict(config,enabled=False))
            put(c,'mail_revision',get(c,'mail_revision',0)+1)
            return
        if not account or board not in prefs['boards']:raise ValueError('Enable the board and connect this account first.')
        seen={r[0] for r in c.execute('SELECT key FROM receipts WHERE board=? ORDER BY ts DESC LIMIT 180',(board,))}
        put(c,busy,now())
    try:
        messages,limited=alert_mail.fetch(DATA,board,account['address'],seen,'receipts')
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            added,pending=tracker.ingest(c,board,messages)
            put(c,name,dict(enabled=True,checked=now(),attempt=now(),added=added,queued=pending,limited=limited,error=''))
            if added or pending:put(c,'application_revision',get(c,'application_revision',0)+1)
    except Exception as e:
        msg=str(e) if isinstance(e,alert_mail.MailError) else 'Confirmation check failed. Try again later.'
        with db() as c:put(c,name,dict(config,enabled=True,attempt=now(),error=msg))
    finally:
        with db() as c:
            put(c,busy,0)
            put(c,'mail_revision',get(c,'mail_revision',0)+1)

def run_daily():
    for board in ['hand','li']:
        try:check_mail(board)
        except Exception:print('Could not schedule email check for',board,flush=True)
    try:refresh(False)
    except Exception:print('Could not refresh public feeds.',flush=True)
    for board in ['hand','li']:
        try:check_confirmations(board)
        except Exception:print('Could not schedule confirmation check for',board,flush=True)

def refresh(force=True):
    if not lock.acquire(blocking=False):return
    try:
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            p=get(c,'prefs')
            if not p or get(c,'busy',0)>now()-600:return
            if not force and (not p['daily'] or get(c,'lastday')==date.today().isoformat()):return
            put(c,'busy',now())
            put(c,'error','')
        try:
            pairs=list(feeds.sources(p))
            with ThreadPoolExecutor(4) as pool:
                list(pool.map(lambda pair:update_source(pair,force),pairs))
            matches={}
            reports=[]
            with db() as c:
                for b,t in pairs:
                    good,checked,err,data=c.execute('SELECT good,checked,error,data FROM cache WHERE k=?',(pack([b,t]),)).fetchone()
                    items=json.loads(data)
                    count=0
                    for j in items:
                        result=feeds.score(j,p)
                        if result:
                            count+=1
                            k=feeds.identity(j['url'])
                            if k not in matches or matches[k]['score']<result['score']:matches[k]=result
                    reports.append(dict(board=b,token=t,good=good,checked=checked,error=err,total=len(items),hits=count))
                c.execute('UPDATE jobs SET active=0 WHERE manual=0')
                for result in matches.values():save_job(c,result)
                for i,data in c.execute('SELECT id,data FROM jobs WHERE manual=1').fetchall():
                    c.execute('UPDATE jobs SET data=? WHERE id=?',(pack(feeds.score(json.loads(data),p,True)),i))
                put(c,'reports',reports)
                put(c,'last',now())
                put(c,'lastday',date.today().isoformat())
                put(c,'busy',0)
        except Exception:
            with db() as c:
                put(c,'busy',0)
                put(c,'error','Search interrupted. Previous results are still available. Try again.')
            raise
    finally:lock.release()

def daily():
    while True:
        try:run_daily()
        except Exception:pass
        time.sleep(90)

def record_application(p):
    """Keep the original listing even if a feed changes or drops it."""
    key=p.get('id')
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        source=tracker.resolve(c,p) if p.get('receipt') else ''
        prior=c.execute('SELECT applied_on FROM applications WHERE id=?',(key,)).fetchone()
        if p.get('remove') is True:
            if not prior:raise ValueError('This application has already been removed.')
            c.execute('DELETE FROM applications WHERE id=?',(key,))
            c.execute('DELETE FROM workflow WHERE id=?',(key,))
        else:
            try:day=date.fromisoformat(p.get('day',''))
            except (TypeError,ValueError):raise ValueError('Enter the application date.') from None
            if day>date.today():raise ValueError('Use today or an earlier date.')
            notes=p.get('notes','').strip()
            if len(notes)>3000:raise ValueError('Notes can be up to 3,000 characters.')
            if prior:
                if not p.get('edit'):raise ValueError('Already recorded. Open Applied to edit this application.')
                c.execute('UPDATE applications SET applied_on=?,notes=? WHERE id=?',(day.isoformat(),notes,key))
            else:
                if p.get('edit'):raise ValueError('This application was removed. Refresh the dashboard.')
                if key:
                    row=c.execute('SELECT data FROM jobs WHERE id=?',(key,)).fetchone()
                    if not row:raise ValueError('Could not find this job. Refresh the dashboard.')
                    snapshot=row[0]
                else:
                    url=p.get('url','').strip()
                    title=p.get('title','').strip()
                    company=p.get('company','').strip()
                    if not title or not company:raise ValueError('Enter a company and job title.')
                    if url and not feeds.valid(url):raise ValueError('Use a valid HTTPS posting link or leave it empty.')
                    key=listing_key(url) if url else 'offline-'+os.urandom(12).hex()
                    if c.execute('SELECT 1 FROM applications WHERE id=?',(key,)).fetchone():
                        raise ValueError('This posting is already in Applied. Edit the existing entry instead.')
                    board='li' if url and feeds.domain(url,'linkedin.com') else 'hand' if url and feeds.domain(url,'joinhandshake.com') else 'manual'
                    snapshot=pack(feeds.job(board,title,company,p.get('place',''),url))
                c.execute('INSERT INTO applications VALUES(?,?,?,?,?)',(key,day.isoformat(),notes,snapshot,now()))
            tracker.applied(c,key,p,bool(prior),source)
        put(c,'application_revision',get(c,'application_revision',0)+1)

def state():
    with db() as c:
        c.execute('BEGIN')
        p=get(c,'prefs')
        items=[]
        for key,data,first,active,manual,status in c.execute("SELECT * FROM jobs WHERE (active=1 OR status!='inbox') AND id NOT IN (SELECT id FROM applications)"):
            j=json.loads(data)
            items.append(dict(j,id=key,first=first,active=active,manual=manual,status=status))
        for key,day,notes,snapshot,created,previous in c.execute("""SELECT a.*, j.status FROM applications a
                LEFT JOIN jobs j ON j.id=a.id ORDER BY a.applied_on DESC,a.created DESC"""):
            items.append(dict(json.loads(snapshot),id=key,status='applied',appliedOn=day,notes=notes,first=created,previous=previous))
        stages={k:dict(stage=stage,cv=cv,via=source) for k,stage,cv,source in c.execute('SELECT * FROM workflow')}
        previous={(feeds.norm(j['title']),feeds.norm(j['company'])) for j in items if j['status']=='applied' and j['company']}
        for item in items:
            item.update(stages.get(item['id'],dict(stage=item['status'])))
            if item['status']!='applied' and (feeds.norm(item['title']),feeds.norm(item['company'])) in previous:
                item['possibleRepeat']=True
        return dict(prefs={**feeds.DEFAULT,**(p or {})},configured=bool(p),pending=tracker.pending(c),
                    receipts={b:get(c,'receipts_'+b,{}) for b in ('hand','li')},jobs=items,reports=get(c,'reports',[]),applicationRevision=get(c,'application_revision',0),
                    mail={b:get(c,'mail_'+b,{}) for b in ('hand','li')},mailRevision=get(c,'mail_revision',0),
                    last=get(c,'last'),busy=get(c,'busy',0)>now()-600,error=get(c,'error',''),
                    scheduled=get(c,'scheduled',False),boards=feeds.SOURCES,levels=feeds.LEVELS)

def schedule(enable):
    if sys.platform!='win32':raise ValueError('Windows Task Scheduler is unavailable.')
    env=dict(os.environ,SCOUT_SCRIPT=str(HERE/'scout.py'),SCOUT_PY=str(Path(sys.executable).with_name('pythonw.exe')),
             SCOUT_TASK='ScoutDaily-'+hashlib.sha256(str(HERE).encode()).hexdigest()[:12])
    command="""$ErrorActionPreference='Stop'
    $name=$env:SCOUT_TASK
    """
    if enable:
        command+="""
        $action=New-ScheduledTaskAction -Execute $env:SCOUT_PY -Argument ('-B "'+$env:SCOUT_SCRIPT+'" --daily')
        $trigger=New-ScheduledTaskTrigger -Daily -At 9am
        $settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
        Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
        """
    else:
        command+="""
        if(Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue){
            Unregister-ScheduledTask -TaskName $name -Confirm:$false
        }"""
    result=subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-Command',command],env=env,capture_output=True,timeout=25)
    if result.returncode:raise ValueError('Windows could not change the scheduled task. Daily checks while Scout is running still work.')
    with db() as c:put(c,'scheduled',enable)

def application_data(c,job_id):
    saved=cv_reader.load(c)
    if not saved['version']:raise ValueError('Upload your CV or enter your details in Profile, then review and save.')
    if job_id=='practice':
        job=dict(title='Robotics internship · practice',company='Cobot',url=URL+'/practice')
    else:
        if c.execute('SELECT 1 FROM applications WHERE id=?',(job_id,)).fetchone():
            raise ValueError('Already marked as applied. See Applied to edit or undo.')
        row=c.execute("SELECT data FROM jobs WHERE id=? AND status!='dismissed' AND (active=1 OR status='saved')",(job_id,)).fetchone()
        if not row:raise ValueError('This job is no longer available in your inbox or saved jobs.')
        source=json.loads(row[0])
        job={k:source[k] for k in ('title','company','url')}
        job['summary']=source.get('summary','')[:900]
        if not feeds.valid(job['url']):raise ValueError('Open a secure HTTPS posting.')
    return dict(id=job_id,job=job,version=saved['version'],profile=saved['profile'],file=saved['file'])

def api(path,p):
    if path=='/api/answers':
        with db() as c:
            if p.get('save'):tracker.save_answer(c,p)
            return tracker.answers(c)
    if path in ('/api/stage','/api/ignore'):
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            if path=='/api/stage':tracker.stage(c,p)
            else:tracker.resolve(c,p)
            put(c,'application_revision',get(c,'application_revision',0)+1)
        return {'ok':True} if p.get('quiet') else state()
    if path=='/api/confirmations':
        check_confirmations(p['board'],p['action'])
        return state()
    if path=='/api/profile':
        with db() as c:
            return dict(cv_reader.load(c),extension=str(HERE/'Chrome extension'))
    if path=='/api/save-profile':
        with db() as c:return dict(cv_reader.edit(c,p),extension=str(HERE/'Chrome extension'))
    if path=='/api/application':
        with db() as c:return application_data(c,p['id'])
    if path=='/api/record':
        record_application(p)
        return state()
    if path=='/api/search':
        if p.get('prefs') is not None:
            prefs=feeds.check(p['prefs'])
            with db() as c:
                c.execute('BEGIN IMMEDIATE')
                if get(c,'busy',0)>now()-600:raise ValueError('Please wait for the current refresh.')
                put(c,'prefs',prefs)
        refresh()
    elif path=='/api/mail':
        check_mail(p['board'],p['action'],p)
        if p['action']=='check':check_confirmations(p['board'],'check')
    elif path=='/api/schedule':
        schedule(p['enable'] is True)
    elif path=='/api/status':
        if p['status'] not in ['saved','dismissed','inbox']:raise ValueError('Unknown action.')
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            if p['status']!='saved':c.execute('DELETE FROM workflow WHERE id=? AND id NOT IN (SELECT id FROM applications)',(p['id'],))
            put(c,'application_revision',get(c,'application_revision',0)+1)
            c.execute("UPDATE jobs SET status=?,active=CASE WHEN ?='inbox' THEN 1 ELSE active END WHERE id=? AND id NOT IN (SELECT id FROM applications)",(p['status'],p['status'],p['id']))
    elif path=='/api/add':
        with db() as c:
            prefs=get(c,'prefs',feeds.DEFAULT)
            for j in p['jobs'][:60]:
                url=j['url'].strip()
                if not feeds.valid(url) or not j['title'].strip():raise ValueError('Each listing needs a title and a valid HTTPS link.')
                b='li' if feeds.domain(url,'linkedin.com') else 'hand' if feeds.domain(url,'joinhandshake.com') else 'manual'
                row=feeds.job(b,j['title'],j.get('company'),j.get('place'),url)
                save_job(c,feeds.score(row,prefs,True),True)
    else:raise ValueError('Unknown request.')
    return state()

ASSETS={'/':('index.html','text/html'),'/style.css':('style.css','text/css'),'/app.js':('app.js','text/javascript'),'/mark.svg':('mark.svg','image/svg+xml')}
ASSETS.update({'/tracker.js':('tracker.js','text/javascript'),'/drafts.js':('Chrome extension/drafts.js','text/javascript'),'/profile.js':('profile.js','text/javascript'),'/practice':('practice.html','text/html')})
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def reply(self,data,kind='application/json',status=200):
        if not isinstance(data,bytes):data=pack(data).encode()
        self.send_response(status)
        self.send_header('Content-Type',kind+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Content-Type-Options','nosniff')
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.headers.get('Host')!=HOST:return self.send_error(403)
        if self.path in ASSETS:
            file,kind=ASSETS[self.path]
            self.reply((HERE/file).read_bytes(),kind)
        elif self.path=='/api/state':self.reply(state())
        elif self.path=='/api/version':
            with db() as c:self.reply(dict(last=get(c,'last'),busy=get(c,'busy',0)>now()-600,mailRevision=get(c,'mail_revision',0),applicationRevision=get(c,'application_revision',0)))
        elif self.path=='/api/ping':self.reply({'scout':str(HERE)})
        else:self.send_error(404)
    def do_POST(self):
        if self.headers.get('Host')!=HOST or self.headers.get('Origin')!=URL or self.headers.get('X-Scout')!='1':
            return self.send_error(403)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=(10_000_000 if self.path=='/api/save-profile' else 6_000_000):raise ValueError('Please use a file smaller than 6 MB.')
            data=self.rfile.read(size)
            if self.path=='/api/cv':
                return self.reply(cv_reader.parse(data,self.headers.get('X-CV-Type','')))
            if self.path=='/api/attachment':
                with db() as c:
                    request=json.loads(data)
                    if 'id' in request:
                        c.execute('BEGIN')
                        app=application_data(c,request['id'])
                        if app['version']!=request.get('version') or app['file']!=request.get('file'):
                            raise ValueError('The CV changed. Prepare this job again.')
                    row=c.execute('SELECT attachment FROM candidate WHERE id=1').fetchone()
                    if not row or not row[0]:raise ValueError('No CV is saved.')
                    return self.reply(alert_mail.protect(row[0],True),'application/octet-stream')
            if self.path in ['/api/alert','/api/paste']:
                return self.reply(feeds.alerts(data,self.path=='/api/alert'))
            self.reply(api(self.path,json.loads(data)))
        except ValueError as ex:self.reply({'error':str(ex)},status=400)
        except Exception:self.reply({'error':'Could not complete the request. Check the input and try again.'},status=500)

def chrome():
    if os.environ.get('SCOUT_HEADLESS')=='1':return
    for root in ('PROGRAMFILES','PROGRAMFILES(X86)','LOCALAPPDATA'):
        path=Path(os.environ.get(root,''))/'Google/Chrome/Application/chrome.exe'
        if path.exists():
            subprocess.Popen([str(path),URL])
            return
    webbrowser.open(URL)

class LocalServer(ThreadingHTTPServer):
    # Prevent two launches sharing one listening port on Windows.
    allow_reuse_address=False
    allow_reuse_port=False

def main():
    init()
    if '--daily' in sys.argv:return run_daily()
    try:server=LocalServer(('127.0.0.1',PORT),Handler)
    except OSError:
        if json.load(urlopen(URL+'/api/ping',timeout=2)).get('scout')==str(HERE):
            if '--no-browser' not in sys.argv:chrome()
            return
        raise
    print('Scout is running at '+URL+'\nKeep this window open or minimized. Close it to stop Scout.',flush=True)
    threading.Thread(target=daily,daemon=True).start()
    if '--no-browser' not in sys.argv:chrome()
    if '--managed' in sys.argv:
        def wait_for_exit():
            try:sys.stdin.readline()
            finally:server.shutdown()
        threading.Thread(target=wait_for_exit,daemon=True).start()
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()

if __name__=='__main__':main()
