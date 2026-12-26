const origin='http://127.0.0.1:52743'
const store=chrome.storage.session
// Restore the local dashboard bridge after an unpacked extension reload.
async function connectDashboards(){
 const tabs=await chrome.tabs.query({url:'http://127.0.0.1/*'})
 await Promise.allSettled(tabs.filter(t=>t.url===origin+'/').map(t=>
   chrome.scripting.executeScript({target:{tabId:t.id},files:['bridge.js']})))
}
chrome.runtime.onInstalled.addListener(connectDashboards)
chrome.runtime.onStartup.addListener(connectDashboards)
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
 if(sender.id!==chrome.runtime.id||sender.url!==origin+'/'||sender.frameId!==0||!sender.tab)return
 if(msg.action==='health'){respond({ok:true,version:chrome.runtime.getManifest().version});return}
 if(msg.action!=='open')return
 const {id,job,version}=msg
 if(!/^[a-f0-9]{24}$/.test(id)||!job.url.startsWith('https://'))return
 ;(async()=>{
    const tab=await chrome.tabs.create({url:job.url,active:true})
    const record={id,version,job,source:sender.tab.id,expires:Date.now()+45*60000}
    await store.set({[tab.id]:record})
    await chrome.action.setBadgeBackgroundColor({tabId:tab.id,color:'#10614e'})
    await chrome.action.setBadgeText({tabId:tab.id,text:'•'})
    await chrome.alarms.create('expire',{periodInMinutes:5})
    respond({ok:true})
 })().catch(()=>respond({ok:false}))
 return true
})
chrome.tabs.onCreated.addListener(async tab=>{
 if(!tab.openerTabId)return
 const ctx=(await store.get(String(tab.openerTabId)))[tab.openerTabId]
 if(!ctx||ctx.child||ctx.expires<Date.now()||ctx.id==='practice')return
 await store.set({[tab.id]:{...ctx,child:true}})
})
chrome.tabs.onRemoved.addListener(async id=>{
 const all=await store.get(null)
 const keys=Object.keys(all).filter(k=>Number(k)===id||all[k].source===id)
 if(keys.length)await store.remove(keys)
})
chrome.alarms.onAlarm.addListener(async alarm=>{
 if(alarm.name!=='expire')return
 const all=await store.get(null)
 const keys=Object.keys(all).filter(k=>all[k].expires<=Date.now())
 if(keys.length)await store.remove(keys)
 if(keys.length===Object.keys(all).length)await chrome.alarms.clear('expire')
})
