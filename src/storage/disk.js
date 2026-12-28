// A single workspace owns the writer. Only an explicit opt-in stores the handle.
async function config(value){
 const db=await new Promise((resolve,reject)=>{
  const r=indexedDB.open('suiye.disk',1)
  r.onupgradeneeded=()=>r.result.createObjectStore('settings')
  r.onsuccess=()=>resolve(r.result)
  r.onerror=()=>reject(r.error)
 })
 try{
  return await new Promise((resolve,reject)=>{
   const read=value===undefined,tx=db.transaction('settings',read?'readonly':'readwrite')
   const s=tx.objectStore('settings')
   const r=read?s.get('mirror'):value?s.put(value,'mirror'):s.delete('mirror')
   tx.oncomplete=()=>resolve(r.result)
   tx.onabort=()=>reject(tx.error)
  })
 }finally{db.close()}
}
export function setupDisk({serialize,statusText}){
 const $=id=>document.getElementById('disk'+id)
 const toggle=$('Toggle'),state=$('State'),scope=$('Scope'),remember=$('Remember')
 const permission={mode:'readwrite'}
 let record,release,timer,writing=false,queued=false,active=false
 function history(result){
  try{
   if(result)localStorage.setItem('suiye.disk.'+result,String(Date.now()))
   $('History').textContent=['ok','fail'].map((key,i)=>{
    const t=Number(localStorage.getItem('suiye.disk.'+key))
    return (i?'上次失败':'上次写入成功')+' · '+(t?new Date(t).toLocaleString():'暂无')
   }).join(' / ')
  }catch{}
 }
 function controls(){
  toggle.disabled=writing
  scope.disabled=remember.disabled=!!record
  toggle.textContent=record?'停止并忘记文件':'选择新文件并开启'
  $('Now').hidden=!active
  $('Now').disabled=writing
  $('Resume').hidden=!record||active
 }
 function acquire(){
  return new Promise((resolve,reject)=>{
   navigator.locks.request('suiye:disk-writer',{ifAvailable:true},lock=>{
    if(!lock){resolve(false);return}
    return new Promise(done=>{release=done;resolve(true)})
   }).catch(reject)
  })
 }
 function schedule(){
  if(!active)return
  clearTimeout(timer)
  timer=setTimeout(write,900)
 }
 async function write(){
  if(!active)return
  if(writing){queued=true;return}
  writing=true;controls()
  let stream
  try{
   const {handle,size,time,full}=record
   const data=serialize(full)
   if(size&&JSON.parse(data).notes.length===0)throw Error('empty')
   stream=await handle.createWritable({mode:'exclusive'})
   const previous=await handle.getFile()
   if(previous.size!==size||previous.lastModified!==time)throw Error('changed')
   await stream.write(data)
   const check=await handle.getFile()
   if(check.size!==size||check.lastModified!==time)throw Error('changed')
   await stream.close();stream=null
   const file=await handle.getFile()
   record={handle,size:file.size,time:file.lastModified,full}
   history('ok')
   if(remember.checked){
    try{await config(record)}
    catch{active=false;state.textContent='文件写入成功，无法记住文件，已暂停';return}
   }
   state.textContent='已写入 '+handle.name
  }catch(e){
   if(stream)await stream.abort().catch(()=>{})
   history('fail');active=false
   state.textContent=e.name==='NoModificationAllowedError'?'文件被其他写入任务占用，已暂停':({empty:'笔记库为空，已保留上一次镜像',changed:'外部文件已变化，已阻止覆盖',partial:'部分数据异常，未覆盖备份',oversize:'超过 16 MiB 恢复上限'})[e.message]||'无法写入或记录文件，请检查权限'
   statusText('磁盘备份暂停，请检查数据与安全')
  }finally{
   writing=false;controls()
   if(queued){queued=false;schedule()}
  }
 }
 async function resume(manual){
  const access=await record.handle[manual?'requestPermission':'queryPermission'](permission)
  if(access!=='granted'){state.textContent='等待文件授权，尚未写入';return}
  active=true
  await write()
 }
 $('Resume').onclick=async()=>{
  $('Resume').disabled=true;toggle.disabled=true
  try{await resume(true)}catch{state.textContent='授权失败，可停止并重新选择文件'}
  finally{$('Resume').disabled=false;controls()}
 }
 $('Now').onclick=()=>{clearTimeout(timer);write()}
 toggle.onclick=async()=>{
  toggle.disabled=true
  try{
   if(record){
    active=false;clearTimeout(timer)
    if(remember.checked)await config(null)
    record=null;state.textContent='已停止，磁盘上的文件保留'
    return
   }
   if(!window.showSaveFilePicker){state.textContent='浏览器不支持，请使用导出备份';return}
   scope.disabled=remember.disabled=true
   const handle=await window.showSaveFilePicker({suggestedName:'随页笔记-'+Date.now()+'.json',types:[{description:'JSON',accept:{'application/json':['.json']}}]})
   if(!await acquire()){state.textContent='其他工作台已在管理备份';return}
   const saved=await config().catch(e=>{if(remember.checked)throw e;return null})
   if(saved){state.textContent='已有记住的文件，请刷新后恢复';return}
   const f=await handle.getFile()
   if(f.size||!handle.name.toLowerCase().endsWith('.json')){state.textContent='请选择新的空白 JSON 文件';return}
   record={handle,size:0,time:f.lastModified,full:scope.value==='full'}
   active=true;await write()
  }catch(e){state.textContent=e.name==='AbortError'?'已取消':'文件设置失败，请检查授权和本机存储'}
  finally{if(!record){release?.();release=null}controls()}
 }
 window.addEventListener('note-saved',schedule)
 window.addEventListener('storage',e=>{
  if(e.key?.startsWith('suiye-lab:')||record?.full&&/^suiye\.(memory|project|prompt)\./.test(e.key))schedule()
 })
 document.addEventListener('click',e=>{
  if(e.target.closest('#trashed button')||record?.full&&e.target.closest('#savePrompt,#removePrompt'))schedule()
 },true)
 window.addEventListener('portable-change',schedule)
 history()
 window.addEventListener('load',async()=>{
  try{
   const saved=await config()
   if(!saved)return
   if(!await acquire()){state.textContent='其他工作台正在管理备份';return}
   record=await config()
   if(!record){release();release=null;return}
   remember.checked=true;scope.value=record.full?'full':'notes'
   await resume(false)
  }catch{state.textContent='未能恢复文件，请检查授权或重新选择'}
  finally{controls()}
 })
}
