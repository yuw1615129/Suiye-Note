function dailyStorage(prefix,store){
 const partialKey='部分快照'
 function prune(keys){
  return keys.filter(k=>k!==partialKey).sort().slice(0,-3)
 }
 let dbPromise
 function database(){
  return dbPromise??=new Promise((resolve,reject)=>{
   const req=indexedDB.open('suiye.backups',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('daily')
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
  })
 }
 function request(req){
  return new Promise((resolve,reject)=>{
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
  })
 }
 async function backup(){
  const db=await database().catch(()=>null)
  const rows=[]
  let skipped=0
  for(const key of NoteDB.keys()){
   if(!key.startsWith(prefix))continue
   const n=parseStoredNote(NoteDB.getItem(key),key.slice(prefix.length))
   if(!n||!Number.isFinite(n.time)){skipped++;continue}
   if(!n.deletedAt&&n.time>0)rows.push(n)
  }
  if(!rows.length){
   if(skipped)throw Error('没有可备份的有效笔记')
   return 0
  }
  const time=Date.now(),day=skipped?partialKey:new Date(time).toISOString().slice(0,10)
  const copy={format:'suiye-lab-1',time,notes:rows,...(skipped?{skipped}:{})}
  if(!db){
   if(!store)throw Error('storage unavailable')
   await store.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'})
   const copies=(await store.get('suiyeDaily')).suiyeDaily||{}
   copies[day]=copy
   for(const k of prune(Object.keys(copies)))delete copies[k]
   await store.set({suiyeDaily:copies})
   return skipped
  }
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('daily','readwrite'),store=tx.objectStore('daily')
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)
   store.put(copy,day)
   const keys=store.getAllKeys()
   keys.onsuccess=()=>prune(keys.result).forEach(k=>store.delete(k))
  })
  return skipped
 }
 async function tracked(){
  try{
   const skipped=await backup()
   diag(skipped?'vault.partial':'vault.ok',{count:skipped})
   return skipped
  }catch(e){diag('vault.fail');throw e}
 }
 return {database,request,backup:tracked}
}
