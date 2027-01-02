import {Transaction,Annotation,EditorState,StateField,StateEffect,Compartment} from '@codemirror/state'
import {EditorView,WidgetType,showTooltip,Decoration,ViewPlugin,placeholder,keymap} from '@codemirror/view'
import {syntaxTree,ensureSyntaxTree} from '@codemirror/language'
import {markdown,markdownLanguage} from '@codemirror/lang-markdown'
import {history,historyKeymap,defaultKeymap,undo,undoDepth,redo,redoDepth,invertedEffects,isolateHistory} from '@codemirror/commands'

// Keep pasted HTML inert. Only Markdown text reaches the editor and storage.
function markdownTable(rows){
 const width=rows[0]?.length
 if(!width||rows.length>1000||width>32||rows.length*width>5000)return
 if(rows.some(row=>row.length!==width||row.some(value=>/[\r\n\t]/.test(value)||value!==value.trim()||value.includes('\\|'))))return
 const line=row=>'| '+row.map(value=>value.replaceAll('|','\\|')).join(' | ')+' |'
 return [line(rows[0]),line(Array(width).fill('---')),...rows.slice(1).map(line)].join('\n')
}

function htmlMarkdown(html){
 const template=document.createElement('template')
 template.innerHTML=html
 const root=template.content
 root.querySelectorAll('script,style,meta,link,noscript,template').forEach(el=>el.remove())
 if(root.querySelector('svg,iframe,textarea,video,audio,object,canvas,input:not([type=checkbox])'))return
 if(!root.querySelector('p + p,div + div,span[style],u,table,h1,h2,h3,h4,h5,h6,ol,ul,pre,blockquote,strong,b,i,em,s,del,a[href],img,code,hr'))return
 const nodes=root.querySelectorAll('*')
 if(nodes.length>20000)return
 for(const el of nodes){
  let depth=0
  for(let p=el.parentElement;p;p=p.parentElement)if(++depth>48)return
 }
 const nested=[]
 const pasteId=crypto.randomUUID().replaceAll('-','')
 let invalid=false,expanded=false
 const children=el=>Array.from(el.childNodes,convert).join('')
 function tableText(table){
  // WPS emits a hidden zero-cell row for column alignment.
  for(const row of Array.from(table.rows))if(!row.cells.length&&row.style.display==='none')row.remove()
  const rows=[],merges=[]
  if(!table.rows?.length||table.rows.length>1000){invalid=true;return ''}
  for(const [i,tr] of Array.from(table.rows).entries()){
   const row=rows[i]??=[]
   let j=0
   for(const cell of tr.cells){
    while(row[j]!==undefined)j++
    const height=cell.rowSpan||table.rows.length-i,width=cell.colSpan
    if(j+width>32||i+height>table.rows.length){invalid=true;return ''}
    if(width>1||height>1){expanded=true;merges.push([i,j,height,width].join(','))}
    const value=children(cell).trim().replace(/\s*\n+\s*/g,' / ')
    for(let r=i;r<i+height;r++){
     const cells=rows[r]??=[]
     for(let col=j;col<j+width;col++){
      if(cells[col]!==undefined){invalid=true;return ''}
      cells[col]=r===i&&col===j?value:''
     }
    }
   }
  }
  if(rows.some(row=>row.includes(undefined))){invalid=true;return ''}
  const md=markdownTable(rows)
  if(!md){invalid=true;return ''}
  return (table.caption?children(table.caption).trim()+'\n\n':'')+md+(merges.length?'\n<!--merge:'+merges.join(';')+'-->':'')
 }
 function list(el){
  let index=el.start??1
  return Array.from(el.children,li=>{
   if(li.tagName!=='LI'){invalid=true;return ''}
   if(li.hasAttribute('value'))index=li.value
   const prefix=el.tagName==='OL'?index+'. ':'- '
   index++
   const body=children(li).trim().replace(/\n{2,}/g,'\n')
   return prefix+body.replaceAll('\n','\n'+' '.repeat(prefix.length))
  }).join('\n')
 }
 function convert(el){
  if(el.nodeType===3)return el.data.replace(/\s+/g,' ')
  if(el.nodeType!==1)return ''
  const tag=el.tagName
  const block=text=>'\n\n'+text+'\n\n'
  if(tag==='TABLE'){
   if(el.parentElement?.closest('table')){
    const id=nested.push('')
    const key=pasteId+':'+id
    nested[id-1]='子表 '+id+'<!--child:'+key+'-->\n\n'+tableText(el)
    return ' 子表 '+id+'<!--slot:'+key+'--> '
   }
   return block(tableText(el))
  }
  if(tag==='PRE'){
   el.querySelectorAll('br').forEach(br=>br.replaceWith('\n'))
   const code=el.textContent.replace(/\n$/,'')
   const lang=el.querySelector('code')?.className.match(/\blanguage-([\w+-]+)/)?.[1]||''
   const ticks=String.fromCharCode(96)
   const fence=ticks.repeat(Math.max(3,...(code.match(/\x60{3,}/g)||[]).map(s=>s.length+1)))
   return block(fence+lang+'\n'+code+'\n'+fence)
  }
  if(tag==='OL'||tag==='UL')return block(list(el))
  if(tag==='BR')return '\n'
  if(tag==='HR')return block('---')
  if(tag==='INPUT')return el.checked?'[x] ':'[ ] '
  const text=children(el)
  if(/^H[1-6]$/.test(tag))return block('#'.repeat(+tag[1])+' '+text.trim())
  if(tag==='BLOCKQUOTE')return block(text.trim().split('\n').map(s=>'> '+s).join('\n'))
  if(/^(P|DIV|ARTICLE|SECTION|MAIN|FIGURE|FIGCAPTION|HEADER|FOOTER)$/.test(tag)){
   const align=el.style.textAlign||el.getAttribute('align')
   return block(text.trim()+(/^(center|right|justify)$/.test(align)&&!text.trim().includes('\n')?'<!--align:'+align+'-->':''))
  }
  if(tag==='A'||tag==='IMG'){
   const image=tag==='IMG',label=image?el.alt:text
   const url=(el.getAttribute(image?'src':'href')||'').trim()
   if(!/^(https?:\/\/|mailto:)/i.test(url)||/[\s<>]/.test(url))return label||''
   return (image?'!':'')+'['+(label||url).replaceAll(']','］')+']('+url.replaceAll('(','%28').replaceAll(')','%29')+')'
  }
  if((tag==='SPAN'||tag==='U')&&text.trim()){
   const style=el.style
   let value=text
   if(style.fontStyle==='italic')value='*'+value+'*'
   if(style.fontWeight==='bold'||Number(style.fontWeight)>=600)value='**'+value+'**'
   if(style.textDecorationLine.includes('line-through'))value='~~'+value+'~~'
   const hex=c=>{
    const m=c.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
    return m?'#'+m.slice(1).map(n=>Number(n).toString(16).padStart(2,'0')).join(''):''
   }
   const fg=hex(style.color),bg=hex(style.backgroundColor)
   const css=(fg?'color:'+fg+';':'')+(bg?'background-color:'+bg+';':'')+
    (/^(12|14|16|18|22|28)px$/.test(style.fontSize)?'font-size:'+style.fontSize+';':'')+
    (tag==='U'||style.textDecorationLine.includes('underline')?'text-decoration:underline;':'')
   return css&&!/[<\n]/.test(value)?NoteFormat.styled(value,css,''):value
  }
  const mark=({STRONG:'**',B:'**',I:'*',EM:'*',DEL:'~~',S:'~~',STRIKE:'~~',CODE:'\x60'})[tag]
  if(mark&&el.children.length===1&&text.startsWith(mark)&&text.endsWith(mark)&&el.textContent.trim()===el.firstElementChild.textContent.trim())return text
  return mark&&text.trim()?mark+text+mark:text
 }
 const body=children(root)
 if(invalid)return
 // Collapse block separators outside preformatted code only.
 let fence=''
 const lines=[]
 for(const line of [body,...nested].join('\n\n').split('\n')){
  if(fence){
   lines.push(line)
   if(line===fence)fence=''
  }else{
   fence=line.match(/^\x60{3,}/)?.[0]||''
   if(line.trim()||lines.at(-1))lines.push(line.trimEnd())
  }
 }
 const text=lines.join('\n').trim()
 if(text&&text.length<=300000&&!text.includes('原文摘录自 ['))return {text,expanded:expanded||nested.length>0}
}

// Recognize whole escaped exports, never strip arbitrary backslashes.
function escapedMarkdown(plain){
 const lines=plain.replace(/\r\n?/g,'\n').split('\n')
 if(!lines.some(s=>/^\\#{1,6} /.test(s))||lines.filter(s=>/^(\\#{1,6} |\\> |\d+\\\. |\\[-*] )/.test(s)).length<2||
    lines.filter(s=>s.endsWith('\\')).length<2)return
 let fence=''
 return lines.map(line=>{
  const run=line.match(/^\s*(\x60{3,}|~{3,})/)?.[1]
  if(fence){
   if(!run||run[0]!==fence[0]||run.length<fence.length||line.trim().replace(/\\$/,'')!==run)return line
   fence=''
  }else if(run)fence=run
  if(line.includes('原文摘录自 ['))return line
  if(/^(?:[a-z]:\\|\\\\)/i.test(line))return line
  return line.replace(/^(?:&#x20;)+/i,m=>' '.repeat(m.length/6)).replace(/(?<!\\)\\$/,'').replace(/^\\(?=#{1,6} |[>*-] |---$)/,'').replace(/^(\d+)\\\. /,'$1. ')
 }).join('\n')
}

function clipboardMarkdown(data){
 if(!data||data.files.length)return
 const html=data.getData('text/html'),plain=data.getData('text/plain')
 if(html.length>500000||plain.length>200000)return
 const escaped=plain.includes('\\#')&&escapedMarkdown(plain)
 if(escaped)return {text:escaped}
 if(/^[ \t]*(?:\x60{3,}|~{3,}|> 原文摘录自 \[)/m.test(plain))return
 const markdown=/^(?:#{1,6} |[ \t]*\|[ \t]*:?-{3,}:?[ \t]*\|)/m.test(plain)||
  /\[[^\]\n]+\]\(https?:\/\/|(?:^|\n)\*\*[^\n]+\*\*/.test(plain)
 if(html&&!markdown){
  const converted=htmlMarkdown(html)
  if(converted||/<(?:table|pre|code)\b/i.test(html))return converted
 }
 if(!plain.includes('\t')||!plain.includes('\n'))return
 if(plain.includes('原文摘录自 ['))return
 const lines=plain.replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n')
 const out=[]
 let changed=false
 for(let i=0;i<lines.length;){
  if(!lines[i].includes('\t')){out.push(lines[i++]);continue}
  const start=i
  while(i<lines.length&&lines[i].includes('\t'))i++
  const group=lines.slice(start,i)
  const table=group.length>1&&markdownTable(group.map(row=>row.split('\t')))
  if(!table){for(const line of group)out.push(line);continue}
  if(out.at(-1))out.push('')
  out.push(table)
  if(lines[i])out.push('')
  changed=true
 }
 if(changed)return {text:out.join('\n')}
}


class TableLine extends WidgetType {
 constructor(text,start,heading){super();Object.assign(this,{text,start,heading})}
 eq(other){return this.text===other.text&&this.start===other.start&&this.heading===other.heading}
 toDOM(view){
  const row=document.createElement('span')
  row.className='gridRow'+(this.heading?' gridHeading':'')
  row.title='点击单元格编辑 Markdown'
  const text=this.text.replace(/^\||\|$/g,'')
  let offset=this.start+Number(this.text.startsWith('|'))
  for(const part of text.split(/(?<!\\)\|/)){
   const cell=document.createElement('span')
   cell.textContent=part.trim().replace(/<!--slot:[a-f0-9]{32}:\d+-->/g,'').replace(/\\\|/g,'|')
   const anchor=offset+(part.trim()?part.length-part.trimStart().length:Math.floor(part.length/2))
   cell.onmousedown=e=>e.preventDefault()
   cell.onclick=e=>{
    if(e.button!==0)return
    e.preventDefault()
    view.focus()
    view.dispatch({selection:{anchor}})
   }
   row.append(cell)
   offset+=part.length+1
  }
  return row
 }
}

// Instance-local decorations and handlers. No shared mutable editor state.
export function createEditor(host,hooks){
 const {changed,selected,shortcut,quotes,button,statusText,inline,insertLink,polish}=hooks
const remoteAppend=Annotation.define()
// History replaces only its original prefix. Later panel clips survive undo and redo.
const clipChange=StateEffect.define()
const clipField=StateField.define({
 create:()=>undefined,
 update(value,tr){
  for(const effect of tr.effects)if(effect.is(clipChange)){
   const {size,clips}=effect.value
   const tail=value?.slice(size)
   value=tail?.length?[...(clips||[]),...tail]:clips
  }
  return value
 }
})
const invert=invertedEffects.of(tr=>{
 const effect=tr.effects.find(e=>e.is(clipChange))
 if(!effect)return []
 const {size,clips}=effect.value
 return [clipChange.of({size:clips?.length||0,clips:tr.startState.field(clipField)?.slice(0,size)})]
})
class ListSymbol extends WidgetType {
 constructor(text,checked=null){super();this.text=text;this.checked=checked}
 eq(other){return this.text===other.text&&this.checked===other.checked}
 toDOM(view){
  if(this.checked===null){
   const marker=document.createElement('span')
   marker.className='listSymbol'
   marker.textContent=this.text
   return marker
  }
  const box=document.createElement('input')
  box.type='checkbox'
  box.className='taskBox'
  box.checked=this.checked
  box.setAttribute('aria-label','切换待办完成状态')
  box.onmousedown=e=>e.preventDefault()
  box.onchange=()=>{
   if(!box.isConnected||view.composing){box.checked=this.checked;return}
   const from=view.posAtDOM(box)
   if(view.state.sliceDoc(from,from+this.text.length)!==this.text){box.checked=this.checked;return}
   const at=from+this.text.length-2
   view.dispatch({changes:{from:at,to:at+1,insert:box.checked?'x':' '},
    annotations:isolateHistory.of('full'),userEvent:'input.task'})
  }
  return box
 }
}
const formats=new Map([
 ['StrongEmphasis','boldText'],['Emphasis','italicText'],
 ['Strikethrough','strikeText'],['InlineCode','codeText']
])
// Folding is display-only. Any document change invalidates stored offsets.
const toggleClip=StateEffect.define()
const folds=StateField.define({
 create:()=>Decoration.none,
 update(set,tr){
  if(tr.docChanged)return Decoration.none
  if(tr.selection){
   const {from,to}=tr.selection.main
   set=set.update({filter:(a,b)=>to<=a||from>=b})
  }
  for(const effect of tr.effects)if(effect.is(toggleClip)){
   const {from,to,open}=effect.value
   set=open?set.update({filter:a=>a!==from}):set.update({
    add:[Decoration.replace({inclusive:false}).range(from,to)]
   })
  }
  return set
 },
 provide:f=>EditorView.decorations.from(f)
})
class ThoughtHeader extends WidgetType {
 constructor(pos,end,closed){super();Object.assign(this,{pos,end,closed})}
 eq(w){return this.pos===w.pos&&this.end===w.end&&this.closed===w.closed}
 toDOM(view){
  const row=document.createElement('span'),{pos,end,closed}=this
  row.className='thoughtHeader'
  const label=document.createElement('strong')
  label.textContent='我的批注'
  row.append(label)
  const from=pos+'我的想法：'.length
  button(row,closed?'展开':'收起',()=>{
   const sel=view.state.selection.main
   view.dispatch({effects:toggleClip.of({from,to:end,open:closed}),
    selection:!closed&&sel.to>from&&sel.from<end?{anchor:from}:undefined})
  }).setAttribute('aria-expanded',String(!closed))
  for(const [name,action] of [['编辑','edit'],['复制','copy'],['问 AI','ask'],['删除','delete']])
   button(row,name,()=>hooks.thought(action,pos,end))
  return row
 }
}
class SourceLink extends WidgetType {
 constructor(url,from,to,collapsed,canAdd){super();Object.assign(this,{url,from,to,collapsed,canAdd})}
 eq(other){return this.canAdd===other.canAdd&&this.url.href===other.url.href&&this.from===other.from&&this.to===other.to&&this.collapsed===other.collapsed}
 toDOM(view){
  const row=document.createElement('span')
  row.className='clipControls'
  const link=document.createElement('a')
  link.className='sourceJump'
  link.href=this.url.href
  link.target='_blank'
  link.rel='noopener noreferrer'
  link.textContent=this.url.hostname+' ↗'
  link.title='返回原文 · '+this.url.href
  row.append(link)
  const {from,to,collapsed}=this
  const copyBtn=button(row,'复制',async()=>{
   const text=view.state.sliceDoc(from,to).replace(/^\n+/,'').replace(/^> /gm,'')
   try{await navigator.clipboard.writeText(text);statusText('已复制摘录正文')}
   catch{statusText('复制失败，请展开后手动复制')}
  })
  copyBtn.title='只复制摘录正文'
  const toggle=button(row,collapsed?'展开':'收起',()=>{
   const sel=view.state.selection.main
   view.dispatch({effects:toggleClip.of({from,to,open:collapsed}),
    selection:!collapsed&&sel.to>from&&sel.from<to?{anchor:from}:undefined})
  })
  toggle.setAttribute('aria-expanded',String(!collapsed))
  if(this.canAdd)
   button(row,'＋ 批注',()=>hooks.thought('add',to,to))
  return row
 }
}
// Keep the original text editable. Reuse the capture parser, including its source offsets.
const sourceIndex=new WeakMap()
function sourceLines(doc){
 if(sourceIndex.has(doc))return sourceIndex.get(doc)
 const lines=new Map(),text=doc.toString()
 if(hooks.thought)for(const m of hooks.thoughts(text)){
  const first=doc.lineAt(m.index).number,end=m.index+m[0].length
  for(let i=first;i<=doc.lineAt(end).number;i++)lines.set(i,{kind:i===first?'thoughtHead':'thoughtLine',end})
 }
 for(const m of quotes(text)){
  let url
  try{url=new URL(m[2])}catch{continue}
  if(!['https:','http:'].includes(url.protocol))continue
  const first=doc.lineAt(m.index).number,last=doc.lineAt(m.index+m[0].length-1).number
  for(let i=first;i<=last;i++)lines.set(i,{url,end:doc.line(last).to,kind:i===first?'sourceHead':i===last?'sourceEnd':'sourceBody'})
 }
 sourceIndex.set(doc,lines)
 return lines
}
const slashBar=showTooltip.compute(['selection','doc'],state=>{
 const {from,empty}=state.selection.main
 if(!empty||from===0||state.sliceDoc(from-1,from)!=='/'||state.doc.lineAt(from).text!=='/')return null
 const node=syntaxTree(state).resolveInner(from-1,1)
 if(node.name!=='Paragraph'||node.parent?.name!=='Document')return null
 return {pos:from,create(view){
  const dom=document.createElement('div')
  dom.className='slashBar'
  dom.onmousedown=e=>e.preventDefault()
  const fence=String.fromCharCode(96).repeat(3)
  for(const [title,insert,offset] of [
   ['一级标题','# '],['二级标题','## '],['无序列表','- '],['有序列表','1. '],
   ['待办','- [ ] '],['引用','> '],['代码块',fence+'\n\n'+fence,4],['分隔线','---\n']
  ])button(dom,title,()=>{
   if(view.state!==state&&(!view.state.selection.main.eq(state.selection.main)||view.state.doc!==state.doc))return
   view.dispatch({changes:{from:from-1,to:from,insert},selection:{anchor:from-1+(offset??insert.length)},
    annotations:isolateHistory.of('full')})
   view.focus()
  })
  return {dom}
 }}
})
function selectionAction(view,action){
 const state=view.state,sel=state.selection.main
 if(sel.empty||view.composing||state.readOnly||state.selection.ranges.length!==1)return
 const {from,to}=sel,first=state.doc.lineAt(from),last=state.doc.lineAt(to-1)
 const whole=state.sliceDoc(first.from,last.to),text=state.sliceDoc(from,to)
 const cards=sourceLines(state.doc)
 const tree=ensureSyntaxTree(state,to,40)
 if(!tree||/data:image\//i.test(whole))return statusText('请只选取文字')
 if(action.startsWith('ai:')){
  if(action==='ai:润色')return polish()
  return hooks.askSelection?.(action.slice(3),text)
 }
 for(let i=first.number;i<=last.number;i++){
  if(cards.has(i))return statusText('原文摘录受保护，请在笔记正文中排版')
 }
 let locked=false
 tree.iterate({from:first.from,to:last.to,enter:n=>{
  if(['FencedCode','CodeBlock','Table'].includes(n.name))locked=true
 }})
 if(locked||whole.includes('原文摘录自 ['))return statusText('请选取代码块、来源和表格以外的正文')
 const cmd=hooks.tools?.()
 const generation=noteGeneration
 function write(start,end,insert,a=start,b=start+insert.length){
  if(!v||generation!==noteGeneration||view.state.doc!==state.doc||raw)return statusText('内容已变化，请重新选择')
  view.dispatch({changes:{from:start,to:end,insert},selection:{anchor:a,head:b},annotations:isolateHistory.of('full')})
  view.focus()
 }
 if(action.startsWith('block:')){
  const type=action.slice(6)
  if(type==='quote'||type==='list'||type==='todo')return cmd.linesAction({quote:'> ',list:'- ',todo:'- [ ] '}[type])
  if(type==='code')return cmd.codeBlock()
  if(type==='table')return cmd.insertTable()
  if(type==='diagram')return cmd.insertDiagram()
  if(type==='image')return cmd.pickImage()
  const prefix='#'.repeat(Number(type))
  if(/^\s*(?:[-+*>] |\d+\. )/m.test(whole))return statusText('请先将列表或引用转换为普通段落')
  const changed=whole.split('\n').map(s=>s.trim()?(prefix?prefix+' ':'')+s.replace(/^#{1,6} /,''):s)
  return write(first.from,last.to,changed.join('\n'))
 }
 if(action.startsWith('align:')){
  const value=action.slice(6)
  const lines=whole.split('\n').map(line=>line.trim()?line.replace(NoteFormat.alignment,'')+(value==='left'?'':'<!--align:'+value+'-->'):line)
  return write(first.from,last.to,lines.join('\n'))
 }
 if(action.startsWith('mark:')){
  if(text.includes('<span style=')||text.includes('</span>')||text.includes('<!--align:'))return statusText('请在样式范围内选择文字')
  return inline(action.slice(5))
 }
 if(first.number!==last.number||to>last.to||!text.trim())return statusText('请在同一行内选择文字')
 const a=from-first.from,b=to-first.from
 const items=NoteFormat.parts(first.text)
 const item=items.find(x=>x.from<=a&&x.to>=b)
 if(!item&&items.some(x=>x.start<b&&x.end>a))return statusText('请在同一段样式内选择文字')
 function promptValue(name,initial,apply){
  const d=document.createElement('dialog'),field=document.createElement('input'),label=document.createElement('label')
  d.className='selectionDialog';d.setAttribute('aria-label',name)
  label.textContent=name;field.value=initial;field.maxLength=name==='本地批注'?500:2000
  label.append(field);d.append(label)
  const msg=document.createElement('p');msg.setAttribute('role','status');d.append(msg)
  function finish(value){
   const error=apply(value)
   if(error){msg.textContent=error;return}
   d.close()
  }
  button(d,'取消',()=>d.close())
  if(initial)button(d,'移除',()=>finish(''))
  button(d,'保存',()=>{if(field.value.trim())finish(field.value.trim());else msg.textContent='请填写内容'})
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(field.value.trim())finish(field.value.trim())}}
  d.onclose=()=>{d.remove();if(v&&generation===noteGeneration)view.focus()}
  document.body.append(d);d.showModal();field.focus();field.select()
 }
 if(action==='link'){
  const link=Array.from(first.text.matchAll(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g)).find(m=>a>=m.index+1&&b<=m.index+1+m[1].length)
  const start=link?first.from+link.index:from,end=link?start+link[0].length:to
  const caption=link?link[1]:text
  if(/[\[\]]/.test(caption))return statusText('请选择普通链接文字')
  return promptValue('链接地址',link?.[2]||'',url=>{
   if(url&&(!/^(https?:\/\/|mailto:)/i.test(url)||/[\s<>]/.test(url)||!URL.canParse(url)))return '请输入有效的 HTTP、HTTPS 或邮箱链接'
   const insert=url?'['+caption+']('+url.replaceAll('(','%28').replaceAll(')','%29')+')':caption
   const pos=start+Number(!!url)
   write(start,end,insert,pos,pos+caption.length)
  })
 }
 if(text.includes('<'))return statusText('请选择普通文字')
 const styles=new Map((item?.style||'').split(';').filter(Boolean).map(s=>s.split(':')))
 function apply(title){
  const style=['color','background-color','font-size','text-decoration'].map(k=>styles.has(k)?k+':'+styles.get(k)+';':'').join('')
  const start=item?first.from+item.start:from,end=item?first.from+item.end:to
  const value=item?.text||text
  const insert=style||title?NoteFormat.styled(value,style,title):value
  const pos=start+(insert===value?0:insert.indexOf('>')+1)
  write(start,end,insert,pos,pos+value.length)
 }
 if(action==='comment')return promptValue('本地批注',item?.title||'',apply)
 if(item&&(item.from!==a||item.to!==b))return statusText('请完整选中已有样式的文字')
 const [key,value]=action.split(':')
 if(!value||styles.get(key)===value)styles.delete(key)
 else styles.set(key,value)
 apply(item?.title||'')
}
const selectionBar=showTooltip.compute(['selection','doc'],state=>{
 const sel=state.selection.main
 if(sel.empty)return null
 return {pos:sel.from,end:sel.to,above:true,create(view){
  const dom=document.createElement('div')
  dom.className='selectionBar'
  dom.setAttribute('role','toolbar');dom.setAttribute('aria-label','选区工具')
  dom.onmousedown=e=>e.preventDefault()
  const groups={
   main:[['B','加粗','mark:**'],['I','斜体','mark:*'],['S','删除线','mark:~~'],['U','下划线','text-decoration:underline'],['</>','行内代码','mark:\x60'],['↗','链接','link'],['样式','文本样式','style'],['A','颜色与高亮','color'],['对齐','段落对齐','align'],['＋','插入与引用','insert'],['批注','本地批注 Ctrl+Alt+M','comment'],['✦ 润色','预览选区润色','ai:润色'],['AI','问 AI','ask']],
   style:[['正文','正文','block:0'],...[1,2,3,4,5,6].map(i=>['H'+i,i+' 级标题','block:'+i]),['字号','字号','size']],
   size:[['默认','默认字号','font-size:'],...[12,14,16,18,22,28].map(i=>[i+'px',i+'px','font-size:'+i+'px'])],
   color:[['默认','默认颜色','color:'],['红','红色','color:#bf3038'],['蓝','蓝色','color:#235bc1'],['绿','绿色','color:#167454'],['紫','紫色','color:#7546bc'],['黄底','黄色高亮','background-color:#ffed99'],['绿底','绿色高亮','background-color:#baf4cf'],['无底色','清除高亮','background-color:']],
   align:[['左对齐','左对齐','align:left'],['居中','居中','align:center'],['右对齐','右对齐','align:right'],['两端对齐','两端对齐','align:justify']],
   insert:[['引用','划词引用','block:quote'],['列表','无序列表','block:list'],['待办','待办列表','block:todo'],['代码块','代码块','block:code'],['表格','插入表格','block:table'],['图片','插入图片','block:image'],['Mermaid','插入 Mermaid','block:diagram']],
   ask:[['提问','选区提问','ai:提问'],['解释','解释选区','ai:解释'],['润色','润色选区','ai:润色']]
  }
  function show(group){
   dom.replaceChildren()
   const entries=group==='main'?groups.main:[['‹','返回','main'],...groups[group]]
   for(const [label,title,action] of entries){
    const b=document.createElement('button')
    b.type='button';b.title=title;b.textContent=label;b.setAttribute('aria-label',title)
    if(action.includes('#'))b.style.borderBottom='4px solid '+action.split(':')[1]
    b.onclick=()=>{
     if(view.state.doc!==state.doc||!view.state.selection.main.eq(sel))return
     if(groups[action]){show(action);view.requestMeasure();return}
     selectionAction(view,action)
    }
    dom.append(b)
   }
  }
  show('main')
  return {dom,getCoords(pos){
   const start=view.coordsAtPos(pos),end=view.coordsAtPos(sel.to,-1)
   if(!start)return null
   const box=view.scrollDOM.getBoundingClientRect()
   const left=Math.max(box.left,Math.min(start.left,box.right-dom.offsetWidth-4))
   const bottom=Math.max(start.bottom,end?.bottom||0)
   if(bottom<box.top||start.top>box.bottom)return null
   // Prefer empty space just after the last line for short documents.
   const last=view.coordsAtPos(view.state.doc.length)
   const below=last&&last.bottom+dom.offsetHeight+10
   const nearTop=start.top-box.top<dom.offsetHeight+6
   if(below&&below<box.bottom&&(nearTop||last.bottom-bottom<110))return {left,right:left,top:below,bottom:below}
   if(nearTop&&bottom+dom.offsetHeight+10<box.bottom){
    const y=bottom+dom.offsetHeight+6
    return {left,right:left,top:y,bottom:y}
   }
   return {left,right:left,top:start.top-5,bottom:bottom+5}
  }}
 }}
})
class MediaWidget extends WidgetType{
 constructor(value,diagram,from,to){super();Object.assign(this,{value,diagram,from,to})}
 eq(other){return other.value===this.value&&other.diagram===this.diagram&&other.from===this.from&&other.to===this.to}
 toDOM(view){
  if(this.diagram){
   const b=document.createElement('button')
   b.type='button';b.className='diagramOpen';b.textContent='预览图表'
   b.onclick=async()=>{
    b.disabled=true
    try{
     const url=await window.NoteMedia.diagram(this.value)
     if(b.isConnected)window.NoteMedia.zoom(url,'Mermaid 图表')
    }catch(e){statusText(e.message)}
    finally{b.disabled=false}
   }
   return b
  }
  const img=new Image()
  img.src=this.value;img.alt='笔记图片';img.className='noteVisual'
  img.onclick=e=>{
   e.preventDefault()
   const doc=view.state.doc
   window.NoteMedia.zoom(this.value,img.alt,()=>{
    if(!v||view.state.doc!==doc||raw)return
    view.dispatch({changes:{from:this.from,to:this.to},selection:{anchor:this.from},annotations:isolateHistory.of('full')})
    view.focus()
   })
  }
  return img
 }
}
function decorate(view){
 const marks=[],state=view.state,sel=state.selection.main
 const tree=syntaxTree(state),seen=new Set()
 const cards=sourceLines(state.doc)
 const styledLines=new Set()
 for(const {from,to} of view.visibleRanges){
  const end=state.doc.lineAt(to).number
  for(let i=state.doc.lineAt(from).number;i<=end;i++){
   if(styledLines.has(i)||cards.has(i))continue
   styledLines.add(i)
   const line=state.doc.line(i)
   if(!line.text.includes('<'))continue
   let code=false
   tree.iterate({from:line.from,to:line.to,enter(n){if(n.name==='FencedCode'||n.name==='CodeBlock')code=true}})
   if(code)continue
   if(!line.text.includes('|')&&!editing(line.from,line.to+1)){
    for(const m of line.text.matchAll(/<!--(?:merge:[0-9,;]+|child:[a-f0-9]{32}:\d+)-->/g))
     hide(line.from+m.index,line.from+m.index+m[0].length)
   }
   const align=line.text.match(NoteFormat.alignment)
   if(align){
    hide(line.to-align[0].length,line.to)
    marks.push(Decoration.line({attributes:{style:'text-align:'+align[1]}}).range(line.from))
   }
   for(const m of NoteFormat.parts(line.text)){
    hide(line.from+m.start,line.from+m.from)
    hide(line.from+m.to,line.from+m.end)
    marks.push(Decoration.mark({class:m.title?'annotatedText':'styledText',attributes:{style:m.style,title:m.title}}).range(line.from+m.from,line.from+m.to))
   }
  }
 }
 if(cards.size)for(const {from,to} of view.visibleRanges){
  const end=state.doc.lineAt(to).number
  for(let i=state.doc.lineAt(from).number;i<=end;i++){
   const card=cards.get(i)
   if(!card||seen.has(i))continue
   seen.add(i)
   const line=state.doc.line(i)
   marks.push(Decoration.line({class:card.kind}).range(line.from))
   if(card.kind==='thoughtHead'){
    const from=line.from+'我的想法：'.length
    let closed=false
    state.field(folds).between(from,from,(a,b)=>{if(a===from&&b===card.end)closed=true})
    hide(line.from,from,new ThoughtHeader(line.from,card.end,closed))
   }
   if(card.kind==='thoughtLine')hide(line.from,line.from+'想法续行：'.length)
   if(card.kind==='sourceHead'){
    let collapsed=false
    state.field(folds).between(line.to,line.to,(a,b)=>{if(a===line.to&&b===card.end)collapsed=true})
    if(collapsed||!editing(line.from,line.to+1))
     marks.push(Decoration.widget({widget:new SourceLink(card.url,line.to,card.end,collapsed,!!hooks.thought&&!/^\n{1,3}我的想法：[^\n]/.test(state.sliceDoc(card.end,Math.min(card.end+12,state.doc.length)))),side:-1}).range(line.to))
   }
  }
 }
 function hide(a,b,widget){
  if(b>a)marks.push(Decoration.replace({widget}).range(a,b))
 }
 function editing(a,b){return view.hasFocus&&sel.from<b&&sel.to>=a}
 for(const {from,to} of view.visibleRanges)tree.iterate({from,to,enter(n){
  if(n.name==='FencedCode'&&n.node.getChild('CodeInfo')?.name){
   const info=n.node.getChild('CodeInfo'),code=n.node.getChild('CodeText')
   if(code&&state.sliceDoc(info.from,info.to).trim().toLowerCase()==='mermaid'){
    marks.push(Decoration.widget({widget:new MediaWidget(state.sliceDoc(code.from,code.to),true),side:1}).range(info.to))
   }
  }
  if(n.name==='Image'&&!cards.has(state.doc.lineAt(n.from).number)){
   const url=n.node.getChild('URL')
   if(url){
    const src=state.sliceDoc(url.from,url.to)
    if(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/i.test(src)){
     hide(n.from,n.to,new MediaWidget(src,false,n.from,n.to));return false
    }
   }
  }
  if(n.name==='TableHeader'||n.name==='TableRow'||(n.name==='TableDelimiter'&&n.node.parent?.name==='Table')){
   const line=state.doc.lineAt(n.from)
   // GFM may include ordinary prose after the last row in the Table node.
   if(n.name==='TableRow'&&!line.text.includes('|'))return
   if(line.length>8192||cards.has(line.number)||editing(line.from,line.to+1))return
   if(seen.has(line.number))return false
   seen.add(line.number)
   if(n.name==='TableDelimiter'){
    marks.push(Decoration.line({class:'gridDivider'}).range(line.from))
    hide(n.from,n.to)
   }else{
    hide(n.from,n.to,new TableLine(state.sliceDoc(n.from,n.to),n.from,n.name==='TableHeader'))
   }
   return false
  }
  if(n.name==='HorizontalRule'){
   if(!editing(n.from,n.to+1))marks.push(Decoration.mark({class:'ruleText'}).range(n.from,n.to))
   return
  }
  const heading=/^ATXHeading[1-6]$/.test(n.name)
  const quote=n.name==='QuoteMark',cls=formats.get(n.name)
  if(!heading&&!quote&&!cls&&n.name!=='ListMark'&&n.name!=='Link')return
  const id=n.name+n.from
  if(seen.has(id))return
  seen.add(id)
  const line=state.doc.lineAt(n.from)
  const mark=(a,b,name)=>marks.push(Decoration.mark({class:name}).range(a,b))
  if(n.name==='ListMark'){
   const task=n.node.nextSibling?.firstChild
   const end=task?.name==='TaskMarker'?task.to:n.to
   const text=state.sliceDoc(n.from,end)
   const checked=end>n.to?text.at(-2)!==' ':null
   if(checked)mark(end,line.to,'doneText')
   if(!editing(n.from,end))hide(n.from,end,new ListSymbol(checked===null&&text.length===1?'•':text,checked))
   return
  }
  if(n.name==='Link'){
   if(line.to<n.to)return
   const text=state.sliceDoc(n.from,n.to)
   const match=/^\[([^\]\n]+)\]\((https?:\/\/[^\s]+)\)$/i.exec(text)
   if(!match)return
   const stop=n.from+1+match[1].length
   let url
   try{url=new URL(match[2])}catch{return}
   if(!['http:','https:'].includes(url.protocol))return
   marks.push(Decoration.mark({class:'linkText',attributes:{
    title:'Ctrl / ⌘ + 点击打开 '+url.href,'data-note-url':url.href
   }}).range(n.from+1,stop))
   if(!editing(n.from,n.to)){hide(n.from,n.from+1);hide(stop,n.to)}
   return
  }
  if(cls){
   mark(n.from,n.to,cls)
   if(!editing(n.from,n.to)){
    hide(n.from,n.node.firstChild.to)
    hide(n.node.lastChild.from,n.to)
   }
   return
  }
  marks.push(Decoration.line({class:quote?'quotation':'heading h'+n.name.at(-1)}).range(line.from))
  if(!editing(n.from,(quote?line.to:n.to)+1)){
   const b=quote?n.to:n.node.firstChild?.to
   if(b)hide(n.from,b+(state.sliceDoc(b,b+1)===' '?1:0))
  }
 }})
 return Decoration.set(marks,true)
}
const live=ViewPlugin.fromClass(class {
 constructor(view){this.decorations=decorate(view)}
 update(u){
  if(u.startState.field(folds,false)!==u.state.field(folds,false)||u.docChanged||u.viewportChanged||u.selectionSet||u.focusChanged||syntaxTree(u.startState)!==syntaxTree(u.state))
   this.decorations=decorate(u.view)
 }
},{decorations:p=>p.decorations,
 provide:plugin=>EditorView.atomicRanges.of(view=>{
  const ranges=view.plugin(plugin)?.decorations
  return ranges?ranges.update({filter:(_a,_b,d)=>d.spec.widget instanceof ThoughtHeader||d.spec.widget instanceof MediaWidget&&!d.spec.widget.diagram}):Decoration.none
 })
})


 const display=new Compartment()
 let raw=false
 function state(doc,clips){
  return EditorState.create({doc,extensions:[
   clipField.init(()=>clips),invert,history(),markdown({base:markdownLanguage}),EditorView.lineWrapping,
   EditorView.contentAttributes.of({'aria-label':'笔记正文'}),
   placeholder('写下想法，输入 / 插入内容，或用下方「添加来源」关联网页…'),
   display.of(raw?[]:[folds,live,selectionBar,slashBar]),
   EditorView.domEventHandlers({
    drop(e,view){
     if(!e.dataTransfer.files.length)return false
     e.preventDefault()
     addImage(e.dataTransfer.files,view.state,view.posAtCoords({x:e.clientX,y:e.clientY})??view.state.selection.main.head)
     return true
    },
    paste(e,view){
     if(e.clipboardData?.files.length){
      e.preventDefault();addImage(e.clipboardData.files,view.state);return true
     }
     const {state}=view,{from,to}=state.selection.main
     if(raw||from!==to||view.composing||state.readOnly||state.selection.ranges.length!==1||
        state.doc.lineAt(from).from!==from||state.doc.lineAt(to).to!==to)return false
     const paste=clipboardMarkdown(e.clipboardData)
     if(!paste)return false
     const tree=ensureSyntaxTree(state,from,30)
     if(!tree)return false
     for(let n=tree.resolveInner(from,-1);n;n=n.parent)
      if(['FencedCode','CodeBlock','Table'].includes(n.name))return false
     if(sourceLines(state.doc).has(state.doc.lineAt(from).number))return false
     const insert=(from&&state.doc.lineAt(from-1).text.trim()?'\n':'')+paste.text+'\n'
     view.dispatch({changes:{from,to,insert},selection:{anchor:from+insert.length},
      annotations:isolateHistory.of('full'),userEvent:'input.paste',scrollIntoView:true})
     e.preventDefault()
     if(paste.expanded)statusText('编辑时展开表格，完整预览可查看合并区域与子表')
     return true
    },
    mousedown:e=>{
     if(!(e.ctrlKey||e.metaKey)||e.button!==0)return false
     const href=e.target.closest('.linkText')?.dataset.noteUrl
     if(!href||!/^https?:[/][/]/i.test(href))return false
     e.preventDefault()
     window.open(href,'_blank','noopener,noreferrer')
     return true
    },
    keydown:(e,view)=>{
     if(e.isComposing||e.keyCode===229||hooks.composing())return false
     if(e.ctrlKey&&e.altKey&&e.code==='KeyM'&&!raw&&!view.state.selection.main.empty){
      e.preventDefault();selectionAction(view,'comment');return true
     }
     if(e.key==='Escape'&&!e.isComposing){
      const toolbar=view.dom.querySelector('.selectionBar')
      if(toolbar){view.dispatch({selection:{anchor:view.state.selection.main.head}});e.preventDefault();return true}
      const menu=view.dom.querySelector('.slashBar:not([hidden])')
      if(menu){menu.hidden=true;e.stopPropagation();return true}
     }
     shortcut(e);return e.defaultPrevented
    }}),
   keymap.of([...historyKeymap,...defaultKeymap]),
   EditorView.updateListener.of(u=>{
    if(u.docChanged&&!u.transactions.every(tr=>tr.annotation(remoteAppend)))changed(u.state.field(clipField))
    if(u.selectionSet)selected()
   })
  ]})
 }
 let v=new EditorView({parent:host,state:state('',undefined)})
 const selection=()=>v.state.selection.main
 // Empty notes can share a CodeMirror document. Bind async imports to a specific load.
 let noteGeneration=0
 async function addImage(files,state,pos=state.selection.main.head,generation=noteGeneration){
  if(!v)return
  try{
   if(generation!==noteGeneration||v.state.doc!==state.doc)throw Error('笔记已变化，请重新插入')
   if(files.length!==1)throw Error('请一次插入一张图片')
   if(raw||state.readOnly||sourceLines(state.doc).has(state.doc.lineAt(pos).number))throw Error('请在普通正文中插入图片')
   const tree=ensureSyntaxTree(state,pos,40)
   if(!tree)throw Error('编辑器忙，请重试')
   for(let n=tree.resolveInner(pos,-1);n;n=n.parent)
    if(['FencedCode','CodeBlock','Table'].includes(n.name))throw Error('请在代码块或表格之外插入图片')
   const md=await window.NoteMedia.embedded(files[0])
   if(!v||generation!==noteGeneration||v.state.doc!==state.doc||raw)throw Error('笔记已变化，请重新插入')
   const line=state.doc.lineAt(pos)
   const insert=(line.length?'\n\n':'')+md+'\n'
   v.dispatch({changes:{from:line.to,insert},selection:{anchor:line.to+insert.length},
    annotations:isolateHistory.of('full'),userEvent:'input.paste',scrollIntoView:true})
   v.focus()
  }catch(e){if(v)statusText(e.message||'图片读取失败')}
 }
 let cachedDoc,cachedText
 return {
  destroy(){
   if(!v)return
   v.destroy()
   v=null
   cachedDoc=cachedText=undefined
  },
  get value(){
   if(cachedDoc!==v.state.doc){cachedDoc=v.state.doc;cachedText=cachedDoc.toString()}
   return cachedText
  },
  pickImage(){
   const input=document.createElement('input'),snapshot=v.state,generation=noteGeneration
   input.type='file';input.accept='image/png,image/jpeg,image/webp'
   input.onchange=()=>addImage(input.files,snapshot,undefined,generation)
   input.click()
  },
  selectionMark(){
   const marks=[]
   const {from,to}=selection()
   for(let node=syntaxTree(v.state).resolveInner(from,1);node;node=node.parent){
    const mark=({StrongEmphasis:'**',Emphasis:'*',Strikethrough:'~~',InlineCode:'`'})[node.name]
    if(!mark||from<node.from+mark.length||to>node.to-mark.length)continue
    if(v.state.sliceDoc(node.from,node.from+mark.length)===mark&&
       v.state.sliceDoc(node.to-mark.length,node.to)===mark)marks.push(mark)
   }
   if(marks.length)return marks.join("")
  },
  get selectionStart(){return selection().from},
  get selectionEnd(){return selection().to},
  get firstVisible(){return v.lineBlockAtHeight(v.scrollDOM.scrollTop+12).from},
  get scrollTop(){return v.scrollDOM.scrollTop},
  set scrollTop(y){v.scrollDOM.scrollTop=y},
  reveal(pos){v.dispatch({effects:EditorView.scrollIntoView(pos,{y:'start',yMargin:10})})},
  focus:()=>v.focus(),
  setSelectionRange(anchor,head){v.dispatch({selection:{anchor,head},scrollIntoView:true})},
  locate(pos){
   const effects=[]
   v.state.field(folds).between(pos,pos,(from,to)=>{
    if(from<pos&&to>pos)effects.push(toggleClip.of({from,to,open:true}))
   })
   effects.push(EditorView.scrollIntoView(pos,{y:'center'}))
   v.dispatch({effects})
   v.requestMeasure({
    read:view=>view.domAtPos(pos).node,
    write:node=>{
     const row=(node.nodeType===1?node:node.parentElement)?.closest('.cm-line')
     row?.animate([{backgroundColor:'#ffe49b'},{backgroundColor:'#f3f2fc'}],{duration:1500})
    }
   })
  },
  folded(from,to){
   let found=false
   v.state.field(folds).between(from,to,(a,b)=>{if(a===from&&b===to)found=true})
   return found
  },
  toggleSection(from,to){
   const open=this.folded(from,to),sel=selection()
   v.dispatch({effects:toggleClip.of({from,to,open}),
    selection:!open&&sel.to>from&&sel.from<to?{anchor:from}:undefined})
  },
  load(doc,clips){noteGeneration++;cachedDoc=cachedText=undefined;v.setState(state(doc,clips))},
  appendRemote(insert,clips){
   v.dispatch({changes:{from:v.state.doc.length,insert},selection:v.state.selection,
    effects:clipChange.of({size:v.state.field(clipField)?.length||0,clips}),
    annotations:[remoteAppend.of(true),Transaction.addToHistory.of(false),isolateHistory.of('full')]})
  },
  replace(text,clips){
   const old=this.value
   let a=0,b=old.length,c=text.length
   while(a<b&&a<c&&old[a]===text[a])a++
   while(b>a&&c>a&&old[b-1]===text[c-1]){b--;c--}
   v.dispatch({changes:{from:a,to:b,insert:text.slice(a,c)},
    effects:clips===v.state.field(clipField)?[]:[clipChange.of({size:v.state.field(clipField)?.length||0,clips})],
    annotations:isolateHistory.of('full')})
  },
  source(on){
   if(on===raw)return
   raw=on;v.dispatch({effects:display.reconfigure(raw?[]:[folds,live,selectionBar,slashBar])})
  },
  redo:()=>redo(v),canRedo:()=>redoDepth(v.state)>0,undo:()=>undo(v),canUndo:()=>undoDepth(v.state)>0
 }
}
