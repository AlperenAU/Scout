"""Two independent, opt-in readers for job alerts. Do not log provider responses."""
import ctypes as ct
import hashlib, imaplib, io, json, os, re, shutil, ssl, subprocess, tempfile, zipfile
from pathlib import Path
from email import policy
from email.parser import BytesHeaderParser
from urllib.request import urlopen

class MailError(ValueError):
    pass

def protect(data, reverse=False):
    """User-scoped Windows DPAPI. The encrypted file is separate from scout.db."""
    class Blob(ct.Structure):
        _fields_=[('size',ct.c_uint32),('data',ct.c_void_p)]
    buf=ct.create_string_buffer(data)
    src=Blob(len(data),ct.addressof(buf))
    dest=Blob()
    fn=ct.windll.crypt32.CryptUnprotectData if reverse else ct.windll.crypt32.CryptProtectData
    if not fn(ct.byref(src),None,None,None,None,1,ct.byref(dest)):
        raise MailError('Windows could not access the protected Gmail key. Reconnect in your Windows account.')
    try:return ct.string_at(dest.data,dest.size)
    finally:
        ct.memset(dest.data,0,dest.size)
        ct.windll.kernel32.LocalFree(ct.c_void_p(dest.data))

def keypath(folder):return folder/'gmail.dpapi'

def remember(folder,address,secret):
    raw=protect(json.dumps([address,secret]).encode())
    tmp=keypath(folder).with_suffix('.tmp')
    tmp.write_bytes(raw)
    tmp.replace(keypath(folder))

def recall(folder,address):
    try:
        saved,secret=json.loads(protect(keypath(folder).read_bytes(),True))
        if address==saved:return secret
    except (ValueError,OSError):pass
    raise MailError('Reconnect Gmail to restore its protected app password.')

def fingerprint(s):
    return hashlib.sha256(s.encode()).hexdigest()

def payload(imap,uid,part):
    status,parts=imap.uid('FETCH',uid,part)
    if status=='OK':
        for record in parts:
            if isinstance(record,tuple) and isinstance(record[1],bytes):return record[1]
    raise MailError('Gmail could not read one of the alerts. Try again later.')

def gmail(address,secret,seen,receipts=False):
    messages=[]
    try:
        with imaplib.IMAP4_SSL('imap.gmail.com',993,ssl_context=ssl.create_default_context(),timeout=22) as client:
            client.login(address,secret)
            if client.select('INBOX',readonly=True)[0]!='OK':raise MailError('Gmail Inbox is unavailable.')
            validity=client.response('UIDVALIDITY')[1][0] or b'inbox'
            if receipts:
                from confirmations import gmail as read_receipts
                return read_receipts(client,address,validity,seen)
            status,rows=client.uid('SEARCH',None,'X-GM-RAW','"newer_than:7d from:linkedin.com {subject:job subject:jobs from:jobs-noreply from:jobalerts-noreply from:jobs-listings}"')
            if status!='OK':raise MailError('Gmail could not search the Inbox.')
            ids=(rows[0] or b'').split()
            for uid in reversed(ids[-60:]):
                key=fingerprint(address+':'+validity.decode()+':'+uid.decode())
                if key in seen:continue
                hdr=BytesHeaderParser(policy=policy.default).parsebytes(payload(client,uid,'(BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)])'))
                senders=getattr(hdr.get('From'),'addresses',())
                if len(senders)!=1:continue
                sender=senders[0]
                if not re.fullmatch(r'(?:[\w-]+\.)*linkedin\.com',sender.domain.lower()):continue
                if re.search(r'\b(your application|application (?:was |has been )?(?:sent|received|confirmation|submitted|status)|applied|applying)\b',str(hdr.get('Subject','')),re.I):continue
                if not (sender.username.lower().startswith(('jobs','jobalert','job-alert')) or re.search(r'\bjobs?\b',str(hdr.get('Subject','')),re.I)):continue
                raw=payload(client,uid,'(BODY.PEEK[]<0.3000000>)')
                messages.append((key,raw,True))
            return messages,len(ids)>60
    except imaplib.IMAP4.abort:
        raise MailError('Gmail disconnected. Check your connection and retry.') from None
    except imaplib.IMAP4.error:
        raise MailError('Gmail declined the request. Check the address and dedicated Google app password.') from None
    except OSError:
        raise MailError('Cannot reach Gmail over IMAP. Check your network or account policy.') from None

VERSION='2.42.0'
DIGEST='25b730d422c9fd41e10543ed524794a16a501ad47d300dfbb8ea861c30f3b802'
MODULE='Microsoft.Graph.Authentication'
def graph_module(folder,allow_download):
    directory=folder/(MODULE+'-'+VERSION)
    manifest=directory/(MODULE+'.psd1')
    if not manifest.is_file():
        if not allow_download:raise MailError('Reconnect Outlook to restore Microsoft Graph.')
        try:
            with urlopen('https://www.powershellgallery.com/api/v2/package/'+MODULE+'/'+VERSION,timeout=35) as res:
                package=res.read(15_000_000)
            if hashlib.sha256(package).hexdigest()!=DIGEST:raise MailError('The Microsoft package could not be verified. Setup stopped.')
            with tempfile.TemporaryDirectory(dir=folder) as tmp:
                with zipfile.ZipFile(io.BytesIO(package)) as z:z.extractall(Path(tmp)/'module')
                (Path(tmp)/'module').rename(directory)
        except OSError:
            raise MailError('Could not download Microsoft Graph from PowerShell Gallery. Retry when connected.') from None
    return manifest

# Commands use environment variables for data. Neither tokens nor messages are printed to the console.
GRAPH=r"""
$ErrorActionPreference='Stop'
$WarningPreference='SilentlyContinue'
$ProgressPreference='SilentlyContinue'
[console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
function Send-Result($result) {
    [console]::WriteLine(('SCOUT:' + (ConvertTo-Json -InputObject $result -Depth 6 -Compress)))
}
try {
    Import-Module -Name $env:SCOUT_MODULE -ErrorAction Stop
} catch { Send-Result @{error='module'}; exit }
try {
    if ($env:SCOUT_ACTION -eq 'connect') {
        Connect-MgGraph -Scopes 'Mail.Read' -LoginHint $env:SCOUT_ADDRESS -ContextScope CurrentUser -NoWelcome | Out-Null
    }
    $context=Get-MgContext
    if (!$context -or !$context.Account -or $context.AuthType -ne 'Delegated') {
        Send-Result @{error='signin'}; exit
    }
    if ($context.Account -ne $env:SCOUT_ADDRESS) {
        Send-Result @{error='account'}; exit
    }
    $base='https://graph.microsoft.com/v1.0/me/messages'
    $url=$base+'?$search=%22from%3Ajoinhandshake.com%22&$select=id,subject,from,receivedDateTime&$top=100'
    $receipts=$env:SCOUT_ACTION -eq 'receipts'
    if ($receipts) {
        $query=[Uri]::EscapeDataString('"subject:application OR subject:applying OR subject:applied OR subject:submission OR subject:candidacy OR subject:resume"')
        $url='https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$search='+$query+'&$select=id,subject,from,receivedDateTime&$top=100'
    }
    $result=Invoke-MgGraphRequest -Method GET -Uri $url -OutputType PSObject
    $messages=@()
    $cutoff=[DateTimeOffset]::UtcNow.AddDays(-7)
    $seen=@($env:SCOUT_SEEN -split ',')
    $limited=($result.value.Count -ge 100 -and [DateTimeOffset]$result.value[-1].receivedDateTime -ge $cutoff)
    foreach ($m in $result.value) {
        if ([DateTimeOffset]$m.receivedDateTime -lt $cutoff) {continue}
        if ($receipts) {
            if (!$m.from.emailAddress.address -or $m.from.emailAddress.address -eq $env:SCOUT_ADDRESS) {continue}
            if ($m.subject -notmatch '\b(application|applying|applied|submission|candidacy|resume)\b' -or
                $m.subject -match 'verification|password|security code|loan|scholarship|incomplete|reminder|admission|^re:|^fw:') {continue}
        } else {
            if ($m.from.emailAddress.address -notmatch '@([a-z0-9-]+\.)*joinhandshake\.com$') {continue}
            if ($m.subject -notmatch 'job|internship|opportunit|opening|career match|saved search|new match|recommend|digest|position|hiring') {continue}
            if ($m.subject -match 'your application|application (was |has been )?(sent|submitted|received|status|confirmation)|applied|applying|verification|password|security code') {continue}
        }
        $hash=[Security.Cryptography.SHA256]::Create()
        $key=[BitConverter]::ToString($hash.ComputeHash([Text.Encoding]::UTF8.GetBytes($m.id))).Replace('-','').ToLowerInvariant()
        $hash.Dispose()
        if ($seen -contains $key) {continue}
        if ($messages.Count -ge 60) {$limited=$true;break}
        $uri=$base+'/'+[Uri]::EscapeDataString($m.id)+'?$select=body'
        $item=Invoke-MgGraphRequest -Method GET -Uri $uri -OutputType PSObject
        $body=[string]$item.body.content
        if ($body.Length -gt 2000000) {$body=$body.Substring(0,2000000)}
        if ($receipts) {
            $day=([DateTimeOffset]$m.receivedDateTime).ToLocalTime().ToString('yyyy-MM-dd')
            $messages+=@{key=$key;day=$day;subject=[string]$m.subject;sender=[string]$m.from.emailAddress.address;body=$body}
        } else { $messages+=@{key=$key;body=$body} }
    }
    Send-Result @{messages=$messages;limited=$limited}
} catch { Send-Result @{error='denied'} }
"""

def outlook(folder,address,seen,action):
    manifest=graph_module(folder,action=='connect')
    env=dict(os.environ,SCOUT_MODULE=str(manifest.resolve()),SCOUT_ADDRESS=address,
             SCOUT_ACTION=action,SCOUT_SEEN=','.join(sorted(seen)[-180:]))
    ps7=Path(os.environ['ProgramFiles'])/'PowerShell/7/pwsh.exe'
    shell=shutil.which('pwsh.exe') or str(ps7 if ps7.is_file() else Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe')
    try:
        result=subprocess.run([shell,'-NoProfile','-NonInteractive','-Command',GRAPH],env=env,
                              capture_output=True,timeout=240 if action=='connect' else 120,
                              creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        data=json.loads(result.stdout.decode('utf-8-sig').split('SCOUT:',1)[1])
    except subprocess.TimeoutExpired:
        raise MailError('Microsoft timed out. Reconnect and complete sign-in in the Microsoft window.') from None
    except (IndexError,ValueError,OSError):
        raise MailError('Unable to start Microsoft Graph. Check your PowerShell installation and university policy.') from None
    if data.get('error'):
        raise MailError({'module':'Microsoft Graph could not load. Check PowerShell permissions or install PowerShell 7.',
                         'signin':'Microsoft sign-in expired. Reconnect your university account.',
                         'account':'The signed-in Microsoft account differs from the university sign-in address entered. Verify the address and Microsoft session.',
                         'denied':'Microsoft sign-in or mail access failed. Retry, or ask university IT if Microsoft Graph Mail.Read is allowed.'}[data['error']])
    if action=='receipts':
        return [x for x in data.get('messages',[]) if x['key'] not in seen],data.get('limited',False)
    return [(x['key'],x['body'].encode('utf-8'),False) for x in data.get('messages',[]) if x['key'] not in seen],data.get('limited',False)

def address_for(value):
    value=value.strip().lower()
    if len(value)>254 or not re.fullmatch(r"[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}",value):
        raise MailError('Enter your sign-in email address.')
    return value

def fetch(folder,board,address,seen,action,secret=''):
    if board=='hand':return outlook(folder,address,seen,action)
    if action=='connect':
        secret=''.join(secret.split())
        if not re.fullmatch('[a-zA-Z0-9]{16}',secret):
            raise MailError('Enter a 16-character Google app password, never your account password.')
    else:secret=recall(folder,address)
    result=gmail(address,secret,seen,action=='receipts')
    if action=='connect':remember(folder,address,secret)
    return result
