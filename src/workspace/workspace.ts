import {createApp,h,render} from 'vue'
export {parseClips} from '../capture/clipParser'
export {setupDisk} from '../storage/disk.js'
import Library from './Library.vue'
import TopBar from './TopBar.vue'
import NoteCard from './NoteCard.vue'

declare const NoteMedia:{summary(text:string):string}
declare const __PILOT_VERSION__:string
export const version=__PILOT_VERSION__
document.title+=' · '+version
createApp(Library,{version}).mount('#library')
createApp(TopBar).mount('header.top')

interface Note {
 id:string
 title:string
 body:string
 time:number
 folder?:string
 folderProject?:string
 tags?:string[]
 organizedCount?:number
 sourceLinks?:{name:string,url:string}[]
}
interface Bindings {
 sources(n:Note):Map<string,{host:string}>
 summary(text:string):string
 quotes(text:string):unknown[]
 more(n:Note,event:MouseEvent):void
 select(n:Note):Promise<void>
}
interface Row {
 host:HTMLElement
 path?:string
 preview:string
 source?:string
 body?:string
 links?:Note['sourceLinks']
 title?:string
 organized?:boolean
 pinned?:boolean
 active?:boolean
 time?:number
 select:()=>void
}

// Detached rows keep their DOM identity across searches. Deleted note keys are weak.
export function library(api:Bindings){
 const cache=new WeakMap<Note,Row>()
 const nav=document.querySelector('nav')!
 const search=document.querySelector<HTMLInputElement>('#search')!
 const filter=document.querySelector<HTMLSelectElement>('#filter')!
 const empty=document.getElementById('emptyLibrary')!
 const shortcuts=Array.from(document.querySelectorAll<HTMLButtonElement>('.quickFilters button'))
 const assign=document.getElementById('assignProject')!
 function choose(mode:number){
  if(!mode)search.value=''
  filter.selectedIndex=mode===filter.selectedIndex?0:mode
  filter.dispatchEvent(new Event('change'))
 }
 for(const btn of shortcuts)btn.onclick=()=>choose(Number(btn.dataset.mode))
 document.getElementById('clearLibrary')!.onclick=()=>{choose(0);search.focus()}
 document.getElementById('classifyNote')!.onclick=()=>assign.click()
 assign.onclick=()=>{
  document.getElementById('memoryHub')!.click()
  document.querySelector<HTMLDetailsElement>('#projectSettings')!.open=true
  document.getElementById('projectName')!.focus()
 }
 const counts=new WeakMap<Note,{body:string,count:number}>()
 const pins=new Set<string>()
 try{for(const k of Object.keys(localStorage))if(k.startsWith('suiye.pin.'))pins.add(k.slice(10))}catch{}
 window.addEventListener('storage',e=>{
  if(e.key?.startsWith('suiye.pin.')){
   const id=e.key.slice(10)
   if(e.newValue)pins.add(id);else pins.delete(id)
   filter.dispatchEvent(new Event('change'))
  }
 })
 const project=(id:string)=>localStorage.getItem('suiye.project.v1.'+id)
 return (notes:Note[],current?:Note)=>{
  const q=search.value.toLowerCase(),mode=filter.selectedIndex
  const group=current?project(current.id):null
  shortcuts.find(btn=>btn.dataset.mode==='6')!.hidden=!group&&mode!==6
  let index=0,pending=0
  const ordered=pins.size?[...notes.filter(n=>pins.has(n.id)),...notes.filter(n=>!pins.has(n.id))]:notes
  for(const n of ordered){
   if(q.startsWith('#')&&q.length>1){if(!n.tags?.some(t=>t.toLowerCase()===q.slice(1)))continue}
   else if(q.startsWith('@')&&q.length>1){if(project(n.id)?.toLowerCase()!==q.slice(1))continue}
   else if(q.startsWith('/')&&q.length>1){if(search.dataset.project&&project(n.id)!==search.dataset.project||n.folder?.toLowerCase()!==q.slice(1)||n.folderProject!==project(n.id))continue}
   else if(q&&!n.title.toLowerCase().includes(q)&&!n.body.toLowerCase().includes(q)&&
      !n.sourceLinks?.some(l=>l.name.toLowerCase().includes(q)||l.url.toLowerCase().includes(q)))continue
   let count=0
   if(n.time>0){
    const previous=counts.get(n)
    if(previous?.body===n.body)count=previous.count
    else{
     count=api.quotes(n.body).length
     counts.set(n,{body:n.body,count})
    }
   }
   const organized=count>0&&n.organizedCount===count
   if(count&&!organized)pending++
   if(mode===1&&n.time<=0||mode===2&&n.time>0)continue
   if(mode===6&&(!group||project(n.id)!==group))continue
   if((mode===4||mode===5)&&(!count||(mode===5)!==organized))continue
   let row=cache.get(n)
   if(!row){
    row={host:document.createElement('div'),preview:'',select:()=>void api.select(n)}
    row.host.className='noteRow'
    row.host.draggable=n.time>0
    row.host.ondragstart=e=>e.dataTransfer?.setData('application/x-suiye-note',n.id)
    cache.set(n,row)
   }
   const changed=row.body!==n.body||row.links!==n.sourceLinks
   if(changed){
    if(row.body!==n.body){row.preview=api.summary(n.body)}
    const refs=api.sources(n)
    row.source=refs.size>1?refs.size+' 个来源':refs.values().next().value?.host
    row.body=n.body
    row.links=n.sourceLinks
    row.time=undefined
   }
   if(mode===3&&!row.source)continue
   const active=n===current
   const pinned=pins.has(n.id)
   const owner=mode===0&&n.time>0?project(n.id):null
   const path=mode!==0||n.time<=0?'':owner?owner+' / '+(n.folderProject===owner&&n.folder||'项目根目录'):'未分类'
   if(row.path!==path||row.pinned!==pinned||row.organized!==organized||row.title!==n.title||row.time!==n.time||row.active!==active){
    const date=n.time>0?new Date(n.time).toLocaleDateString():''
    row.path=path
    render(h(NoteCard,{path,title:n.title||'无标题笔记',preview:row.preview,
     details:[row.source,date,NoteMedia.summary(n.body).length+' 字'].filter(Boolean).join(' · '),
     organized,pinned,mark:active&&count?()=>document.getElementById('organize')?.click():undefined,
     pin:()=>{
      const key='suiye.pin.'+n.id
      try{
       if(pins.has(n.id)){localStorage.removeItem(key);pins.delete(n.id)}
       else{localStorage.setItem(key,'1');pins.add(n.id)}
       filter.dispatchEvent(new Event('change'))
      }catch{window.alert('置顶状态未保存，请检查本机空间')}
     },
     sample:n.time<=0,active,select:row.select,more:(event:MouseEvent)=>api.more(n,event)}),row.host)
    Object.assign(row,{title:n.title,time:n.time,active,pinned,organized})
   }
   if(nav.children[index]!==row.host)nav.insertBefore(row.host,nav.children[index]||null)
   index++
  }
  while(nav.children.length>index)nav.lastElementChild!.remove()
  document.getElementById('pendingNotes')!.textContent=String(pending)
  empty.hidden=index>0
  for(const btn of shortcuts)btn.setAttribute('aria-pressed',String(Number(btn.dataset.mode)===mode&&(mode!==0||!q)))
  assign.hidden=mode!==6||!!group||!current
  document.getElementById('emptyHint')!.textContent=index?'':mode===6&&!group?'当前笔记尚未绑定项目':q?'没有匹配的笔记，试试其他关键词':mode===4?'暂无待整理笔记。新增摘录后会自动出现在这里。':'此分类暂无笔记'
  document.getElementById('count')!.textContent=index+' 篇'
  document.getElementById('backup')!.title='导出 '+notes.length+' 篇笔记，可选包含项目、记忆和提示词的全量备份'
 }
}

import SourceDialog from './SourceDialog.vue'
createApp(SourceDialog).mount('#sourceDialog')
import MemoryDialog from '../ai/MemoryDialog.vue'
createApp(MemoryDialog).mount('#memoryDialog')
import BackupDialog from '../storage/BackupDialog.vue'
createApp(BackupDialog).mount('#backupDialog')
import SafetyDialog from '../storage/SafetyDialog.vue'
createApp(SafetyDialog).mount('#vault')

import Assistant from '../ai/Assistant.vue'
import SendPreview from '../ai/SendPreview.vue'
import EditSuggestion from '../ai/EditSuggestion.vue'
createApp(Assistant).mount('#assistant')

// Keep the existing controller responsible for visibility and saved preferences.
const drawer=document.getElementById('assistant')!
const backdrop=document.getElementById('aiBackdrop')!
const compact=matchMedia('(max-width:1000px)')
const closeAssistant=()=>document.getElementById('hideAI')!.click()
function syncDrawer(){
 const open=compact.matches&&!drawer.hidden&&!document.body.classList.contains('zen')
 if(open===!backdrop.hidden)return
 backdrop.hidden=!open
 if(document.querySelector('dialog[open]'))return
 if(open&&!drawer.contains(document.activeElement))document.getElementById('hideAI')!.focus()
 if(!open&&drawer.hidden)document.getElementById('assist')!.focus()
}
const drawerState=new MutationObserver(syncDrawer)
drawerState.observe(drawer,{attributes:true,attributeFilter:['hidden']})
drawerState.observe(document.body,{attributes:true,attributeFilter:['class']})
compact.addEventListener('change',()=>requestAnimationFrame(syncDrawer))
document.addEventListener('DOMContentLoaded',syncDrawer,{once:true})
document.addEventListener('close',()=>{
 if(!backdrop.hidden&&!document.querySelector('dialog[open]')&&!drawer.contains(document.activeElement))
  document.getElementById('hideAI')!.focus()
},true)
document.addEventListener('pointerdown',e=>{
 if(!backdrop.hidden&&!drawer.contains(e.target as Node)&&!document.querySelector('dialog[open]'))closeAssistant()
},true)
document.addEventListener('keydown',event=>{
 if(backdrop.hidden||event.key!=='Escape'||event.isComposing||event.defaultPrevented||
    document.querySelector('dialog[open]'))return
 event.preventDefault()
 closeAssistant()
})
createApp(SendPreview).mount('#aiDialog')

// The legacy response controller also clears this host on cancellation and note changes.
export function showEdit(host:HTMLElement,props:InstanceType<typeof EditSuggestion>['$props']){
 const mount=document.createElement('section')
 mount.className='suggestion'
 host.replaceChildren(mount)
 render(h(EditSuggestion,props),mount)
 const cleanup=new MutationObserver(()=>{
  if(mount.parentNode===host)return
  cleanup.disconnect()
  render(null,mount)
 })
 cleanup.observe(host,{childList:true})
}

export {attachEditor} from '../editor/editorHost'
