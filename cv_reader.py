"""Offline CV parsing and encrypted profile persistence. No network calls."""
import base64, io, json, re, sys, time, zipfile, subprocess, os
from pathlib import Path
from xml.etree import ElementTree as ET
from alert_mail import protect

ROOT=Path(__file__).resolve().parent
FIELDS='first last email phone street city region postcode country linkedin github portfolio skills summary'.split()
GROUPS={'work':'company title start end description'.split(),'education':'school degree major start end'.split()}
LIMIT=6_000_000

def read_text(data,ext):
    if ext=='pdf':
        sys.path.insert(0,str(ROOT/'pdf-reader.zip'))
        import pypdf
        reader=pypdf.PdfReader(io.BytesIO(data))
        if reader.is_encrypted:raise ValueError()
        return '\n'.join(reader.pages[i].extract_text() for i in range(min(16,len(reader.pages))))
    if ext=='docx':
        with zipfile.ZipFile(io.BytesIO(data)) as doc:
            ns='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
            files=[f for f in doc.namelist() if re.fullmatch(r'word/header\d+\.xml',f)][:2]+['word/document.xml']
            lines=[]
            for file in files:
                if doc.getinfo(file).file_size>9_000_000:raise ValueError()
                raw=doc.read(file)
                if b'<!DOCTYPE' in raw.upper():raise ValueError()
                for para in ET.fromstring(raw).iter(ns+'p'):
                    lines.append(''.join((n.text or '') if n.tag==ns+'t' else ' | ' if n.tag==ns+'tab' else '\n' if n.tag==ns+'br' else '' for n in para.iter()))
            return '\n'.join(lines)
    if ext=='txt':
        return data.decode('utf-16' if data.startswith((b'\xff\xfe',b'\xfe\xff')) else 'utf-8-sig')
    raise ValueError()

def parse(data,ext):
    if ext not in ('docx','pdf','txt') or not 0<len(data)<=LIMIT:
        raise ValueError('Choose a PDF, DOCX or TXT up to 6 MB.')
    try:
        result=subprocess.run([sys.executable,'-B',str(ROOT/'cv_reader.py'),ext],input=data,
            capture_output=True,timeout=18,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        if result.returncode:raise ValueError()
        text=result.stdout.decode('utf-8').strip()
    except Exception:
        raise ValueError('Could not read this CV. Try an unlocked text PDF, DOCX or UTF-8 TXT file.') from None
    if len(text)<5:raise ValueError('No readable text found. Export a text-based version or enter your details manually.')
    return {'draft':extract(text),'text':text}

DATE=r'(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[A-Za-z.]*\s+|\d{1,2}[/.-])?(?:19|20)\d\d(?:-\d\d)?'
RANGE=re.compile(r'(?<!\d)('+DATE+r')\s*(?:[-–—]|to)\s*('+DATE+r'|present|current|now)\b',re.I)
def extract(text):
    rows=[' '.join(s.split()).strip(' •\t')[:480] for s in text.splitlines() if s.strip()]
    head='\n'.join(rows[:15])
    profile={'work':[],'education':[]}
    for k,rx in {'email':r'[\w.+-]+@[\w.-]+\.[a-z]{2,}',
                 'phone':r'(?<![\w/])(?:\+?\d[\d ().-]{7,22}\d)(?!\w)',
                 'linkedin':r'(?:https?://)?(?:www\.)?linkedin\.com/in/[\w%.-]+/?',
                 'github':r'(?:https?://)?(?:www\.)?github\.com/[\w.-]+/?',
                 'portfolio':r'(?:website|portfolio)\s*:?\s*(https?://[^\s|]+)'}.items():
        for m in re.finditer(rx,head,re.I):
            v=m.group(m.lastindex or 0).rstrip('.,')
            if k=='phone' and (not 9<=len(re.sub(r'\D','',v))<=15 or RANGE.search(v)):continue
            if k in ('linkedin','github') and not v.lower().startswith('http'):v='https://'+v
            profile[k]=v
            break
    for line in rows[:3]:
        name=re.sub(r'^(?:name|full name)\s*:\s*','',re.split(r'\s*[|•]\s*',line)[0],flags=re.I)
        if 2<=len(name.split())<=5 and re.fullmatch(r"[^\W\d_][^\d_@:/\n]*",name) and all(re.fullmatch(r"[^\W\d_][\w'’.-]*",part) for part in name.split()) and not re.search(r'resume|résumé|curriculum|university|experience|engineer|education|profile|summary',name,re.I):
            profile['first'],profile['last']=name.rsplit(' ',1)
            break
    for s in rows[:12]:
        m=re.search(r'(?:^|\|\s*)([^\d@|,/:]{2,35}),\s*([A-Z]{2})(?:\s+(\d{5}(?:-\d{4})?))?(?:\s*\||$)',s)
        if m:
            profile.update(city=m[1].strip(),region=m[2],postcode=m[3] or '')
            break
    section=''
    lines=[]
    def flush():
        if section not in GROUPS:return
        parts=[]
        dates=None
        for row in lines:
            if row.startswith(('-', '•')):continue
            found=RANGE.search(row)
            if found:dates=found
            clean=RANGE.sub('',row).strip(' |–—,-')
            if len(clean)<150:parts.extend(p.strip() for p in re.split(r'\s*[|•]\s*|\s+[-–—@]\s+|\s+at\s+',clean) if p.strip())
        if not parts:return
        item={'start':dates[1] if dates else '', 'end':dates[2] if dates else ''}
        if section=='work':
            if len(parts)<2:return
            item.update(title=parts[0],company=parts[1])
        else:
            school=next((p for p in parts if re.search(r'college|university|school|institute|polytechnic',p,re.I)),parts[0])
            degree=next((p for p in parts if p!=school),'')
            degree,_,major=re.split(r'(\s+in\s+)',degree,maxsplit=1,flags=re.I) if re.search(r'\s+in\s+',degree,re.I) else (degree,'','')
            item.update(school=school,degree=degree,major=major)
        if len(profile[section])<12:profile[section].append(item)
    for s in rows:
        heading=re.fullmatch(r'(?:professional |work |relevant |technical |employment |career |personal )?(experience|employment|history|education|skills|summary|profile|projects|certifications|languages|interests|awards|activities)(?:\s*:\s*(.*))?',s,re.I)
        if heading:
            flush()
            section=heading[1].lower()
            if section in ('experience','employment','history'):section='work'
            if section=='profile':section='summary'
            lines=[]
            s=heading[2]
            if not s:continue
        if section in ('skills','summary'):
            profile[section]=(profile.get(section,'')+' '+s).strip()[:1200]
        elif section in GROUPS:
            if RANGE.search(s) and any(RANGE.search(x) for x in lines):
                flush()
                lines=[]
            lines.append(s)
            if RANGE.search(s) and re.search(r'\w',RANGE.sub('',s)) and ('|' in s or ' at ' in s):
                flush()
                lines=[]
    flush()
    return profile

def clean_profile(profile):
    def value(v):
        if not isinstance(v,str) or len(v)>4000:raise ValueError('Check profile fields. Each value can contain up to 4,000 characters.')
        return v.strip()
    out={k:value(profile.get(k,'')) for k in FIELDS}
    if not out['first'] or not out['last'] or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',out['email']):
        raise ValueError('Enter your first name, last name and a valid email address.')
    for name,fields in GROUPS.items():
        entries=profile.get(name,[])
        if not isinstance(entries,list) or len(entries)>12:raise ValueError('Use up to 12 entries per section.')
        out[name]=[]
        for row in entries:
            item={k:value(row.get(k,'')) for k in fields}
            if any(item.values()):out[name].append(item)
    return out

def load(c):
    row=c.execute('SELECT details FROM candidate WHERE id=1').fetchone()
    if not row:return dict(profile={},file='',version='')
    try:return json.loads(protect(row[0],True))
    except Exception:raise ValueError('This profile can only be opened by the Windows account that saved it.') from None

def edit(c,p):
    c.execute('BEGIN IMMEDIATE')
    previous=load(c)
    if previous['version']!=p.get('version'):raise ValueError('Profile changed in another tab. Reopen Profile before editing.')
    if p.get('delete') is True:
        c.execute('DELETE FROM candidate')
        return load(c)
    if p.get('approved') is not True:raise ValueError('Review your details before saving.')
    new=dict(profile=clean_profile(p['profile']),version=str(time.time_ns()),file=previous['file'])
    if previous.get("file"):new["fileVersion"]=previous.get("fileVersion",previous["version"][-8:])
    raw=None
    if p.get('cv'):
        data=p['cv']
        name=re.sub(r'[^\w .()-]','_',data['name'])[-160:]
        ext=name.rsplit('.',1)[-1].lower()
        contents=base64.b64decode(data['bytes'],validate=True)
        if ext not in ('pdf','docx','txt') or not 0<len(contents)<=LIMIT:raise ValueError('Invalid attachment.')
        raw=protect(contents)
        new['file']=name
        new['fileVersion']=os.urandom(4).hex()
    elif p.get('remove'):
        new['file']=''
        raw=b''
    c.execute("""INSERT INTO candidate(id,details,attachment) VALUES(1,?,?)
       ON CONFLICT(id) DO UPDATE SET details=excluded.details,attachment=COALESCE(excluded.attachment,candidate.attachment)""",
       (protect(json.dumps(new).encode()),raw))
    return new

if __name__=='__main__':
    try:sys.stdout.buffer.write(read_text(sys.stdin.buffer.read(),sys.argv[1])[:90000].encode('utf-8','replace'))
    except Exception:sys.exit(1)
