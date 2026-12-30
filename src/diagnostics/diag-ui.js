{
 const d=diagnostics
 const ranges={body:'正文',selection:'选区',quotes:'摘录',edit:'编辑',paragraph:'段落',insert:'插入',document:'整篇正文'}
 const scopes={capture:'采集',queue:'队列',locate:'定位',restore:'高亮',sync:'同步',save:'保存',ai:'AI',edit:'编辑',vault:'快照',migrate:'迁移',memory:'记忆',sw:'扩展后台'}
 for(const [id,name] of Object.entries(scopes))el('diagScope').add(new Option(name,id))
 const reasons={empty:'未获得锚点结果',version:'笔记版本变化',content:'正文变化',path:'路径编码异常',query:'查询参数已过滤',hash:'片段已过滤',fallback:'已简化地址',selection:'选区不可用',size:'页面过长',mismatch:'文本不一致',script:'页面脚本执行失败',missing:'未选择目标',expired:'任务已过期',frame:'子框架',address:'地址变化',multiple:'多处匹配',absent:'未找到原文',hidden:'文字不可见',unsupported:'页面不支持',meta:'笔记信息变化',clips:'摘录变化',quotes:'引用结构变化',prefix:'正文变化',marker:'非侧栏追加',fence:'代码块未闭合',quota:'空间不足',limited:'来源受限',target:'请核对目标笔记'}
 let rows=[],report='',json=false
 const notice=text=>el('diagNotice').textContent=text
 const ai=el('diagAI'),send=el('diagSend'),out=el('diagResult')
 let payload='',destination='',active
 const follow=el('diagContinue'),question=el('diagQuestion'),next=el('diagNext')
 let transcript=''
 function stopAnalysis(){
  next.hidden=true;follow.disabled=true
  transcript=question.value=el('diagLimit').textContent=''
  active?.abort();active=null
  payload=el('diagPayload').value=out.textContent=''
 }
 ai.onclose=()=>{if(!ai.open)stopAnalysis()}
 el('diagExit').onclick=()=>ai.close()
 function prepare(events){
  stopAnalysis()
  payload='请根据随页摘录的匿名事件分析异常，按证据、推测、可逆排查步骤回答，缺少证据请指出，不要请求密钥。\n'+JSON.stringify(events)

  const cfg=window.quickChat.settings()
  destination=new URL(cfg.url).host+' · '+cfg.model
  el('diagDestination').textContent='发送至 '+destination
  send.disabled=!cfg.key;question.disabled=false
  if(!cfg.key)out.textContent='请先在 AI 助手中配置本页密钥'
  el('diagPayload').value=payload
  ai.showModal()
 }
 follow.onclick=()=>{
  if(!question.value.trim()||active||!transcript)return
  const draft=transcript+'\n\n追问：'+question.value.trim()
  if(draft.length>24000){el('diagLimit').textContent='诊断上下文已满，请缩短问题或重新筛选事件。';return}
  el('diagPayload').value=payload=draft
  send.disabled=false;follow.disabled=true;question.disabled=true
  el('diagPayload').focus()
 }
 el('diagSave').onclick=()=>{
  if(!transcript)return
  const a=document.createElement('a')
  a.download='随页诊断复盘.txt';a.href=URL.createObjectURL(new Blob([transcript],{type:'text/plain;charset=utf-8'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 send.onclick=async()=>{
  const cfg=window.quickChat.settings()
  if(active||!ai.open||!payload||!cfg.key||destination!==new URL(cfg.url).host+' · '+cfg.model)return
  if(/data:image\//i.test(payload)){out.textContent='请移除内嵌图片';return}
  const req=active=new AbortController()
  const timer=setTimeout(()=>req.abort(),90000)
  send.disabled=true;out.textContent='排查中，关闭可停止'
  try{
   const response=await fetch(cfg.url,{method:'POST',redirect:'error',credentials:'omit',signal:req.signal,
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+cfg.key},
    body:JSON.stringify({model:cfg.model,messages:[{role:'user',content:payload}]})})
   if(!response.ok)throw Error()
   const answer=(await response.json()).choices?.[0]?.message?.content
   if(typeof answer!=='string'||!answer.trim())throw Error()
   if(active===req&&ai.open){
    transcript=payload+'\n\n随页笔记 AI 助手：'+answer
    out.textContent=answer;next.hidden=false;question.disabled=false;question.value='';follow.disabled=false
   }
  }catch{if(active===req)out.textContent=req.signal.aborted?'排查超时':'排查失败，请检查服务商设置后重试'}
  finally{clearTimeout(timer);if(active===req){active=null;send.disabled=!follow.disabled}}
 }
 function invalidate(){
  if(ai.open)ai.close()
  stopAnalysis()
  el('diagAnalyze').onclick=null
  el('diagAnalyze').disabled=true
  el('diagReport').hidden=true
  report=el('diagPreview').value=''
  notice('')
 }
 const suggestions={
  'capture.limited':'核对过滤后的来源，再决定是否保存。',
  'capture.fallback':'请核对文章路径，必要时补充公开链接。',
  'capture.skipped':'在原网页重新选择可见正文并摘录。',
  'queue.pending':'打开侧栏核对来源和目标笔记。',
  'queue.window':'在工作台确认待处理摘录的归属。',
  'sync.reject':'保留未保存内容，核对其他窗口的修改。',
  'save.conflict':'先另存本窗口的修改，再重新载入原笔记。',
  'save.quota':'请先导出备份，再检查本机可用空间。',
  'edit.stale':'核对原文和选区，再生成建议。',
  'edit.blocked':'请先闭合文末代码块。',
  'vault.partial':'请检查损坏记录，保留最近的完整快照。',
  'vault.fail':'先手动导出重要笔记，再检查存储空间。',
  'ai.timeout':'缩小材料范围或稍后重试。',
  'ai.network':'检查网络及服务商设置。'
 }
 function advice(e){
  if(e.code==='ai.http'){
   if(e.status===401)return '在服务设置中核对 API Key。'
   if(e.status===429)return '稍后重试，并检查额度或请求频率。'
   if(e.status===403)return '核对工作空间和模型权限。'
   return '检查服务设置及模型可用性。'
  }
  if(e.code==='locate.fail'){
   if(e.reason==='multiple')return '存在多个匹配，请在原网页手动核对。'
   if(e.reason==='expired')return '重新点击定位原文，两分钟内在原页右键定位。'
   return '核对原文地址和网页内容后重新定位。'
  }
  return suggestions[e.code]
 }
 function summarize(rows){
  const groups=new Map()
  for(const e of rows){
   const tip=advice(e)
   if(!tip)continue
   const label=d.catalog.get(e.code).label+(e.status?' · HTTP '+e.status:'')+(e.reason?' · '+reasons[e.reason]:'')
   const entry=groups.get(label)||{label,tip,times:0}
   entry.times+=e.repeat||1
   groups.set(label,entry)
  }
  return [...groups.values()].sort((a,b)=>b.times-a.times).slice(0,5)
 }
 function filter(){
  invalidate()
  const scope=el('diagScope').value,since=Date.now()-Number(el('diagDays').value)*86400000
  const term=el('diagSearch').value.trim().toLowerCase()
  const pool=rows.map(d.clean).filter(e=>e&&e.t>=since)
  let result=pool.filter(e=>(!term||(e.code+' '+d.catalog.get(e.code).label).toLowerCase().includes(term))&&(!scope||e.code.startsWith(scope+'.'))&&
   (!el('diagIssues').checked||d.catalog.get(e.code).level!=='正常'))
  if(el('diagChain').checked){
   const ops=new Set(result.map(e=>e.op).filter(op=>op!=null)),chosen=new Set(result)
   result=pool.filter(e=>chosen.has(e)||ops.has(e.op))
  }
  const count=level=>result.reduce((n,e)=>n+(!level||d.catalog.get(e.code).level===level?e.repeat||1:0),0)
  const summary=result.length+' 条记录 · '+count()+' 次事件 · 警告 '+count('警告')+' 次 · 失败 '+count('失败')+' 次'
  const findings=summarize(result)
  const tips=el('diagTips')
  tips.hidden=!findings.length
  tips.replaceChildren(...findings.map(f=>{
   const item=document.createElement('li')
   item.textContent=f.label+' × '+f.times+'。'+f.tip
   return item
  }))
  el('diagCounts').textContent=summary
  el('diagRows').replaceChildren(...result.slice().reverse().map(e=>{
   const line=document.createElement('div'),{label,level}=d.catalog.get(e.code)
   line.dataset.level=level
   line.textContent=new Date(e.t).toLocaleString()+' · '+level+' · '+label+(e.scope?' · '+ranges[e.scope]+(e.target?' / '+ranges[e.target]:'')+(e.count!=null?' · '+e.count+' 字符':''):'')+(e.repeat?' × '+e.repeat:'')+(e.reason?' · '+reasons[e.reason]:'')+(e.status?' · HTTP '+e.status:'')+(e.ms!=null?' · '+e.ms+'ms':'')
   return line
  }))
  return {result,summary,findings}
 }
 async function refresh(action=d.read){
  invalidate()
  try{
   const state=await action()
   el('diagOn').indeterminate=false;el('diagOn').checked=state.enabled;rows=state.rows;filter()
  }catch{rows=[];filter();el('diagOn').indeterminate=true;notice('无法确认诊断设置，请刷新重试。')}
 }
 function tab(active){
  el('vaultData').hidden=active;el('diagView').hidden=!active
  el('diagTab').setAttribute('aria-pressed',String(active))
  el('dataTab').setAttribute('aria-pressed',String(!active))
  if(active)refresh()
 }
 el('diagTab').onclick=()=>tab(true)
 el('dataTab').onclick=()=>tab(false)
 el('vault').addEventListener('close',()=>{tab(false);rows=[];el('diagNote').value='';filter()})
 el('diagOn').onchange=()=>refresh(()=>d.enable(el('diagOn').checked))
 el('diagRefresh').onclick=()=>refresh()
 el('diagClear').onclick=()=>{if(confirm('清空本机诊断记录？不会删除笔记、快照或记忆。'))refresh(d.clear)}
 el('diagSearch').oninput=filter
 for(const id of ['diagScope','diagDays','diagIssues','diagChain'])el(id).onchange=filter
 el('diagNote').oninput=el('diagFormat').onchange=invalidate
 el('diagGenerate').onclick=()=>{
  const {result,summary,findings}=filter()
  const version=globalThis.chrome?.runtime?.getManifest?.().version||document.title.match(/\b\d+\.\d+\.\d+$/)?.[0]||'未知'
  const browser=navigator.userAgent.match(/(?:Chrome|Chromium)\/(\d+)/)?.[1]||'未知'
  const mode=location.protocol==='chrome-extension:'?'扩展':'本地页面'
  const description=el('diagNote').value.trim()
  const start=result[0]?.t||0
  const ops=new Map()
  const events=result.map(({t,...e})=>{
   if(e.op!=null){
    if(!ops.has(e.op))ops.set(e.op,'A'+String(ops.size+1).padStart(3,'0'))
    e.op=ops.get(e.op)
   }
   return {offsetMs:t-start,...e}
  })
  el('diagAnalyze').disabled=!events.length
  el('diagAnalyze').onclick=prepare.bind(null,events.slice(-40))
  json=el('diagFormat').value==='JSON'
  report=json?JSON.stringify({version,browser,mode,description,summary,findings,events},null,2):
   ['# 随页摘录 · 诊断报告',version+' · '+mode+' · Chromium '+browser,summary,
    ...(findings.length?['## 排查建议（本地规则）',...findings.map(f=>'- '+f.label+' × '+f.times+'。'+f.tip)]:[]),
    '## 问题描述',description||'未填写','## 事件（相对毫秒）',
    ...events.map(({offsetMs,code,...meta})=>'- +'+offsetMs+'ms  '+code+'  '+d.catalog.get(code).label+'  '+Object.entries(meta).map(([k,v])=>k+'='+v).join(' '))].join('\n\n')
  el('diagPreview').value=report;el('diagReport').hidden=false
  el('diagPreview').scrollIntoView({block:'nearest'})
 }
 el('diagCopy').onclick=async()=>{
  if(!report)return
  try{await navigator.clipboard.writeText(report);notice('已复制预览内容')}
  catch{el('diagPreview').select();notice('请手动复制选中的报告')}
 }
 el('diagDownload').onclick=()=>{
  if(report)download('随页诊断.'+(json?'json':'md'),report,json?'application/json':'text/markdown')
 }
}
