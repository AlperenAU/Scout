// Runs in Chrome's isolated world. During discovery, no profile values reach the page.
function inspectForm(expectedUrl,request){
 if(location.href!==expectedUrl||window!==window.top)throw Error('Page changed')
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
 const visibleNode=el=>el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&el.getClientRects().length>0
 function fieldInfo(el){
    const visible=visibleNode(el)||(el.type==='file'&&[...el.labels||[]].some(visibleNode))
    if(!visible||el.matches(':disabled,[readonly]')||el.closest('[hidden],[inert],[aria-hidden="true"],[role=search]'))return null
    if(!['text','email','url','tel','textarea','select-one','month','date','number','file'].includes(el.type))return null
    const aria=(el.getAttribute('aria-labelledby')||'').split(' ').map(x=>document.getElementById(x)?.innerText||'').join(' ').trim()
    const label=[...el.labels||[]].map(l=>{
      const copy=l.cloneNode(true)
      copy.querySelectorAll('input,select,textarea,button,svg,script,style').forEach(x=>x.remove())
      return copy.textContent.trim()
    }).join(' ').trim()
    const description=aria||el.getAttribute('aria-label')||label||el.placeholder||''
    const raw=el.getAttribute('data-automation-id')||el.name||el.id||''
    const meta=normalize(raw+' '+description+' '+el.autocomplete+' '+el.placeholder)
    const context=normalize(el.closest('fieldset')?.querySelector('legend')?.innerText)
    if(/\b(consent|agree|authorize|authoriz\w*|authoris\w*|citizen\w*|sponsor\w*|visa|permit|legally|eligible|salary|wage|pay|compensation|gender|race|ethnicity|ethnic|veteran|disability|disabled|birth|age|passport|ssn|social security|signature|certify|criminal|password|login|code verification|otp|verification|reference|referee|emergency|referral|referred|recruiter|supervisor|manager name|parents?|spouse|preferred name|search|guardian|bank|religion|demographic|identity|attestation|pronouns?|card number|contact person)\b/.test(meta+' '+context))return null
    if(el.form?.querySelector('input[type=password]'))return null
    if(el.type==='file'){
        if(el.files.length||el.value||el.multiple||el.hasAttribute('webkitdirectory'))return null
        const names=normalize([aria,label,el.getAttribute('aria-label'),raw,el.name,el.id].join(' '))
        if(!/\b(resume|cv|curriculum vitae)\b/.test(names)||/\b(cover|letter|reference|passport|transcript|photo|portfolio|certificate|additional|optional document|supporting|other|sample|previous)\b/.test(names+' '+context))return null
        if(description&&!/\b(resume|cv|curriculum vitae|attach|upload|choose file|select file)\b/.test(normalize(description)))return null
        return {type:'file',label:(description||'Résumé / CV').slice(0,160),raw,context,accept:el.accept,occupied:false}
    }
    // Keep occupied positions for history numbering without reading their values into the popup.
    const occupied=el.type==='select-one'
        ? el.selectedIndex>=0&&!!el.value.trim()&&!/^(select|please select|choose)( |$)/.test(normalize(el.selectedOptions[0]?.text))
        : !!el.value.trim()
    const title=description||raw||el.autocomplete
    if(!title||title.length>360)return null
    return {label:title.replace(/\s+/g,' ').trim(),raw,context,occupied,type:el.type,autocomplete:el.autocomplete||'',max:el.maxLength,
      choices:el.type==='select-one'?[...el.options].filter(o=>!o.disabled&&o.value).slice(0,800).map(o=>[o.text.trim(),o.value]):null}
 }
 if(!request.values){
    const fields=[]
    const controls=new Map()
    for(const el of document.querySelectorAll('input,textarea,select')){
       const info=fieldInfo(el)
       if(!info)continue
       const key=String(fields.length)
       if(!info.occupied)controls.set(key,{el,tag:JSON.stringify(info)})
       fields.push({...info,key})
       if(fields.length>=200)break
    }
    globalThis.__scoutScan={controls,token:request.token}
    return fields
 }
 const scan=globalThis.__scoutScan
 if(!scan||scan.token!==request.token)throw Error('Review expired')
 delete globalThis.__scoutScan
 const results=[]
 for(const row of request.values){
   const control=scan.controls.get(row.key)
   if(location.href!==expectedUrl||!control||!control.el.isConnected||control.tag!==JSON.stringify(fieldInfo(control.el)))continue
   const el=control.el
   if(el.type==='file'){
      const cv=row.cv
      if(!cv||!cv.bytes||!cv.name||el.files.length)continue
      const data=Uint8Array.from(atob(cv.bytes),s=>s.charCodeAt(0))
      const file=new File([data],cv.name,{type:cv.mime})
      const transfer=new DataTransfer()
      transfer.items.add(file)
      el.files=transfer.files
      if(el.files.length!==1||el.files[0].size!==file.size)continue
      for(const name of ['input','change'])el.dispatchEvent(new Event(name,{bubbles:true}))
      results.push(row.key)
      continue
   }
   if(!row.value||typeof row.value!=='string'||(el.maxLength>0&&row.value.length>el.maxLength))continue
   const proto=el.tagName==='INPUT'?HTMLInputElement.prototype:el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLSelectElement.prototype
   const setter=Object.getOwnPropertyDescriptor(proto,'value').set
   const old=el.value
   setter.call(el,row.value)
   if(!el.validity.valid||el.value!==row.value){setter.call(el,old);continue}
   for(const name of ['input','change'])el.dispatchEvent(new Event(name,{bubbles:true}))
   if(el.value===row.value&&el.validity.valid)results.push(row.key)
 }
 return results
}

function proposals(fields,profile){
 const normalize=s=>String(s||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/\blinked in\b/g,'linkedin').replace(/\bgit hub\b/g,'github')
 const map={
  first:'first|first name|given name|given names|legal first name|fname|firstname',
  last:'last|last name|family name|surname|legal last name|lname|lastname',
  full:'full name|your name|full legal name|name|applicant name|candidate name|legal name',
  email:'email|e mail|email address|e mail address|contact email|personal email|confirm email|confirm email address',
  phone:'phone|telephone|tel|phone number|mobile|mobile number|mobile phone|mobile phone number|cell phone|cell phone number|contact number|telephone number',
  street:'address|street|address line 1|address line one|street address|address1|address line1|street address line 1|address level 1 street',
  city:'city|town|city town|town city|current city|address level2|address level 2|location city',
  region:'state|province|state province|region|state or province|address level1|address level 1|state region',
  country:'country|country region|country of residence|country name|current country',
  postcode:'zip|zip code|postal code|zip postal code|postcode|postal zip code',
  linkedin:'linkedin|linked in|linkedin profile|linkedin url|linkedin profile url|linkedin link|linkedin profile link',
  github:'github|git hub|github url|github profile|github profile url|github link',
  portfolio:'portfolio|portfolio link|website|portfolio url|personal website|personal website url|portfolio website|personal url|website url|website portfolio',
  skills:'skills|key skills|technical skills',summary:'professional summary|resume summary|profile summary',
  'work.company':'company|company name|employer|employer name|current company|current employer|organization|organization name|most recent employer',
  'work.title':'job title|position title|current job title|role title|position held|most recent job title',
  'work.description':'responsibilities|job responsibilities|role description|job description|duties',
  'education.school':'school|college|university|institution|school name|university name|institution name|school or university|school university|college or university',
  'education.degree':'degree|degree type|degree name|degree obtained',
  'education.major':'field of study|discipline|major|major field of study|major discipline',
  'education.end':'graduation date|graduation year|expected graduation date|expected graduation year|year of graduation'
 }
 const aliases=new Map(Object.entries(map).flatMap(([k,s])=>s.split('|').map(t=>[t,k])))
 const rows=[],counts={}
 let group=''
 for(const f of fields){
    const text=normalize(f.label).replace(/^(your |applicant |candidate |job application |application |personal information )/,'').replace(/ (optional|required)$/,'')
    const raw=normalize(f.raw).replace(/^(job application |application |candidate |urls )/,'')
    const auto=normalize(f.autocomplete)
    let key=aliases.get(text)
    if(!key&&(!text||text===normalize(f.raw)||['enter value','type here'].includes(text)))key=aliases.get(raw)||aliases.get(auto)
    let section=/education|academic/.test(f.context)?'education':/employment|experience|history/.test(f.context)?'work':group
    if(!key&&section&&/^(start date|date from|from|start|start year|end date|date to|to|end|end year)$/.test(text)){
       key=section+(/start|from/.test(text)?'.start':'.end')
    }
    if(!key)continue
    let value,hint=''
    if(key.includes('.')){
       const [kind,prop]=key.split('.')
       group=kind
       const index=counts[key]||0
       counts[key]=index+1
       const item=profile[kind]?.[index]
       value=item?.[prop]
       if(!value)continue
       hint=(kind==='education'?'Education':'Work')+' '+(index+1)+' · '+(item.company||item.school||'')
       if(['start','end'].includes(prop)){
          if(/\b(present|now|current)\b/i.test(value))continue
          const year=value.match(/\b(?:19|20)\d\d\b/)?.[0]
          if(text.includes('year'))value=year
          if(f.type==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(value))continue
          if(f.type==='month'){
             const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
             const month=months.indexOf(value.toLowerCase().slice(0,3))+1||Number(value.match(/^\d{4}-(\d\d)/)?.[1])
             if(!year||!month)continue
             value=year+'-'+String(month).padStart(2,'0')
          }
       }
    }else{
       if((key==='full'&&/education|experience|employment|company|school/.test(f.context))||key==='full'&&text==='name'&&group)continue
       value=key==='full'?[profile.first,profile.last].join(' '):profile[key]
       group=''
    }
    if(f.occupied||!value||f.max>0&&value.length>f.max)continue
    if(f.type==='email'&&key!=='email'||f.type==='tel'&&key!=='phone'||f.type==='number'&&!/^\d+$/.test(value))continue
    const proposal={...f,value,hint,keyName:key}
    if(f.choices){
       const matches=f.choices.filter(([label,option])=>normalize(label)===normalize(value)||normalize(option)===normalize(value))
       if(matches.length!==1)continue
       proposal.value=matches[0][1];proposal.display=matches[0][0]
    }
    rows.push(proposal)
 }
 return rows
}
