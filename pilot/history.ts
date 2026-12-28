// IndexedDB serializes read/write transactions across both extension pages.
// Metadata stays small so browsing history never loads all messages.
export type Summary={uid:string,group:string,name:string,rev:string,time:number,bytes:number}
export type RecordBody={turns:{question:string,answer:string,label:string}[],provider?:string}
let opening:Promise<IDBDatabase>|undefined
function database(){
 return opening??=new Promise<IDBDatabase>((resolve,reject)=>{
  const open=indexedDB.open('suiye.conversations',1)
  open.onupgradeneeded=()=>{
   open.result.createObjectStore('summary',{keyPath:'uid'}).createIndex('group','group')
   open.result.createObjectStore('content')
  }
  open.onerror=()=>{opening=undefined;reject(open.error)}
  open.onsuccess=()=>{
   open.result.onversionchange=()=>{open.result.close();opening=undefined}
   resolve(open.result)
  }
 })
}
export async function listChats(group:string):Promise<Summary[]>{
 const db=await database()
 return new Promise((resolve,reject)=>{
  const r=db.transaction('summary').objectStore('summary').index('group').getAll(group)
  r.onsuccess=()=>resolve(r.result.sort((a,b)=>b.time-a.time))
  r.onerror=()=>reject(r.error)
 })
}
export async function getChat(meta:Summary):Promise<RecordBody>{
 const db=await database()
 return new Promise((resolve,reject)=>{
  const r=db.transaction('content').objectStore('content').get(meta.uid)
  r.onsuccess=()=>r.result?.rev===meta.rev?resolve(r.result.body):reject(Error('会话已更新，请重新打开'))
  r.onerror=()=>reject(r.error)
 })
}
export async function writeChat(group:string,name:string,old?:Summary,data?:RecordBody):Promise<Summary>{
 const json=data?JSON.stringify(data):''
 const bytes=json?new Blob([json]).size:0
 if(bytes>262144)throw Error('单个会话上限 256 KiB，请导出后新建')
 const body=json?JSON.parse(json):undefined
 const item={uid:old?.uid||crypto.randomUUID(),group,name:name.trim().slice(0,64)||'新对话',time:Date.now(),rev:crypto.randomUUID(),bytes}
 const db=await database()
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['summary','content'],'readwrite')
  const meta=tx.objectStore('summary'),content=tx.objectStore('content')
  let reason='存储失败，请导出并检查空间'
  tx.oncomplete=()=>resolve(item)
  tx.onabort=()=>reject(Error(reason))
  const read=meta.get(item.uid)
  read.onsuccess=()=>{
   if(old&&(read.result?.rev!==old.rev||old.group!==group||read.result.group!==group)){
    reason='会话已在别处更新，未覆盖。请导出或重新打开';tx.abort();return
   }
   if(!body){meta.delete(item.uid);content.delete(item.uid);return}
   if(old){meta.put(item);content.put({rev:item.rev,body},item.uid);return}
   const count=meta.count()
   count.onsuccess=()=>{
    if(!old&&count.result>=100){reason='本机已有 100 条会话，请先清理';tx.abort();return}
    meta.put(item);content.put({rev:item.rev,body},item.uid)
   }
  }
 })
}

export async function clearChats(){
 const db=await database()
 return new Promise<void>((resolve,reject)=>{
  const tx=db.transaction(['summary','content'],'readwrite')
  tx.oncomplete=()=>resolve()
  tx.onabort=()=>reject(tx.error)
  tx.objectStore('summary').clear()
  tx.objectStore('content').clear()
 })
}
