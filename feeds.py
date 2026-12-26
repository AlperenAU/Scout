"""Public job sources and local, deterministic matching. No profile or browser access."""
import re, json, time, html, unicodedata
from datetime import datetime
from urllib.parse import urlsplit, urlencode, parse_qsl, quote
from urllib.request import Request, urlopen
from html.parser import HTMLParser
from email import policy
from email.parser import BytesParser

SOURCES = {'hand':'Handshake','li':'LinkedIn','intern':'Simplify internships',
           'grad':'Simplify new grads','remote':'Himalayas','gh':'Greenhouse','lever':'Lever','ashby':'Ashby','remotive':'Remotive'}
LEVELS = ['Internship','Entry level','Mid level','Senior','Lead / manager']
DEFAULT = dict(roles='', places='', levels=[], boards=['hand','li','intern','grad','remote'],
               gh='stripe, airbnb',lever='palantir',ashby='notion', handurl='', liurl='', strict=False, daily=True)

def pieces(value, sep=r'[,;\n]'):
    return list(dict.fromkeys(s.strip() for s in re.split(sep,value) if s.strip()))

def valid(url):
    try:
        p=urlsplit(url)
        return p.scheme=='https' and bool(p.hostname) and not p.username and not p.password and not re.search(r'[\s\\\x00-\x1f]',url) and len(url)<=3500
    except ValueError:
        return False

def domain(url,root):
    host=urlsplit(url).hostname or ''
    return host==root or host.endswith('.'+root)

def check(p):
    config={}
    for key,d in DEFAULT.items():
        v=p.get(key,d)
        if type(v)!=type(d) or (isinstance(v,str) and len(v)>2500):
            raise ValueError('Check your search settings.')
        config[key]=v.strip() if isinstance(v,str) else v
    for name,allowed in [('boards',SOURCES),('levels',LEVELS)]:
        if not all(i in allowed for i in config[name]):
            raise ValueError('Unknown board or experience level.')
    if not config['boards']:
        raise ValueError('Select at least one job board.')
    roles=pieces(config['roles'])
    if not 1<=len(roles)<=8 or any(len(x)>80 or not re.search(r'\w',x) for x in roles):
        raise ValueError('Enter between one and eight fields or titles, up to 80 characters each.')
    for b in ['gh','lever','ashby']:
        if b in config['boards']:
            values=pieces(config[b])
            if not 1<=len(values)<=10 or any(not re.fullmatch('[a-zA-Z0-9_-]{1,80}',x) for x in values):
                raise ValueError('Enter 1–10 board IDs for '+SOURCES[b]+' using letters, numbers, hyphens or underscores.')
    for key,root in [('handurl','joinhandshake.com'),('liurl','linkedin.com')]:
        if config[key] and not (valid(config[key]) and domain(config[key],root)):
            raise ValueError('Use a secure saved search URL on '+root+'.')
    return config

def clean(s):
    return ' '.join(html.unescape(str(s or '')).split())

def norm(s):
    s=''.join(c for c in unicodedata.normalize('NFKD',s.lower()) if not unicodedata.combining(c))
    return ' '.join(re.findall(r'[\w+#]+',s))

def identity(url):
    u=urlsplit(url)
    key=(u.hostname or '').removeprefix('www.')+u.path.rstrip('/')
    if domain(url,'linkedin.com'):
        match=re.search(r'/jobs/view/(?:[^/]*-)?(\d+)',u.path)
        if match: return 'linkedin/'+match[1]
    if domain(url,'joinhandshake.com'):
        match=re.search(r'/(?:job-search|jobs)/(\d+)',u.path)
        if match:return 'handshake/'+match[1]
    return key+'?'+urlencode(sorted((k,v) for k,v in parse_qsl(u.query) if not k.lower().startswith(('utm_','trk','refid','trackingid','gh_src','source','lever-source'))))

def date_string(val):
    if not val:return ''
    try:
        if str(val).isdigit():
            n=int(val)
            return datetime.fromtimestamp(n/1000 if n>10**11 else n).date().isoformat()
        return datetime.fromisoformat(val.replace('Z','+00:00')).astimezone().date().isoformat()
    except (TypeError,ValueError,OverflowError,OSError):return ''

def level(text):
    for i,rx in [(0,r'intern(ship)?s?|co op|placement student'),(4,r'lead|director|head of|vp|vice president|engineering manager|team manager|supervisor|executive level|management level'),
                 (3,r'senior|sr|staff|principal|expert|iii|iv'),(1,r'jr|junior|entry( level)?|new grad(uate)?|early career|graduate|trainee|apprentice(ship)?|associate level|campus hire'),
                 (2,r'mid(dle)?( level)?|intermediate|ii')]:
        if re.search(r'\b('+rx+r')\b', norm(text)):return LEVELS[i]
    return ''

def job(b,title,company,place,url,posted=None,lvl='',extra='',summary=''):
    return dict(board=b,title=clean(title)[:240],company=clean(company)[:160],place=clean(place)[:600],
                url=url,posted=date_string(posted),level=lvl or level(clean(title)),extra=clean(extra)[:250],summary=clean(summary)[:900])

def sources(p):
    for b in p['boards']:
        if b in ('li','hand'):continue
        if b in ('gh','lever','ashby','remote'):
            for token in pieces(p['roles' if b=='remote' else b]):
                yield b,token
        else:yield b,''

def fetch(b,t):
    root='https://raw.githubusercontent.com/SimplifyJobs/'
    paths={'intern':root+'Summer2027-Internships/dev/.github/scripts/listings.json',
           'grad':root+'New-Grad-Positions/dev/.github/scripts/listings.json',
           'gh':'https://boards-api.greenhouse.io/v1/boards/'+quote(t)+'/jobs',
           'lever':'https://api.lever.co/v0/postings/'+quote(t)+'?mode=json',
           'ashby':'https://api.ashbyhq.com/posting-api/job-board/'+quote(t),
           'remotive':'https://remotive.com/api/remote-jobs',
           'remote':'https://himalayas.app/jobs/api/search?'+urlencode({'q':t})}
    req=Request(paths[b],headers={'User-Agent':'ScoutLocal/1.0 (personal job reader)','Accept':'application/json'})
    with urlopen(req,timeout=23) as r:
        data=json.loads(r.read(45_000_000))
    raw=data['jobs'] if b in ('remote','gh','ashby','remotive') else data
    if not isinstance(raw,list):raise ValueError('Unexpected feed')
    jobs=[]
    for x in raw:
        if b in ('intern','grad'):
            if not x.get('active') or not x.get('is_visible',True):continue
            j=job(b,x['title'],x['company_name'],' · '.join(x.get('locations') or []),x['url'],
                  x.get('date_posted'),LEVELS[0 if b=='intern' else 1],x.get('category',''))
        if b=='gh':
            j=job(b,x['title'],x.get('company_name') or t.title(),(x.get('location') or {}).get('name'),x['absolute_url'],x.get('first_published'))
        if b=='lever':
            c=x.get('categories') or {}
            place=' · '.join(filter(None,[c.get('location'),x.get('workplaceType')]))
            j=job(b,x['text'],t.title(),place,x['hostedUrl'],x.get('createdAt'),extra=c.get('team'),summary=x.get('descriptionBodyPlain'))
        if b=='ashby':
            if not x.get('isListed',True):continue
            locations=[x.get('location')]+[y.get('location') for y in (x.get('secondaryLocations') or [])]
            locations.append('Remote' if x.get('isRemote') else x.get('workplaceType'))
            j=job(b,x['title'],x.get('companyName') or t.replace('-',' ').title(),' · '.join(dict.fromkeys(filter(None,locations))),
                  x['jobUrl'],x.get('publishedAt'),LEVELS[0] if x.get('employmentType')=='Intern' else '',
                  x.get('department'),x.get('descriptionPlain'))
        if b=='remotive':
            j=job(b,x['title'],x['company_name'],'Remote · '+(x.get('candidate_required_location') or 'Worldwide'),x['url'],
                  x.get('publication_date'),extra=x.get('category'),summary=re.sub('<[^>]*>',' ',x.get('description') or ''))
        if b=='remote':
            if x.get('expiryDate') and int(x['expiryDate'])<time.time():continue
            place='Remote · '+(', '.join(x.get('locationRestrictions') or []) or 'Worldwide')
            lvl=level(' '.join(x.get('seniority') or [])) or level(x['title'])
            j=job(b,x['title'],x['companyName'],place,x['applicationLink'],x.get('pubDate'),lvl,' '.join(x.get('parentCategories') or []),x.get('excerpt'))
        if j['title'] and valid(j['url']):jobs.append(j)
    return jobs

GROUPS=['software engineering|software engineer|software developer|swe','computer science|software engineer|software developer|computer science',
        'data science|data scientist','analytics|data analyst|data analytics','finance|financial|finance','accountant|accounting',
        'mechanical engineering|mechanical engineer','electrical engineering|electrical engineer','machine learning|ml',
        'cybersecurity|cyber security|information security','human resources|hr','nursing|registered nurse|rn',
        'product management|product manager','artificial intelligence|ai','graphic design|graphic designer',
        'ux design|ux designer|user experience','united states|usa|us|u s|u s a','uk|united kingdom','new york city|nyc|new york']
ALIASES={term:g.split('|') for g in GROUPS for term in g.split('|')}
ALIASES['software engineer']=GROUPS[0].split('|')
STATES=dict(zip('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.lower().split(),
    'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|District of Columbia'.lower().split('|')))

def location_matches(original,query):
    key=norm(query)
    if contains(norm(original),key):return True
    for fragment in original.split(' · '):
        # Expand comma-delimited US state codes only, not words like "in" or "or".
        match=re.search(r',\s*([A-Z]{2})(?=$|[,;/\s(])',fragment)
        if match and match[1].lower() in STATES and not re.search(r'\b(?:Canada|Germany|Australia|India|Brazil|Mexico|UK)\b',fragment,re.I):
            name=STATES[match[1].lower()]
            if key in ALIASES['usa'] or key==name or norm(fragment[:match.start()]+' '+name)==key:return True
        if norm(fragment) in STATES.values() and key in ALIASES['usa']:return True
    return False
def contains(text,query):
    return any(' '+word+' ' in ' '+text+' ' for word in ALIASES.get(query,[query]) if word)

def score(j,p,manual=False):
    title=norm(j['title'])
    category=norm(j['extra'])
    why=[]
    points=0
    for role in pieces(p['roles']):
        key=norm(role)
        if contains(title,key):n=60
        elif key and len(key.split())>1 and all(contains(title,w) for w in key.split()):n=50
        elif contains(category,key):n=40
        else:continue
        if n>points:
            points=n
            why=[('Title' if n>=50 else 'Category')+' matches “'+role+'”']
    if not points and not manual:return
    places=pieces(p['places'],r'[;\n]')
    loc=norm(j['place'])
    if places:
        match=next((v for v in places if location_matches(j['place'],v)),None)
        if match:
            why.append('Location matches “'+match+'”')
            points+=20
            if norm(match)=='remote' and 'worldwide' not in loc:
                why.append('Remote · confirm location eligibility')
        elif 'worldwide' in loc:
            why.append('Worldwide remote · confirm eligibility')
            points+=10
        elif not loc and not p['strict']:why.append('Location not stated')
        elif not manual:return
    if p['levels']:
        if j['level'] in p['levels']:
            points+=20
            why.append('Experience matches')
        elif not j['level'] and not p['strict']:why.append('Level unclear · check posting')
        elif not manual:return
    if manual:why.append('Imported from a job alert' if j.get('alert') else 'Added by you')
    return {**j,'why':why,'score':points}

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.items=[]
        self.current=None
    def handle_starttag(self, tag, attrs):
        if tag=='a':
            self.current=[dict(attrs).get('href') or '','']
            self.items.append(self.current)
    def handle_data(self,data):
        if self.current:self.current[1]+=' '+data
    def handle_endtag(self,tag):
        if tag=='a':self.current=None

def unwrap(url):
    # Unwrap explicit destinations locally. Never fetch mail links or tracking pixels.
    for _ in range(3):
        if not any(domain(url,root) for root in ('safelinks.protection.outlook.com','joinhandshake.com','linkedin.com','google.com')):break
        if identity(url).startswith(('handshake/','linkedin/')):break
        params=dict(parse_qsl(urlsplit(url).query))
        dest=next((params[k] for k in ('url','redirect_url','target','destination','q') if k in params and valid(params[k])),None)
        if not dest:break
        url=dest
    return url

def alerts(data,eml=False):
    if eml:
        msg=BytesParser(policy=policy.default).parsebytes(data)
        part=msg.get_body(preferencelist=('html','plain'))
        if not part:return []
        text=part.get_content()
    else:text=data.decode('utf-8','replace')
    parser=Links()
    parser.feed(text)
    found={}
    for url,title in parser.items+[(s,'') for s in re.findall(r'https://[^\s<>"\']+', text)]:
        url=html.unescape(url).strip()
        if not valid(url):continue
        url=unwrap(url)
        if not (domain(url,'linkedin.com') or domain(url,'joinhandshake.com')):continue
        key=identity(url)
        if key.startswith('linkedin/'):
            b='li'
            url='https://www.linkedin.com/jobs/view/'+key.split('/')[1]+'/'
        elif key.startswith('handshake/'):
            b='hand'
            url='https://app.joinhandshake.com/jobs/'+key.split('/')[1]
        else:continue
        title=clean(title)
        if title.lower() in ['apply','view job','see job','apply now','view posting','see details','learn more','view details','view on handshake'] or title.startswith('https://'):title=''
        if key not in found or not found[key]['title']:found[key]=job(b,title,'','',url)
    return list(found.values())[:60]
