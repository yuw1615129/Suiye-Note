/* Raw note strings only. Settings and projects retain their original keys. */
const NoteDB=(()=>{
 const mode='suiye.store.v1',prefix='suiye-lab:',gate='suiye:store'
 const legacyKeys=()=>Object.keys(localStorage).filter(k=>k.startsWith(prefix))
 const original=localStorage.getItem(mode)
 let lease,db,cache,channel,release,switching=false
 const held=()=>new Promise((ready,reject)=>{
  lease=navigator.locks.request(gate,{mode:'shared'},()=>new Promise(resolve=>{
   release=resolve;ready()
  })).catch(reject)
 })
 function check(){
  if(localStorage.getItem(mode)!==original||switching)throw Error('主库已变化，请刷新')
 }
 function open(){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open('suiye.notes',1)
   req.onupgradeneeded=()=>{
    req.result.createObjectStore('notes')
    req.result.createObjectStore('state')
   }
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
  })
 }
 function tx(connection,access,work){
  return new Promise((resolve,reject)=>{
   const t=connection.transaction(['notes','state'],access)
   t.oncomplete=()=>resolve()
   t.onabort=()=>reject(t.error||Error('数据版本冲突'))
   try{work(t.objectStore('notes'),t.objectStore('state'),t)}
   catch(e){t.abort();reject(e)}
  })
 }
 // Page the clone buffers even for editor startup. All batches share one snapshot.
 function scan(notes,each,finish){
  function page(range){
   const keys=notes.getAllKeys(range,128),values=notes.getAll(range,128)
   values.onsuccess=()=>{
    const ids=keys.result
    for(let i=0;i<ids.length;i++)each(ids[i],values.result[i])
    if(ids.length===128)page(IDBKeyRange.lowerBound(ids.at(-1),true))
    else finish()
   }
  }
  page()
 }
 async function load(connection,version){
  const result=new Map()
  await tx(connection,'readonly',(notes,state,t)=>{
   const stamp=state.get('version')
   stamp.onsuccess=()=>{if(stamp.result!==version)t.abort()}
   scan(notes,(k,v)=>result.set(k,v),()=>{})
  })
  return result
 }
 // Derived candidate keys only. Revalidate the full source in recall.ts.
 function route(url){
  const u=new URL(captureUrl(url).url)
  return u.host+u.pathname.replace(/\/$/,'')+u.search
 }
 function routes(raw){
  const set=new Set()
  if(!raw)return set
  let n
  try{n=JSON.parse(raw)}catch{return set}
  if(!n?.deletedAt&&typeof n?.body==='string'){
   for(const m of n.body.matchAll(/^> 原文摘录自 \[[^\r\n]*\]\((https?:\/\/[^\s]+)\)\r?$/gm))
    try{set.add(route(m[1]))}catch{}
  }
  return set
 }
 function indexChange(state,k,old,v){
  const before=routes(old),after=routes(v)
  for(const path of before)if(!after.has(path))state.delete(['route',path,k])
  for(const path of after)if(!before.has(path))state.put(1,['route',path,k])
 }
 async function visit(url,accept){
  if(!db){
   for(const k of legacyKeys())if(accept(k,localStorage.getItem(k)))break
   return
  }
  const path=route(url)
  await tx(db,'readonly',(notes,state,t)=>{
   const stamp=state.get('version')
   stamp.onsuccess=()=>{if(stamp.result!==original)t.abort()}
   const request=state.getAllKeys(IDBKeyRange.bound(['route',path],['route',path,[]]))
   request.onsuccess=()=>{
    let i=0
    function read(){
     if(i>=request.result.length)return
     const key=request.result[i++][2],r=notes.get(key)
     r.onsuccess=()=>{if(!accept(key,r.result??null))read()}
    }
    read()
   }
  })
 }
 async function ensureIndex(){
  const indexed=await new Promise((ok,fail)=>{
   const r=db.transaction('state').objectStore('state').get('routes')
   r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)
  })
  if(indexed===original)return
  // Keep a committed cursor if a cold lookup hits the worker deadline.
  let done=false
  while(!done)await tx(db,'readwrite',(notes,state,t)=>{
   const version=state.get('version'),ready=state.get('routes'),progress=state.get('routeCursor')
   progress.onsuccess=()=>{
    if(version.result!==original)return t.abort()
    if(ready.result===original){done=true;return}
    const last=progress.result?.version===original?progress.result.key:null
    if(!last)state.delete(IDBKeyRange.bound(['route'],['route',[]]))
    const range=last?IDBKeyRange.lowerBound(last,true):null
    const keys=notes.getAllKeys(range,256),values=notes.getAll(range,256)
    values.onsuccess=()=>{
     keys.result.forEach((k,i)=>indexChange(state,k,null,values.result[i]))
     if(keys.result.length===256)state.put({version:original,key:keys.result.at(-1)},'routeCursor')
     else{state.delete('routeCursor');state.put(original,'routes');done=true}
    }
   }
  })
 }
 const equal=(a,b)=>a.size===b.size&&Array.from(a).every(([k,v])=>b.get(k)===v)
 const legacy=()=>new Map(legacyKeys().map(k=>[k,localStorage.getItem(k)]))
 const getItem=k=>cache&&k.startsWith(prefix)?cache.get(k)??null:localStorage.getItem(k)
 const keys=()=>cache?[...Object.keys(localStorage).filter(k=>!k.startsWith(prefix)),...cache.keys()]:Object.keys(localStorage)
 function update(k,v){
  if(v===null)cache.delete(k)
  else cache.set(k,v)
 }
 function refresh(k){
  if(!cache||!k.startsWith(prefix))return
  const r=db.transaction('notes').objectStore('notes').get(k)
  r.onsuccess=()=>{
   const oldValue=getItem(k),newValue=r.result??null
   if(oldValue===newValue)return
   update(k,newValue)
   window.dispatchEvent(new StorageEvent('storage',{key:k,newValue,oldValue}))
  }
 }
 async function init(){
  if(navigator.locks)await held()
  check()
  if(!original)return
  db=await open()
  if(location.pathname.endsWith('/recall.html'))return ensureIndex()
  channel=new BroadcastChannel('suiye.notes.'+original)
  const pending=new Set()
  channel.onmessage=e=>cache?refresh(e.data):pending.add(e.data)
  cache=await load(db,original)
  for(const k of pending)refresh(k)
 }
 async function put(k,v){
  check()
  const expected=getItem(k)
  await tx(db,'readwrite',(notes,state,t)=>{
   const r=notes.get(k)
   r.onsuccess=()=>{
    if((r.result??null)!==expected){t.abort();return}
    indexChange(state,k,expected,v)
    if(v===null)notes.delete(k)
    else notes.put(v,k)
   }
  })
  update(k,v)
  channel.postMessage(k)
 }
 function write(k,v){
  check()
  if(cache)return put(k,v)
  if(v===null)localStorage.removeItem(k)
  else localStorage.setItem(k,v)
 }
 function replaceLegacy(rows){
  for(const k of legacyKeys())if(!rows.has(k))localStorage.removeItem(k)
  const grow=[]
  for(const [k,v] of rows){
   const old=localStorage.getItem(k)
   if(old===v)continue
   if(old!==null&&old.length>=v.length)localStorage.setItem(k,v)
   else grow.push(k)
  }
  for(const k of grow)localStorage.setItem(k,rows.get(k))
  if(!equal(rows,legacy()))throw Error('旧库校验失败')
 }
 async function legacyDigest(rows){
  const raw=JSON.stringify([...rows.keys()].sort().map(k=>[k,rows.get(k)]))
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))).join('-')
 }
 async function change(){
  check()
  switching=true
  release();await lease
  try{
   await navigator.locks.request(gate,{ifAvailable:true},async lock=>{
    if(!lock||original!==localStorage.getItem(mode))throw Error('请关闭其他工作台和侧栏，再试一次')
    const before=legacy()
    const digest=await legacyDigest(before)
    const source=cache||before
    for(const [k,v] of source)if(!parseStoredNote(v,k.slice(prefix.length)))throw Error('存在损坏的笔记，请先检查备份')
    if(cache){
     if(!equal(cache,await load(db,original)))throw Error('数据已变化，请刷新')
     let expected
     await tx(db,'readonly',(_,state)=>{
      const r=state.get('legacy')
      r.onsuccess=()=>{expected=r.result}
     })
     if(expected!==digest||!equal(before,legacy()))throw Error('旧库已变化，已停止回写，请先导出备份')
     try{replaceLegacy(cache);localStorage.removeItem(mode)}
     catch(e){replaceLegacy(before);throw e}
    }else{
     const stamp=crypto.randomUUID(),dest=await open()
     try{
      await tx(dest,'readwrite',(notes,state)=>{
       notes.clear()
       state.delete(IDBKeyRange.bound(['route'],['route',[]]))
       for(const [k,v] of before){notes.put(v,k);indexChange(state,k,null,v)}
       state.delete('routeCursor');state.put(stamp,'routes')
       state.put(digest,'legacy')
       state.put(stamp,'version')
      })
      if(!equal(before,await load(dest,stamp))||!equal(before,legacy()))throw Error('复制校验失败')
      localStorage.setItem(mode,stamp)
     }finally{dest.close()}
    }
    location.reload()
   })
  }catch(e){await held();switching=false;throw e}
 }
 async function verify(){
  check()
  if(cache&&!equal(cache,await load(db,original)))throw Error('其他窗口已修改，请刷新再备份')
 }
 return {ready:init(),visit,verify,getItem,keys,write,change,get active(){return !!cache}}
})()
document.addEventListener('DOMContentLoaded',async()=>{
 const failed=()=>{document.body.textContent='笔记库未能打开。请检查本机存储权限并重新加载，勿卸载扩展。'}
 try{
  if(localStorage.getItem('suiye.store.v1'))await NoteDB.ready
  else NoteDB.ready.catch(failed)
  for(const tag of document.querySelectorAll('script[type="application/x-suiye"]')){
   const s=document.createElement('script')
   s.async=false;s.onerror=failed;s.src=tag.src;tag.replaceWith(s)
  }
 }catch{failed()}
})
