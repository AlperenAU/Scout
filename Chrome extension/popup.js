const $=s=>document.querySelector(s)
const statusLine=$('#status')
const el=(tag,txt='')=>{const item=document.createElement(tag);item.textContent=txt;return item}
const tell=msg=>{statusLine.className='error';statusLine.textContent=msg;$('#controls').hidden=true}
const mime={pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',txt:'text/plain'}
const action=(label,fn,cls='secondary')=>{
 const b=el('button',label);b.className=cls;b.onclick=fn;return b
}
function link(text,href){
 const a=el('a',text)
 a.target='_blank';a.href=href;a.rel='noopener noreferrer';return a
}
function compatible(accept,file){
 const ext=file.split('.').pop().toLowerCase()
 return Boolean(mime[ext])&&(!accept||accept.split(',').some(x=>['.'+ext,mime[ext],'*/*',mime[ext].split('/')[0]+'/*'].includes(x.trim().toLowerCase())))
}
async function request(ctx,action='load',file='',extra={}){
 const result=await chrome.tabs.sendMessage(ctx.source,{...extra,action,id:ctx.id,version:ctx.version,file},{frameId:0})
 if(result?.error)throw Error(result.error)
 if(!result||action==='load'&&!result.profile||action==='cv'&&(!result.bytes||result.name!==file))throw Error('Reopen the Scout dashboard and select this job again.')
 return result
}
async function attachment(ctx,name){
 const cv=await request(ctx,'cv',name)
 return {...cv,mime:mime[name.split('.').pop().toLowerCase()]}
}
function show(section){
 for(const [key,id] of Object.entries({autofill:'fieldsTab',writer:'writeTab',helper:'copyTab'})){
    $('#'+key).hidden=section!==key
    $('#'+id).classList.toggle('selected',key===section)
 }
 $('#controls').hidden=section!=='autofill'||!$('#answers').childElementCount
}
function copyButton(value){
 return action('Copy',async e=>{
    const btn=e.currentTarget
    try{
       const text=typeof value==='function'?value():value
       if(!text)return
       await navigator.clipboard.writeText(text)
       btn.textContent='Copied'
    }catch{btn.textContent='Select text to copy'}
    setTimeout(()=>btn.textContent='Copy',1800)
 })
}
const questionKey=s=>s.trim().replace(/\s+/g,' ').replace(/\s*\*$/,'').toLowerCase()
function inScope(a,job){
 return !a.company||a.company.trim().toLowerCase()===(job.company||'').trim().toLowerCase()
}
function setupHelper(ctx,profile,file,linkedin,library){
 const box=$('#helper')
 if(linkedin){
    const note=el('p','Easy Apply · Choose a saved résumé in LinkedIn or upload the copy below. Use LinkedIn’s own saved answers or copy from Scout. ')
    note.className='notice'
    note.append(link('How to reuse your résumé','https://www.linkedin.com/help/linkedin/answer/a512405'))
    box.append(note)
 }else box.append(el('p','Use these details for fields that need manual entry.'))
 if(file){
   const row=el('div');row.className='pair'
   const name=el('span',file)
   row.append(name,action('Download CV',async e=>{
      const button=e.currentTarget
      button.disabled=true
      try{
        const cv=await attachment(ctx,file)
        const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(cv.bytes),c=>c.charCodeAt(0))],{type:cv.mime}))
        const a=el('a');a.href=url;a.download=file;a.click()
        setTimeout(()=>URL.revokeObjectURL(url),15000)
        name.textContent='Downloaded · '+file
      }catch{ name.textContent='Check that Scout is open and your CV is saved.' }
      finally{button.disabled=false}
   }))
   box.append(row)
 }else box.append(el('p','Save a CV under Profile in Scout to use it here.'))
 if(library.length){
    box.append(el('h3','Reusable answers'))
    for(const a of library){
       const row=el('article')
       row.append(el('strong',a.question),el('small',(a.company||'All employers')+' · Confirmed '+a.date))
       if(!inScope(a,ctx.job))row.append(el('p','Different employer · Adapt before using.'))
       row.append(el('p',a.answer),copyButton(a.answer))
       box.append(row)
    }
 }
 const pairs=[['Name',[profile.first,profile.last].join(' ')],['Email',profile.email],['Phone',profile.phone],['City',profile.city],['LinkedIn',profile.linkedin],['GitHub',profile.github],['Portfolio',profile.portfolio],['Skills',profile.skills],['Summary',profile.summary]]
 for(const item of profile.work||[])pairs.push(['Employer',item.company],['Title',item.title],['Experience',item.description])
 for(const item of profile.education||[])pairs.push(['School',item.school],['Degree',item.degree],['Major',item.major])
 for(const [key,value] of pairs){
   if(!value)continue
   const row=el('article');row.className='pair'
   const span=el('span');span.append(el('small',key),el('div',value))
   row.append(span,copyButton(value))
   box.append(row)
 }
}
function setupWriter(ctx,profile,questions){
 const box=$('#writer'),q=el('textarea'),detail=el('textarea'),answer=el('textarea'),count=el('small'),info=el('p')
 const job=ctx.job
 const initial=questions[0]
 q.rows=2;q.maxLength=360;q.id='ask'
 q.value=initial?.label||('Why are you interested in this '+(/\bintern/i.test(job.title)?'internship':'role')+(job.company?' at '+job.company:'')+'?')
 detail.rows=1;detail.id='focus';detail.maxLength=240;detail.placeholder='e.g. testing new control algorithms on hardware'
 answer.id='answer';answer.rows=7
 const length=()=>{count.textContent=answer.value.length+' characters · '+(answer.value.trim().match(/\S+/g)||[]).length+' words'}
 const generate=()=>{
   if(!isInterest(q.value)){info.textContent='Use a question about interest in the role or company. Answer personal disclosures yourself.';answer.value='';length();return}
   answer.value=localAnswer(job,profile,q.value,detail.value,initial?.max)
   info.textContent='Local draft · Check the facts and make the motivation your own.'
   if(factsFor(job,profile,q.value).cobot)info.append(' ',link('Cobot source','https://www.co.bot/vision'))
   length()
 }
 const bar=el('div');bar.className='pair'
 const ai=action('Draft with Chrome AI',async()=>{
    if(!isInterest(q.value))return generate()
    ai.disabled=true
    info.textContent='Drafting on this device…'
    try{
       const text=await aiAnswer(job,profile,q.value,detail.value,initial?.max)
       if(!text)throw Error()
       answer.value=text
       info.textContent='Chrome AI draft · Check every fact before using.'
       length()
    }catch{info.textContent='Chrome AI was unavailable. Use the local draft instead.'}
    finally{ai.disabled=false}
 })
 ai.hidden=true
 hasModel().then(ok=>ai.hidden=!ok)
 bar.append(action('Draft locally',generate),ai,copyButton(()=>answer.value))
 const label=(txt,id)=>{const l=el('label',txt);l.htmlFor=id;return l}
 box.append(label('Motivation question','ask'),q,label('What stands out about this job? (optional)','focus'),detail,bar,answer,count,info)
 const save=action('Save to Answers',async()=>{
   if(!q.value.trim()||!answer.value.trim())return
   if(!confirm('Save this reviewed answer for '+(job.company||'all employers')+'?'))return
   save.disabled=true
   try{
      await request(ctx,'saveAnswer','',{question:q.value,answer:answer.value})
      info.textContent='Saved. Reopen Scout to use this answer.'
   }catch(e){info.textContent=e.message}finally{save.disabled=false}
 })
 box.append(save)
 answer.oninput=length
 for(const item of questions){
    const use=action('Use in preview · '+item.label.slice(0,50),()=>{
       if(!answer.value.trim())return
       item.edit.value=answer.value.trim();item.edit.dispatchEvent(new Event('input',{bubbles:true}))
       item.chosen.checked=false
       show('autofill');item.row.scrollIntoView({block:'nearest'});item.edit.focus()
    })
    box.append(use)
 }
 generate()
}
async function start(){
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
 const onPractice=tab.url==='http://127.0.0.1:52743/practice'
 let ctx=(await chrome.storage.session.get(String(tab.id)))[tab.id]
 if(onPractice){
    // Practice stays local. Rebind on each opening, even after session storage was cleared.
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:['bridge.js']})
    const info=await chrome.tabs.sendMessage(tab.id,{action:'practice',id:'practice'},{frameId:0})
    if(!info?.version)return tell(info?.error||'Start Scout and save your profile before practicing.')
    ctx={id:'practice',job:info.job,version:info.version,source:tab.id,expires:Date.now()+45*60000}
 }
 if(!ctx||ctx.expires<=Date.now())return tell('Open the Scout dashboard, choose Prepare application on a job, and use the tab Scout opens. Keep the dashboard open.')
 const job=$('#job')
 job.append(el('h3',ctx.job.title),el('p',ctx.job.company))
 if(!tab.url)return tell('Click Scout in the application tab to grant access.')
 const url=new URL(tab.url)
 const dest=el('strong',url.hostname);dest.id='site';job.append(dest)
 const practice=ctx.id==='practice'&&tab.url==='http://127.0.0.1:52743/practice'
 if(!practice&&(ctx.id==='practice'||url.protocol!=='https:'))return tell('Only HTTPS application pages and Scout’s local practice form are supported.')
 const linkedin=/(^|\.)linkedin\.com\.?$/i.test(url.hostname)
 const {profile,file,library=[]}=await request(ctx)
 $('nav').hidden=false
 $('#writeTab').onclick=()=>show('writer')
 $('#copyTab').onclick=()=>show('helper')
 $('#fieldsTab').onclick=()=>show('autofill')
 setupHelper(ctx,profile,file,linkedin,library)
 if(linkedin){
    $('#fieldsTab').hidden=true
    setupWriter(ctx,profile,[])
    show('helper')
    return
 }
 show('autofill')
 const token=crypto.randomUUID()
 let scan
 try{[scan]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:inspectForm,args:[tab.url,{token}]})}
 catch{setupWriter(ctx,profile,[]);return tell('Chrome cannot reach this form. Use the copy tools above.')}
 const fields=scan?.result||[]
 const matches=proposals(fields.filter(f=>f.type!=='file'),profile)
 const files=fields.filter(f=>f.type==='file')
 let cvHint=''
 if(files.length===1&&file&&compatible(files[0].accept,file)){
   matches.unshift({...files[0],value:file,cv:true})
 }else if(files.length){
   cvHint=!file?'Save a CV under Profile.':files.length>1?'Multiple CV fields found. Attach manually.':'The saved CV format is not accepted here.'
 }
 let changed=false
 for(const f of fields){
   if(f.occupied||!['textarea','text'].includes(f.type)||matches.some(m=>m.key===f.key))continue
   const label=questionKey(f.label)
   const same=library.filter(a=>questionKey(a.question)===label)
   const exact=same.filter(a=>inScope(a,ctx.job)).sort((a,b)=>Number(!!b.company)-Number(!!a.company))[0]
   if(exact&&label.length>=6){
      matches.splice(matches[0]?.cv?1:0,0,{...f,draft:true,saved:exact,value:exact.answer,hint:'Saved answer · '+(exact.company||'All employers')+' · '+exact.date})
      continue
   }
   const terms=label.match(/[a-z]{4,}/g)||[]
   if(same.length||library.some(a=>terms.length>=3&&terms.filter(t=>questionKey(a.question).includes(t)).length>=terms.length*0.7))changed=true
   if(!f.occupied&&['textarea','text'].includes(f.type)&&isInterest(f.label)&&!matches.some(m=>m.key===f.key)){
      matches.splice(matches[0]?.cv?1:0,0,{...f,draft:true,value:localAnswer(ctx.job,profile,f.label,'',f.max)})
   }
 }
 if(changed)cvHint+=' A saved question or employer differs. Compare it under Profile & CV.'
 if(!matches.length){
   setupWriter(ctx,profile,[])
   return tell(cvHint||'No matching empty fields. Use Draft answer or Profile & CV for manual entry.')
 }
 statusLine.textContent=cvHint||'Review the suggested values. Uncheck any you want to skip.'
 const entries=[]
 const confirm=$('#destination')
 if(practice)confirm.checked=true
 const selected=()=>entries.filter(r=>r.chosen.checked&&(r.cv||r.edit.value.trim())).map(r=>r.cv?{key:r.key,attach:true}:{key:r.key,value:r.edit.value.trim()})
 function update(){
    const values=selected(),upload=values.some(r=>r.attach)
    const n=values.length-Number(upload)
    $('#fill').disabled=!confirm.checked||!values.length
    $('#fill').textContent=upload?(n?'Fill '+n+' & attach CV':'Attach CV'):'Fill '+n+' selected field'+(n===1?'':'s')
    $('#caution').textContent=upload?'This may immediately upload your CV to the site above. Verify the attachment before submitting.':'Some forms save as you type. Review before submitting.'
 }
 for(const m of matches){
   const row=el('article'),label=el('label'),chosen=el('input')
   chosen.type='checkbox';chosen.checked=!m.draft
   label.append(chosen,document.createTextNode(m.cv?'Attach saved CV':m.label))
   row.append(label)
   if(m.hint)row.append(el('small',m.hint))
   const edit=el(m.type==='textarea'||m.draft?'textarea':'input')
   if(edit.tagName==='INPUT')edit.type='text'
   edit.value=m.value;edit.setAttribute('aria-label',m.label)
   if(m.cv){
      row.className='cv'
      row.append(el('div',file),el('small','File field · '+m.label))
   }else if(m.choices)row.append(el('div',m.display))
   else row.append(edit)
   if(m.draft){
      row.className='draft'
      const warning=el('small')
      const review=()=>{
         chosen.checked=false
         const over=m.max>0&&edit.value.length>m.max
         chosen.disabled=over||!edit.value.trim()
         warning.textContent=(over?'Shorten to fit. ':'Review and tick to include. ')+edit.value.length+(m.max>0?' / '+m.max:'')+' characters'
         warning.className=over?'over':''
      }
      row.append(warning)
      if(!m.saved)row.append(action('Refine draft',()=>{
        show('writer');$('#ask').value=m.label;$('#answer').value=edit.value;$('#answer').dispatchEvent(new Event('input'))
      }))
      edit.oninput=review;review()
   }
   $('#answers').append(row)
   entries.push({...m,chosen,edit,row})
 }
 setupWriter(ctx,profile,entries.filter(x=>x.draft&&!x.saved))
 $('#controls').hidden=false
 document.addEventListener('input',update)
 update()
 $('#fill').onclick=async()=>{
   const values=selected()
   if(!confirm.checked||!values.length)return
   $('#fill').disabled=true
   $('#controls').inert=true;$('#answers').inert=true
   try{
     const uploading=values.find(v=>v.attach)
     const current=await request(ctx)
     for(const entry of entries){
        if(entry.saved&&entry.chosen.checked&&!current.library?.some(a=>a.id===entry.saved.id&&a.updated===entry.saved.updated))throw Error()
     }
     if(uploading)uploading.cv=await attachment(ctx,file)
     const [active]=await chrome.tabs.query({active:true,currentWindow:true})
     const latest=onPractice?ctx:(await chrome.storage.session.get(String(tab.id)))[tab.id]
     if(!latest||latest.id!==ctx.id||latest.expires<Date.now()||active.id!==tab.id||active.url!==tab.url)throw Error()
     values.sort((a,b)=>Number(!!a.attach)-Number(!!b.attach))
     const [report]=await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[scan.documentId]},func:inspectForm,args:[tab.url,{token,values}]})
     const done=report.result
     if(!Array.isArray(done))throw Error()
     $('#controls').hidden=true
     $('#answers').replaceChildren()
     statusLine.textContent='Filled '+done.length+' of '+values.length+' selections. '+(uploading&&done.includes(uploading.key)?'CV selected. Verify the site accepted it. ':'')+'Review the application and submit it yourself.'
     if(done.length&&!practice){
        try{await request(ctx,'review','',{attached:!!uploading&&done.includes(uploading.key)})}
        catch{statusLine.textContent+=' Check its stage in Saved.'}
     }
     for(const m of matches)if(values.some(v=>v.key===m.key)&&!done.includes(m.key))$('#answers').append(el('p','Skipped · '+m.label))
   }catch{tell('The form or profile changed, or Scout is unavailable. Check the form before trying again.')}
 }
}
start().catch(e=>tell(e.message.includes('Could not establish connection')?'Keep the original Scout dashboard open and prepare this job again.':e.message))
