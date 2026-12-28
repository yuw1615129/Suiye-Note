import {Transaction,Annotation,EditorState,StateField,StateEffect,Compartment} from '@codemirror/state'
import {EditorView,WidgetType,showTooltip,Decoration,ViewPlugin,placeholder,keymap} from '@codemirror/view'
import {syntaxTree} from '@codemirror/language'
import {markdown,markdownLanguage} from '@codemirror/lang-markdown'
import {history,historyKeymap,defaultKeymap,undo,undoDepth,redo,redoDepth,invertedEffects,isolateHistory} from '@codemirror/commands'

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
class SourceLink extends WidgetType {
 constructor(url,from,to,collapsed){super();Object.assign(this,{url,from,to,collapsed})}
 eq(other){return this.url.href===other.url.href&&this.from===other.from&&this.to===other.to&&this.collapsed===other.collapsed}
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
  return row
 }
}
// Keep the original text editable. Reuse the capture parser, including its source offsets.
const sourceIndex=new WeakMap()
function sourceLines(doc){
 if(sourceIndex.has(doc))return sourceIndex.get(doc)
 const lines=new Map()
 for(const m of quotes(doc.toString())){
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
const selectionBar=showTooltip.compute(['selection','doc'],state=>{
 const sel=state.selection.main
 if(sel.empty)return null
 return {pos:sel.from,above:true,create(view){
  const dom=document.createElement('div')
  dom.className='selectionBar'
  dom.setAttribute('role','toolbar')
  dom.setAttribute('aria-label','选区工具')
  dom.onmousedown=e=>e.preventDefault()
  for(const [label,title,action] of [
   ['B','加粗',()=>inline('**')],['I','斜体',()=>inline('*')],
   ['S','删除线',()=>inline('~~')],['↗','链接',insertLink],
   ['✦ 润色','预览选区润色',polish]
  ]){
   const b=document.createElement('button')
   b.type='button';b.title=title;b.textContent=label
   b.onclick=()=>{if(!view.state.selection.main.empty&&!view.composing)action()}
   dom.append(b)
  }
  return {dom}
 }}
})
function decorate(view){
 const marks=[],state=view.state,sel=state.selection.main
 const tree=syntaxTree(state),seen=new Set()
 const cards=sourceLines(state.doc)
 if(cards.size)for(const {from,to} of view.visibleRanges){
  const end=state.doc.lineAt(to).number
  for(let i=state.doc.lineAt(from).number;i<=end;i++){
   const card=cards.get(i)
   if(!card||seen.has(i))continue
   seen.add(i)
   const line=state.doc.line(i)
   marks.push(Decoration.line({class:card.kind}).range(line.from))
   if(card.kind==='sourceHead'){
    let collapsed=false
    state.field(folds).between(line.to,line.to,(a,b)=>{if(a===line.to&&b===card.end)collapsed=true})
    if(collapsed||!editing(line.from,line.to+1))
     marks.push(Decoration.widget({widget:new SourceLink(card.url,line.to,card.end,collapsed),side:-1}).range(line.to))
   }
  }
 }
 function hide(a,b,widget){
  if(b>a)marks.push(Decoration.replace({widget}).range(a,b))
 }
 function editing(a,b){return view.hasFocus&&sel.from<b&&sel.to>=a}
 for(const {from,to} of view.visibleRanges)tree.iterate({from,to,enter(n){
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
},{decorations:p=>p.decorations})


 const display=new Compartment()
 let raw=false
 function state(doc,clips){
  return EditorState.create({doc,extensions:[
   clipField.init(()=>clips),invert,history(),markdown({base:markdownLanguage}),EditorView.lineWrapping,
   EditorView.contentAttributes.of({'aria-label':'笔记正文'}),
   placeholder('写下想法，输入 / 插入内容，或用下方「添加来源」关联网页…'),
   display.of(raw?[]:[folds,live,selectionBar,slashBar]),
   EditorView.domEventHandlers({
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
     if(e.key==='Escape'&&!e.isComposing){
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
  get selectionStart(){return selection().from},
  get selectionEnd(){return selection().to},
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
  load(doc,clips){cachedDoc=cachedText=undefined;v.setState(state(doc,clips))},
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
