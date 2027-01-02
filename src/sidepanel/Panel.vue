<script setup lang="ts">
declare const PanelEditor:typeof import('../editor/cm6.js')
let editorReady:Promise<void>|undefined
function loadEditor(){
 return editorReady??=new Promise<void>((resolve,reject)=>{
  const script=document.createElement('script')
  script.src='panel-editor.js'
  script.onload=()=>resolve()
  script.onerror=()=>{editorReady=undefined;reject(Error('编辑器加载失败'))}
  document.head.append(script)
 })
}
import type {EditorPort} from '../editor/cm6.js'
import {computed,watch,nextTick} from 'vue'
declare function proseOnly(text:string):string
type Commands={insertDiagram():void,pickImage():void,codeBlock():void,insertTable():void,inline(mark:string):void,insertLink():void,editorShortcut(e:KeyboardEvent):void,listKind(mark:string):void,linesAction(kind:string):void}
declare function editingCommands(port:EditorPort,change:(text:string)=>void,scope:()=>void,status:(msg:string)=>void,save:()=>void):Commands
import {parseClips} from "../capture/clipParser"
import Chat from '../ai/Chat.vue'
import Feed from "./Feed.vue"
import {shallowReactive,ref, shallowRef, onMounted, onUnmounted} from 'vue'
declare function panelDialog(text:string):Promise<boolean>
type State={
 focusMark?:{page:string,tabId:number,quote:string,reply:(ok:boolean)=>void},ready?:boolean,access?:string,materialLabel?:string,
 delivery?:{text:string,uid:string,sourceUrl:string,reply:(ok:boolean|string)=>void},sourcePos?:number,sourceUrl?:string,questionMaterial?:string,docMode?:boolean,floating?:boolean,undoPersonal?:boolean,undoable?:boolean,notes:{id:string,title:string}[],selected:string,pinned:boolean,
 cards:{text:string,annotate?:(erase?:boolean)=>void,ask?:()=>void,copy?:()=>void,link?:()=>void,remove?:()=>void,label?:string,url?:string,locate?:()=>Promise<void>}[],
 pending:{reason:string,host:string,label:string,onclick:()=>Promise<void>}[],count:string,status:string
}
declare const panelService:{
 readonly windowId:number|undefined
 markThought(item:Match,erase?:boolean):Promise<boolean|null>
 pageMatches(url:string):Match[]|null
 pageMatches(url:string,countOnly:true):number|null
 markContext(item:Match):{before:string,after:string}|null
 pageAnchor():unknown
 connect(listener:(data:Partial<State>)=>void,parser:typeof parseClips):()=>void
 editDraft():{id:string,body:string,headings:{pos:number,title:string}[],save:(text:string)=>Promise<string>}
 choose(id:string):void
 pageAction(action:string):Promise<void>
 refresh(id:string):void
 createNote():void
 toggle():Promise<void>
 workspace():Promise<unknown>
 undoClip():Promise<void>
 closePanel():Promise<void>
 download(format?:string):void
 evidence():void
 add(id:string,text:string):Promise<void>
}
const service=panelService
const chatView=ref<InstanceType<typeof Chat>>()
const chatting=ref(false)
const draft=shallowRef<ReturnType<typeof service.editDraft>>()
const editing=ref(''),tree=ref(false),conflict=ref(''),reading=ref(true)
declare function mountTools(bar:HTMLElement,host:HTMLElement,cmd:Commands,clips:(s:string)=>RegExpMatchArray[],notify:(s:string)=>void):{destroy():void,reset():void}
const tools=ref<HTMLElement>()
const sizeKey=()=>localStorage.getItem('suiye.reader.Sync')==='off'?'suiye.reader.SideSize':'suiye.reader.Size'
const size=ref(localStorage.getItem(sizeKey())||'')
const currentChapter=ref(-1)
function sideStyle(){
 const font=localStorage.getItem('suiye.reader.Font')
 document.body.style.setProperty('--edit-font',font==='serif'||font==='sans-serif'?font:'system-ui')
 document.body.style.setProperty('--edit-spacing',String(Number(localStorage.getItem('suiye.reader.Spacing'))||1.7))
}
sideStyle()
function onSize(e:StorageEvent){if(e.key?.startsWith('suiye.reader.')){size.value=localStorage.getItem(sizeKey())||'';sideStyle()}}
function setSize(){
 try{localStorage.setItem(sizeKey(),size.value)}catch{state.status='字号只在本次生效'}
}
const editorNode=ref<HTMLElement>()
const directoryQuery=ref('')
const folded=ref(new Set<number>())
const visibleHeadings=computed(()=>{
 const query=directoryQuery.value.trim().toLowerCase()
 let hideBelow=7
 return headings.value.filter(h=>{
  if(query)return h.title.toLowerCase().includes(query)
  if(h.level>hideBelow)return false
  hideBelow=folded.value.has(h.pos)?h.level:7
  return true
 })
})
watch(editing,()=>folded.value.clear())
watch([reading,chatting,tree],()=>tools.value?.querySelector('#brush')?.dispatchEvent(new Event('reset')))
watch(tree,on=>{
 directoryQuery.value=''
 if(on){
  let pos=-1
  for(const h of headings.value){if(h.pos>(port?.selectionStart||0))break;pos=h.pos}
  currentChapter.value=pos
 }
})
const headings=computed(()=>[...proseOnly(editing.value).matchAll(/^(#{1,6})[ \t]+(.+)$/gm)].map(m=>({pos:m.index!,level:m[1].length,title:m[2]})))
let port:EditorPort|undefined,commands:Commands|undefined
const composing=ref(false)
watch(editorNode,(node,_,cleanup)=>{
 if(!node)return
 const statusText=(s:string)=>state.status=s
 function selectionAI(task:string,text:string){
  switchView(false);chatting.value=true
  chatView.value?.receive(text,crypto.randomUUID(),undefined,undefined,task)
  void nextTick(()=>document.getElementById('chatInput')?.focus())
 }
 const p=PanelEditor.createEditor(node,{
  composing:()=>composing.value,
  changed:()=>{editing.value=p.value},selected:()=>{},composition:x=>composing.value=x,
  shortcut:e=>commands?.editorShortcut(e),quotes:s=>parseClips(proseOnly(s)),
  button(parent,label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=fn;parent.append(b);return b},
  statusText,inline:m=>commands?.inline(m),insertLink:()=>commands?.insertLink(),
  tools:()=>commands,
  askSelection:selectionAI,
  polish:()=>{if(p)selectionAI('润色',p.value.slice(p.selectionStart,p.selectionEnd))}
 })
 port=p
 commands=editingCommands(p,text=>p.replace(text),()=>{},statusText,saveEdit)
 const bar=mountTools(tools.value!,node,commands,s=>parseClips(proseOnly(s)),statusText)
 p.load(editing.value)
 cleanup(()=>{bar.destroy();composing.value=false;p.destroy();port=undefined;commands=undefined})
},{flush:'post'})
async function openEditor(outline=false){
 const target=state.selected
 try{
  try{await loadEditor()}catch{state.status='编辑器加载失败，请重试';return}
  if(target!==state.selected||draft.value||chatting.value)return
  draft.value=service.editDraft()
  editing.value=draft.value.body
  tree.value=outline;conflict.value='';reading.value=false
 }catch{state.status='请先选择已保存的笔记'}
}
function jump(pos:number){
 tree.value=false
 requestAnimationFrame(()=>{
  port?.locate(pos)
 })
}
let timer:number|undefined
const inlineEdit=ref(false)
function schedule(){
 clearTimeout(timer)
 if(draft.value&&draft.value.body!==editing.value&&!composing.value&&!conflict.value)
  timer=window.setTimeout(()=>void saveEdit(true),1500)
}
watch([editing,composing],schedule)
async function saveEdit(auto=false){
 clearTimeout(timer)
 const d=draft.value,p=port
 if(!d||saving.value||composing.value)return
 const focus=!auto&&p&&p===port&&!chatting.value&&!reading.value
 saving.value=true
 try{
  const suffix=await d.save(editing.value)
  if(d!==draft.value)return
  if(suffix){
   if(port){port.appendRemote(suffix,undefined);editing.value=port.value}
   else editing.value+=suffix
  }
  conflict.value='';state.status=d.body!==editing.value?'有修改待保存':suffix?'已保存并合并新增摘录':'已保存'
  if(focus&&!reading.value&&!chatting.value)requestAnimationFrame(()=>{if(p&&p===port&&!reading.value&&!chatting.value)p.focus()})
 }catch(e){
  conflict.value=e instanceof DOMException&&e.name==='QuotaExceededError'?'本地空间不足，请备份并清理空间':e instanceof Error?e.message:'保存失败，请保留草稿'
 }finally{saving.value=false;schedule()}
}
async function cancelEdit(){
 if(saving.value)return
 clearTimeout(timer)
 if(draft.value?.body===editing.value||await panelDialog('放弃侧栏中未保存的修改？')){
  draft.value=undefined;reading.value=true;conflict.value=''
 }else schedule()
}
function readFeed(){
 chatting.value=false;reading.value=true;switchView(false)
}
function viewEditor(){
 chatting.value=false;tree.value=false;switchView(false)
 if(draft.value){
  if(draft.value.body===editing.value){
   try{
    const latest=service.editDraft()
    if(latest.body!==editing.value){
     draft.value=latest;editing.value=latest.body;port?.load(latest.body)
    }
   }catch{state.status='笔记不可用，请重新选择';return}
  }
  reading.value=false
 }
 else void openEditor(false)
}
const state=shallowReactive<State>({notes:[],selected:'',pinned:false,cards:[],pending:[],count:'',status:'正在加载…'})

const thought=ref(''),saving=ref(false),switching=ref(false)
const drafts=new Map<string,string>()
let disconnect:()=>void
async function toggle(){
 if(switching.value)return
 switching.value=true
 try{await service.toggle()}catch{state.status='无法切换连续摘录，请重试'}finally{switching.value=false}
}
const fit=ref(0)
function fitThought(e:Event){
 const box=e.target as HTMLTextAreaElement
 box.style.height='0px'
 fit.value=Math.min(innerHeight*.32,box.scrollHeight+2)
 box.style.height=Math.max(height.value,fit.value)+'px'
}
watch(thought,v=>{if(!v)fit.value=0})
const height=ref(Math.min(600,Math.max(52,Number(localStorage.getItem('suiye.thought.height'))||78)))
let originY=0,baseHeight=0
function startResize(e:PointerEvent){
 fit.value=0;originY=e.clientY;baseHeight=document.getElementById('thought')!.offsetHeight
 ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function moveResize(e:PointerEvent){
 if((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId))height.value=Math.round(Math.max(52,Math.min(innerHeight*.55,baseHeight+originY-e.clientY)))
}
function taller(){fit.value=0;height.value=Math.min(innerHeight*.55,height.value+12);rememberHeight()}
function rememberHeight(){
 try{localStorage.setItem('suiye.thought.height',String(height.value))}catch{state.status='本次高度未记住'}
}
function submitThought(e:KeyboardEvent){
 if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing&&e.keyCode!==229&&!e.repeat){e.preventDefault();void saveThought()}
}
async function saveThought(){
 const id=state.selected,text=thought.value.trim()
 if(!text||saving.value||!state.selected)return
 saving.value=true
 try{await service.add(id,text);drafts.delete(id);if(state.selected===id&&thought.value.trim()===text)thought.value=''}
 catch{state.status='想法未保存，请核对目标笔记和可用空间'}
 finally{saving.value=false;schedule()}
}
async function approve(action:()=>Promise<void>){
 try{await action()}catch{state.status='未能核对，请重试'}
}
type Match={title:string,text:string,thought?:string,id:string,revision:number,pos:number,block:string}
const thoughtFilter=ref('all')
const mark=ref(''),compact=(s:string)=>s.replace(/\s+/g,'')
async function focusMark(m:NonNullable<State['focusMark']>){
 const tab=await activeTab(service.windowId!)
 if(tab?.id!==m.tabId||tab.url!==m.page||inlineEdit.value||saving.value||draft.value&&draft.value.body!==editing.value||document.querySelector('dialog[open]'))return false
 chatting.value=false;reading.value=true
 visible.value=true;document.body.classList.add('revisit')
 await loadPage()
 if(current?.id!==m.tabId||current.url!==m.page)return false
 thoughtFilter.value='all'
 mark.value=compact(m.quote)
 await nextTick()
 const hits=document.querySelectorAll<HTMLElement>('#matches .markFocus')
 for(const card of hits)card.querySelector('details')?.setAttribute('open','')
 if(hits.length>1){
  message.value='相同原文对应 '+hits.length+' 条记录，请核对笔记标题后选择'
  return true
 }
 const first=hits[0]
 if(first){first.scrollIntoView({block:'center'});first.focus({preventScroll:true})}
 else message.value='原文已变化或摘录已移除，请核对本页记录'
 return true
}
async function writeThought(item:Match,erase=false){
 if(draft.value&&draft.value.body!==editing.value){message.value='请先保存侧栏中的草稿';return}
 try{
  const ok=await service.markThought(item,erase)
  if(ok===null)return
  await loadPage()
  message.value=ok?(erase?'已删除想法，原文摘录已保留':'想法已保存'):'摘录已变化，未写入。请核对最新内容。'
 }catch(e){message.value=e instanceof Error&&e.message.includes('4000')?e.message:'写入失败，请检查存储空间'}
}
const liveMark=ref(true),autoMark=ref(false),prefReady=ref(false)
async function readMarks(){
 try{
  const prefs=await chrome.storage.local.get(['liveMark','autoMark'])
  liveMark.value=prefs.liveMark!==false;autoMark.value=prefs.autoMark===true
  prefReady.value=true
 }catch{state.status='无法读取高亮设置'}
}
async function setMark(key:'liveMark'|'autoMark',event:Event){
 const box=event.target as HTMLInputElement
 prefReady.value=false
 try{await chrome.storage.local.set({[key]:box.checked})}
 catch{box.checked=!box.checked;state.status='高亮设置保存失败'}
 await readMarks()
}

type Tab={id:number,url?:string,active:boolean,windowId:number}
type EventSource<T>={addListener(f:T):void,removeListener(f:T):void}
declare const chrome:{
 storage:{local:{get(keys:string[]):Promise<Record<string,boolean>>,set(data:object):Promise<void>}}
 tabs:{query(options:{active:true,windowId:number}):Promise<Tab[]>,
 onActivated:EventSource<(t:{windowId:number})=>void>,
 onUpdated:EventSource<(id:number,info:{status?:string,url?:string},tab:Tab)=>void>},
 permissions:{request(o:object):Promise<boolean>,remove(o:object):Promise<boolean>},
 scripting:{registerContentScripts(s:object[]):Promise<void>,getRegisteredContentScripts(o:object):Promise<object[]>,unregisterContentScripts(o:object):Promise<void>,executeScript(options:object):Promise<{result?:string}[]>}
}
const site=ref(''),allowed=ref(false),authorizing=ref(false)
function siteId(origin:string){return 'suiye-'+origin}
async function permission(){
 const origin=site.value,id=siteId(origin),origins=[origin+'/*']
 if(!origin||authorizing.value)return
 authorizing.value=true
 try{
  if(allowed.value){
   await chrome.scripting.unregisterContentScripts({ids:[id]})
   if(origin===site.value){allowed.value=false;if(state.floating)await service.pageAction('toggle')}
   await chrome.permissions.remove({origins})
   state.status='已取消自动启用，已打开的页面可手动关闭划词'
  }else{
   if(!await chrome.permissions.request({origins})){state.status='未授权，仍可单次点击图标';return}
   try{await chrome.scripting.registerContentScripts([{id,matches:origins,js:['float.js'],runAt:'document_idle'}])}
   catch(e){if(!(await chrome.scripting.getRegisteredContentScripts({ids:[id]})).length)await chrome.permissions.remove({origins});throw e}
   if(origin===site.value)allowed.value=true
   state.status='以后访问该站点将自动开启划词'
  }
 }catch{state.status='未能更新网站权限，请检查扩展设置'}
 finally{authorizing.value=false}
}
const inWorkspace=ref(false), navigating=ref(false)
async function navigate(){
 if(navigating.value)return
 navigating.value=true
 try{await service.workspace()}catch{state.status='无法切换工作台，请重试'}
 finally{navigating.value=false}
}
let discarding=false
async function closePanel(){
 clearTimeout(timer)
 if((thought.value.trim()||drafts.size||inlineEdit.value||draft.value&&draft.value.body!==editing.value)&&!await panelDialog('关闭会丢弃未保存的修改或想法，仍要关闭吗？')){schedule();return}
 discarding=true
 try{await service.closePanel()}catch{discarding=false;schedule();state.status='请使用浏览器侧栏右上角的关闭按钮'}
}
const historyCount=ref(0)
let lookupTimer:number|undefined
function scheduleLookup(){
 clear()
 lookupTimer=window.setTimeout(loadPage,150)
}
const visible=ref(false), message=ref(''), cards=shallowRef<Match[]>([])
let epoch=0, current:Tab|undefined
function clear(){
 window.clearTimeout(lookupTimer)
 historyCount.value=0
 epoch++
 current=undefined
 cards.value=[]
 message.value='正在识别当前网页…'
}
const activeTab=async(id:number)=>(await chrome.tabs.query({active:true,windowId:id}))[0]
async function loadPage(){
 clear()
 const id=service.windowId
 if(id==null)return
 const seq=epoch
 try{
  const tab=await activeTab(id)
  if(seq!==epoch)return
  inWorkspace.value=tab?.url?.split('#')[0]===location.origin+'/index.html'
  state.floating=false
  void service.pageAction("probe")
  current=tab
  const url=tab?.url
  site.value='';allowed.value=false
  if(url&&/^https?:/.test(url)){
   const u=new URL(url)
   if(!/^(api\.(deepseek|openai|moonshot)\.com|api\.moonshot\.cn|open\.bigmodel\.cn|dashscope\.aliyuncs\.com|.*\.maas\.aliyuncs\.com)$/.test(u.hostname)){
    site.value=u.protocol+'//'+u.hostname
    chrome.scripting.getRegisteredContentScripts({ids:[siteId(site.value)]}).then(list=>{if(seq===epoch)allowed.value=!!list.length})
   }
  }
  if(!url){message.value='无法读取地址。请在普通网页点击扩展图标授权，再点「本页摘录」重试。';return}
  if(!/^https?:/.test(url)){message.value='此页面不支持网页回访。';return}
  if(!visible.value){
   historyCount.value=service.pageMatches(url,true)??0
   return
  }
  const results=service.pageMatches(url)
  if(!results){message.value='地址包含已过滤的参数，无法可靠匹配。';return}
  cards.value=results
  message.value=results.length?'本页有 '+results.length+' 条历史摘录 · 来自全部笔记':'未找到可确认属于本页的摘录。'
 }catch{if(seq===epoch)message.value='无法识别当前网页，请重新授权后重试。'}
}
let markRequest=0
async function restore(mode:'restore'|'hide'|'find'='restore',item?:Match){
 const request=++markRequest
 const seq=epoch, tab=current
 if(!tab?.url||!cards.value.length)return
 try{
  const now=await activeTab(tab.windowId)
  if(seq!==epoch)return
  if(now?.id!==tab.id||now.url!==tab.url)return loadPage()
  if(request!==markRequest)return
  const texts=item?.text??(mode==='hide'?[]:[...new Set(cards.value.map(r=>r.text))])
  const [entry]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:service.pageAnchor,args:[mode,tab.url,texts,item?service.markContext(item):null]})
  if(seq===epoch&&request===markRequest)message.value=entry?.result||'页面未返回高亮结果'
 }catch{if(seq===epoch&&request===markRequest)message.value='无法恢复，请在网页点击扩展图标授权后重试。'}
}
async function restoreFromFeed(){
 visible.value=true;document.body.classList.add('revisit')
 await loadPage()
 await restore()
}
function switchView(on:boolean){
 mark.value=""
 visible.value=on
 document.body.classList.toggle('revisit',on)
 void loadPage()
}
function activate(info:{windowId:number}){
 if(info.windowId===service.windowId){thoughtFilter.value='all';mark.value='';site.value='';state.floating=false;scheduleLookup()}
}
function update(id:number,info:{status?:string,url?:string},tab:Tab){
 if(tab.windowId!==service.windowId||!tab.active)return
 if(info.status==='loading'){thoughtFilter.value='all';mark.value='';clear();site.value='';state.floating=false;state.access='正在检查页面权限…'}
 else if(info.url||info.status==='complete')scheduleLookup()
}
// Last-chance copy only. Never replace the note or claim a save on page teardown.
const recoveryKey='suiye.recovery.side.'
const recovery=ref('')
function checkpoint(){
 const d=draft.value
 if(discarding||!d||d.body===editing.value)return
 try{
  const saved=JSON.parse(NoteDB.getItem('suiye-lab:'+d.id)||'null')
  if(!saved||saved.deletedAt||saved.body===editing.value)return
  localStorage.setItem(recoveryKey+d.id+'.'+crypto.randomUUID(),JSON.stringify({time:Date.now(),body:editing.value}))
 }catch{state.status='空间不足，请手动复制未保存内容'}
}
function checkRecovery(){
 recovery.value=''
 if(!state.selected)return
 for(const key of Object.keys(localStorage)){
  if(!key.startsWith(recoveryKey))continue
  try{
   const row=JSON.parse(localStorage.getItem(key)||'null')
   if(!row||typeof row.body!=='string'||!Number.isFinite(row.time))continue
   if(row.time<Date.now()-86400000){localStorage.removeItem(key);continue}
   if(key.startsWith(recoveryKey+state.selected+'.')){
    if(service.editDraft().body===row.body)localStorage.removeItem(key)
    else recovery.value=key
   }
  }catch{continue}
 }
}
watch(()=>state.selected,checkRecovery)
async function inspectRecovery(){
 const key=recovery.value
 try{
  const item=JSON.parse(localStorage.getItem(key)||'null')
  if(!item||!Number.isFinite(item.time)||item.time<Date.now()-86400000)return checkRecovery()
  const d=document.createElement('dialog')
  const box=document.createElement('textarea'),close=document.createElement('button'),remove=document.createElement('button')
  box.readOnly=true;box.rows=10;box.value=item.body
  close.textContent='保留草稿并关闭';remove.textContent='已核对，移除草稿'
  close.onclick=()=>d.close();remove.onclick=()=>{localStorage.removeItem(key);d.close();checkRecovery()}
  d.onclose=()=>d.remove()
  d.append('未保存草稿 · 请复制需要的内容，不会覆盖正文',box,close,remove)
  document.body.append(d);d.showModal();box.select()
 }catch{state.status='无法读取草稿'}
}
function flush(){
 if(discarding)return
 if(document.hidden&&draft.value&&draft.value.body!==editing.value&&!conflict.value)void saveEdit(true)
}
declare const PromptStore:{list():{pending?:boolean}[]}
const promptCount=ref(0)
let promptTimer=0
function countPrompts(){
 window.clearTimeout(promptTimer)
 promptTimer=window.setTimeout(()=>{promptCount.value=PromptStore.list().filter(p=>p.pending).length},120)
}
onMounted(()=>{
 countPrompts()
 window.addEventListener('prompt-change',countPrompts)
 void readMarks()
 window.addEventListener('storage',onSize)
 window.addEventListener('pagehide',checkpoint)
 document.addEventListener('visibilitychange',flush)
 disconnect=service.connect(data=>{
  if(data.selected!==undefined&&data.selected!==state.selected){
   if(thought.value&&state.selected)drafts.set(state.selected,thought.value)
   thought.value=drafts.get(data.selected)||''
   drafts.delete(data.selected)
  }
  if(data.selected!==undefined&&draft.value&&data.selected!==draft.value.id&&draft.value.body===editing.value&&!saving.value){
   draft.value=undefined;reading.value=true
  }
  if(data.focusMark){const m=data.focusMark;void focusMark(m).then(m.reply,()=>m.reply(false));return}
  if(data.delivery){
   const d=data.delivery
   switchView(false);chatting.value=true
   void nextTick().then(async()=>{
    const ok=chatView.value?.receive(d.text,d.uid,d.sourceUrl)
    await nextTick()
    document.getElementById('chatInput')?.focus()
    d.reply(ok||false)
   }).catch(()=>d.reply(false))
   return
  }
  Object.assign(state,data)
  if(data.questionMaterial){switchView(false);chatting.value=true;requestAnimationFrame(()=>document.getElementById('chatInput')?.focus())}
  if(data.cards)scheduleLookup()
 },parseClips)
 chrome.tabs.onActivated.addListener(activate)
 chrome.tabs.onUpdated.addListener(update)
})
onUnmounted(()=>{
 window.clearTimeout(promptTimer)
 window.removeEventListener('prompt-change',countPrompts)
 window.removeEventListener('storage',onSize)
 window.removeEventListener('pagehide',checkpoint)
 document.removeEventListener('visibilitychange',flush)
 clearTimeout(timer)
 clear()
 chrome.tabs.onActivated.removeListener(activate)
 chrome.tabs.onUpdated.removeListener(update)
 disconnect()
})
</script>
<template>
 <header><img :src="'icon32.png'"  alt="" width="25"><b>随页摘录</b><button id="open" :disabled="navigating" @click="navigate">{{inWorkspace?'← 返回网页':'全屏整理 ↗'}}</button><button id="closePanel" :disabled="saving" aria-label="关闭侧栏" title="关闭侧栏" @click="closePanel">×</button></header>
 <button v-if="promptCount" id="promptQueue">待整理提示词 {{promptCount}} 条 ↗</button>
 <button v-if="recovery" id="recoverDraft" @click="inspectRecovery">查看未保存草稿 · 24 小时内可取回</button>
 <div id="views">
  <button id="allView" :aria-pressed="!chatting&&reading" @click="readFeed">摘录</button>
  <button id="sideEdit" :aria-pressed="!reading&&!chatting" :disabled="!state.selected" @click="viewEditor">笔记</button>
  <button id="askSide" :aria-pressed="chatting" @click="switchView(false);chatting=true">✦ AI</button>
 </div>
 <div v-if="!reading||chatting" class="quickCapture">
  <button id="captureNow" :disabled="!state.ready" @click="service.pageAction('clip')">＋ 摘录选区</button>
  <button id="floatToggle" :disabled="!state.ready" :aria-pressed="!!state.floating" @click="service.pageAction('toggle')">划词 {{state.floating?'开':'关'}}</button>
  <span :title="state.status" role="status">{{state.notes.find(n=>n.id===state.selected)?.title||'自动建笔记'}} · {{state.status}}</span>
 </div>
 <Chat :visible="chatting" ref="chatView" panel :unsaved="!!draft&&draft.body!==editing" :note="state.selected" :selection="state.questionMaterial" :source-pos="state.sourcePos" :source-url="state.sourceUrl" :material-label="state.materialLabel" v-show="chatting" @close="readFeed" @clear="state.questionMaterial=''" />
 <section v-show="reading&&!chatting">
  <details class="siteGrant" id="markPrefs"><summary>采集与高亮</summary>
   <button id="docCapture" :disabled="!state.ready" :aria-pressed="!!state.docMode" @click="service.pageAction('document')">{{state.docMode?'关闭':'开启'}}本页可编辑正文划词</button>
   <small>适用于在线文档，也可能包含编辑中的私人文字。只在当前地址生效，刷新后关闭。</small>
   <label><input type="checkbox" id="liveMark" :checked="liveMark" :disabled="!prefReady" @change="setMark('liveMark',$event)">保存成功后高亮选区</label>
   <label><input type="checkbox" id="autoMark" :checked="autoMark" :disabled="!prefReady" @change="setMark('autoMark',$event)">回访自动恢复高亮</label>
   <small>划词工具加载后，即使侧栏已关闭，也会临时打开隐藏的扩展页，仅在本机检查前 100 条摘录（合计最多 12.8 万字符），仅高亮唯一匹配。点击网页高亮，在侧栏查看或修改想法。关闭划词可暂停本页。</small>
  </details>
  <label for="target">收集到</label>
  <div><select id="target" :disabled="state.pinned||inlineEdit||saving||!!draft&&draft.body!==editing" :value="state.selected" @change="service.choose(($event.target as HTMLSelectElement).value)">
   <option v-if="!state.selected" value="">首次摘录自动新建</option>
   <option v-for="n in state.notes" :key="n.id" :value="n.id">{{ n.title }}</option>
  </select><button id="new" :disabled="state.pinned||inlineEdit||saving||!!draft&&draft.body!==editing" @click="service.createNote()">新建</button></div>
  <div v-if="reading&&!chatting" class="captureTools"><button class="main" id="captureNow" :disabled="!state.ready" @click="service.pageAction('clip')">＋ 摘录所选文字</button><button id="floatToggle" :disabled="!state.ready" :aria-pressed="!!state.floating" @click="service.pageAction('toggle')">划词 {{state.floating?'开':'关'}}</button></div>
  <details v-if="site"  :key="site" class="siteGrant"><summary>网站授权 · {{allowed?'自动开启':'仅本次'}}</summary>
   允许在 {{site}} 的所有页面读取选区并显示工具栏，覆盖所有端口。仅在点击摘录时保存，问 AI 需另行发送。
   <button :disabled="authorizing" @click="permission">{{allowed?'取消本站授权':'始终允许此网站'}}</button></details>
  <small v-if="state.access" id="accessHint">{{ state.access }}</small>
  <button v-if="state.selected||state.pinned" id="toggle"  :disabled="switching||(!state.pinned&&!state.selected)" @click="toggle">{{ state.pinned?'结束连续摘录':'固定收集到此笔记' }}</button>
  <button v-if="state.undoable" id="undoClip" @click="service.undoClip()">{{state.undoPersonal?'撤销编辑':'撤销移除'}}</button>
  <small id="status" role="status">{{ state.status }}</small>
 </section>

 <section v-if="draft" v-show="!chatting&&!reading" id="lightEditor">
 <div class="docBar">
 <button :disabled="saving" title="关闭编辑" aria-label="关闭编辑" @click="cancelEdit">×</button>
 <button id="directory" :aria-expanded="tree" @click="tree=!tree">☰ 目录</button>
 <select id="sideSize" title="同步正文字号" aria-label="正文字号" v-model="size" @change="setSize"><option value="">Aa</option><option v-for="n in [14,16,18,20,22,24]" :key="n">{{n}}</option></select>
 <button :disabled="saving" id="saveSide" @click="saveEdit()">{{saving?'保存中':draft.body!==editing?'保存':'✓ 已保存'}}</button>
 </div>
 <div v-if="tree" id="sideTree"><small v-if="!headings.length">还没有标题，可在行首输入 # 和空格。</small>
 <input v-if="headings.length" type="search" aria-label="搜索标题" placeholder="搜索标题" v-model="directoryQuery">
 <div v-for="h in visibleHeadings" :key="h.pos" class="headingRow">
 <button v-if="!directoryQuery" :aria-label="'折叠或展开 '+h.title" :aria-expanded="!folded.has(h.pos)" @click="folded.has(h.pos)?folded.delete(h.pos):folded.add(h.pos)">{{folded.has(h.pos)?'▸':'▾'}}</button>
 <button :style="{paddingLeft:10+12*(h.level-1)+'px'}" :aria-current="currentChapter===h.pos?'location':undefined" @click="jump(h.pos)">{{h.title}}</button></div>
 <button @click="tree=false">编辑正文</button></div>
 <div v-show="!tree" class="editorBody"><div ref="tools" class="compactTools" :inert="composing"></div>
 <div id="panelEdit" :style="{'--edit-size':size?size+'px':'15px'}" ref="editorNode" @compositionstart.capture="composing=true" @compositionend.capture="composing=false"></div>
 <small v-if="conflict" role="alert">{{conflict}}</small>
 </div></section>
 <template v-if="reading&&!chatting">
 <div class="sideModes">
  <button :aria-pressed="!visible" @click="switchView(false)">全部</button>
  <button id="pageView" :aria-pressed="visible" @click="switchView(true)">本页摘录</button>
  <button v-if="state.selected" id="sideOutline" @click="if(draft){viewEditor();tree=true}else openEditor(true)">目录</button>
 </div>
 <div class="pageRecallRow" v-if="!visible && historyCount">
 <button id="pageRecall" @click="switchView(true)">本页有 {{ historyCount }} 条历史摘录　查看 ›</button>
 <button id="quickHighlight" @click="restoreFromFeed">恢复高亮</button>
 </div>
 <div id="history"  :hidden="!visible">
  <div id="pageHint" role="status">{{ message }}</div>
  <button id="highlight" :hidden="!cards.length" @click="restore()">显示原文高亮</button>
  <button id="hideMarks" :hidden="!cards.length" @click="restore('hide')">隐藏高亮</button>
  <div v-if="cards.length" class="thoughtFilters">
   <button v-for="filter in ['all','plain','thought']" :key="filter" :aria-pressed="thoughtFilter===filter" @click="thoughtFilter=filter">{{filter==='all'?'全部':filter==='plain'?'仅摘录':'有批注'}} {{cards.filter(c=>filter==='all'||!!c.thought===(filter==='thought')).length}}</button>
  </div>
  <div id="matches">
   <article v-for="item in cards" v-show="thoughtFilter==='all'||!!item.thought===(thoughtFilter==='thought')" :key="item.id+':'+item.pos" tabindex="-1" :class="{markFocus:mark&&compact(item.text)===mark}"><strong>{{ item.title }}</strong><br>{{ item.text }}<details v-if="item.thought" open class="thoughtBody"><summary>我的想法</summary><p>{{item.thought}}</p><button class="deleteThought" @click="writeThought(item,true)">删除想法</button></details>
   <button class="findOriginal" @click="restore('find',item)">定位原文</button><button class="markThought" @click="writeThought(item)">{{item.thought?"修改想法":"＋ 添加想法"}}</button></article>
  </div>
 </div>
 <div class="bar"><b id="count">{{ state.count }}</b>
  <details id="sideDownloads"><summary>导出⌄</summary>
  <button id="export" :disabled="!state.selected" @click="service.download()">导出 MD</button><button id="sideHtml" @click="service.download('html')">HTML 网页</button><button id="sideTxt" @click="service.download('txt')">TXT 文本</button>
  <button id="evidence" :disabled="!state.selected" @click="service.evidence()">引用清单</button></details>
 </div>
 <div id="pending"><article v-for="(item,i) in state.pending" :key="i"><b>待处理 · {{item.host}}</b>
 <small>{{item.reason}}</small><button @click="approve(item.onclick)">{{item.label}}</button></article></div>
 </template>
 <Feed v-show="reading&&!chatting" :cards="state.cards" @editing="inlineEdit=$event">
  <div v-if="!state.selected && !state.pending.length" class="feedHelp">
   <strong>从第一条摘录开始</strong><p>在普通网页选中文字，点浮钮「＋ 摘录」。没有浮钮？点上方「摘录所选文字」，或在网页右键摘录。首次保存自动建笔记并保留出处。</p>
   <small>点击插件图标自动开启划词，也可写想法或问 AI。受保护页面可能无法使用。</small>
  </div>
  <p v-if="state.selected && !state.pending.length"  class="feedHelp">{{ state.pinned?'连续摘录中 · '+state.notes.find(n=>n.id===state.selected)?.title:'还没有内容' }}<br>
  {{ state.pinned?'在网页上选中文字，点浮动工具栏的「＋ 摘录」。':'选中文字后点「＋ 摘录」，或在下方写下第一条想法。' }}</p>
 </Feed>
 <template v-if="reading&&!chatting">
 <footer><div class="thoughtArea"><button id="thoughtGrip" aria-label="调整想法框高度" title="上下拖动，双击复位" @pointerdown="startResize" @pointermove="moveResize" @lostpointercapture="rememberHeight" @dblclick="fit=0;height=78;rememberHeight()" @keydown.up.prevent="taller()" @keydown.down.prevent="fit=0;height=Math.max(52,height-12);rememberHeight()"></button><textarea @input="fitThought" :style="{height:Math.max(height,fit)+'px'}" id="thought"  :readonly="saving" @keydown="submitThought"  v-model="thought" :disabled="saving" placeholder="写下你的想法…" aria-label="个人想法" title="Ctrl+Enter 提交"></textarea></div>
 <button class="main" id="add" :disabled="saving||!state.selected" @click="saveThought">添加想法</button></footer>
 </template>
</template>
