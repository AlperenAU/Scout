const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const app=$('#app'),modal=$('#modal')
let state,view='inbox',filter='',sort='best',source='',limit=30,working=false,timer
const paths={
 answers:'M4 4h16v13H9l-5 4zM8 9h8M8 13h5',
 applied:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
 profile:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0Z',
 upload:'M12 16V3M6 9l6-6 6 6M3 15v6h18v-6',
 alerts:'M3 5h18v14H3zM3 6l9 7 9-7',
 inbox:'M3 14l3-10h12l3 10v6H3z M3 14h5l2 3h4l2-3h5',
 saved:'M6 21V4q0-1 1-1h10q1 0 1 1v17l-6-4z',
 dismissed:'M3 4h18v5H3z M5 9v12h14V9 M10 13h4',
 settings:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
 boards:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 arrow:'M4 12h16m-7-7 7 7-7 7',external:'M10 5H4v15h15v-6M13 3h8v8M11 13 21 3',
 refresh:'M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6M4 14a8 8 0 0 0 14 4l3-3m0 6v-6h-6',
 add:'M12 4v16M4 12h16',x:'M5 5l14 14M5 19 19 5',
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 work:'M3 7h18v14H3zM8 7V3h8v4M3 12q9 5 18 0M12 13v3',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
 check:'m4 12 5 5L20 6'
}
const icon=k=>'<svg aria-hidden="true" class="ico '+(k=='refresh'?'spin':'')+'" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>'
const esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const mark=b=>'<span aria-hidden="true" class="logo '+b+'">'+({li:'in',hand:'H',intern:'S',grad:'S',remote:'▲',gh:'g',lever:'L',ashby:'A',remotive:'R',manual:'↗'}[b])+'</span>'
const checked=b=>b?' checked':'', when=t=>t?new Date(t*1000).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Never'
const link=(url,text,cls='')=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'" class="'+cls+'">'+text+'</a>'
const btn=(a,label,k,cls='outline')=>'<button type="button" class="'+cls+'" data-act="'+a+'">'+(k?icon(k):'')+label+'</button>'
const menus={inbox:'Inbox',saved:'Saved',applied:'Applied',dismissed:'Dismissed',profile:'Profile',answers:'Answers',alerts:'Email alerts',settings:'Preferences'}
const desc={ashby:'Selected employers by board ID',remotive:'Remote jobs · updated every 8 hours',hand:'University job portal',li:'Professional network',intern:'Student roles in tech, data and more',grad:'Early-career roles in tech and product',remote:'Remote jobs · first page per field',gh:'Selected employers by board ID',lever:'Selected employers by board ID'}
function toast(msg){let node=$('#toast');node.textContent=msg;node.hidden=false;clearTimeout(timer);timer=setTimeout(()=>node.hidden=true,4700)}
async function call(action,data){
 const opts=data===undefined?{}:{method:'POST',headers:{'X-Scout':'1','Content-Type':'application/octet-stream'},body:(data instanceof Blob||typeof data==='string')?data:JSON.stringify(data)}
 const r=await fetch('/api/'+action,opts), value=await r.json()
 if(!r.ok)throw Error(value.error||'Unable to complete request')
 return value
}
function error(e){const msg=e.message==='Failed to fetch'?'Scout is offline. Reopen Scout from the Start menu.':e.message
 if(modal.open&&$('#err')){$('#err').hidden=false;$('#err').textContent=msg}else toast(msg)}
function nav(){
 $('#nav').innerHTML=Object.entries(menus).map(([key,label])=>btn('go:'+key,label, key,view===key?'active':'')).join('')
}
function go(key){
 if(view==='profile'&&profileDirty&&!confirm('Discard unsaved profile changes?'))return
 if(view==='profile')profileDirty=false
 view=!state.configured&&key==='inbox'&&!state.jobs.length&&!state.mail.hand.address&&!state.mail.li.address?'settings':key
 filter='';source='';limit=30;draw();window.scrollTo(0,0)
}
function draw(){
 nav()
 if(view==='answers')return answersPage()
 if(view==='settings')return settings()
 if(view==='alerts')return mailPage()
 if(view==='profile')return openProfile()
 if(view==='applied')return appliedPage()
 const count=state.jobs.filter(j=>j.status===view).length,p=state.prefs
 const failures=state.reports.filter(x=>x.error)
 const boards=[...new Set(state.jobs.filter(j=>j.status===view).map(j=>j.board))]
 if(!boards.includes(source))source=''
 const msg=state.error|| (failures.length?'Couldn’t refresh '+failures.length+' source'+(failures.length===1?'':'s')+'. Check source status for cached results.':'')
 app.innerHTML='<div class="hero"><div><h1>'+({inbox:'Job inbox',saved:'Saved jobs',dismissed:'Dismissed jobs'}[view])+'</h1><p>'+count+' '+(count===1?'listing':'listings')+' · '+(state.busy?'Refreshing…':state.last?'Last checked '+when(state.last):'No searches yet')+'</p></div><div class="act">'+btn('add','Add jobs','add')+btn('search','Refresh','refresh','primary')+'</div></div>'+
 (view==='inbox'&&state.pending.length?'<div class="notice warn">'+state.pending.length+' application confirmation'+(state.pending.length===1?' needs':'s need')+' a match. '+btn('go:applied','Review in Applied')+'</div>':'')+
 (msg?'<div class="notice warn">'+esc(msg)+'</div>':'')+
 '<div class="searchgrid"><section><div class="tools"><input id="query" type="search" aria-label="Filter by role or company" placeholder="Filter by role or company" value="'+esc(filter)+'"><select aria-label="Source" id="source"><option value="">All boards</option>'+boards.map(b=>'<option value="'+b+'" '+(source===b?'selected':'')+'>'+esc(state.boards[b]||'Other')+'</option>').join('')+'</select><select aria-label="Sort" id="sort"><option value="best">Best match</option><option value="recent">Recently added</option><option value="date">Date posted</option></select></div><div id="results"></div></section>'+aside(p)+'</div>'
 $('#sort').value=sort
 $('#sort').onchange=e=>{sort=e.target.value;results()}
 $('#query').oninput=e=>{filter=e.target.value;limit=30;results()}
 $('#source').onchange=e=>{source=e.target.value;limit=30;results()}
 results()
}
function aside(p){
 const hand=p.boards.includes('hand'),li=p.boards.includes('li')
 const url=new URL('https://www.linkedin.com/jobs/search/')
 url.searchParams.set('keywords',p.roles.split(/[,;\n]/)[0])
 if(p.places)url.searchParams.set('location',p.places.split(/[;\n]/)[0])
 const levels=p.levels.flatMap(l=>[['1'],['2'],['3','4'],['4'],['5','6']][state.levels.indexOf(l)])
 if(levels.length)url.searchParams.set('f_E',levels.join(','))
 return '<aside class="side">'+(hand||li?'<div class="card"><div class="between"><h3>Email alerts</h3>'+btn('go:alerts','Manage','alerts','ghost')+'</div>'+
 ['hand','li'].filter(b=>p.boards.includes(b)).map(b=>'<div class="report"><strong>'+state.boards[b]+'</strong><small>'+(state.mail[b].error?'Check connection':state.mail[b].address?state.mail[b].added+' new · '+when(state.mail[b].checked):'Not connected')+'</small></div>').join('')+
 '</div><div class="card"><h3>Search in Chrome</h3>'+
 (hand?link(p.handurl||'https://app.joinhandshake.com/job-search',mark('hand')+'Handshake'+icon('external'),'btn outline'):'')+
 (li?link(p.liurl||url.href,mark('li')+'LinkedIn'+icon('external'),'btn outline'):'')+
 '<p>Use these shortcuts to update your saved searches and alerts.</p></div>':'')+
 '<div class="card"><div class="between"><h3>Your search</h3>'+btn('go:settings','Edit','settings','ghost')+'</div><p>'+esc(p.roles)+'</p><p>'+esc(p.places||'Any location')+'<br>'+esc(p.levels.join(', ')||'All experience levels')+'</p></div>'+
 '<div class="card"><h3>Source status</h3>'+
 (state.reports.map(r=>'<div class="report"><strong>'+state.boards[r.board]+(r.token?' · '+esc(r.token):'')+'</strong><small>'+(r.error?esc(r.error)+(r.good?' · cached':' · unavailable'):r.hits+' matched of '+r.total)+'</small><small>Last success · '+when(r.good)+'</small></div>').join('')||'<p>No automatic sources checked.</p>')+
 '<p>Refresh uses a 5-minute cache, with 1 hour for Himalayas and 8 hours for Remotive.</p>'+ (p.boards.includes('remote')?'<p>Remote data from '+link('https://himalayas.app','Himalayas')+'.</p>':'')+
 (p.boards.includes('intern')||p.boards.includes('grad')?'<p>Student data from '+link('https://github.com/SimplifyJobs','SimplifyJobs')+'.</p>':'')+'</div></aside>'
}
function results(){
 const items=state.jobs.filter(j=>j.status===view&&(!source||j.board===source)&&[j.title,j.company,j.place].join(' ').toLowerCase().includes(filter.trim().toLowerCase()))
 items.sort((a,b)=>(sort==='best'?b.score-a.score:0)||(sort==='recent'?b.first-a.first:0)||b.posted.localeCompare(a.posted)||b.first-a.first)
 $('#results').innerHTML=items.length?items.slice(0,limit).map(card).join('')+(items.length>limit?btn('more','Show more ('+(items.length-limit)+')'):''):
 '<section class="card empty"><div class="icoBox">'+icon(view)+'</div><h2>'+(source||filter?'No listings match this filter':view!=='inbox'?'No '+menus[view].toLowerCase()+' jobs yet':state.busy?'Checking your sources…':'No matches in your inbox')+'</h2><p>'+(source||filter?'Try another company, title or board.':view!=='inbox'?'Jobs you '+(view==='saved'?'save':'dismiss')+' from your inbox appear here.':'Try broader titles or locations, or import a job from an alert.')+'</p><div class="row">'+(source||filter?btn('reset','Clear filters'):view==='inbox'?btn('go:settings','Edit preferences','settings'):btn('go:inbox','Back to inbox','inbox'))+'</div></section>'
}
function card(j){
 const primary=state.boards[j.board]||'Other'
 const badge=j.alert?'Email alert':j.manual?'Imported':j.why.some(x=>/unclear|confirm|not stated/.test(x))?'Check details':j.why.some(x=>x.startsWith('Title'))?'Title match':'Related match'
 return '<article class="card job"><div class="row">'+mark(j.board)+'<div><h3>'+link(j.url,esc(j.title))+'</h3><p>'+esc(j.company||'Company not provided')+' · '+esc(primary)+'</p></div></div>'+
 '<div class="info"><span>'+icon('pin')+esc(j.place||'Location unspecified')+'</span><span>'+icon('work')+esc(j.level||'Level unspecified')+'</span>'+(j.posted?'<span>'+icon('clock')+'Posted '+esc(j.posted)+'</span>':'')+'</div>'+
 stageControl(j)+repeatNotice(j)+(!j.active?'<small>Outside your current results. Verify availability.</small>':'')+
 '<details><summary>Match details</summary><ul>'+j.why.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'+(j.summary?'<p>'+esc(j.summary)+'</p>':'')+'<small>First seen '+when(j.first)+'</small></details>'+
 '<div class="between"><span class="badge '+(badge==='Check details'?'gray':'')+'">'+badge+'</span><div class="act">'+(view!=='inbox'?btn('move:inbox:'+j.id,'Restore',null,'ghost'):'')+(view!=='dismissed'?btn('move:dismissed:'+j.id,'Dismiss',null,'ghost'):'')+(view!=='saved'?btn('move:saved:'+j.id,'Save','saved'):'')+btn('record:'+j.id,'Mark applied','applied')+link(j.url,'View job'+icon('external'),'btn outline')+(view!=='dismissed'?btn('prepare:'+j.id,'Prepare application','arrow','primary'):'')+'</div></div></article>'
}
function dayStamp(d=new Date()){
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
let appliedOrder='new',stageFilter=''
function appliedPage(){
 const jobs=state.jobs.filter(j=>j.status==='applied')
 const week=new Date();week.setDate(week.getDate()-6)
 const weekCount=jobs.filter(j=>j.appliedOn>=dayStamp(week)).length
 app.innerHTML='<div class="hero"><div><h1>Applied jobs</h1><p>'+jobs.length+' recorded · '+weekCount+' in the last 7 days</p></div>'+btn('record','Add past application','add','primary')+'</div>'+
 reviewList()+'<div class="tools"><input type="search" id="pastFilter" aria-label="Search applications" placeholder="Search jobs, employers or notes" value="'+esc(filter)+'"><select id="stageFilter" aria-label="Filter by stage"><option value="">All stages</option>'+stageOptions(['applied','interview','closed'],stageFilter)+'</select><select id="order"  aria-label="Sort by application date"><option value="new">Newest first</option><option value="old">Oldest first</option></select></div><div id="pastList"></div>'
 $('#order').value=appliedOrder
 const render=()=>{
   const list=jobs.filter(j=>(!stageFilter||j.stage===stageFilter)&&[j.title,j.company,j.place,j.notes,j.via,j.cv,state.boards[j.board]].join(' ').toLowerCase().includes(filter.trim().toLowerCase()))
   list.sort((a,b)=>(appliedOrder==='old'?1:-1)*(a.appliedOn.localeCompare(b.appliedOn)||a.first-b.first))
   $('#pastList').innerHTML=list.length?list.slice(0,limit).map(j=>{
     const date=new Date(j.appliedOn+'T12:00:00').toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'})
     return '<article class="card job past"><div class="between"><div class="row">'+mark(j.board)+'<div><h3>'+esc(j.title)+'</h3><p>'+esc([j.company,j.place,state.boards[j.board]].filter(Boolean).join(' · '))+'</p></div></div><span class="badge">'+icon('check')+' Applied '+esc(date)+'</span></div>'+
       '<div class="info"><strong>'+stages[j.stage]+'</strong>'+(j.via?'<span>'+icon('alerts')+esc(j.via)+' confirmation</span>':'')+(j.cv?'<span>CV · '+esc(j.cv)+'</span>':'')+'</div>'+
       (j.notes?'<p class="pastNotes">'+esc(j.notes)+'</p>':'')+
       '<div class="between">'+(j.url?link(j.url,'View posting '+icon('external'),'btn ghost'):'<small>Added without a link</small>')+
       '<div class="act">'+btn('unrecord:'+j.id,j.previous?'Undo applied':'Remove',null,'ghost')+btn('record:'+j.id,'Edit application')+'</div></div></article>'
   }).join('')+(list.length>limit?btn('pastMore','Show more'):''):
    '<section class="card empty"><div class="icoBox">'+icon('applied')+'</div><h2>'+(filter||stageFilter?'No matching applications':'No applications recorded yet')+'</h2><p>'+(filter||stageFilter?'Try another stage, title or employer.':'Choose Mark applied on any job or add an earlier application here, even without a link.')+'</p></section>'
 }
 $('#stageFilter').onchange=e=>{stageFilter=e.target.value;limit=30;render()}
 $('#pastFilter').oninput=e=>{filter=e.target.value;limit=30;render()}
 $('#order').onchange=e=>{appliedOrder=e.target.value;render()}
 render()
}
function recordDialog(id,receipt){
 const j=id?state.jobs.find(x=>x.id===id):null
 if(id&&!j)return toast('Refresh to find this listing.')
 const edit=j?.status==='applied'
 modal.innerHTML='<div class="between"><h2>'+(edit?'Edit application':j?'Mark as applied':'Add past application')+'</h2>'+btn('close','Close','x','ghost')+'</div><p>Record an application you already submitted. This only updates Scout.</p>'+
   '<form id="recordForm">'+(j?'<div class="notice">'+esc([j.title,j.company].filter(Boolean).join(' · '))+'</div>':
   field('title','Job title','Role you applied for','','',true)+field('company','Company','Employer name','','',true)+field('url','Posting link (optional)','https://…','','Add the original link to keep this job out of your inbox.'))+
   '<label class="field"><span>Date applied</span><input name="day" type="date" required value="'+(j?.appliedOn||receipt?.day||dayStamp())+'" max="'+dayStamp()+'"></label>'+
   '<label class="field"><span>Stage</span><select name="stage">'+stageOptions(['applied','interview','closed'],edit?j.stage:'applied')+'</select></label>'+
   field('cv','CV version (optional)','File name or version',j?.cv,j?.cv?'Confirm that this is the version you submitted.':'')+
   '<label class="field"><span>Notes (optional)</span><textarea rows="3" maxlength="3000" name="notes" placeholder="Confirmation number, résumé version, follow-up…">'+esc(j?.notes)+'</textarea></label>'+
   '<p id="err" class="notice warn" hidden></p><div class="act">'+btn('close','Cancel',null,'ghost')+'<button type="submit" class="primary">'+(edit?'Save changes':j?'Mark applied':'Save application')+'</button></div></form>'
 modal.showModal()
 $('#recordForm').onsubmit=async e=>{
   e.preventDefault()
   const submit=e.target.querySelector('[type=submit]')
   submit.disabled=true
   try{
     state=await call('record',{...Object.fromEntries(new FormData(e.target)),id,edit,receipt:receipt?.key,board:receipt?.board})
     modal.close()
     if(!j||receipt){filter='';limit=30;appliedOrder='new'}
     stageFilter=''
     draw()
     toast(edit?'Application updated':'Recorded in Applied')
   }catch(err){error(err)}finally{submit.disabled=false}
 }
}
function field(name,label,example,value,hint='',required=false){
 return '<label class="field"><span>'+label+'</span><input name="'+name+'" '+(required?'required':'')+' placeholder="'+esc(example)+'" value="'+esc(value)+'" maxlength="2500">'+(hint?'<small>'+hint+'</small>':'')+'</label>'
}
function settings(){
 const p=state.prefs
 const choice=b=>'<label class="choice">'+mark(b)+'<span><b>'+state.boards[b]+'</b><small>'+desc[b]+'</small></span><input type="checkbox" name="boards" value="'+b+'"'+checked(p.boards.includes(b))+'></label>'+
 (['gh','lever','ashby'].includes(b)?'<div class="compact" id="wrap'+b+'" '+(p.boards.includes(b)?'':'hidden')+'>'+field(b,'Board IDs',b==='gh'?'stripe, airbnb':b==='ashby'?'notion':'palantir',p[b],'Use the employer ID from the board URL. Separate IDs with commas.')+'</div>':'')
 const title=(i,t)=>'<div class="sign"><span class="icoBox">'+icon(i)+'</span><h2>'+t+'</h2></div>'
 app.innerHTML='<div class="hero"><div><h1>'+(state.configured?'Search preferences':'Set up your search')+'</h1><p>Choose the roles you want and where Scout should look.</p></div>'+$('#art').innerHTML+'</div>'+
 '<form id="prefs"><div class="cols"><section class="card">'+title('settings','Job preferences')+
 field('roles','Field of interest or job titles','e.g. Data science, marketing, analyst',p.roles,'Separate up to eight titles or fields with commas.',true)+
 field('places','Location','e.g. Boston, MA; Chicago; Remote',p.places,'Use semicolons for alternatives. Leave blank for anywhere.')+
 '<span class="lbl">Experience level</span><div class="chips">'+state.levels.map(l=>'<label class="chip"><input type="checkbox" name="levels" value="'+l+'"'+checked(p.levels.includes(l))+'>'+l+'</label>').join('')+'</div><small>Choose any combination. Leave all unchecked for all levels.</small>'+
 '<label class="toggle"><input type="checkbox" name="strict"'+checked(p.strict)+'>Hide jobs missing a requested location or level</label>'+
 '<div class="rule"></div><h3>Search schedule</h3><label class="toggle"><input name="daily" type="checkbox"'+checked(p.daily)+'>Check automatically each day</label><p class="fine">Runs while Scout is open or the next time it starts.</p>'+
 '<div class="compact"><details><summary>Background refresh · '+(state.scheduled?'enabled':'optional')+'</summary><p class="fine">Use Windows Task Scheduler to check at 9 AM while signed in, even when Scout is closed. Daily checks must also be on.</p>'+btn('schedule',state.scheduled?'Remove Windows task':'Enable Windows task','clock')+'</details></div>'+
 '</section><section class="card">'+title('boards','Job boards')+
 '<div class="eyebrow">Chrome shortcuts · automatic email imports</div>'+choice('hand')+choice('li')+
 '<p class="fine">After saving, connect each inbox under <strong>Email alerts</strong>.</p>'+
 '<div class="compact"><details><summary>Use your saved search links</summary>'+field('handurl','Handshake','https://app.joinhandshake.com/…',p.handurl,'Paste your university search link to open your own filters.')+field('liurl','LinkedIn','https://www.linkedin.com/jobs/…',p.liurl,'Otherwise we use your first role and location.')+'</details></div>'+
 '<div class="eyebrow">Automatic search</div>'+['intern','grad','remote','remotive','gh','lever','ashby'].map(choice).join('')+'</section></div>'+
 '<div class="bottom between"><p>Matching runs locally. Himalayas receives your role keywords when selected.</p><div class="act">'+(state.configured?btn('go:inbox','Cancel',null,'ghost'):'')+'<button class="primary" type="submit">Save &amp; search '+icon('arrow')+'</button></div></div></form>'
 $('#prefs').onchange=()=>{for(const b of ['gh','lever','ashby'])$('#wrap'+b).hidden=!$('input[value="'+b+'"]').checked}
 $('#prefs').onsubmit=e=>{
    e.preventDefault()
    const data=new FormData(e.target)
    const prefs=Object.fromEntries(data)
    for(const k of ['levels','boards'])prefs[k]=data.getAll(k)
    for(const k of ['strict','daily'])prefs[k]=data.has(k)
    if(!prefs.boards.length)return toast('Select at least one board.')
    search(prefs)
 }
}

function setBusy(flag){
 working=flag
 document.body.classList.toggle('busy',flag)
 $$('button,form input,form select').forEach(b=>b.disabled=flag)
}
async function search(prefs){
 if(working)return
 const trigger=prefs?$('#prefs button[type=submit]'):$('[data-act="search"]')
 const label=trigger.innerHTML
 trigger.innerHTML=icon('refresh')+' Checking boards…'
 setBusy(true)
 try{
    state=await call('search',{prefs})
    go('inbox')
    toast(state.reports.length?'Search updated. '+state.jobs.filter(j=>j.status==='inbox').length+' in your inbox.':'Preferences saved. Manage automatic imports under Email alerts.')
 }catch(e){trigger.innerHTML=label;error(e)}
 finally{setBusy(false)}
}
function mailPage(){
 const tile=b=>{
   const ms=b==='hand',m=state.mail[b],name=ms?'Outlook on the web':'Gmail'
   const enabled=state.prefs.boards.includes(b)
   const status=!enabled?'Paused':m.error?'Needs attention':m.address?'Connected':'Not connected'
   const heading='<div class="between"><div class="row">'+mark(b)+'<h2>'+state.boards[b]+'</h2></div><span class="badge '+(!enabled||!m.address||m.error?'gray':'')+'">'+status+'</span></div>'
   let body='<p class="eyebrow">'+name+'</p>'
   if(!enabled)body+='<p>Enable this job board in Preferences to use automatic imports.</p>'
   if(m.address){
     body+='<strong>'+esc(m.address)+'</strong><p>Last successful check · '+when(m.checked)+'</p>'+
       '<div class="mailcount"><div><b>'+m.added+'</b>New jobs</div><div><b>'+m.messages+'</b>New alerts</div><div><b>'+m.total+'</b>Total added</div></div>'+
       (m.error?'<div class="notice warn">'+esc(m.error)+'</div>':'')+
       (m.skipped?'<div class="notice warn">'+m.skipped+' new '+(m.skipped===1?'alert':'alerts')+' had no recognizable direct links. Check the original email for details.</div>':'')+
       (m.limited?'<p>Many messages found. This check was limited to recent results.</p>':'')+
       '<div class="row">'+btn('mail:'+b+':check','Check now','refresh','primary')+btn('mail:'+b+':disconnect','Disconnect',null,'ghost')+'</div>'
     body+=receiptOptions(b,enabled)
   }else if(enabled){
     body+=(ms?'<p>Sign in with your university Microsoft account. Scout searches the last seven days for Handshake job alerts using Microsoft Graph.</p><p class="fine">Microsoft requests <strong>Mail.Read</strong>, which permits reading your mailbox. Scout requests bodies only for matching alerts. The Graph PowerShell sign-in persists for your Windows user. Your university may require approval.</p>':
       '<p>Scout searches your Gmail Inbox for LinkedIn job alerts from the last seven days. Leave those emails in your Inbox until imported.</p><p class="fine">Use a dedicated '+link('https://myaccount.google.com/apppasswords','Google app password')+' with 2-Step Verification. It grants broader mail access than Scout uses. Scout opens the Inbox read-only and protects the saved key with Windows.</p>')+
       '<label class="field"><span>'+(ms?'University sign-in address':'Gmail address')+'</span><input type="email" autocomplete="off" placeholder="'+(ms?'you@university.edu':'you@gmail.com')+'" id="address-'+b+'" required></label>'+
       (ms?'<label class="toggle consent"><input type="checkbox" id="msAgree" required><span>I agree to the '+link('https://aka.ms/devservicesagreement','Microsoft terms')+' and allow Scout to download the Graph authentication module locally.</span></label>':
       '<label class="field"><span>Google app password</span><input id="gmailkey" type="password" required autocomplete="new-password" maxlength="24" placeholder="16 characters"><small>Never enter your normal Gmail password.</small></label>')+
       btn('mail:'+b+':connect',ms?'Sign in with Microsoft':'Connect Gmail','arrow','primary')
   }
   return '<section class="card mailbox" id="mail-'+b+'">'+heading+body+'<p class="fine" role="status" id="msg-'+b+'"></p></section>'
 }
 app.innerHTML='<div class="hero"><div><h1>Email alerts</h1><p>Import jobs and track application confirmations from both inboxes.</p></div>'+$('#art').innerHTML+'</div>'+
 '<div class="cols mailcols">'+tile('hand')+tile('li')+'</div>'+
 '<section class="card mailhelp"><div class="between"><h3>'+icon('clock')+' '+(state.prefs.daily?(state.scheduled?'Daily check at 9 AM and catch-up on launch':'Daily check while Scout runs or at next launch'):'Daily checks paused')+'</h3>'+btn('go:settings','Preferences','settings')+'</div>'+
 '<p>Turn on email alerts in '+link('https://support.joinhandshake.com/hc/en-us/articles/218693388-Saving-Job-Searches-and-Receiving-Job-Alerts','Handshake')+' and '+link('https://www.linkedin.com/help/linkedin/answer/a511279','LinkedIn')+'. Connecting checks recent alerts immediately. Scout keeps job links and titles, skips duplicates and leaves emails unchanged. Some tracking links cannot be imported.</p></section>'
}
async function mailAction(board,action){
 const msg=$('#msg-'+board),ms=board==='hand',args={board,action}
 if(action==='connect'){
   for(const el of $$('#mail-'+board+' input'))if(!el.reportValidity())return
   args.address=$('#address-'+board).value.trim()
   if(ms)args.agree=$('#msAgree').checked
   else{args.secret=$('#gmailkey').value;$('#gmailkey').value=''}
 }
 if(action==='disconnect'&&!confirm('Stop automatic imports? Existing listings will stay in Scout. '+(ms?'This removes the Scout connection. The shared Microsoft Graph PowerShell sign-in remains until you sign out of Graph.':'Scout will remove the local key. You can also revoke the dedicated app password in Google.')))return
 msg.textContent=ms&&action==='connect'?'Preparing Microsoft Graph. Complete sign-in in the Microsoft window.':'Updating connection…'
 setBusy(true)
 $$('.mailbox input').forEach(el=>el.disabled=true)
 try{
    state=await call('mail',args)
    mailPage()
    toast(action==='disconnect'?'Disconnected':state.mail[board].added+' new jobs'+(state.receipts[board].enabled?' · '+(state.receipts[board].error||state.receipts[board].added+' marked applied · '+state.receipts[board].queued+' to review'):''))
 }catch(e){
    msg.className='notice warn'
    msg.textContent=e.message
 }finally{
    setBusy(false)
    $$('.mailbox input').forEach(el=>el.disabled=false)
 }
}
function openImport(){
 modal.innerHTML='<div class="between"><h2>Add jobs</h2>'+btn('close','Close','x','ghost')+'</div>'+
 '<p>Add a job yourself or import direct LinkedIn and Handshake job links from an email. Scout reads the file locally and saves only the listings you choose.</p>'+
 '<label class="lbl">Job alert email (.eml)<input id="eml" type="file" accept=".eml,message/rfc822"></label>'+
 '<label class="field"><span>Or paste a copied alert or job links</span><textarea rows="3" id="paste" placeholder="Paste the job section of your email here"></textarea></label>'+
 '<div class="row">'+btn('parse','Find job links','search')+btn('manual','Add manually','add','ghost')+'</div>'+
 '<div class="notice warn" id="err" hidden></div><form id="imports"><div id="entries"></div><div class="act"><button id="commit" class="primary">Add to inbox</button></div></form>'
 modal.showModal()
 $('#eml').onchange=async e=>{let f=e.target.files[0];if(f)await importText(f)}
 $('#paste').onpaste=e=>{
    const rich=e.clipboardData.getData('text/html')
    if(rich&&/linkedin\.com|joinhandshake\.com/i.test(rich)){
        e.preventDefault()
        $('#paste').value=e.clipboardData.getData('text/plain')
        importText(rich)
    }
 }
 $('#imports').onsubmit=async e=>{
    e.preventDefault()
    const jobs=$$('.entry').filter(n=>n.querySelector('[type=checkbox]').checked).map(n=>Object.fromEntries([...n.querySelectorAll('input[name]')].map(el=>[el.name,el.value])))
    if(!jobs.length)return error(Error('Select at least one listing.'))
    try{
        $('#commit').disabled=true
        state=await call('add',{jobs})
        modal.close()
        go('inbox')
        toast('Listings saved. Existing bookmarks and dismissals are preserved.')
    }catch(e){error(e)}finally{$('#commit').disabled=false}
 }
 addEntry({})
}
function addEntry(j){
 const div=document.createElement('section')
 div.className='entry'
 div.innerHTML='<label class="row"><span><input type="checkbox" checked> '+esc(state.boards[j.board]||'Job details')+'</span></label>'+
 '<input name="url" placeholder="https://… · job link" type="url" aria-label="Job URL" required value="'+esc(j.url)+'">'+
 '<input name="title" aria-label="Job title" placeholder="Job title · required" required maxlength="240" value="'+esc(j.title)+'">'+
 '<div class="row"><input aria-label="Company" name="company" placeholder="Company"><input aria-label="Location" name="place" placeholder="Location"></div>'
 div.querySelector('[type=checkbox]').onchange=e=>div.querySelectorAll('input[name]').forEach(x=>x.disabled=!e.target.checked)
 $('#entries').append(div)
}
async function importText(input){
 try{
    $('#err').hidden=true
    if(!input)throw Error('Paste a job alert or enter a listing manually.')
    const rows=await call(input instanceof Blob?'alert':'paste',input)
    if(!rows.length)throw Error('No direct job links found. Some alerts use redirects. Open the job and paste its final URL below.')
    $$('.entry').filter(n=>[...n.querySelectorAll('input[name]')].every(x=>!x.value)).forEach(n=>n.remove())
    const urls=new Set($$('.entry input[name=url]').map(x=>x.value))
    rows.filter(j=>!urls.has(j.url)).forEach(addEntry)
    $('#entries').scrollIntoView({block:'start'})
 }catch(e){error(e)}
}
document.addEventListener('click',async e=>{
 const target=e.target.closest('[data-act]')
 if(!target||working)return
 const [action,key,id]=target.dataset.act.split(':')
 try{
    switch(action){
      case 'go':go(key);break
      case 'answer':if(!key)answerDialog();break
      case 'receipts':await receiptAction(key,id);break
      case 'review':reviewReceipt(key);break
      case 'newFromMail':case 'match':modal.close();recordDialog(id,state.pending[key]);break
      case 'ignore':{
        const r=state.pending[key]
        if(confirm('Remove this suggestion? The email stays in your mailbox.')){
           state=await call('ignore',{receipt:r.key,board:r.board});draw()
        }
        break
      }
      case 'record':recordDialog(key);break
      case 'pastMore':limit+=30;appliedPage();break
      case 'unrecord':{
        const job=state.jobs.find(x=>x.id===key)
        if(!confirm('Remove the application record and notes for '+job.title+'? This does not withdraw the application.'))break
        state=await call('record',{id:key,remove:true})
        draw();toast('Application record removed')
        break
      }
      case 'prepare':await prepareJob(key);break
      case 'mail':await mailAction(key,id);break
      case 'reset':go(view);break
      case 'search':await search();break
      case 'more':limit+=30;results();break
      case 'move':{
        target.disabled=true
        const pos=window.scrollY
        state=await call('status',{id,status:key});draw();window.scrollTo(0,pos)
        toast(key==='inbox'?'Restored to inbox':key==='saved'?'Job saved':'Moved to dismissed')
        break
      }
      case 'schedule':{
        target.disabled=true
        state=await call('schedule',{enable:!state.scheduled})
        target.innerHTML=icon('clock')+(state.scheduled?'Remove Windows task':'Enable Windows task')
        target.closest('details').querySelector('summary').textContent='Background refresh · '+(state.scheduled?'enabled':'optional')
        toast(state.scheduled?'Windows task enabled':'Windows task removed')
        break
      }
      case 'add':openImport();break
      case 'close':modal.close();break
      case 'manual':addEntry({});$('#entries').lastChild.querySelector('[name=url]').focus();break
      case 'parse':await importText($('#paste').value);break
    }
 }catch(e){error(e)}finally{target.disabled=false}
})
$('#brand').onclick=()=>go('inbox')
async function start(){
 try{
    state=await call('state')
    go('inbox')
    setInterval(async()=>{
        if(working||modal.open||['settings','profile','answers','alerts'].includes(view)||document.hidden)return
        try{
            const status=await call('version')
            if(!working&&!modal.open&&view!=='settings'&&view!=='alerts'&&(status.last!==state.last||status.busy!==state.busy||status.mailRevision!==state.mailRevision||status.applicationRevision!==state.applicationRevision)){
                const next=await call('state')
                if(!working&&!modal.open&&!['settings','profile','answers','alerts'].includes(view)){state=next;draw()}
            }
        }catch{}
    },4000)
 }catch(e){error(e)}
}
start()
