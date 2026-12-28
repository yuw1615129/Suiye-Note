// All offsets refer to the immutable Markdown string captured before sending.
function protectedEdit(text,from,to){
 const hits=(a,b)=>from===to?from>=a&&from<=b:from<=b&&to>a
 if(quotes(text).some(m=>hits(m.index,m.index+m[0].replace(/\n$/,'').length)))return true
 let fence='',pos=0
 for(const line of text.split('\n')){
  const mark=line.match(/^(?:[ \t]*>[ \t]?)*[ \t]*(\x60{3,}|~{3,})(.*)$/)
  if((mark||fence)&&hits(pos,pos+line.length))return true
  if(mark&&!fence)fence=mark[1]
  else if(mark&&mark[1][0]===fence[0]&&mark[1].length>=fence.length&&!mark[2].trim())fence=''
  pos+=line.length+1
  if(pos>to)break
 }
 return false
}
function safeAnswer(old,next,answer){
 const blocks=s=>JSON.stringify(quotes(s).map(m=>m[0].replace(/\n$/,'')))
 const tags=s=>(s.match(/^[ \t]*>[ \t]*原文摘录自[ \t]*\[/gm)||[]).length
 if(/>[ \t]*原文摘录自[ \t]*\[/.test(answer)||tags(old)!==tags(next)||blocks(old)!==blocks(next)){
  el('warning').textContent='修改会破坏或伪造摘录来源，已阻止。';return false
 }
 return true
}
function editValid(r){
 try{
  const k=prefix+current.id,latest=versions.get(k)??null
  const stable=raw=>{
   const {title,time,panelAppend,...rest}=JSON.parse(raw)
   return JSON.stringify(rest)
  }
  return r.note===current&&r.epoch===epoch&&r.original===body.value&&
   (latest===r.target.version||latest&&r.target.version&&stable(latest)===stable(r.target.version))&&
   (r.target.kind!=='selection'||r.a===body.selectionStart&&r.b===body.selectionEnd)&&latest===NoteDB.getItem(prefix+current.id)
 }catch{return false}
}
function locateEdit(kind){
 const s=body.value,a=body.selectionStart,b=body.selectionEnd
 let from=a,to=b
 const auto=kind==='auto'
 if(auto)kind=a===b?'paragraph':'selection'
 if(kind==='selection'&&a===b)throw Error('请先选中要修改的内容。')
 if(kind!=='selection'&&a!==b)throw Error('请先取消选区，或选择「当前选区」。')
 const start=s.slice(0,a).lastIndexOf('\n')+1,end=s.indexOf('\n',a)
 const line=s.slice(start,end<0?s.length:end)
 const titleLine=/^\s*#{1,6}(?:\s|$)/,single=/^\s*(?:>|(?:[-+*]|\d+[.)])\s)/
 const boundary=l=>!l.trim()||titleLine.test(l)||single.test(l)||/^\s*(?:\x60{3,}|~{3,})/.test(l)
 if(kind==='document'){
  from=0;to=s.length
  if(protectedEdit(s,from,to)||/^\s*>\s*原文摘录自\s*\[/m.test(s))
   throw Error('正文含原文摘录或代码围栏，不能整篇替换。请选择普通段落或选区。')
 }else if(kind==='section'){
  const bounds=sectionBounds(s,a)
  if(!bounds)throw Error('请先将光标放在标题所在章节')
  from=bounds.from;to=bounds.to
 }else if(kind==='paragraph'){
  if(titleLine.test(line))throw Error('标题请使用选区编辑。')
  from=start;to=start+line.length
  if(!single.test(line)&&line.trim()){
   while(from>0){
    const prev=from===1?0:s.lastIndexOf('\n',from-2)+1
    if(boundary(s.slice(prev,from-1)))break
    from=prev
   }
   while(to<s.length){
    let next=s.indexOf('\n',to+1)
    if(next<0)next=s.length
    if(boundary(s.slice(to+1,next)))break
    to=next
   }
  }
  if(!line.trim()){
   if(!auto)throw Error('当前行为空，请选择有内容的段落或使用光标插入。')
   kind='insert';from=to=a
  }
 }
 if(kind!=='document'&&protectedEdit(s,from,to))throw Error('原文摘录和围栏代码受保护，请在块外编辑。')
 const old=s.slice(from,to),material=kind==='insert'?line.slice(0,a-start)+'【插入点】'+line.slice(a-start):old
 if(material.length>12000||!material.trim())throw Error('请选择非空且不超过 12000 字符的范围。')
 const label=kind==='section'?'替换当前章节（含标题）':kind==='document'?'替换整篇正文（不含标题）':kind==='insert'?'光标插入 · 仅发送当前行':kind==='paragraph'?'替换当前段落':old.includes('\n')?'跨行选区 · 整体替换':'替换当前选区'
 return {from,to,old,material,label,kind,version:versions.get(prefix+current.id)??null}
}
function setAssistantMode(modifying){
 el('assistant').classList.remove('chatting')
 el('chatMode').setAttribute('aria-pressed','false')
 if(busy||review?.target){el('warning').textContent=busy?'正在生成，请先停止当前请求。':'请先接受或拒绝当前建议。';return false}
 el('warning').textContent=''
 el('assistant').classList.toggle('modifying',modifying)
 el('assistant').classList.toggle('priorAnalysis',modifying&&!!review&&!review.target)
 el('analysisMode').setAttribute('aria-pressed',String(!modifying))
 el('modifyMode').setAttribute('aria-pressed',String(modifying))
 if(modifying)updateEditHint()
 else refreshActions()
 return true
}
function updateEditHint(){
 if(!el('assistant').classList.contains('modifying'))return
 const kind=el('editScope').value
 if(kind==='document'){el('editHint').textContent='整篇正文 · '+body.value.length+' 字符 · 不含标题，接受前再次确认';return}
 const selected=body.selectionEnd-body.selectionStart
 const label=kind==='auto'?(selected?'当前选区': '当前段落，空行时插入'):el('editScope').selectedOptions[0].text
 el('editHint').textContent=label+(selected?' · 已选 '+selected+' 字符':'')
}
el('editScope').onchange=()=>{editLost=false;el('warning').textContent='';updateEditHint()}
const editPresets=[
 ['润色文字','润色文字，保持原意和 Markdown 格式。'],
 ['扩写内容','适度展开表达，不新增未经提供的事实。'],
 ['精简内容','精简文字，保留关键事实和限定条件。'],
 ['修正错别字','仅修正错别字和标点，不改动其余文字。'],
 ['优化表达','调整语序和衔接，保持原意和格式。'],
 ['光标续写','在标记处续写一句，只返回新增内容。']
]
for(const [label,task] of editPresets)button(el('editTasks'),label,()=>{
 if(busy){el('warning').textContent='正在生成，请先停止当前请求。';return}
 if(label==='光标续写'){el('editScope').value='insert';updateEditHint()}
 else if(el('editScope').value==='insert'){el('warning').textContent='请先切换到段落或选区，再修改已有文字。';return}
 el('editQuestion').value=task;startEdit(null,task)
})
el('editDirect').onclick=()=>startEdit(null,null,true)
async function startEdit(previous,preset,direct=false){
 if(busy){el('warning').textContent='正在生成，请先停止当前请求。';return}
 const note=current,original=body.value,a=body.selectionStart,b=body.selectionEnd,kind=el('editScope').value,question=el('editQuestion').value
 if(composing||review?.target&&!previous)return
 if(dirty&&!await save()||note!==current||dialog.open||busy)return
 try{
  if(original!==body.value||a!==body.selectionStart||b!==body.selectionEnd||kind!==el('editScope').value||question!==el('editQuestion').value||composing)throw Error('范围发生变化，请重新发送')
  const target=previous?.target||locateEdit(el('editScope').value)
  if(previous&&(previous!==review||!editValid(previous)))throw Error('目标已变化，请重新定位。')
  const insert=target.kind==='insert'
  if(insert&&preset&&preset!==editPresets[5][1])throw Error('当前行为空，请先选择文字或使用光标续写。')
  const task=previous?.task||preset||el('editQuestion').value.trim()||(insert?'在标记处续写一句，只返回新增内容。':'润色文字，保持原意和 Markdown 格式。')
  el('warning').textContent=''
  openReuse('edit','custom',task,target,direct)
 }catch(e){el('warning').textContent=e.message}
}
el('editStart').onclick=()=>startEdit()
function showSuggestion(r,answer){
 const t=r.target
 if(answer.length>24000||/^[ \t]*(?:\x60{3,}|~{3,})/m.test(answer)||/^\s*(?:以下是|修改后[：:]|润色后[：:])/.test(answer)||answer.includes('【插入点】')){
  result.textContent='建议过长或包含说明、围栏或插入标记，请调整要求后重试。';return
 }
 const next=r.original.slice(0,t.from)+answer+r.original.slice(t.to)
 const fences=s=>s.match(/^(?:[ \t]*>[ \t]?)*[ \t]*(?:\x60{3,}|~{3,}).*$/gm)||[]
 if(JSON.stringify(fences(next))!==JSON.stringify(fences(r.original))){
  result.textContent='建议会改变代码围栏，已阻止。';return
 }
 if(!safeAnswer(r.original,next,answer)){result.textContent='已阻止不安全的修改。';return}
 if(next===r.original){result.textContent='建议与原文一致。';return}
 const item=review={...r,answer}
 const whole=t.kind==='document'
 WorkspaceUI.showEdit(result,{label:t.label,original:t.old,answer,whole,
 accept:async()=>{
  if(whole&&editValid(item)&&!confirm('将整篇正文替换为上方建议？标题保持不变，接受后可一次撤销。'))return
  if(review!==item||!editValid(item)){diag('edit.stale',{op:item.op});el('warning').textContent='目标已变化，未写入。';return}
  review=null;el('warning').textContent='';result.textContent='保存中…'
  change(next)
  const ok=await save()
  if(ok)diag(whole?'edit.document':'edit.accept',{op:item.op})
  if(current===r.note&&epoch===r.epoch&&result.textContent==='保存中…')
   result.textContent=ok?'已应用，可用 Ctrl+Z 撤销。':'已写入编辑器，保存失败，请另存副本。'
 },
 reject:()=>{
  if(review!==item)return
  diag('edit.reject',{op:item.op});review=null;result.textContent='已拒绝，正文未修改。';refreshActions()
 },
 retry:()=>startEdit(item),
 remember:()=>{if(review===item)memoryStore.draft(item.answer)}
 })
 refreshActions();result.scrollTop=0
 if(!editValid(item))el('warning').textContent='目标已变化，请重新定位。'
}

el('pickEditPrompt').onclick=()=>promptCenter(text=>{
 const box=el('editQuestion')
 box.value+=(box.value?'\n':'')+text
 box.dispatchEvent(new Event('input',{bubbles:true}))
 return true
})
