// Only fixed codes, scoped enums and bounded integers. Never store free text,
// URLs, note IDs, credentials, prompts, raw model names, errors or stacks.
const diagnostics=(()=>{
 const key='suiye.diag.v1',store=globalThis.chrome?.storage?.local
 const catalog=new Map()
 function group(level,entries){
  for(const [code,label] of Object.entries(entries))catalog.set(code,{label,level})
 }
 group('正常',{
  'float.failed':'划词工具加载失败','sw.started':'后台启动','sw.installed':'扩展安装或更新','capture.queued':'摘录已入队','capture.anchor':'已建立原文锚点',
  'queue.saved':'摘录已保存','locate.found':'已定位原文','restore.done':'已恢复高亮','sync.absorbed':'已同步侧栏追加',
  'sync.reload':'手动重新载入','ai.send':'发起 AI 请求','ai.ok':'已收到 AI 结果','edit.accept':'已采纳并保存','edit.reject':'已拒绝建议','edit.document':'已替换整篇正文',
  'vault.ok':'快照完成','migrate.ok':'迁移演练通过','memory.import':'记忆已导入','memory.export':'已请求导出记忆'
 })
 group('警告',{
  'capture.limited':'来源受限','capture.fallback':'来源地址降级','capture.skipped':'未建立锚点',
  'queue.pending':'摘录待核对','queue.window':'窗口归属待确认','sync.reject':'无法合并','restore.partial':'未全部恢复',
  'vault.partial':'已保存部分快照','ai.abort':'已停止 AI 请求','edit.stale':'修改目标已变化','edit.blocked':'写入受保护'
 })
 group('失败',{
  'capture.fail':'采集失败','queue.fail':'队列写入失败','locate.fail':'定位失败','restore.fail':'恢复高亮失败',
  'save.conflict':'保存版本冲突','save.quota':'存储空间不足','save.fail':'保存失败','vault.fail':'快照失败',
  'migrate.fail':'迁移演练失败','ai.http':'AI 服务异常','ai.timeout':'AI 请求超时','ai.invalid':'AI 响应无效',
  'ai.network':'AI 网络异常','memory.fail':'记忆导入失败'
 })
 const reasons=new Set('path query hash fallback empty content version selection size mismatch script missing expired frame address multiple absent hidden unsupported meta clips quotes prefix marker fence quota limited target'.split(' '))
 const providers=new Set(['deepseek','glm','kimi','qwen','openai'])
 const scopes=new Set(['body','selection','quotes','edit'])
 const targets=new Set(['paragraph','selection','insert','document'])
 const models=new Set(['deepseek-flash','glm-4-flash','kimi-k2.5','qwen-plus','custom'])
 function clean(e){
  if(!e||!catalog.has(e.code)||!Number.isSafeInteger(e.t)||e.t<Date.now()-604800000||e.t>Date.now()+1000)return
  const row={t:e.t,code:e.code}
  for(const [k,max] of [['op',0xffffffff],['count',1e6],['matched',1e6],['ms',3600000],['status',599]])
   if(Number.isInteger(e[k])&&e[k]>=0&&e[k]<=max)row[k]=e[k]
  if(Number.isInteger(e.repeat)&&e.repeat>1&&e.repeat<=1000000)row.repeat=e.repeat
  if(scopes.has(e.scope))row.scope=e.scope
  if(row.scope==='edit'&&targets.has(e.target))row.target=e.target
  if(reasons.has(e.reason))row.reason=e.reason
  if(providers.has(e.provider))row.provider=e.provider
  if(models.has(e.model))row.model=e.model
  return row
 }
 // Keep distinct operations separate. A merged row uses its last occurrence time.
 function append(rows,event){
  if(event.code==='sw.started'){
   const starts=rows.filter(r=>r.code===event.code)
   if(starts.length&&event.t-starts.at(-1).t<300000)return
  }
  const prev=rows.at(-1)
  if(prev&&prev.code===event.code&&event.t>=prev.t&&event.t-prev.t<60000&&
     (catalog.get(event.code).level==='失败'||event.code==='queue.pending'||event.code==='queue.window')&&
     ['op','scope','target','reason','status','provider','model','count','matched','ms'].every(k=>prev[k]===event[k])&&
     (prev.repeat||1)<1000000){
   prev.repeat=(prev.repeat||1)+1
   prev.t=event.t
  }else rows.push(event)
 }
 const reserve={'正常':100,'警告':60,'失败':40}
 function trim(state){
  const {rows}=state
  let starts=0
  for(let i=rows.length-1;i>=0;i--){
   if(rows[i].code==='sw.started'&&++starts>8)rows.splice(i,1)
  }
  // Chrome can charge more than JSON.stringify for stored numeric values.
  // Reserve per-row headroom for its representation and the storage key.
  const padding=store?16:0
  let bytes=JSON.stringify(state).length+key.length+padding*(rows.length+1)
  if(rows.length<=200&&bytes<=40960)return
  const counts={'正常':0,'警告':0,'失败':0}
  for(const row of rows)counts[catalog.get(row.code).level]++
  while(rows.length>200||bytes>40960){
   // Borrow unused slots. Under byte pressure, evict normal rows first.
   const i=rows.findIndex(row=>{
    const level=catalog.get(row.code).level
    return counts[level]>reserve[level]
   })
   const index=i>=0?i:Math.max(0,rows.findIndex(row=>catalog.get(row.code).level==='正常'))
   const [removed]=rows.splice(index,1)
   counts[catalog.get(removed.code).level]--
   bytes-=JSON.stringify(removed).length+1+padding
  }
 }
 let batch=null
 async function update(action,events=[]){
  if(action!=='add')batch=null
  return navigator.locks.request('suiye:diag',async()=>{
   const raw=store?(await store.get(key))[key]:JSON.parse(localStorage.getItem(key)||'null')
   const enabled=action==='on'||(action!=='off'&&raw?.enabled!==false)
   const rows=action!=='clear'&&Array.isArray(raw?.rows)?raw.rows.slice(-200).map(clean).filter(Boolean):[]
   if(enabled)for(const event of events)if(clean(event))append(rows,event)
   const state={enabled,rows}
   // All stored fields are ASCII. Keep the serialized value within 40 KiB.
   trim(state)
   if(JSON.stringify(raw??{enabled:true,rows:[]})!==JSON.stringify(state)){
    if(store)await store.set({[key]:state})
    else localStorage.setItem(key,JSON.stringify(state))
   }
   return state
  })
 }
 function record(code,meta={}){
  try{
   const event=clean({...meta,repeat:undefined,code,t:Date.now()})
   if(!event)return
   // Request the lock immediately. Only share it within this synchronous turn.
   if(!batch||batch.events.length>=64){
    const next={events:[event]}
    next.done=update('add',next.events).catch(()=>{})
    batch=next
    queueMicrotask(()=>{if(batch===next)batch=null})
   }else batch.events.push(event)
   return batch.done
  }catch{}
 }
 return {key,catalog,clean,record,read:()=>update('read'),clear:()=>update('clear'),
  enable:on=>update(on?'on':'off'),op:()=>crypto.getRandomValues(new Uint32Array(1))[0],
  model:value=>models.has(value)?value:'custom'}
})()
const diag=diagnostics.record
