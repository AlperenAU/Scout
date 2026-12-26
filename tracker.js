const stages={saved:'Saved',preparing:'Preparing',review:'Ready for review',applied:'Applied',interview:'Interview',closed:'Closed'}
const stageOptions=(names,value)=>names.map(s=>'<option value="'+s+'"'+(value===s?' selected':'')+'>'+stages[s]+'</option>').join('')
function stageControl(j){
 if(j.status!=='saved')return ''
 return '<div class="progress"><label>Stage <select data-stage="'+j.id+'">'+stageOptions(['saved','preparing','review'],j.stage)+'</select></label>'+
   (j.cv?'<small>CV selected · '+esc(j.cv)+'</small>':'')+'</div>'
}
document.addEventListener('change',async e=>{
 const id=e.target.dataset.stage
 if(!id)return
 e.target.disabled=true
 try{state=await call('stage',{id,stage:e.target.value});draw();toast('Stage updated')}
 catch(err){draw();error(err)}
})
function repeatNotice(j){
 return j.possibleRepeat?'<div class="notice warn repeat">A job with this title and employer is already in Applied. Check the posting before you apply again.</div>':''
}
function receiptOptions(b,enabled){
 const r=state.receipts[b],name=b==='li'?'Gmail':'Outlook'
 if(!enabled)return ''
 return '<section class="receipt"><div class="between"><h3>Application confirmations</h3><span class="badge '+(r.enabled?'':'gray')+'">'+(r.enabled?'On':'Off')+'</span></div>'+
   (r.enabled?'<p>Last check · '+when(r.checked)+'<br>'+(r.added||0)+' marked applied · '+(r.queued||0)+' sent for review</p>'+
    (r.error?'<div class="notice warn">'+esc(r.error)+'</div>':'')+
    (r.limited?'<p>Only recent matches were checked. Use Check now to look for more.</p>':''):
    '<p>Check the last seven days of your '+name+' Inbox for application receipts from employers and job sites. Scout reads matching emails locally and marks clear matches as applied.</p>')+
   '<p class="fine">Uncertain matches go to Applied for review. Mail stays unchanged. When daily checks are on, Scout checks hourly while running.</p>'+
   '<div class="row">'+(r.enabled?btn('receipts:'+b+':check','Check confirmations','refresh')+btn('receipts:'+b+':pause','Pause',null,'ghost')+btn('go:applied','View Applied',null,'ghost'):btn('receipts:'+b+':enable','Enable & check','applied'))+'</div></section>'
}
async function receiptAction(board,action){
 const msg=$('#msg-'+board)
 msg.textContent=action==='pause'?'Pausing confirmations…':'Looking for applications…'
 setBusy(true)
 try{
   state=await call('confirmations',{board,action})
   mailPage()
   const r=state.receipts[board]
   toast(action==='pause'?'Confirmation checks paused':r.error||r.added+' marked applied · '+r.queued+' to review')
 }catch(err){msg.textContent=err.message}finally{setBusy(false)}
}
function reviewList(){
 if(!state.pending.length)return ''
 return '<section class="card reviews"><div class="between"><h2>Confirmations to review</h2><span class="badge gray">'+state.pending.length+' pending</span></div><p>Scout couldn’t identify a single job with confidence. Check the email before linking it.</p>'+
   state.pending.map((r,i)=>'<div class="between review"><div><strong>'+esc(r.subject)+'</strong><p>'+(r.board==='li'?'Gmail':'Outlook')+' · '+esc(r.domain)+' · '+esc(r.day)+'</p></div><div class="act">'+btn('ignore:'+i,'Ignore',null,'ghost')+btn('review:'+i,'Match job','applied')+'</div></div>').join('')+'</section>'
}
function reviewReceipt(index){
 const r=state.pending[index]
 const all=state.jobs.filter(j=>j.status!=='applied')
 const sorted=[...all].sort((a,b)=>Number(r.suggestions.includes(b.id))-Number(r.suggestions.includes(a.id)))
 modal.innerHTML='<div class="between"><h2>Match confirmation</h2>'+btn('close','Close','x','ghost')+'</div>'+
   '<p>'+esc(r.subject)+'<br>'+esc(r.domain)+' · '+esc(r.day)+'</p><label class="field"><span>Find a job in Scout</span><input type="search" id="findJob" placeholder="Search by job or company"></label><div id="matches"></div>'+
   '<div class="act">'+btn('newFromMail:'+index,'Add as a past application','add')+'</div>'
 const render=()=>{
   const term=$('#findJob').value.toLowerCase().trim()
   $('#matches').innerHTML=sorted.filter(j=>(j.title+' '+j.company+' '+j.place).toLowerCase().includes(term)).map(j=>
     '<button type="button" class="match" data-act="match:'+index+':'+j.id+'"><strong>'+esc(j.title)+'</strong><small>'+esc([j.company,j.place,state.boards[j.board],j.url].filter(Boolean).join(' · '))+'</small></button>').join('')||'<p>No matching jobs. If you already recorded it, ignore the email.</p>'
 }
 $('#findJob').oninput=render;render();modal.showModal()
}
async function answersPage(){
 app.innerHTML='<p>Opening Answers…</p>'
 try{
   const list=await call('answers',{})
   if(view!=='answers')return
   app.innerHTML='<div class="hero"><div><h1>Reusable answers</h1><p>Keep answers you’ve reviewed and reuse them in Chrome.</p></div>'+btn('answer','New answer','add','primary')+'</div>'+
     '<div class="searchgrid"><section><div class="tools"><input type="search" id="answerFilter" aria-label="Find answers" placeholder="Search questions, answers or employers"></div><div id="library"></div></section>'+
     '<aside class="side"><section class="card"><h3>Using an answer</h3><p>Scout suggests exact matches in the extension. Check the question and employer before ticking the box.</p><p>For a different question or an unsupported form, open <strong>Profile &amp; CV</strong> and copy the answer you want to adapt.</p></section>'+
     '<section class="card"><h3>Private on this PC</h3><p>Windows protects saved answers under your account. Keep passwords, personal disclosures and signatures out of them.</p></section></aside></div>'
   const render=()=>{
     const term=$('#answerFilter').value.toLowerCase().trim()
     $('#library').innerHTML=list.filter(a=>[a.question,a.answer,a.company].join(' ').toLowerCase().includes(term)).map(a=>
       '<article class="card job"><h3>'+esc(a.question)+'</h3><small>'+esc(a.company||'All employers')+' · Confirmed '+esc(a.date)+'</small><p class="pastNotes">'+esc(a.answer)+'</p><div class="between">'+btn('deleteAnswer:'+a.id,'Delete',null,'ghost')+'<div class="act">'+btn('answer:'+a.id,'Edit')+btn('copyAnswer:'+a.id,'Copy',null,'primary')+'</div></div></article>').join('')||
       '<section class="card empty"><div class="icoBox">'+icon('answers')+'</div><h2>'+(term?'No matching answers':'Save your first answer')+'</h2><p>'+(term?'Try a different search.':'Start with a project you are proud of, or draft a motivation answer for a job you saved.')+'</p></section>'
   }
   $('#answerFilter').oninput=render;render()
   $('#library').onclick=async e=>{
     const [action,key]=(e.target.closest('[data-act]')?.dataset.act||'').split(':')
     const a=list.find(x=>x.id===key)
     if(!a)return
     try{
       if(action==='copyAnswer'){await navigator.clipboard.writeText(a.answer);toast('Answer copied')}
       if(action==='answer')answerDialog(a)
       if(action==='deleteAnswer'&&confirm('Delete this answer from Scout?')){
          await call('answers',{save:true,remove:true,id:key,updated:a.updated})
          if(view==='answers')answersPage()
       }
     }catch(err){error(err)}
   }
 }catch(err){if(view==='answers')app.textContent=err.message}
}
function answerDialog(a={}){
 const jobs=state.jobs.filter(j=>['inbox','saved'].includes(j.status)).sort((x,y)=>Number(y.status==='saved')-Number(x.status==='saved'))
 modal.innerHTML='<div class="between"><h2>'+(a.id?'Edit answer':'New answer')+'</h2>'+btn('close','Close','x','ghost')+'</div>'+
  '<form id="answerForm"><label class="field"><span>Original question</span><textarea rows="2" name="question" required maxlength="360" placeholder="What interests you about this internship?">'+esc(a.question)+'</textarea></label>'+
  '<details class="composer"><summary>Draft a motivation answer</summary><p>Choose a job and use your saved profile. Drafting runs on this device.</p>'+
  '<label class="field"><span>Job</span><select id="forJob"><option value="">Choose a job…</option>'+jobs.map(j=>'<option value="'+j.id+'">'+esc([j.title,j.company].filter(Boolean).join(' · '))+'</option>').join('')+'</select></label>'+
  field('detail','What stands out? (optional)','A project, technology or responsibility','')+
  '<div class="row">'+btn('localDraft','Draft locally')+'<button type="button" class="outline" id="useAI" hidden>Draft with Chrome AI</button></div><p id="draftInfo" class="fine">Chrome AI is optional and appears when an on-device model is available.</p></details>'+
  field('company','Employer (optional)','All employers',a.company,'Set an employer to limit suggestions to that company.')+
  '<label class="field"><span>Answer</span><textarea rows="5" maxlength="4000" name="answer" required>'+esc(a.answer)+'</textarea></label>'+
  '<label class="toggle"><input type="checkbox" name="approved" required>I reviewed this answer and want to reuse it.</label><p id="err" class="notice warn" hidden></p>'+
  '<div class="act">'+btn('close','Cancel')+'<button class="primary" type="submit">Save answer</button></div></form>'
 const form=$('#answerForm'),fields=form.elements,ai=$('#useAI'),info=$('#draftInfo')
 modal.showModal()
 hasModel().then(ok=>ai.hidden=!ok)
 async function draft(useAI){
   const job=jobs.find(j=>j.id===$('#forJob').value)
   if(!job)return error(Error('Choose a job first.'))
   const question=fields.question.value.trim()||'Why are you interested in this role?'
   if(!isInterest(question))return error(Error('Use a question about interest in this role or company.'))
   if(fields.answer.value.trim()&&!confirm('Replace the current answer with a draft?'))return
   $('#err').hidden=true
   const detail=fields.detail.value
   form.inert=true;info.textContent='Drafting on this PC…'
   try{
     const {profile,version}=await call('profile',{})
     if(!version)throw Error('Save your profile first.')
     const value=useAI?await aiAnswer(job,profile,question,detail,4000):localAnswer(job,profile,question,detail,4000)
     if(!value||value.length>4000)throw Error('Try a shorter question or detail.')
     if(!form.isConnected)return
     fields.question.value=question;fields.answer.value=value;fields.company.value=job.company||'';fields.approved.checked=false
     const facts=factsFor(job,profile,question,detail)
     info.textContent='Check every fact and personalize your motivation. '+[facts.degree,...facts.focus,facts.evidence].filter(Boolean).join(' · ')
   }catch(err){info.textContent=useAI?'Chrome AI unavailable. Try Draft locally.':err.message}finally{form.inert=false}
 }
 form.querySelector('[data-act=localDraft]').onclick=()=>draft(false)
 ai.onclick=()=>draft(true)
 form.oninput=e=>{if(e.target!==fields.approved)fields.approved.checked=false}
 form.onsubmit=async e=>{
    e.preventDefault()
    form.inert=true
    try{
       await call('answers',{id:a.id,updated:a.updated,save:true,...Object.fromEntries(new FormData(form)),approved:fields.approved.checked})
       modal.close();answersPage();toast('Answer saved')
    }catch(err){error(err)}finally{form.inert=false}
 }
}
