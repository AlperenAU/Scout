"""Application workflow, reusable answers and confirmation decisions."""
from datetime import date
import json,os,time
import alert_mail,confirmations,feeds,cv_reader

def init(c):
    c.executescript("""
    CREATE TABLE IF NOT EXISTS workflow(id TEXT PRIMARY KEY,stage TEXT,cv TEXT,source TEXT);
    CREATE TABLE IF NOT EXISTS answers(id TEXT PRIMARY KEY,details BLOB,updated INTEGER);
    CREATE TABLE IF NOT EXISTS receipts(key TEXT,board TEXT,ts INTEGER,review BLOB,PRIMARY KEY(board,key));
    """)

def protect(data):
    return alert_mail.protect(json.dumps(data).encode())

def decode(data):
    return json.loads(alert_mail.protect(data,True))

def answers(c):
    try:
        return [dict(decode(data),id=key,updated=str(ts)) for key,data,ts in c.execute('SELECT * FROM answers ORDER BY updated DESC')]
    except ValueError:raise ValueError('Open your saved answers with the Windows account that created them.') from None

def save_answer(c,p):
    c.execute('BEGIN IMMEDIATE')
    key=p.get('id')
    others=answers(c)
    old=next((a for a in others if a['id']==key),None)
    if key and (not old or old['updated']!=p.get('updated')):raise ValueError('Reopen Answers to see the latest changes.')
    if p.get('remove') and old:
        c.execute('DELETE FROM answers WHERE id=?',(key,))
        return
    if p.get('approved') is not True:raise ValueError('Confirm you reviewed this answer.')
    entry={name:p.get(name,'').strip() for name in ('question','answer','company')}
    if not entry['question'] or not entry['answer']:raise ValueError('Enter a question and an answer.')
    if len(entry['question'])>360 or len(entry['answer'])>4000 or len(entry['company'])>160:raise ValueError('Shorten your entry.')
    if not key and len(others)>=120:raise ValueError('You can store up to 120 answers.')
    if any(a['id']!=key and all(a[f].casefold()==entry[f].casefold() for f in ('question','company')) for a in others):
        raise ValueError('This question is already saved for that scope. Edit the existing answer.')
    entry['date']=date.today().isoformat()
    c.execute('INSERT OR REPLACE INTO answers VALUES (?,?,?)',(key or os.urandom(12).hex(),protect(entry),time.time_ns()))

def stage(c,p):
    key=p['id']
    value=p['stage']
    if value not in ('saved','preparing','review'):raise ValueError('Choose a valid stage.')
    row=c.execute("SELECT status FROM jobs WHERE id=? AND (active OR status='saved') AND status!='dismissed' AND id NOT IN (SELECT id FROM applications)",(key,)).fetchone()
    if not row:raise ValueError('This job is no longer available to prepare.')
    cv=''
    if p.get('attached'):
        saved=cv_reader.load(c)
        if saved['version']!=p.get('version') or not saved['file']:raise ValueError('The attached CV has changed.')
        cv=saved['file']+' · '+saved.get('fileVersion',saved['version'][-8:])[:8]
    if p.get('opened') and c.execute("SELECT 1 FROM workflow WHERE id=? AND stage='review'",(key,)).fetchone():return
    c.execute("UPDATE jobs SET status='saved' WHERE id=?",(key,))
    c.execute("""INSERT INTO workflow VALUES (?,?,?,'') ON CONFLICT(id) DO UPDATE SET stage=excluded.stage,
                 cv=CASE WHEN excluded.cv!='' THEN excluded.cv ELSE workflow.cv END""",(key,value,cv))

def applied(c,key,p,edit,source=''):
    stage=p.get('stage','applied')
    if stage not in ('applied','interview','closed'):raise ValueError('Choose a valid application stage.')
    old=c.execute('SELECT cv,source,stage FROM workflow WHERE id=?',(key,)).fetchone()
    cv=p.get('cv',old[0] if old else '').strip()
    if len(cv)>200:raise ValueError('Shorten the CV version to 200 characters.')
    if edit and old:
        source=old[1]
        if 'stage' not in p:stage=old[2]
    c.execute("INSERT OR REPLACE INTO workflow VALUES(?,?,?,?)",(key,stage,cv,source))

def pending(c):
    rows=[]
    for board,key,review in c.execute('SELECT board,key,review FROM receipts WHERE review IS NOT NULL ORDER BY ts DESC'):
        try:data=decode(review)
        except ValueError:continue
        rows.append(dict(data,board=board,key=key))
    return rows

def resolve(c,p):
    if not c.execute('UPDATE receipts SET review=NULL WHERE key=? AND board=? AND review IS NOT NULL',(p['receipt'],p['board'])).rowcount:
        raise ValueError('This email has already been handled.')
    return 'Outlook' if p['board']=='hand' else 'Gmail'

def ingest(c,board,messages):
    now=int(time.time())
    # Keep decision hashes longer than either provider's seven-day search window, even after Undo.
    c.execute('DELETE FROM receipts WHERE ts<? AND review IS NULL',(now-30*86400,))
    listings={key:json.loads(data) for key,data in c.execute("SELECT id,data FROM jobs WHERE active OR status='saved'")}
    recorded={key:json.loads(data) for key,data in c.execute('SELECT id,snapshot FROM applications')}
    listings.update(recorded)
    count=queued=0
    for msg in sorted(messages,key=lambda m:m.get('day','')):
        if not c.execute('INSERT OR IGNORE INTO receipts VALUES(?,?,?,NULL)',(msg['key'],board,now)).rowcount:continue
        try:mail=confirmations.parse(msg)
        except (ValueError,TypeError,KeyError,UnicodeError):continue
        if not mail:continue
        key,suggest=confirmations.match(mail,listings)
        if key in recorded:continue
        if key:
            c.execute('INSERT INTO applications VALUES(?,?,?,?,?)',(key,mail['day'],'',json.dumps(listings[key]),now))
            applied(c,key,{},False,'Outlook' if board=='hand' else 'Gmail')
            recorded[key]=listings[key]
            count+=1
        else:
            summary={k:mail[k] for k in ('day','subject','domain')}
            summary['suggestions']=suggest
            c.execute('UPDATE receipts SET review=? WHERE key=? AND board=?',(protect(summary),msg['key'],board))
            queued+=1
    return count,queued
