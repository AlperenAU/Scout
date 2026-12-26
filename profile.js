let profileDirty=false, current, pendingCV=null, discardCV=false, extractText='', ready=false, reading=false
const groups={work:{company:'Employer',title:'Job title',start:'Start date',end:'End date',description:'Responsibilities'},education:{school:'School or university',degree:'Degree',major:'Field of study',start:'Start date',end:'End or graduation date'}}
const personal={first:'First name',last:'Last name',email:'Email',phone:'Phone',street:'Street address',city:'City',region:'State or province',postcode:'Postal code',country:'Country'}
const links={linkedin:'LinkedIn URL',github:'GitHub URL',portfolio:'Website or portfolio'}
const localButton=(id,label,k,cls='outline')=>'<button type="button" class="'+cls+'" data-local="'+id+'">'+(k?icon(k):'')+label+'</button>'
const intro=(i,t)=>'<div class="sign"><span class="icoBox">'+icon(i)+'</span><h2>'+t+'</h2></div>'
const pendingBridge=new Map()
function sendBridge(action,extra={}){
 return new Promise(resolve=>{
   const request=crypto.randomUUID()
   const timeout=setTimeout(()=>{pendingBridge.delete(request);resolve(null)},action==='health'?2000:7500)
   pendingBridge.set(request,data=>{clearTimeout(timeout);pendingBridge.delete(request);resolve(data)})
   window.postMessage({scoutAction:action,channel:2,request,...extra},location.origin)
 })
}
let connectionCheck=0
async function checkBridge(){
 const n=++connectionCheck
 const answer=await sendBridge('health')
 if(n===connectionCheck){
    ready=answer?.scoutReply==='ready'
    if($('#setup')&&current)$('#setup').innerHTML=setupUI()
 }
 return !!answer||ready
}
window.addEventListener('message',e=>{
 if(e.source!==window||e.origin!==location.origin||e.data?.channel!==2||!e.data.scoutReply)return
 if(e.data.scoutReply==='connected')checkBridge()
 else pendingBridge.get(e.data.request)?.(e.data)
})
window.addEventListener('focus',()=>{if(view==='profile')checkBridge()})
window.addEventListener('beforeunload',e=>{if(profileDirty){e.preventDefault();e.returnValue=true}})
checkBridge()
function setupUI(){
 if(ready)return '<div class="row"><span class="badge">'+icon('check')+' Extension connected</span></div><p>Choose Prepare application, open the form, then click Scout in the Chrome toolbar to review and fill it.</p>'+localButton('practice','Try a practice form','external')
  return '<p>Check that Scout 1.3 is enabled in this Chrome profile. You can open the practice page directly and click the toolbar icon there.</p>'+localButton('practice','Try a practice form','external')+'<details><summary>Extension setup</summary><ol><li>Go to <strong>chrome://extensions</strong>.</li><li>Enable <strong>Developer mode</strong> and choose <strong>Load unpacked</strong>.</li><li>Select the folder below, then pin Scout.</li></ol><code>'+esc(current.extension)+'</code>'+localButton('path','Copy folder path')+'</details>'
}
function fields(schema,p){
 return '<div class="formgrid">'+Object.entries(schema).map(([name,label])=>{
   const req=['first','last','email'].includes(name), big=['description','summary','skills'].includes(name)
   const value=esc(p[name])
   const input=big?'<textarea rows="3" name="'+name+'" maxlength="4000">'+value+'</textarea>':'<input name="'+name+'" type="'+(name==='email'?'email':'text')+'" value="'+value+'" maxlength="4000" '+(req?'required':'')+(['start','end'].includes(name)?' placeholder="e.g. May 2025"':'')+'>'
   return '<label class="field '+(big||name==='street'||name==='portfolio'?'wide':'')+'"><span>'+label+(req?' *':'')+'</span>'+input+'</label>'
 }).join('')+'</div>'
}
function block(group,item){
 return '<div class="history" data-group="'+group+'"><div class="between"><strong>'+esc(item.company||item.school||(group==='work'?'Employment':'Education'))+'</strong>'+localButton('remove','Remove','x','ghost')+'</div>'+fields(groups[group],item)+'</div>'
}
function historyUI(group,title){
 return '<section class="card"><div class="between"><h2>'+title+'</h2>'+localButton('add-'+group,'Add entry','add')+'</div><p class="fine">Most recent first. Add each entry in the order you want it filled.</p><div id="'+group+'List">'+(current.profile[group]||[]).map(item=>block(group,item)).join('')+'</div></section>'
}
function draft(){
 const read=area=>Object.fromEntries([...area.querySelectorAll('[name]')].map(i=>[i.name,i.value.trim()]))
 const p=read($('#contact'))
 for(const group of Object.keys(groups))p[group]=$$('.history[data-group="'+group+'"]').map(read)
 return p
}
function renderProfile(){
 const p=current.profile, filename=pendingCV?.name||(!discardCV&&current.file)
 app.innerHTML='<div class="hero"><div><h1>Application profile</h1><p>Review your details once and reuse them on selected applications.</p></div>'+$('#art').innerHTML+'</div>'+
 '<form id="candidate" autocomplete="off"><div class="profilegrid"><aside><section class="card">'+intro('upload','Your CV')+
 '<label class="drop" id="drop"><input type="file" id="cvfile" accept=".pdf,.docx,.txt">'+icon('upload')+'<strong>'+(filename?'Replace CV':'Choose or drop a CV')+'</strong><small>PDF, DOCX or TXT · up to 6 MB</small></label>'+
 (filename?'<p class="filename"><strong>'+esc(filename)+'</strong><br><small>'+(pendingCV?'Pending review':'Saved on this PC')+'</small></p><div class="row">'+(!pendingCV?localButton('download','Download'):'')+localButton('removeCV','Remove',null,'ghost')+'</div>':'')+
 '<p id="cvstatus" role="status" class="fine">Import suggests details and fills empty fields. You can also enter everything manually.</p>'+
 (extractText?'<details open><summary>Extracted text</summary><pre>'+esc(extractText)+'</pre></details>':'')+'</section>'+
 '<section class="card">'+intro('boards','Chrome extension')+'<div id="setup">'+setupUI()+'</div></section>'+
 '<section class="card"><h3>Local storage</h3><p>Windows protects your saved profile and CV. On supported employer forms, Scout can attach the file shown in your preview when you approve the fill.</p>'+(current.version?localButton('delete','Delete profile and CV',null,'ghost'):'')+'</section></aside>'+
 '<div class="profilemain"><section class="card" id="contact">'+intro('profile','Personal details')+fields(personal,p)+
 '<div class="rule"></div><h3>Professional links</h3>'+fields(links,p)+'<div class="rule"></div><h3>Reusable text</h3>'+fields({skills:'Skills',summary:'Professional summary'},p)+'</section>'+
 historyUI('work','Work experience')+historyUI('education','Education')+'</div></div>'+
 '<div class="savebar between"><label class="toggle"><input id="reviewed" type="checkbox" required>I reviewed these details and approve them for autofill.</label><button class="primary" id="saveProfile">'+icon('check')+'Save profile</button></div></form>'
 $('#candidate').oninput=e=>{if(!['reviewed','cvfile'].includes(e.target.id))dirty()}
 $('#candidate').onsubmit=async e=>{
    e.preventDefault()
    if(reading)return
    const save=$('#saveProfile')
    save.disabled=true
    const p=draft()
    try{
        current=await call('save-profile',{version:current.version,profile:p,cv:pendingCV,remove:discardCV,approved:$('#reviewed').checked})
        pendingCV=null;discardCV=false;extractText='';profileDirty=false
        renderProfile();window.scrollTo(0,0);toast('Profile saved. Use Prepare application on a job or try the practice form.')
    }catch(e){error(e)}finally{save.disabled=false}
 }
 $('#cvfile').onchange=e=>uploadCV(e.target.files[0])
 $('#drop').ondragover=e=>e.preventDefault()
 $('#drop').ondrop=e=>{e.preventDefault();uploadCV(e.dataTransfer.files[0])}
 $('#candidate').onclick=async e=>{
    const b=e.target.closest('[data-local]')
    if(!b||reading)return
    const a=b.dataset.local
    try{
        if(a==='remove'){b.closest('.history').remove();dirty()}
        if(a.startsWith('add-')){
            const group=a.slice(4),list=$('#'+group+'List')
            if(list.children.length>=12)return toast('Up to 12 entries per section.')
            list.insertAdjacentHTML('beforeend',block(group,{}));list.lastChild.querySelector('input').focus();dirty()
        }
        if(a==='removeCV'){current.profile=draft();pendingCV=null;discardCV=true;extractText='';renderProfile();dirty()}
        if(a==='download'){
            const res=await fetch('/api/attachment',{method:'POST',headers:{'X-Scout':'1'},body:'{}'})
            if(!res.ok)throw Error('Unable to load CV.')
            const url=URL.createObjectURL(await res.blob()),anchor=document.createElement('a')
            anchor.href=url;anchor.download=current.file;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
        }
        if(a==='delete'&&confirm('Permanently delete your saved profile and CV? This will not change your jobs or email settings.')){
            current=await call('save-profile',{delete:true,version:current.version})
            profileDirty=false;pendingCV=null;discardCV=false;extractText='';renderProfile();toast('Profile and CV deleted.')
        }
        if(a==='path'){await navigator.clipboard.writeText(current.extension);toast('Folder path copied.')}
        if(a==='practice'){if(profileDirty)return toast('Save your changes first.');await prepareJob('practice')}
    }catch(e){error(e)}
 }
}
function dirty(){profileDirty=true;$('#reviewed').checked=false}
async function openProfile(){
 app.innerHTML='<p>Opening your profile…</p>'
 try{
    const result=await call('profile',{})
    if(view!=='profile')return
    current=result;pendingCV=null;discardCV=false;extractText=''
    renderProfile();checkBridge()
 }catch(e){app.innerHTML='<p>'+esc(e.message)+'</p>'}
}
async function uploadCV(file){
 if(!file||reading)return
 if(!/\.(pdf|docx|txt)$/i.test(file.name)||file.size>6000000||!file.size)return toast('Choose a PDF, DOCX or TXT file up to 6 MB.')
 reading=true
 const form=$('#candidate')
 $('#cvstatus').textContent='Reading your CV locally…'
 try{
   const res=await fetch('/api/cv',{method:'POST',headers:{'X-Scout':'1','X-CV-Type':file.name.split('.').pop().toLowerCase()},body:file})
   const data=await res.json()
   if(!res.ok)throw Error(data.error)
   const bytes=await new Promise((resolve,reject)=>{
       const reader=new FileReader()
       reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(Error('Could not load the file.'));reader.readAsDataURL(file)
   })
   if(!form.isConnected)return
   const p=draft()
   for(const [k,v] of Object.entries(data.draft)){
       if(Array.isArray(v)){if(!p[k].some(x=>Object.values(x).some(Boolean)))p[k]=v}
       else if(!p[k])p[k]=v
   }
   current.profile=p;pendingCV={bytes,name:file.name};discardCV=false;extractText=data.text
   renderProfile();dirty()
   $('#cvstatus').textContent='Check names, dates and work history against the text below. Previously entered details were kept.'
   toast('CV read. Verify the suggested details before saving.')
 }catch(e){if(form.isConnected){$('#cvstatus').textContent=e.message;$('#cvfile').value=''}}
 finally{reading=false}
}
async function prepareJob(id){
 const result=await call('profile',{})
 if(!result.version||(id!=='practice'&&!await checkBridge())){
    modal.innerHTML='<h2>'+(result.version?'Connect the Chrome extension':'Set up your application profile')+'</h2><p>'+(result.version?'Follow the installation steps under Profile, refresh Scout and try again.':'Upload your CV or enter your details, then review and save your profile.')+'</p><div class="act">'+btn('close','Cancel')+localButton('profile','Open profile','profile','primary')+'</div>'
    modal.showModal()
    modal.querySelector('[data-local]').onclick=()=>{modal.close();go('profile')}
    return
 }
 const job=id==='practice'?{title:'Practice application',company:'Scout',url:location.origin+'/practice'}:state.jobs.find(j=>j.id===id)
 if(!job)throw Error('This job is no longer available.')
 modal.innerHTML='<h2>Prepare application</h2><p><strong>'+esc(job.title)+'</strong><br>'+esc(job.company)+' · '+esc(new URL(job.url).hostname)+'</p>'+
 repeatNotice(job)+'<p>Open the form in the new tab, then click Scout in the Chrome toolbar. Review the employer, destination and proposed values before filling.</p>'+
 '<div class="notice">'+(id==='practice'?'Try a sample Cobot question and CV attachment. The practice form stays on your PC.':/(^|\.)linkedin\.com$/i.test(new URL(job.url).hostname)?'Easy Apply uses LinkedIn’s own saved résumé. Use Scout to draft answers, copy your details or download a CV.':'Review the CV filename before filling. Uploads may start immediately. Draft answers are optional. You submit the form.')+'</div>'+
 '<div class="act">'+btn('close','Cancel')+localButton('launch','Open selected job','external','primary')+'</div>'
 modal.showModal()
 modal.querySelector('[data-local]').onclick=async()=>{
    modal.close()
    if(id==='practice'){window.open('/practice','_blank','noopener');return}
    const reply=await sendBridge('launch',{id,version:result.version})
    if(!reply){checkBridge();toast('Scout lost its connection. Check the open tabs and try Prepare application again if needed.');return}
    if(reply.scoutReply==='started'){
       try{state=await call('stage',{id,stage:'preparing',opened:true});if(['saved','inbox'].includes(view))draw()}
       catch{return toast('Job opened. Refresh to check its stage.')}
    }
    toast(reply.scoutReply==='started'?'Application opened. Click Scout when the form is visible.':reply.error||'Could not open the job.')
 }
}
