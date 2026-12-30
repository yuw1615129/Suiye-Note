function editingCommands(body,change,scope,statusText,save){
const fence=String.fromCharCode(96).repeat(3)
const marker=/^(\s*)(- \[[ xX]\] |[-*+] |\d+\. |> |#{1,6} )/
function insertRange(start,end,value,a,b=a){
 const top=body.scrollTop
 change(body.value.slice(0,start)+value+body.value.slice(end))
 body.focus();body.setSelectionRange(a,b);body.scrollTop=top;scope(true)
}
function inline(mark){
 const a=body.selectionStart,b=body.selectionEnd,s=body.value,n=mark.length
 const start=s.slice(0,a).lastIndexOf('\n')+1
 const pieces=s.slice(a,b).split('\n')
 const spans=pieces.map((line,i)=>{
  const lead=i===0?s.slice(start,a):''
  const prefix=(lead+line).match(/^(?:[ \t]*(?:>[ \t]?|#{1,6}[ \t]+|[-*+][ \t]+(?:\[[ xX]\][ \t]+)?|\d+[.)][ \t]+))*/)[0]
  const cut=Math.max(0,prefix.length-lead.length)
  return [line.slice(0,cut),line.slice(cut)]
 })
 const pos=a+spans[0][0].length
 if(spans.length===1&&pos>=n&&s.slice(pos-n,pos)===mark&&s.slice(b,b+n)===mark)
  return insertRange(pos-n,b+n,s.slice(pos,b),pos-n,b-n)
 const text=spans.map(([prefix,inner])=>{
  if(!inner&&a!==b)return prefix
  if(inner.length>=2*n&&inner.startsWith(mark)&&inner.endsWith(mark))
   return prefix+inner.slice(n,-n)
  return prefix+mark+inner+mark
 }).join('\n')
 const wrapped=spans.length===1&&text.length===b-a+2*n
 insertRange(a,b,text,wrapped?pos+n:a,wrapped?b+n:a+text.length)
}
function lineBounds(){
 const s=body.value,a=body.selectionStart,b=body.selectionEnd
 const start=s.slice(0,a).lastIndexOf('\n')+1
 const i=s.indexOf('\n',b>a&&s[b-1]==='\n'?b-1:b)
 const end=i<0?s.length:i
 return {s,a,b,start,end,lines:s.slice(start,end).split('\n')}
}
function linesAction(kind){
 const {s,a,b,start,end,lines}=lineBounds()
 const match=line=>line.match(marker)?.[2]||''
 const same=lines.every(line=>{
  const m=match(line)
  return kind==='1. '?/^\d+\. $/.test(m):kind==='- [ ] '?/^- \[[ xX]\] $/.test(m):m===kind
 })
 const numbers=new Map()
 if(kind==='1. '&&start){
  const previous=s.slice(s.lastIndexOf('\n',start-2)+1,start-1).match(/^([ \t]*)(\d{1,9})\. /)
  if(previous)numbers.set(previous[1],Number(previous[2]))
 }
 const updated=lines.map((line,i)=>{
  if(kind==='indent')return '  '+line
  if(kind==='outdent')return line.replace(/^ {1,2}/,'')
  if(kind==='check')return line.replace(/^(\s*- )\[([ xX])\] /,(_,lead,x)=>lead+(x===' '?'[x] ':'[ ] '))
  const clean=line.replace(marker,'$1')
  let prefix=same?'':kind
  if(prefix==='1. '){
   const indent=clean.match(/^[ \t]*/)[0]
   for(const key of numbers.keys())if(key.length>indent.length)numbers.delete(key)
   const number=(numbers.get(indent)||0)+1
   numbers.set(indent,number);prefix=number+'. '
  }
  return clean.replace(/^\s*/,spaces=>spaces+prefix)
 })
 const text=updated.join('\n')
 if(text===lines.join('\n'))return
 const pos=Math.max(start,Math.min(start+text.length,a+updated[0].length-lines[0].length))
 insertRange(start,end,text,a===b?pos:start,a===b?pos:start+text.length)
}
function codeBlock(){
 const {s,start,end}=lineBounds()
 const text=s.slice(start,end)
 insertRange(start,end,fence+'\n'+text+'\n'+fence,start+4,end+4)
}
function insertTable(){
 const {s,start,end}=lineBounds()
 const table='| 项目 | 说明 |\n| --- | --- |\n| 内容 | 备注 |'
 const prefix=end>start?'\n\n':''
 insertRange(end,end,prefix+table+'\n',end+prefix.length+2,end+prefix.length+4)
}
function insertLink(){
 const a=body.selectionStart,b=body.selectionEnd
 const name=body.value.slice(a,b)||'链接文字'
 const start=a+name.length+3
 insertRange(a,b,'['+name+'](https://)',start,start+8)
}
function editorShortcut(e){
 if(e.isComposing||e.keyCode===229||e.altKey)return
 const key=e.key.toLowerCase(),cmd=e.ctrlKey||e.metaKey
 function act(fn){e.preventDefault();fn()}
 if(cmd){
  if(key==='s'&&!e.shiftKey)return act(save)

  if(e.shiftKey&&['Digit7','Digit8'].includes(e.code))return act(()=>listKind(e.code==='Digit7'?'1. ':'- '))
  if(key==='k')return act(insertLink)
  if(key==='b'||key==='i')return act(()=>inline(key==='b'?'**':'*'))
  if(e.shiftKey&&/^Digit[123]$/.test(e.code))return act(()=>linesAction('#'.repeat(Number(e.code.at(-1)))+' '))
  if(key==='enter')return act(()=>linesAction('check'))
  return
 }
 if(key!=='tab'&&key!=='enter')return
 const {s,a,b,start,end,lines}=lineBounds(),m=lines[0].match(marker)
 if((s.slice(0,start).match(/^\s*```/gm)||[]).length%2)return
 if(key==='tab'){
  if(m||a!==b)act(()=>linesAction(e.shiftKey?'outdent':'indent'))
  return
 }
 if(e.shiftKey||a!==b||!m||m[2].startsWith('#')||a<start+m[0].length)return
 if(!lines[0].slice(m[0].length).trim())return act(()=>insertRange(start,end,'',start))
 const next=m[2].replace(/^\d+/,n=>String(Number(n)+1)).replace(/\[[xX]\]/,'[ ]')
 const prefix='\n'+m[1]+next
 act(()=>insertRange(a,b,prefix,a+prefix.length))
}

function listKind(kind){
 const {start,end}=lineBounds()
 if(proseOnly(body.value).slice(start,end)!==body.value.slice(start,end))return statusText('代码区域不转换列表')
 linesAction(kind)
}
function insertDiagram(){
 const {s,start,end}=lineBounds()
 const source=fence+'mermaid\nflowchart LR\n  A[收集资料] --> B[整理笔记]\n  B --> C[分享成果]\n'+fence+'\n'
 const insert=(end>start?'\n\n':'')+source
 insertRange(end,end,insert,end+insert.length)
}
return {insertRange,insertDiagram,pickImage:()=>body.pickImage(),lineBounds,selectionMark:()=>body.selectionMark(),inline,linesAction,codeBlock,insertTable,insertLink,editorShortcut,listKind}
}

function noteMarkdown(title,body){
 return '# '+(title||'随页笔记')+'\n\n'+body
}
function noteFile(title,md,format){
 const text=format==='html'?'<!doctype html><meta charset="utf-8">'+renderMd(md):format==='txt'?toPlainText(md):md
 return {name:exportStem(title)+'.'+format,text,type:format==='html'?'text/html':'text/plain'}
}

// Both editors share the same labels, commands and shortcuts.
function mountTools(bar,host,cmd,clips,notify,menu,closeMenu){
const {inline,linesAction,codeBlock,insertTable,insertLink,listKind}=cmd
function button(parent,label,fn){
 const b=document.createElement('button')
 b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);return b
}
const headingMenu=document.createElement('select')
headingMenu.setAttribute('aria-label','设置标题级别')
for(const label of ['标题','一级标题','二级标题','三级标题','四级标题'])
 headingMenu.add(new Option(label))
headingMenu.onchange=()=>{
 const level=headingMenu.selectedIndex
 headingMenu.selectedIndex=0
 if(level)linesAction('#'.repeat(level)+' ')
}
bar.append(headingMenu)
headingMenu.id=menu?'headingMenu':'sideHeading'
const controls=[
 ['B','加粗 Ctrl+B',()=>inline('**')],['I','斜体 Ctrl+I',()=>inline('*')],
 ['S','删除线',()=>inline('~~')],['行内码','行内代码',()=>inline(String.fromCharCode(96))],
 ['❝','引用','> '],['代码块','代码块',codeBlock],['↗','插入链接 Ctrl+K',insertLink],['▦','插入表格',insertTable],
 ['图','插入 Mermaid',cmd.insertDiagram],['图片','插入图片',cmd.pickImage]
]
const more=document.createElement('select')
more.id='sideInsert';more.setAttribute('aria-label','更多格式和插入');more.add(new Option('插入',''))
const extras=[]
for(const [label,hint,action] of controls){
 const fn=()=>typeof action==='string'?linesAction(action):action()
 if(!menu&&label!=='B'&&label!=='I'){
  more.add(new Option(hint,String(extras.length)));extras.push(fn);continue
 }
 const extra=['行内码','代码块','↗','▦','图','图片'].includes(label)
 const b=button(extra?menu:bar,extra?hint:label,()=>{closeMenu?.();fn()})
 b.title=hint;b.setAttribute('aria-label',hint)
}
const kinds=document.createElement('select')
kinds.id='listKind';kinds.setAttribute('aria-label','列表格式')
for(const [label,value] of [['列表',''],['无序列表','- '],['有序列表','1. '],['待办列表','- [ ] '],['增加缩进','indent'],['减少缩进','outdent']])kinds.add(new Option(label,value))
kinds.onchange=()=>{const value=kinds.value;kinds.selectedIndex=0;if(value)listKind(value)}
bar.append(kinds)

if(!menu){
 more.onchange=()=>{const i=more.selectedIndex;more.selectedIndex=0;if(i)extras[i-1]()}
 bar.append(more)
}
const brush=button(bar,menu?'格式刷':'刷',()=>arm(false))
brush.id='brush';brush.title='格式刷 · 双击连续使用，Esc 退出';brush.setAttribute('aria-label',brush.title)
let style,repeat=false
function reset(){
 style=null;repeat=false;brush.setAttribute('aria-pressed','false')
}
function safe({s,start,end}){
 return !/^[ \t]*(?:~~~|\x60{3})/m.test(s.slice(start,end))&&proseOnly(s).slice(start,end)===s.slice(start,end)&&
  !clips(s).some(m=>m.index<=end&&m.index+m[0].length>start)
}
function arm(multi){
 reset()
 const bounds=cmd.lineBounds(),{s,a,b,lines}=bounds
 if(!safe(bounds))return notify('请选择非摘录、非代码块的格式')
 const a0=lines.length>1?lines[0].slice(a-bounds.start).replace(/^\s*(?:#{1,6} |[-+>] |\d+\. )/,''):''
 const mark=cmd.selectionMark()||a0.match(/^(\*{1,3}|~~)(.+)\1$/)?.[1]||['**','~~','*','\x60'].find(m=>a<b&&((s.slice(a,b).startsWith(m)&&s.slice(a,b).endsWith(m)&&b-a>2*m.length)||(s.slice(0,a).endsWith(m)&&s.slice(b).startsWith(m))))
 const block=lines[0].match(/^[ \t]*(#{1,6} |> |- \[[xX ]\] |[-*+] |\d+\. )/)?.[1]
 const line=lines[0],align=line.match(NoteFormat.alignment)?.[0]||''
 const css=NoteFormat.parts(line).find(x=>x.from<=a-bounds.start&&x.to>=(lines.length>1?a:b)-bounds.start||x.start===a-bounds.start&&x.end===b-bounds.start)?.style||''
 if(!mark&&!block&&!css&&!align)return notify('先选中带格式的文字或点击标题、列表、引用行')
 style={mark,block,css,align};repeat=multi;brush.setAttribute('aria-pressed','true')
 notify(multi?'连续格式刷 · Esc 退出':'选中目标文字应用格式')
}
function paint(e){
 if(!style||e.isComposing||e.type==='keyup'&&!e.shiftKey)return
 const bounds=cmd.lineBounds(),{a,b,s,lines}=bounds
 if(!safe(bounds))return notify('不能改写摘录或代码块')
 if(lines.some(line=>line.includes('原文摘录自 [')))return notify('不能创建或修改来源标记')
 const {mark,block,css,align}=style
 if(mark||css||align){
  if((mark||css)&&a===b)return
  const endMark=(mark?.match(/~~|\*+|./g)||[]).reverse().join('')
  let offset=bounds.start
  const output=[]
  for(const line of lines){
   const left=Math.max(0,a-offset),right=Math.min(line.length,b-offset)
   offset+=line.length+1
   if(!line.trim()){output.push(line);continue}
   if(/\]\(|https?:\/\/|^\s*\[[^\]]+\]:|^\s*\|/.test(line))return notify('请避开链接、表格和来源')
   const prefix=line.match(/^[ \t]*(?:#{1,6} |> |- \[[xX ]\] |[-*+] |\d+\. )/)?.[0]||''
   if(block&&/\[[xX ]\]/.test(prefix))return notify('请保留待办状态')
   const kind=block?(/^\d/.test(block)?'1. ':block.startsWith('- [')?'- [ ] ':block):''
   const head=kind?line.match(/^[ \t]*/)[0]+kind:prefix
   const tail=line.match(NoteFormat.alignment)?.[0]||''
   const stop=line.length-tail.length
   let i=Math.max(prefix.length,left),j=Math.min(stop,right)
   let value=line.slice(prefix.length,stop)
   if(mark||css){
    if(i>=j){output.push(line);continue}
    const spans=NoteFormat.parts(line).filter(x=>x.start<j&&x.end>i)
    const x=spans[0]
    if(spans.length>1)return notify('请分段处理多种已有样式')
    if(x&&i===x.start&&j===x.end){i=x.from;j=x.to}
    const partial=x&&(i!==x.from||j!==x.to)
    if(x&&(i<x.from||j>x.to||partial&&(x.title||/[*~\x60]/.test(x.text))))return notify('请完整选中带批注或强调的文字')
    let part=line.slice(i,j)
    const wrapped=mark&&line.slice(0,i).endsWith(mark)&&line.slice(j).startsWith(endMark)
    if(mark&&!wrapped&&!(part.startsWith(mark)&&part.endsWith(endMark)&&part.length>mark.length*2))part=mark+part+endMark
    if(css||x)part=NoteFormat.styled(part,css||x.style,x?.title||'')
    if(partial){
     const keep=text=>text?NoteFormat.styled(text,x.style,''):''
     part=keep(line.slice(x.from,i))+part+keep(line.slice(j,x.to))
    }
    value=line.slice(prefix.length,x?.start??i)+part+line.slice(x?.end??j,stop)
   }
   output.push(head+value+(align||tail))
  }
  const result=output.join('\n')
  if(result!==lines.join('\n'))cmd.insertRange(bounds.start,bounds.end,result,bounds.start,bounds.start+result.length)
 }else{
  const kind=/^\d/.test(block)?'1. ':block.startsWith('- [')?'- [ ] ':block
  if(lines.some(v=>/^[ \t]*[-*+] \[[xX ]\] /.test(v)))return notify('已有待办状态，请用列表菜单明确转换')
  const same=lines.every(v=>kind==='1. '?/^[ \t]*\d+\. /.test(v):v.trimStart().startsWith(kind))
  if(!same)linesAction(kind)
 }
 if(!repeat)reset()
}
function key(e){if(e.key==='Escape'&&style){reset();e.stopPropagation()}}
brush.addEventListener('reset',reset)
brush.ondblclick=()=>arm(true)
const abort=new AbortController(),options={signal:abort.signal}
host.addEventListener('pointerup',paint,options);host.addEventListener('keyup',paint,options)
document.addEventListener('keydown',key,{...options,capture:true})
reset()
return {reset,destroy(){abort.abort();bar.replaceChildren()}}
}

function sectionBounds(text,pos){
 let from=-1,level=0
 for(const m of proseOnly(text).matchAll(/^(#{1,6})[ \t]+.+$/gm)){
  if(m.index<=pos){from=m.index;level=m[1].length}
  else if(level&&m[1].length<=level)return {from,to:text.slice(0,m.index).trimEnd().length}
 }
 return from<0?null:{from,to:text.length}
}

const providerDefaults=new Map([
 ['deepseek',{name:'DeepSeek',url:'https://api.deepseek.com/chat/completions',model:'deepseek-flash'}],
 ['glm',{name:'智谱 GLM',url:'https://open.bigmodel.cn/api/paas/v4/chat/completions',model:'glm-4-flash'}],
 ['kimi',{name:'Kimi',url:'https://api.moonshot.cn/v1/chat/completions',model:'kimi-k2.5'}],
 ['qwen',{name:'千问 Qwen',url:'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',model:'qwen-plus'}],
 ['openai',{name:'OpenAI',url:'https://api.openai.com/v1/chat/completions',model:''}]
])

// Extension pages only. Never send secrets through content-script messaging.
const windowAI=(()=>{
 const prefix='suiye.windowAI.'
 let epoch=0,active=null
 const supported=typeof chrome!=='undefined'&&chrome.storage?.session
 async function current(){return (await chrome.windows.getCurrent()).id}
 async function refresh(){
  if(!supported)return
  const n=++epoch,id=await current(),k=prefix+id
  const v=(await chrome.storage.session.get(k))[k]||null
  if(n!==epoch||JSON.stringify(active)===JSON.stringify(v))return
  active=v
  window.dispatchEvent(new CustomEvent('window-ai',{detail:v}))
 }
 async function publish(v){
  if(!supported)throw Error('请在扩展页面使用窗口共享')
  const id=await current(),k=prefix+id
  if(!Number.isInteger(id))throw Error('未识别窗口')
  if(v)await chrome.storage.session.set({[k]:v})
  else await chrome.storage.session.remove(k)
  await refresh()
 }
 if(supported){
  chrome.storage.onChanged.addListener((changes,area)=>{
   if(area==='session'&&Object.keys(changes).some(k=>k.startsWith(prefix)))refresh()
  })
  chrome.tabs.onAttached.addListener(()=>refresh())
 }
 return {refresh,publish,get active(){return active}}
})()
