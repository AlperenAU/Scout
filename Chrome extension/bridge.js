if(location.origin==='http://127.0.0.1:52743' && ['/','/practice'].includes(location.pathname) && window===window.top&&!globalThis.__scoutBridge){
 globalThis.__scoutBridge=true
 const practice=location.pathname==='/practice'
 const answer=(scoutReply,request,error)=>window.postMessage({scoutReply,request,error,channel:2},location.origin)
 function live(){try{return !!chrome.runtime.id}catch{return false}}
 async function load(id,version){
    const r=await fetch('/api/application',{method:'POST',headers:{'X-Scout':'1'},body:JSON.stringify({id})})
    const info=await r.json()
    if(!r.ok)throw Error(info.error)
    if(version!==info.version&&!(practice&&id==='practice'&&version===undefined))throw Error('Your profile changed. Prepare the application again.')
    return info
 }
 async function receive(e){
    if(e.source!==window||e.origin!==location.origin||e.data?.channel!==2)return
    if(!live()){window.removeEventListener('message',receive);return}
    const {scoutAction,id,version,request}=e.data
    try{
       if(scoutAction==='health'){
          const status=await chrome.runtime.sendMessage({action:'health'})
          if(status?.ok&&live())answer('ready',request)
          return
       }
       if(scoutAction!=='launch'||!navigator.userActivation.isActive)return
       const {job}=await load(id,version)
       if(!live())return
       const result=await chrome.runtime.sendMessage({action:'open',job,id,version})
       if(!result?.ok)throw Error('Could not open that application. Try Prepare application again.')
       answer('started',request)
    }catch(err){
       if(live()&&scoutAction==='launch'&&!/context invalidated/i.test(err.message))answer('failed',request,err.message)
    }
 }
 if(!practice){
    window.addEventListener('message',receive)
    answer('connected')
 }
 chrome.runtime.onMessage.addListener((msg,sender,send)=>{
    if(!live()||sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('popup.html')||!['load','cv','practice','review','saveAnswer'].includes(msg.action))return
    if(practice!==(msg.id==='practice'))return
    if(msg.action==='practice'&&practice){
       load('practice').then(({job,version})=>send({job,version})).catch(e=>send({error:e.message}))
       return true
    }
    load(msg.id,msg.version).then(async x=>{
       const call=async (path,data)=>{
          const r=await fetch('/api/'+path,{method:'POST',headers:{'X-Scout':'1'},body:JSON.stringify(data)})
          const info=await r.json()
          if(!r.ok)throw Error(info.error)
          return info
       }
       if(msg.action==='load'){
          const library=await call('answers',{})
          return send({profile:x.profile,file:x.file,library})
       }
       if(msg.action==='saveAnswer'){
          await call('answers',{save:true,approved:true,company:x.job.company,question:msg.question,answer:msg.answer})
          return send({ok:true})
       }
       if(msg.action==='review'&&!practice){
          return send(await call('stage',{quiet:true,id:x.id,stage:'review',version:x.version,attached:msg.attached===true}))
       }
       if(!x.file||x.file!==msg.file)throw Error('CV changed. Prepare this job again.')
       const r=await fetch('/api/attachment',{method:'POST',headers:{'X-Scout':'1'},body:JSON.stringify({id:x.id,version:x.version,file:x.file})})
       if(!r.ok)throw Error('Cannot retrieve the saved CV. Check your Scout profile.')
       const blob=await r.blob()
       if(!blob.size||blob.size>6000000)throw Error('Check the saved CV size.')
       const reader=new FileReader()
       reader.onload=()=>send({name:x.file,bytes:reader.result.split(',')[1]})
       reader.onerror=()=>send({error:'Could not read this CV.'})
       reader.readAsDataURL(blob)
    }).catch(e=>send({error:e.message}))
    return true
 })
}
