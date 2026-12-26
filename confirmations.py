"""Read receipt candidates without navigating any links. Only summaries may be saved."""
from datetime import date,timedelta,timezone
from email import policy
from email.parser import BytesHeaderParser, BytesParser
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
import re
import feeds, alert_mail

# Subject candidates are broader than the affirmative wording required for a match.
CANDIDATE=re.compile(r'\b(application|applied|applying|submission|candidacy|résumé|resume)\b',re.I)
RECEIVED=re.compile(
    r'\b(?:thank(?:s| you) for (?:your (?:job )?application|applying|submitting your (?:job )?application)|'
    r'(?:we(?: have| ve)? |successfully )?received your (?:job )?application|'
    r'(?:your |job )?application (?:has been |was |is )?(?:successfully )?(?:sent|submitted|received|confirmed)|'
    r'(?:job )?application (?:submission )?confirmation|application (?:to|for) .{2,140}? (?:has been|was) (?:successfully )?(?:received|submitted|sent)|'
    r'you (?:have )?successfully submitted your (?:job )?application|'
    r'you (?:have )?(?:successfully )?applied (?:for|to)|'
    r'confirm (?:the )?receipt of your application)\b')
NEGATIVE=re.compile(r'\b(?:unfortunately|regret|not (?:be |been |yet |to )?(?:mov\w*|proceed\w*|select\w*|submit\w*|receiv\w*|consider\w*|sent|success\w*)|'
    r'other candidates|rejected|unsuccessful|no longer|withdraw\w*|failed|failure|incomplete|draft|'
    r'we will not|we won t|declined|submission error|could not (?:send|submit)|reminder|pending submission|complete your application|finish (?:your |the )?application|continue your application|'
    r'start(?:ed)? your application|action required|verify your|verification|security code|password|'
    r'job alert|jobs for you|loan|credit card|visa application|admissions?|scholarship|rental|housing|grant application|membership)\b')
PLATFORMS=('linkedin.com','joinhandshake.com','greenhouse.io','greenhouse-mail.io','lever.co','ashbyhq.com',
           'myworkday.com','myworkdayjobs.com','workday.com','smartrecruiters.com','icims.com','jobvite.com',
           'bamboohr.com','applytojob.com','successfactors.com','workable.com','indeed.com','teamtailor.com')

class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts=[]
        self.hidden=0
    def handle_starttag(self,tag,attrs):
        if tag in ('style','script','head','blockquote'):self.hidden+=1
        if tag=='a' and not self.hidden:
            url=dict(attrs).get('href') or ''
            if feeds.valid(url):self.parts.append(' '+url+' ')
    def handle_endtag(self,tag):
        if tag in ('style','script','head','blockquote'):self.hidden=max(0,self.hidden-1)
    def handle_data(self,data):
        if not self.hidden:self.parts.append(data)

def gmail(client,address,validity,seen):
    query='"newer_than:7d {subject:application subject:applying subject:applied subject:submission subject:candidacy subject:resume}"'
    status,rows=client.uid('SEARCH',None,'X-GM-RAW',query)
    if status!='OK':raise alert_mail.MailError('Gmail could not search for application confirmations.')
    ids=(rows[0] or b'').split()
    messages=[]
    for uid in reversed(ids[-100:]):
        key=alert_mail.fingerprint('confirmation:'+address+':'+validity.decode()+':'+uid.decode())
        if key in seen:continue
        if len(messages)>=60:return messages,True
        header=alert_mail.payload(client,uid,'(BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])')
        h=BytesHeaderParser(policy=policy.default).parsebytes(header)
        senders=getattr(h.get('From'),'addresses',())
        subject=str(h.get('Subject',''))[:400]
        if len(senders)!=1 or not CANDIDATE.search(subject) or NEGATIVE.search(feeds.norm(subject)):continue
        sender=senders[0].addr_spec.lower()
        if sender==address or not senders[0].domain:continue
        try:
            stamp=parsedate_to_datetime(str(h['Date']))
            if stamp.tzinfo is None:stamp=stamp.replace(tzinfo=timezone.utc)
            day=stamp.astimezone().date().isoformat()
        except (TypeError,ValueError,OverflowError,OSError):day=''
        raw=alert_mail.payload(client,uid,'(BODY.PEEK[]<0.750000>)')
        try:
            part=BytesParser(policy=policy.default).parsebytes(raw).get_body(preferencelist=('html','plain'))
            body=part.get_content() if part else ''
        except (ValueError,LookupError,TypeError):body=''
        messages.append(dict(key=key,day=day,subject=subject,sender=sender,body=body))
    return messages,len(ids)>100

def parse(message):
    subject=feeds.clean(message['subject'])[:400]
    if not CANDIDATE.search(subject) or re.match(r'^(?:re|fw|fwd)\s*:',subject,re.I):return
    parser=Text()
    parser.feed(message['body'][:350000])
    text=' '.join(parser.parts)
    # Exclude recommendations, quoted threads and footers before considering any URL.
    text=re.split(r'\b(?:similar (?:jobs|roles)|recommended (?:jobs|roles)|other jobs|you may also|jobs (?:for you|you may)|'
                  r'explore more|more (?:jobs|roles)|original message|unsubscribe)\b',text,maxsplit=1,flags=re.I)[0][:5000]
    clean=re.sub(r'https?://\S+',' ',text)
    evidence=feeds.norm(subject+' '+clean[:1800])
    if NEGATIVE.search(evidence) or not RECEIVED.search(evidence):return
    domain=message['sender'].lower().rsplit('@',1)[-1]
    if not re.fullmatch(r'[\w.-]+\.[a-z]+',domain):return
    try:day=date.fromisoformat(message['day'])
    except (ValueError,TypeError):day=None
    if day and day<date.today()-timedelta(days=7):return
    dated=bool(day and day<=date.today())
    urls=set()
    for url in re.findall(r'https://[^\s<>"\']+',text)[:35]:
        url=url.rstrip('.,)>]')
        if not feeds.valid(url):continue
        url=feeds.unwrap(url)
        urls.add(feeds.identity(url))
    return dict(day=(day if dated else date.today()).isoformat(),dated=dated,subject=subject[:200],
                domain=domain,urls=urls,evidence=' '+evidence+' ')

def match(mail,listings):
    """Require an affirmative receipt, consistent sender, and one unambiguous posting."""
    domain=mail['domain']
    platform=any(domain==root or domain.endswith('.'+root) for root in PLATFORMS)
    labels=domain.split('.')
    employer_domain=labels[-3] if len(labels)>2 and labels[-2] in ('co','com','org') and len(labels[-1])==2 else labels[-2]
    posting_links={url for url in mail['urls'] if url.startswith(('linkedin/','handshake/'))}
    direct=[]; pairs=[]; possible=[]; allowed=set()
    for key,j in listings.items():
        title=feeds.norm(j['title'])
        company=feeds.norm(j['company'])
        text=mail['evidence']
        title_hit=len(title)>=5 and ' '+title+' ' in text and not j.get('untitled')
        employer=len(company)>=2 and ' '+company+' ' in text
        company_slug=re.sub(r' (?:inc|llc|ltd|corp|corporation|limited)$','',company).replace(' ','')
        sender_ok=platform or (len(company_slug)>=3 and company_slug==employer_domain.replace('-',''))
        if sender_ok:allowed.add(key)
        if j['url'] and feeds.identity(j['url']) in mail['urls']:direct.append(key)
        if title_hit and employer:pairs.append(key)
        elif employer or title_hit:possible.append(key)
    suggestions=list(dict.fromkeys(direct+pairs+possible))[:10]
    hits=direct or pairs
    if len(hits)==1 and hits[0] in allowed and mail['dated'] and (not pairs or hits[0] in pairs):
        key=hits[0]
        if not posting_links or posting_links=={feeds.identity(listings[key]['url'])}:
            return key,suggestions
    return None,suggestions
