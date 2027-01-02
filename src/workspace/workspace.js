const $=s=>document.querySelector(s), el=id=>$('#'+id)
const title=el('title'),host=el('body'),dialog=$('dialog'),key=el('key'),result=el('result'),range=el('range'),read=el('read')
const prefix='suiye-lab:',store=globalThis.chrome?.storage?.local,versions=new Map()
let notes=[],current,dirty=false,pending,busy=false,token='',review,epoch=0,mode=0,manualRange=false,analysisLost=false,editLost=false
let composing=false
const body=WorkspaceUI.attachEditor(host,{
 changed(clips){current.clips=clips;edit()},
 selected:()=>{scope(true);window.dispatchEvent(new Event('chat-selection'));if(!el('outlineTree').hidden)highlightHeading(body.selectionStart)},
 composition:active=>{composing=active},
 shortcut:e=>editorShortcut(e),
 quotes,button,statusText:s=>statusText(s),
 thoughts:text=>documentInfo(text).prose.matchAll(/^我的想法：[^\r\n]+(?:\r?\n想法续行：[^\r\n]*)*/gm),
 thought:workspaceThought,
 inline:marker=>inline(marker),insertLink:()=>insertLink(),
 tools:()=>editorActions,
 askSelection(task){
  openReuse('selection','custom',task==='解释'?'请解释选中文字，说明核心含义并举例。':'针对选中文字，我的问题是：')
 },
 polish(){
  range.selectedIndex=1;manualRange=true;scope()
  showCard(true,false);preview('润色文字')
 }
})
const statusText=s=>{if(el('status').textContent!==s)el('status').textContent=s}
const draftKey='suiye.pending.v1'
const activeKey='suiye.lab.active'
function remember(publish=false){
 if(current&&!dirty)try{localStorage.setItem(activeKey,current.id)}catch{}
}

const make=(title='',body='')=>({id:crypto.randomUUID(),title,body,createdAt:Date.now(),time:Date.now()})
const examples=[
 ["让阅读留下更多思考","这周读了两篇文章，想弄明白一件事。为什么上次记了三页笔记，今天还是得从头读？\n\n> 原文摘录自 [阅读随笔 · 模拟来源](https://example.org/)\n\n> 好的笔记，应该让下一次思考更容易开始。\n\n上周我只抄了结论。今天再看，已经想不起当时为什么不同意它。\n\n> 原文摘录自 [读书会手记 · 模拟来源](https://example.com/)\n\n> 把你最想反驳的那句话带来，我们从那里开始聊。\n\n## 带去读书会的问题\n如果只留下反对的那一句，会不会误解作者？周五回看原文，先读前后两段，再写下我的判断。\n\n## 换你试试\n在侧栏固定同一篇收集目标，从两个网页各摘一句。把它们放在一起看，你发现了什么分歧？"],
 ["我的设计灵感库","## 书店活动页 · 手机首屏\n目标很简单。等公交的人扫一眼，就知道周六几点、在哪儿见。\n\n### 灵感一 · 车站时刻表\n时间靠左对齐，扫一列就能找到下一班。试着把活动时间从海报角落挪到标题前面。\n\n### 灵感二 · 书店门票\n票根只印入场时要用的信息。把嘉宾介绍放到下一屏，留出位置写清入口。\n\n## 第一版文案\n**周六 15:00　旧书交换会**\n\n南门进，二楼窗边。带一本愿意送出去的书。\n\n- [ ] 找两张活动页，分别摘下它们的报名文案，保留出处。\n- [ ] 请朋友看五秒，合上手机后问他在哪儿见。"],
 ["本周阅读清单","## 本周只追一个问题\n《乡土中国》里说的熟人社会，能解释今天的小区互助群吗？\n\n- [x] 周一 · 读《乡土本色》，记下一个身边的例子。\n- [ ] 周三 · 找一篇社区互助报道，摘下陌生人第一次互相信任的细节。\n- [ ] 周五 · 回到报道核对上下文，带一个反例去读书会。\n\n## 周一随记\n楼下邻居愿意把梯子借给我。我们只见过两次，但他知道我住几楼。这里起作用的是熟悉，还是知道去哪儿找我？\n\n## 下周照着写\n- [ ] 我想弄明白什么？\n- [ ] 哪两份材料值得对照？\n- [ ] 读完后，我改变了哪个看法？"],
 ["快速上手","随页摘录把网页原文和出处一起存进本地笔记。读下一篇时，可以接着记在同一篇里。\n\n## 试着收集两条摘录\n1. 打开普通网页，点击扩展图标。选中一句话，点「＋ 摘录」。首次保存会自动新建笔记。\n2. 在侧栏固定刚才的收集目标。打开另一篇文章，再摘一句。若看不到摘录按钮，再点一次扩展图标。\n3. 打开工作台，找到这篇笔记。核对两条出处，在下面写一句自己的判断。\n\n切换工作台里的笔记不会改变侧栏的收集目标。摘录前，先看一眼侧栏里的目标名称。\n\n## 常用快捷键\n- **F2**　重命名笔记，按 Esc 取消\n- **Ctrl + S**　保存正文\n- **Ctrl + Z**　撤销编辑\n\nmacOS 用 ⌘ 替代 Ctrl。更多组合键见帮助中心的「快捷键」。\n\n## 带走你的笔记\n单篇可导出为 Markdown、TXT 或 HTML。换机或卸载前请做全量备份，对话历史需单独导出。"]
]
function button(parent,label,fn){
 const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);return b
}
// Only retain full parse results for the active document.
let analysis
function documentInfo(text){
 if(!analysis||analysis.text!==text)analysis={text,prose:proseOnly(text)}
 return analysis
}
function quotes(text){
 const active=text===current?.body
 const info=active?documentInfo(text):{prose:proseOnly(text)}
 return info.quotes??=WorkspaceUI.parseClips(info.prose)
}
function validSource(url){
 if(typeof url!=='string'||!/^https?:\/\/[^\s]+$/i.test(url))return false
 try{const u=new URL(url);return !!u.hostname&&!u.username&&!u.password}catch{return false}
}
function sources(n,includeLinks=true){
 const info=n===current?documentInfo(n.body):null
 const key=includeLinks?'combined':'captured'
 if(info?.[key]&&(!includeLinks||info.links===n.sourceLinks))return info[key]
 const map=new Map()
 for(const [,name,url] of quotes(n.body)){
  try{const u=new URL(url);if(!map.has(url))map.set(url,{name,host:u.hostname})}catch{}
 }
 if(includeLinks)for(const link of n.sourceLinks||[]){
  if(validSource(link.url)&&!map.has(link.url))map.set(link.url,{name:link.name,host:new URL(link.url).hostname})
 }
 if(info){
  info[key]=map
  if(includeLinks)info.links=n.sourceLinks
 }
 return map
}
function summary(text){
 return NoteFormat.clean(text).replace(/^> 原文摘录自 .+$/gm,'')
  .replace(/^\s*(?:`{3,}.*|~{3,}.*|---+)$/gm,'')
  .replace(/^\s*(?:>\s*|#{1,6}\s+|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s*)?)/gm,'')
  .replace(/!?\[([^\]]+)\]\([^)]*\)/g,'$1')
  .replace(/(\*\*|__|~~|`|\*)([^\n]+?)\1/g,'$2')
  .replace(/\s+/g,' ').trim().slice(0,55)||'空白笔记'
}
async function returnPage(tab){
 if(composing||dirty&&!await save())return false
 const key='reader:'+tab.windowId
 const link=(await chrome.storage.session.get(key))[key]
 const tabs=(await chrome.tabs.query({windowId:tab.windowId})).filter(t=>t.id!==tab.id&&!t.url?.startsWith(chrome.runtime.getURL('')))
 const id=link?.workspace===tab.id?link.reader:tab.openerTabId
 const target=tabs.find(t=>t.id===id)||tabs.sort((a,b)=>b.lastAccessed-a.lastAccessed)[0]
 if(!target){statusText('原网页已关闭，请新开网页或关闭工作台标签');return false}
 await chrome.tabs.update(target.id,{active:true})
 return true
}
if(store){
 el('backPage').hidden=false
 el('backPage').onclick=()=>chrome.tabs.getCurrent().then(returnPage).catch(()=>statusText('无法返回网页，请检查浏览器标签'))
 chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==chrome.runtime.id||!['returnPage','selectNote','showPrompts','jumpRef'].includes(msg.type))return
  chrome.tabs.getCurrent().then(async tab=>{
   if(tab.id!==msg.workspaceId)return
   if(msg.type==='jumpRef')return reply(sender.url===chrome.runtime.getURL('panel.html')&&window.quickChat.locate(msg.ref))
   if(msg.type==='showPrompts')return reply(promptCenter(null,'pending'))
   if(msg.type==='returnPage')return reply(await returnPage(tab))
   if(current.id===msg.target)return reply(true)
   let n=notes.find(x=>x.id===msg.target)
   if(!n&&msg.passive){
    const raw=NoteDB.getItem(prefix+msg.target)
    const candidate=parseStoredNote(raw,msg.target)
    if(candidate&&!candidate.deletedAt&&candidate.time>0){
     versions.set(prefix+msg.target,raw);notes.unshift(candidate);n=candidate
    }
   }
   if(!n||msg.passive&&dirty||busy||pending||review||composing||$('dialog[open]')||dirty&&!await save())return reply(false)
   reply(notes.includes(n)&&openNote(n,false)!==false)
  }).catch(()=>reply(false))
  return true
 })
}
const libraryUI=WorkspaceUI.library({
 sources,summary,quotes,
 more(n,event){
  const menu=el('noteActions')
  el('actionTitle').textContent=n.title||'无标题笔记'
  const count=quotes(n.body).length
  el('markAction').hidden=!count||n.time<=0
  el('markAction').textContent=count&&n.organizedCount===count?'移回待整理':'标记已整理'
  setupOwnership(menu,n)
  menu.returnValue=''
  menu.onclose=async()=>{
   const action=menu.returnValue
   if(!action||action==='cancel'||composing)return
   if(n!==current){
    if(busy||review||pending){statusText('请先结束当前 AI 任务');return}
    if(dirty&&!await save())return
    if(!notes.includes(n)||openNote(n)===false)return
   }
   if(matchMedia('(max-width:620px)').matches)showLibrary(false)
   if(action==='duplicate'){
    if(busy||review||pending)return statusText('请先结束当前 AI 任务')
    if(dirty&&!await save()||current!==n)return
    const copy=structuredClone(n);delete copy.importIds
    copy.id=crypto.randomUUID()
    copy.title=(n.title||'无标题笔记')+' · 副本'
    copy.createdAt=copy.time=Date.now()
    if(create(copy)&&await save())statusText('已创建副本，不继承项目绑定')
   }
   if(action==='rename'){renameCurrent()}
   if(action==='mark')el('organize')?.click()
   if(action==='export'){
    el('export').selectedIndex=1;el('export').dispatchEvent(new Event('change'))
   }
   if(action==='trash'){
    el('safety').click();el('recycleTab').click()
    await el('trashNote').onclick()
    updateTrash()
    if(el('vault').open&&!el('vaultMsg').textContent)el('vault').close()
   }
  }
  const anchor=event.currentTarget.getBoundingClientRect()
  menu.showModal()
  menu.scrollTop=0
  const gap=8
  const x=event.type==='contextmenu'?event.clientX:anchor.right+gap
  const y=event.type==='contextmenu'?event.clientY:anchor.top
  menu.style.left=Math.max(gap,Math.min(x,innerWidth-menu.offsetWidth-gap))+'px'
  menu.style.top=Math.max(gap,Math.min(y,innerHeight-menu.offsetHeight-gap))+'px'
  menu.onpointerdown=e=>{
   const r=menu.getBoundingClientRect()
   if(e.target===menu&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))menu.close('cancel')
  }
 },
 select:selectDocument
})
async function selectDocument(n){
  if(n!==current){
   if(composing)return statusText('请先完成输入法选词')
   if(dirty&&!await save())return statusText('保存失败，已保留当前内容，请先处理保存问题')
   if(!notes.includes(n)||!openNote(n))return statusText('笔记状态已变化，请重试')
  }
  if(matchMedia('(max-width:620px)').matches)showLibrary(false)
 }
const catalog=el('catalog'),tree=el('categoryTree')
const projectOf=n=>localStorage.getItem('suiye.project.v1.'+n.id)||''
let navCategory=null
function catalogFilter(query,project=''){
 navCategory=query?{query,project}:null
 el('search').value=query
 el('search').dataset.project=project
 el('filter').selectedIndex=0
 list()
}
const folderKey=(g,f)=>'suiye.folder.v1.'+JSON.stringify([g,f])
function setupOwnership(menu,n){
 const form=el('ownership'),group=el('ownGroup'),folder=el('ownFolder'),tags=el('ownTags')
 form.hidden=n.time<=0
 el('ownDemo').hidden=!form.hidden
 if(form.hidden){form.onsubmit=null;return}
 const newGroup=el('newGroup'),newFolder=el('newFolder'),msg=el('ownMsg')
 const key='suiye.project.v1.'+n.id,original=projectOf(n),rev=versions.get(prefix+n.id)
 const folders=new Map()
 function add(g,f){
  if(!g)return
  if(!folders.has(g))folders.set(g,new Set())
  if(f)folders.get(g).add(f)
 }
 for(const item of notes){
  const g=projectOf(item)
  add(g,item.folderProject===g?item.folder:'')
 }
 for(const k of Object.keys(localStorage)){
  if(!k.startsWith('suiye.folder.v1.'))continue
  try{
   const [g,f]=JSON.parse(k.slice('suiye.folder.v1.'.length))
   if(typeof g==='string'&&typeof f==='string')add(g,f)
  }catch{continue}
 }
 function populate(select,values,empty,create,value){
  select.replaceChildren(new Option(empty,''),...Array.from(values,v=>new Option(v,v)),new Option(create,''))
  select.value=value
 }
 function creating(select){return select.selectedIndex===select.length-1}
 function updateFolder(value=''){
  newGroup.hidden=!creating(group)
  newFolder.hidden=true;newFolder.value=''
  folder.disabled=!group.value&&newGroup.hidden
  populate(folder,folders.get(group.value)||[],folder.disabled?'请先选择项目':'项目根目录','＋ 新建文件夹',value)
 }
 populate(group,folders.keys(),'未分类','＋ 新建项目',original)
 newGroup.value='';updateFolder(original&&n.folderProject===original?n.folder||'':'')
 tags.value=(n.tags||[]).join(', ');msg.textContent=''
 group.onchange=()=>{
  updateFolder()
  msg.textContent='切换项目会更新可用的项目记忆，请重新选择文件夹。'
  if(!newGroup.hidden)newGroup.focus()
 }
 folder.onchange=()=>{newFolder.hidden=!creating(folder);if(!newFolder.hidden)newFolder.focus()}
 menu.oncancel=e=>{if(menu.inert)e.preventDefault()}
 form.onsubmit=async e=>{
  e.preventDefault()
  if(menu.inert||e.isComposing)return
  const g=creating(group)?newGroup.value.trim():group.value
  const f=creating(folder)?newFolder.value.trim():folder.value
  const values=[...new Set(tags.value.split(/[,，]/).map(t=>t.trim().replace(/^#/,'')).filter(Boolean))]
  if(creating(group)&&!g||creating(folder)&&!f)return msg.textContent='请填写新名称'
  if(g.length>100||f.length>48||f&&(!g||/[\\/]/.test(f)))return msg.textContent='请检查项目和一级文件夹名称，文件夹不能含路径分隔符'
  if(values.length>20||values.some(t=>t.length>40||t.includes('#')))return msg.textContent='最多 20 个标签，每个最多 40 字，不能含 #'
  menu.inert=true
  try{
   let expected=rev
   if(n===current&&(dirty||saving)){
    if(versions.get(prefix+n.id)!==rev||!await save()||current!==n||dirty)throw Error()
    expected=versions.get(prefix+n.id)
   }
   await navigator.locks.request('suiye:memory',()=>navigator.locks.request('suiye:note:'+n.id,async()=>{
    if(!notes.includes(n)||projectOf(n)!==original||versions.get(prefix+n.id)!==expected||n===current&&dirty)throw Error()
    const next={...n}
    if(f){next.folder=f;next.folderProject=g}
    else{delete next.folder;delete next.folderProject}
    if(values.length)next.tags=values
    else delete next.tags
    function bind(name){if(name)localStorage.setItem(key,name);else localStorage.removeItem(key)}
    if(original!==g)bind(g)
    try{await persist(next)}
    catch(err){if(original!==g)bind(original);throw err}
    for(const k of ['folder','folderProject','tags','panelAppend']){
     if(next[k]===undefined)delete n[k];else n[k]=next[k]
    }
   }))
  }catch{
   msg.textContent='未能保存归属，请检查空间或重新打开菜单核对最新笔记。'
   return
  }finally{menu.inert=false}
  menu.close('cancel')
  list();window.dispatchEvent(new Event('portable-change'))
  statusText('已保存归属 · '+(g||'未分类')+(f?' / '+f:''))
 }
}
function manageCategory(group,folder,tag,items,move){

 const d=document.createElement('dialog'),title=document.createElement('h3')
 d.className='categoryDialog'
 title.textContent=tag?'标签 · '+tag:group+' / '+(folder||'移动笔记')
 const name=document.createElement('input')
 name.maxLength=tag?40:48;name.placeholder=tag?'新标签名称':'目标文件夹，留空移出'
 name.value=move||tag||folder
 const box=document.createElement('div'),msg=document.createElement('p')
 box.className='categoryChoices';msg.role='status'
 d.append(title,name,box,msg)
 const batch=items.map(n=>{
  const row=document.createElement('label'),check=document.createElement('input')
  check.type='checkbox';check.checked=!!(move||folder||tag)||n===current
  row.append(check,document.createTextNode(n.title||'无标题笔记'));box.append(row)
  return {n,check,rev:versions.get(prefix+n.id)}
 })
 async function apply(all,remove){
  const value=remove?'':name.value.trim()
  if(!remove&&(!value&&(tag||all)||/[\\/]/.test(value)||tag&&/[,，#]/.test(value))){msg.textContent='请填写有效名称';return}
  const targets=batch.filter(x=>all||x.check.checked)
  if(!targets.length&&!(folder&&all&&!items.length)){msg.textContent='请先选择笔记';return}
  const pinned=folder&&localStorage.getItem(folderKey(group,folder))
  if(remove&&!confirm('移除 '+targets.length+' 篇笔记的此项分类？笔记正文会保留。'))return
  let done=0
  d.inert=true
  try{
   await navigator.locks.request('suiye:memory',async()=>{
    for(const {n,rev} of targets){
     try{
      await navigator.locks.request('suiye:note:'+n.id,async()=>{
       if(!rev||!notes.includes(n)||versions.get(prefix+n.id)!==rev||n===current&&dirty||!tag&&projectOf(n)!==group)return
       const next={...n}
       if(tag){
        next.tags=[...new Set(n.tags.map(t=>t===tag?value:t).filter(Boolean))]
        if(!next.tags.length)delete next.tags
       }else if(value){next.folder=value;next.folderProject=group}
       else{delete next.folder;delete next.folderProject}
       await persist(next)
       for(const k of ['folder','folderProject','tags'])if(next[k]===undefined)delete n[k];else n[k]=next[k]
       done++
      })
     }catch{continue}
    }
    if(pinned&&all&&done===targets.length){
     if(value===folder)return
     if(value)localStorage.setItem(folderKey(group,value),'1')
     localStorage.removeItem(folderKey(group,folder))
    }
   })
  }catch{msg.textContent='已更新 '+done+' 篇，分类写入未完成，请核对本地空间后重试';return}
  finally{d.inert=false;list()}
  const result='已更新 '+done+' 篇，跳过或失败 '+(targets.length-done)+' 篇'
  if(done===targets.length){d.close();catalogFilter('');statusText(result)}
  else msg.textContent=result+'，请重新打开分类核对版本或存储空间'
 }
 button(d,'关闭',()=>d.close())
 if(!tag&&items.length)button(d,'移动所选',()=>apply(false,false))
 if(tag||folder){
  button(d,'全部重命名',()=>apply(true,false))
  button(d,tag?'删除标签':'删除文件夹',()=>apply(true,true))
 }
 d.onclose=()=>d.remove();document.body.append(d);d.showModal()
}
let expandedBranches=new Set(),lastTreeNote='',revealFrame=0
window.addEventListener('load',()=>{
 try{
 const keys=JSON.parse(layoutPreference('expandedBranches')||'[]')
 if(Array.isArray(keys))expandedBranches=new Set(keys.filter(k=>typeof k==='string'))
 }catch{expandedBranches.clear()}
})
function revealTreeNote(){
 cancelAnimationFrame(revealFrame)
 revealFrame=requestAnimationFrame(()=>{
  const active=tree.querySelector('.fileLink[aria-current]')
  if(!catalog.open||!active?.getClientRects().length)return
  const item=active.getBoundingClientRect(),box=catalog.getBoundingClientRect()
  if(item.bottom>box.bottom||item.top<box.top)catalog.scrollTop+=item.top-box.top-(box.height-item.height)/2
 })
}
function bindBranch(node,kind,group='',folder=''){
 const key=JSON.stringify([kind,group,folder])
 node.open=expandedBranches.has(key)
 node.addEventListener('toggle',()=>{
  if(!node.isConnected||node.open===expandedBranches.has(key))return
  if(node.open)expandedBranches.add(key)
  else expandedBranches.delete(key)
  layoutPreference('expandedBranches',JSON.stringify([...expandedBranches].slice(-500)))
  if(node.open){
   navCategory={query:el('search').value,group,folder}
   revealTreeNote()
  }else if(navCategory?.group===group&&(!folder||navCategory.folder===folder))navCategory=null
 })
}
function drawCatalog(){
 el('filesTab').setAttribute('aria-pressed',String(catalog.open))
 el('notesTab').setAttribute('aria-pressed',String(!catalog.open))
 el('library').classList.toggle('treeOnly',catalog.open&&!el('search').value&&!el('filter').selectedIndex)
 if(!catalog.open){lastTreeNote='';return}
 const changed=lastTreeNote!==current?.id
 lastTreeNote=current?.id
 const groups=new Map(),tags=new Map(),inbox=[]
 function documents(parent,rows){
  function populate(){
   if(!parent.open)return
   parent.ontoggle=null
   for(const n of rows){
    const link=button(parent,n.title||'无标题笔记',async()=>{
     await selectDocument(n)
     if(current!==n)return
     const group=projectOf(n),folder=group&&n.folderProject===group?n.folder:''
     catalogFilter(folder?'/'+folder:group?'@'+group:'',group)
    })
    link.className='fileLink'
    if(n===current)link.setAttribute('aria-current','page')
   }
  }
  parent.ontoggle=()=>{populate();if(parent.open)revealTreeNote()}
  populate()
 }
 function add(map,key,n){if(!map.has(key))map.set(key,[]);map.get(key).push(n)}
 for(const n of notes){
  if(n.time<=0)continue
  const g=projectOf(n)
  if(g)add(groups,g,n);else inbox.push(n)
  for(const tag of n.tags||[])add(tags,tag,n)
 }
 tree.replaceChildren()
 function entry(host,label,items,query,g,folder,tag){
  const row=document.createElement('div');host.append(row)
  button(row,label+' · '+items.length,()=>catalogFilter(query,folder?g:''))
  const more=button(row,'…',async()=>{if(!dirty||await save())manageCategory(g,folder,tag,items)})
  more.title='管理'+label
  if(folder){
   row.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-suiye-note'))e.preventDefault()}
   row.ondrop=async e=>{
    e.preventDefault()
    const n=notes.find(item=>item.id===e.dataTransfer.getData('application/x-suiye-note'))
    if(!n||projectOf(n)!==g)return statusText('只支持在同一项目内移动')
    if(!dirty||await save())manageCategory(g,'','',[n],folder)
   }
  }
 }
 const empty=new Map()
 for(const k of Object.keys(localStorage)){
  if(!k.startsWith('suiye.folder.v1.'))continue
  try{
   const [g,name]=JSON.parse(k.slice('suiye.folder.v1.'.length))
   if(typeof g==='string'&&typeof name==='string')add(empty,g,name)
  }catch{continue}
 }
 const unsorted=document.createElement('details')
 unsorted.dataset.name='';bindBranch(unsorted,'inbox')
 const label=document.createElement('summary')
 label.textContent='未分类 · '+inbox.length
 unsorted.append(label);tree.append(unsorted)
 documents(unsorted,inbox)
 for(const g of empty.keys())if(!groups.has(g))groups.set(g,[])
 for(const [g,items] of groups){
  const section=document.createElement('details'),head=document.createElement('summary')
  section.dataset.project=g;section.dataset.name=g;bindBranch(section,'project',g);head.textContent=g+' · '+items.length
  section.append(head);tree.append(section)
  entry(section,'全部笔记',items,'@'+g,g,'','')
  button(section,'＋ 新建空文件夹',()=>{
   const name=prompt('一级文件夹名称（随全量备份保存）')?.trim()
   if(!name)return
   if(name.length>48||/[\\/]/.test(name))return statusText('名称最多 48 字，不支持多级路径')
   try{localStorage.setItem(folderKey(g,name),'1');drawCatalog()}catch{statusText('文件夹未保存，请检查空间')}
  })
  const folders=new Map()
  for(const name of empty.get(g)||[])folders.set(name,[])
  for(const n of items)if(n.folder&&n.folderProject===g)add(folders,n.folder,n)
  for(const [folder,rows] of folders){
   const branch=document.createElement('details'),summary=document.createElement('summary')
   branch.dataset.name=folderKey(g,folder);bindBranch(branch,'folder',g,folder)
   branch.append(summary);section.append(branch)
   entry(summary,folder,rows,'/'+folder,g,folder,'')
   documents(branch,rows)
  }
  documents(section,items.filter(n=>!n.folder||n.folderProject!==g))
 }
 if(tags.size){
  const section=document.createElement('details'),head=document.createElement('summary')
  section.dataset.name=':tags';section.open=tags.size<=5
  head.textContent='标签 · '+tags.size;section.append(head);tree.append(section)
  for(const [tag,items] of tags)entry(section,'#'+tag,items,'#'+tag,'','',tag)
 }
 if(changed)revealTreeNote()
 if(!tree.childElementCount)button(tree,'为当前笔记设置分类',()=>el('classifyNote').click())
}
window.addEventListener('load',()=>{catalog.open=layoutPreference('catalog')==='1'})
catalog.ontoggle=()=>{layoutPreference('catalog',Number(catalog.open));drawCatalog()}
el('search').addEventListener('input',()=>{navCategory=null;delete el('search').dataset.project})
function list(){libraryUI(notes,current);drawCatalog()}
function updateTrash(){
 let count=0
 for(const [key,raw] of versions)if(raw?.includes('"deletedAt"')&&parseStoredNote(raw,key.slice(prefix.length))?.deletedAt)count++
 el('trashCount').textContent=count?String(count):''
 if(el('vault').open)refreshPurge()
}
el('trashHub').onclick=()=>{el('safety').click();el('recycleTab').click()}
el('vault').addEventListener('close',updateTrash)
new MutationObserver(updateTrash).observe(el('trashed'),{childList:true})
window.addEventListener('load',updateTrash)
el('filter').onchange=list
el('memoryDialog').addEventListener('close',()=>{list()})
// Only rebase a verified panel suffix. General edits still require conflict recovery.
function absorbPanel(raw){
 const k=prefix+current.id,baseRaw=versions.get(k)
 if(!baseRaw||raw===baseRaw||!raw)return false
 const reject=reason=>{diag('sync.reject',{reason});return false}
 const old=parseStoredNote(baseRaw,current.id),next=parseStoredNote(raw,current.id)
 if(!old||!next||!next.panelAppend||next.panelAppend===old.panelAppend||next.deletedAt)return reject('marker')
 if(!next.body.startsWith(old.body)||next.body.length===old.body.length)return reject('prefix')
 const meta=({body,clips,panelAppend,time,...rest})=>JSON.stringify(rest)
 const clips=old.clips||[]
 if(meta(old)!==meta(next))return reject('meta')
 if(JSON.stringify(clips)!==JSON.stringify(current.clips||[])||
    JSON.stringify(clips)!==JSON.stringify((next.clips||[]).slice(0,clips.length)))return reject('clips')
 const suffix=next.body.slice(old.body.length)
 const merged=body.value+(!old.body&&body.value?'\n\n':'')+suffix
 if(quotes(merged).length!==quotes(body.value).length+quotes(next.body).length-quotes(old.body).length)return reject('quotes')
 const top=body.scrollTop
 body.appendRemote(merged.slice(body.value.length),next.clips)
 Object.assign(current,{body:merged,clips:next.clips,panelAppend:next.panelAppend,time:Math.max(current.time,next.time)})
 versions.set(k,raw)
 body.scrollTop=top
 el('syncNote').hidden=true
 render();scheduleList();diag('sync.absorbed')
 return true
}
async function persist(n){
 const k=prefix+n.id
 if(NoteDB.getItem(k)!==(versions.get(k)??null))throw Error('其他窗口已修改，请先导出再刷新')
 delete n.panelAppend
 const raw=JSON.stringify(n)
 await NoteDB.write(k,raw);versions.set(k,raw)
 window.dispatchEvent(new Event('note-saved'))
}
let saving,saveTimer,deadline,lastWrite=0,firstContent=false
function save(){
 clearTimeout(saveTimer);clearTimeout(deadline);deadline=null
 if(!dirty)return Promise.resolve(true)
 if(saving)return saving.then(ok=>ok&&dirty?save():ok)
 const note=current
 // Read the latest edit inside the lock. Check and write in one synchronous turn.
 const commit=async()=>{
  if(note!==current)return false
  if(!composing)absorbPanel(NoteDB.getItem(prefix+note.id))
  const firstSave=!versions.has(prefix+note.id)
  const revision=editSerial
  await persist(note);dirty=revision!==editSerial;if(dirty)return true;refreshStamp(note);firstContent=!note.body;lastWrite=Date.now()
  el('rescue').hidden=true;remember(firstSave);statusText('✓ 已在本机保存'+storageWarning())
  return true
 }
 saving=Promise.resolve().then(()=>navigator.locks?
  navigator.locks.request('suiye:note:'+note.id,commit):commit()
 ).catch(e=>{
  el('rescue').hidden=false
  diag(e.name==='QuotaExceededError'?'save.quota':e.message==='其他窗口已修改，请先导出再刷新'?'save.conflict':'save.fail')
  statusText(e.name==='QuotaExceededError'?'空间不足，请先导出备份':e.name==='Error'?e.message:'保存失败，请先导出');return false
 }).finally(()=>{saving=null})
 return saving
}
function scheduleSave(){
 statusText('待保存…')
 if(Date.now()-lastWrite>2000||!el('rescue').hidden||(firstContent&&body.value))return save()
 clearTimeout(saveTimer)
 saveTimer=setTimeout(save,350)
 deadline??=setTimeout(save,2000)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirty)save()})
const taskDrafts=new Map()
function openNote(n,publish=true){
 if(dirty)return false
 if(current&&current!==n&&!el('syncNote').hidden){
  const k=prefix+current.id,raw=NoteDB.getItem(k)
  if(raw){
   const latest=parseStoredNote(raw,current.id),i=notes.indexOf(current)
   if(i>=0)notes.splice(i,1,...(!latest||latest.deletedAt?[]:[latest]))
   if(latest)versions.set(k,raw)
  }
 }
 el('syncNote').hidden=true
 analysis=null
 if(current)taskDrafts.set(current.id,[el('question').value,el('editQuestion').value])
 lastWrite=0
 document.getElementById('brush')?.dispatchEvent(new Event('reset'))
 scrollByMode.clear();lastClip=-1;epoch++;if(busy)cancelAI();current=n;remember(publish);title.value=n.title;body.load(n.body,n.clips)
 if(dialog.open)dialog.close()
 if(el('memoryDialog').open)el('memoryDialog').close()
 pending=null;review=null;result.textContent='';el('actions').hidden=true;el('question').value=taskDrafts.get(n.id)?.[0]||'';el('editQuestion').value=taskDrafts.get(n.id)?.[1]||'';window.dispatchEvent(new CustomEvent('chat-note',{detail:n.id}));el('editScope').value='auto';el('assistant').classList.remove('priorAnalysis')
 analysisLost=editLost=false;manualRange=false;range.selectedIndex=0;mode=0
 list();render();read.scrollTop=body.scrollTop=0;statusText(n.time<=0?'':'本地笔记');return true
}
const scopeKinds=['body','selection','quotes','paragraph','section']
function reuseMaterial(type){
 if(type==='section'){
  const bounds=sectionBounds(body.value,body.selectionStart)
  return bounds?body.value.slice(bounds.from,bounds.to):''
 }
 if(type==='paragraph'){
  try{return locateEdit('paragraph').old}catch{return ''}
 }
 if(type==='full')return noteMarkdown(title.value,body.value)
 if(type==='quotes')return quotes(body.value).map(m=>m[0]).join('\n---\n')
 if(type==='selection')return body.value.slice(body.selectionStart,body.selectionEnd)
 return body.value
}
function contextText(){
 if(range.selectedIndex===2){
  const info=documentInfo(body.value)
  return info.material??=reuseMaterial('quotes')
 }
 return reuseMaterial(scopeKinds[range.selectedIndex])
}
function scope(auto=false){
 if(typeof updateEditHint==='function')updateEditHint()
 const selected=body.selectionEnd>body.selectionStart
 const fallback=!manualRange&&!selected&&range.selectedIndex===1
 if(selected)editLost=true
 if(fallback){analysisLost=true;range.selectedIndex=0;statusText('选区已取消，已切回当前正文')}
 range.options[1].disabled=!selected&&range.selectedIndex!==1
 if(auto&&selected&&!manualRange)range.selectedIndex=1

 const material=contextText()
 el('scope').textContent=['当前正文','选中片段','全部摘录（含链接）','当前段落','当前章节'][range.selectedIndex]+' · '+material.length+' 字符'
 const empty=!material.trim()
 if(fallback&&!empty)el('scope').textContent='选区已取消，已切回当前正文 · '+material.length+' 字符'
 if(empty)el('scope').textContent=['请先输入正文','请重新选择文字或更改范围','暂无摘录，请先添加摘录或更改范围','请在普通段落中放置光标','请在标题下放置光标'][range.selectedIndex]
 const rule=range.selectedIndex===0?'记忆默认不发送，可在预览中选用最多 3 条':'此范围不携带记忆'
 if(el('scopeMemory').textContent!==rule)el('scopeMemory').textContent=rule
 for(const b of document.querySelectorAll('#tasks button,#send,#analysisDirect,#openSkills'))b.disabled=empty
 refreshActions()
}
function stale(){
 return !review||review.note!==current||review.epoch!==epoch||review.original!==body.value||(review.type==='full'&&review.title!==title.value)
}
function wrongTarget(){
 return stale()||review.range!==1||range.selectedIndex!==1||review.a!==body.selectionStart||review.b!==body.selectionEnd
}
function refreshActions(){
 el('saveMemoryFromAI').disabled=!review||!!review.target
 el('replace').disabled=wrongTarget()
 const accept=review?.target&&el('acceptEdit')
 const invalid=accept&&!editValid(review)
 if(accept){
  if(invalid&&!accept.disabled)diag('edit.stale',{op:review.op,reason:stale()?'content':review.target.kind==='selection'&&(review.a!==body.selectionStart||review.b!==body.selectionEnd)?'selection':'version'})
  accept.disabled=invalid
 }
 el('append').disabled=stale()
 el('warning').textContent=!review?'':stale()?'正文已变化，请重新生成。':
  invalid?(review.target.kind==='selection'&&(review.a!==body.selectionStart||review.b!==body.selectionEnd)?'选区已变化，请恢复原选区或重新生成。':'笔记版本已变化，请重新载入并生成建议。'):
  review.range===1&&wrongTarget()?'选区已变化，请重新选中原文或重新生成。':''
}
// Source controls capture linked objects and quote ordinals, never character offsets.
let sourceState
function refreshStamp(note){
 const stamp=el('sources').querySelector('small')
 if(stamp&&note===current){
  const label=(note.createdAt?stamp.title+' · ':'')+'编辑于 '+new Date(note.time).toLocaleString()+' '
  if(stamp.textContent!==label)stamp.textContent=label
 }
}
function renderSources(note,items){
 const count=items.length,sample=note.time<=0
 const prev=sourceState
 if(prev?.note===note&&prev.links===note.sourceLinks&&prev.clips===note.clips&&
    prev.sample===sample&&prev.createdAt===note.createdAt&&prev.organized===note.organizedCount&&
    prev.origins.length===count&&items.every((m,i)=>m[1]===prev.origins[i][0]&&m[2]===prev.origins[i][1])){
  if(!dirty)refreshStamp(note)
  return
 }
 sourceState={note,links:note.sourceLinks,clips:note.clips,sample,createdAt:note.createdAt,
  organized:note.organizedCount,origins:items.map(m=>[m[1],m[2]])}
 const src=el('sources');src.replaceChildren()
 const refs=sources(note)
 const links=new Map((note.sourceLinks||[]).map(link=>[link.url,link]))
 const positions=new Map(),hosts=new Map()
 for(const ref of refs.values())hosts.set(ref.host,(hosts.get(ref.host)||0)+1)
 items.forEach((m,i)=>{
  if(!positions.has(m[2]))positions.set(m[2],[])
  positions.get(m[2]).push(i)
 })
 for(const [url,s] of refs){
  if(!validSource(url))continue
  const row=document.createElement('span'),link=links.get(url),indices=positions.get(url)
  row.className='sourceRef'
  const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer'
  const name=link?.name||s.name
  const caption=hosts.get(s.host)>1&&name&&name!==s.host&&name!=='同页'?name.slice(0,18)+' · ':''
  a.textContent=caption+s.host+' ↗';a.title=name;row.append(a)
  if(indices){
   const jump=button(row,'定位',()=>{
    if(current!==note)return
    locateQuote(indices.find(i=>i>lastClip)??indices[0])
   })
   jump.title='定位正文中来自此网页的摘录'
   jump.setAttribute('aria-label','定位摘录 '+name)
  }
  if(link){
   const manage=button(row,'编辑',()=>sourceManager.open(link))
   manage.title='编辑关联网页'
   manage.setAttribute('aria-label','编辑关联网页 '+link.name)
   const remove=button(row,'×',()=>sourceManager.remove(note,link))
   remove.className='unlink';remove.title='移除关联链接，保留正文摘录'
   remove.setAttribute('aria-label','移除关联网页 '+link.name)
  }
  src.append(row)
 }
 if(current.clips?.some(c=>c.limitedSource))src.append('部分来源已过滤参数，定位可能受限')
 if(!refs.size&&current.time>0){
  src.append('本地笔记 · ')
 }
 if(current.time>0){
  const stamp=document.createElement('small')
  stamp.textContent='编辑于 '+new Date(current.time).toLocaleString()+' '
  stamp.title=current.createdAt?'创建于 '+new Date(current.createdAt).toLocaleString():'创建时间未知'
  if(current.createdAt)stamp.textContent=stamp.title+' · '+stamp.textContent
  src.append(stamp)
 }
 if(current.time<=0){
  const tag=document.createElement('span')
  tag.className='sampleTag';tag.textContent='示例 · 可编辑，修改后自动保存'
  src.prepend(tag)
 }
 if(current.clips?.length)src.append('最近摘录 · '+new Date(current.clips.at(-1).time).toLocaleString())
 if(count&&note.time>0){
  const done=note.organizedCount===count
  const mark=button(src,done?'✓ 已整理':'标记已整理',async()=>{
   if(current!==note||composing||quotes(body.value).length!==count)return
   if(done)delete note.organizedCount
   else note.organizedCount=count
   editSerial++;dirty=true
   render();list()
   if(await save())statusText(done?'已移回待整理':'已标记整理完成')
  })
  mark.id='organize';mark.title=done?'点击移回待整理':'新增摘录后自动回到待整理'
 }
 for(const opt of el('export').querySelectorAll('[data-quotes]')){
  opt.disabled=!count;opt.title=count?'':'需先有带来源的摘录'
 }
 el('locate').textContent=count+' 条摘录'+(count?' ↗':'')
 el('locate').hidden=!count
}
function render(){
 const items=quotes(body.value),count=items.length
 renderSources(current,items)
 el('words').textContent=NoteMedia.summary(body.value).length+' 字符'+(count?' ·':'')
 const info=documentInfo(body.value)
 const tasks=info.tasks??=[...info.prose.matchAll(/^[ \t]*- \[([ xX])\] /gm)]
 const progress=el('progress')
 progress.hidden=!tasks.length
 if(tasks.length){
  const done=info.done??=tasks.filter(m=>m[1]!==' ').length
  progress.textContent='待办已完成 '+done+' / '+tasks.length
  progress.style.setProperty('--done',100*done/tasks.length+'%')
 }
 el('undo').disabled=!body.canUndo()
 el('redo').disabled=!body.canRedo()
 scope();view()
}
let lastClip=-1
el('locate').onclick=()=>locateQuote(lastClip+1)
function locateQuote(index){
 const items=quotes(body.value)
 if(!items.length)return
 lastClip=index%items.length
 mode=0;view()
 body.locate(items[lastClip].index)
 if(!dirty)statusText('摘录 '+(lastClip+1)+' / '+items.length)
}
const scrollByMode=new Map()
function switchView(next){
 if(mode===3)scrollByMode.set(mode,read.scrollTop)
 mode=next;view()
 if(mode===3)read.scrollTop=scrollByMode.get(mode)||0
}
function view(){
 for(const [id,b] of modeButtons){
  b.classList.toggle('active',id===mode)
  b.setAttribute('aria-pressed',String(id===mode))
 }
 el('sourceMode').textContent=mode===1?'← 返回正文':'</> Markdown'
 el('sourceMode').title=mode===1?'切换到即时编辑':'编辑 Markdown 原始文本'
 body.source(mode===1)
 host.hidden=mode===3
 el('format').parentElement.hidden=mode===3
 read.hidden=mode<2
 if(mode===3){
  const y=read.scrollTop
  read.innerHTML=renderMd(body.value,true)
  void NoteMedia.hydrate(read)
  read.scrollTop=y
 }
 modeButtons.get(3).textContent=mode===3?'返回编辑':'完整预览'
 renderTree()
}
const outlineTree=el('outlineTree')
let headingRows=[],headingHere
function highlightHeading(pos){
 let lo=0,hi=headingRows.length
 while(lo<hi){
  const mid=(lo+hi)>>1
  if(headingRows[mid].pos<=pos)lo=mid+1
  else hi=mid
 }
 const target=headingRows[lo-1]
 if(target===headingHere)return
 headingHere=target
 outlineTree.querySelector('.here')?.classList.remove('here')
 target?.classList.add('here')
}
function sectionEnds(headings){
 const ends=headings.map(()=>headings.length),stack=[]
 for(let i=0;i<headings.length;i++){
  while(stack.length&&headings[stack.at(-1)][1].length>=headings[i][1].length)ends[stack.pop()]=i
  stack.push(i)
 }
 return ends
}
function renderTree(){
 if(!outlineTree.hidden){
  const read=outlineTree
  const text=body.value,info=documentInfo(text)
  const headings=info.headings??=[...info.prose.matchAll(/^(#{1,6}) (.+)$/gm)]
  // Reuse visible nodes; callbacks resolve the latest positions even after edits above them.
  if(!headingRows.length&&headings.length)read.textContent=''
  const ends=info.headingEnds??=sectionEnds(headings)
  headings.forEach((m,i)=>{
   let row=headingRows[i]
   if(!row){
    row=document.createElement('div')
    row.className='outlineRow'
    read.append(row)
    headingRows.push(row)
   }
   row.pos=m.index
   const from=m.index+m[0].length
   const j=ends[i]
   const to=j<headings.length?headings[j].index-1:text.length
   const folded=to>from&&text.slice(from,to).trim()?body.folded(from,to):null
   row.sectionFrom=from;row.sectionTo=to
   if(row.heading===m[0]&&row.folded===folded)return
   row.heading=m[0];row.folded=folded
   row.style.paddingLeft=(m[1].length-1)*8+'px'
   row.replaceChildren()
   if(folded!==null){
    const toggle=button(row,folded?'▸':'▾',()=>{body.toggleSection(row.sectionFrom,row.sectionTo);view()})
    toggle.title=folded?'展开章节':'折叠章节'
    toggle.setAttribute('aria-expanded',String(!folded))
   }
   button(row,m[2],()=>{const pos=row.pos;body.reveal(pos);highlightHeading(pos);if(getComputedStyle(el('docIndex')).position==='absolute')treeMode(false,false)})
  })
  while(headingRows.length>headings.length)headingRows.pop().remove()
  if(!headings.length&&!read.textContent)read.textContent='输入 # 和空格创建标题'
 }
 highlightHeading(body.selectionStart)
}
function treeMode(on,remember=true){
 outlineTree.hidden=!on
 el('docIndex').hidden=!on
 if(on&&!el('assistant').hidden&&getComputedStyle(el('docIndex')).position==='absolute')showCard(false,false)
 el('outlineTab').setAttribute('aria-expanded',String(on))
 el('outlineTab').setAttribute('aria-pressed',String(on))

 if(remember)layoutPreference('tree',Number(on))
 if(on){if(mode===3)switchView(0);else renderTree()}
}
el('notesTab').onclick=()=>{catalog.open=false;catalogFilter('')}
el('filesTab').onclick=()=>{catalog.open=true;catalogFilter('')}
el('outlineTab').onclick=()=>{
 treeMode(outlineTree.hidden)
 if(innerWidth<=620)showLibrary(false)
}

el('closeIndex').onclick=()=>treeMode(false)
let scrollFrame
host.addEventListener('scroll',()=>{
 if(outlineTree.hidden||scrollFrame)return
 scrollFrame=requestAnimationFrame(()=>{
  scrollFrame=0
  if(outlineTree.hidden)return
  highlightHeading(body.firstVisible)
  headingHere?.scrollIntoView({block:'nearest'})
 })
},true)
window.addEventListener('load',()=>treeMode(layoutPreference('tree')==='1',false))
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]')&&!outlineTree.hidden&&getComputedStyle(el('docIndex')).position==='absolute'){
  treeMode(false);el('outlineTab').focus()
 }
})
read.onchange=e=>{
 const i=Number(e.target.dataset.line)
 if(mode!==3||!Number.isInteger(i))return
 const lines=body.value.split('\n')
 if(lines[i]===undefined)return
 lines[i]=lines[i].replace(/\[[ xX]\]/,e.target.checked?'[x]':'[ ]')
 change(lines.join('\n'))
}
const modeButtons=new Map([[1,el('sourceMode')]])
for(const [id,label] of [[3,'完整预览']]){
 modeButtons.set(id,button(el('modes'),label,()=>switchView(mode===id?0:id)))
}
el('sourceMode').onclick=()=>switchView(mode===1?0:1)
let listTimer
function scheduleList(){
 clearTimeout(listTimer)
 listTimer=setTimeout(list,180)
}
let editSerial=0
function edit(event){
 editSerial++
 current.title=title.value;current.body=body.value;current.time=Date.now();dirty=true
 if(current.organizedCount&&quotes(current.body).length<current.organizedCount)delete current.organizedCount
 if(notes[0]!==current){notes.splice(notes.indexOf(current),1);notes.unshift(current)}
 scheduleSave()
 if(event?.target===title){
  if(el('sources').querySelector('.sampleTag'))render()
  else refreshActions()
 }else render()
 scheduleList()
}
async function workspaceThought(action,pos,end){
 const note=current,original=body.value
 const text=decodeThought(original.slice(pos,end).replace(/^我的想法：/,''))
 if(action==='copy'){
  try{await navigator.clipboard.writeText(text);statusText('已复制批注')}catch{statusText('复制失败，请手动复制')}
  return
 }
 if(composing||!note||$('dialog[open]'))return
 if(action==='ask'){
  if(busy||review?.target)return statusText('请先完成当前 AI 任务')
  if(!await save()||note!==current||dirty||original!==body.value||!currentVersion())return statusText('请先保存并核对笔记')
  showCard(true);el('chatMode').click()
  window.dispatchEvent(new CustomEvent('chat-thought',{detail:{id:note.id,pos,end}}))
  return
 }
 const erase=action==='delete',add=action==='add'
 const d=document.createElement('dialog')
 d.className='thoughtDialog'
 d.setAttribute('aria-labelledby','thoughtTitle')
 d.innerHTML='<h3 id="thoughtTitle"></h3><textarea aria-label="批注内容" rows="6"></textarea><small></small><footer></footer>'
 d.querySelector('h3').textContent=erase?'删除这条批注？原文摘录会保留':add?'添加批注':'编辑批注'
 const field=d.querySelector('textarea'),hint=d.querySelector('small'),bar=d.querySelector('footer')
 field.value=text;field.readOnly=erase
 button(bar,'取消',()=>d.close())
 const ok=button(bar,erase?'删除':'保存',()=>{
  if(current!==note||original!==body.value||!currentVersion()||composing){
   hint.textContent='笔记已变化，请复制草稿后重新核对。';return
  }
  const insert=erase?'':(add?'\n\n':'')+'我的想法：'+encodeThought(field.value.trim())
  const a=quotes(original)
  const attached=erase&&a.some(m=>m.index+m[0].replace(/\n$/,'').length===pos-2)
  const next=original.slice(0,attached?pos-2:pos)+insert+original.slice(end)
  const b=quotes(next)
  if(a.length!==b.length||a.some((m,i)=>m[0].trimEnd()!==b[i][0].trimEnd())){
   hint.textContent='此操作会改变摘录，请在源码中核对。';return
  }
  d.close()
  if(next!==original)change(next)
 })
 ok.className=erase?'danger':'main'
 field.oninput=()=>{
  const n=field.value.trim().length
  ok.disabled=!erase&&(!n||n>4000)
  hint.textContent=erase?'删除后可撤销':n+' / 4000 字符 · Ctrl / ⌘ + Enter 保存'
 }
 field.oninput()
 field.onkeydown=e=>{
  if(!erase&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing&&e.keyCode!==229&&!e.repeat){e.preventDefault();ok.click()}
 }
 d.onclose=()=>d.remove()
 document.body.append(d);d.showModal()
 if(erase)bar.firstChild.focus()
}
function change(text,clips=current.clips){
 body.replace(text,clips)
 if(dirty)save()
}
el('redo').onclick=()=>{body.redo();save()}
el('undo').onclick=()=>{body.undo();save()}
window.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())&&dirty)save()
})
function renameCurrent(){title.focus();title.select()}
let renameStart
title.addEventListener('focus',()=>{renameStart={note:current,value:title.value}})
window.addEventListener('keydown',e=>{
 if(e.isComposing||e.keyCode===229||e.defaultPrevented||e.ctrlKey||e.altKey||e.shiftKey||e.metaKey||document.querySelector('dialog[open]'))return
 if(e.key==='F2'&&(e.target===title||!e.target.closest('input,textarea,select,#assistant'))){
  e.preventDefault();renameCurrent()
 }else if(e.target===title&&['Enter','Escape'].includes(e.key)){
  e.preventDefault()
  if(e.key==='Escape'&&renameStart?.note===current&&title.value!==renameStart.value){title.value=renameStart.value;edit()}
  body.focus()
 }
},true)
title.oninput=edit

range.onchange=()=>{analysisLost=false;manualRange=true;scope()}
el('search').oninput=list
function create(n){
 if(dirty)return false
 notes.unshift(n);el('filter').selectedIndex=0;el('search').value='';openNote(n);edit();return true
}
el('retrySave').onclick=save
el('saveCopy').onclick=async()=>{
 const copy={...current,importIds:undefined,id:crypto.randomUUID(),title:(title.value||'无标题笔记')+' · 副本',body:body.value,time:Date.now()}
 try{
  await persist(copy)
  const old=notes.indexOf(current),k=prefix+current.id,raw=NoteDB.getItem(k)
  if(raw&&!JSON.parse(raw).deletedAt){notes[old]=JSON.parse(raw);versions.set(k,raw)}else notes.splice(old,1)
  notes.unshift(copy);dirty=false;el('rescue').hidden=true;el('filter').selectedIndex=0;el('search').value='';openNote(copy)
  statusText('已另存，原笔记保持不变')
 }catch{statusText('另存失败，请先导出')}
}
const createDialog=el('newDocument'),form=el('createForm')
const fields=form.elements
function choices(id,values){
 el(id).replaceChildren(...Array.from(new Set(values),value=>new Option(value,value)))
}
function updateFolders(){
 const group=fields.group.value.trim()
 fields.folder.disabled=!group
 fields.folder.placeholder=group?'选择或输入一级文件夹':'先选择项目'
 const names=notes.filter(n=>n.folder&&n.folderProject===group&&projectOf(n)===group).map(n=>n.folder)
 for(const key of Object.keys(localStorage)){
  if(!key.startsWith('suiye.folder.v1.'))continue
  try{
   const [owner,name]=JSON.parse(key.slice('suiye.folder.v1.'.length))
   if(owner===group&&typeof name==='string')names.push(name)
  }catch{continue}
 }
 choices('knownFolders',names)
}
fields.group.oninput=()=>{fields.folder.value='';updateFolders()}
el('cancelCreate').onclick=()=>createDialog.close()
el('createNote').onclick=async()=>{
 if(dirty&&!await save())return
 form.reset();el('createError').textContent=''
 const search=el('search'),q=navCategory?.query===search.value?navCategory.query:''
 const selectedBranch=navCategory?.query===search.value&&navCategory.group!==undefined?navCategory:null
 const groups=[...new Set([...notes.map(projectOf).filter(Boolean),...Array.from(tree.children,d=>d.dataset.project).filter(Boolean)])]
 choices('knownGroups',groups)
 fields.group.value=q.startsWith('@')&&groups.includes(q.slice(1))?q.slice(1):q.startsWith('/')?navCategory.project:''
 if(!q&&el('filter').selectedIndex===6)fields.group.value=projectOf(current)
 if(selectedBranch)fields.group.value=selectedBranch.group
 updateFolders()
 if(selectedBranch)fields.folder.value=selectedBranch.folder
 else if(fields.group.value&&q.startsWith('/'))fields.folder.value=q.slice(1)
 const tags=new Set(notes.flatMap(n=>n.tags||[]))
 if(!selectedBranch&&q.startsWith('#')&&tags.has(q.slice(1)))fields.tags.value=q.slice(1)
 el('knownTags').replaceChildren()
 for(const tag of tags)button(el('knownTags'),tag,()=>{
  const selected=new Set(fields.tags.value.split(/[,，]/).map(t=>t.trim()).filter(Boolean))
  if(selected.has(tag))selected.delete(tag);else selected.add(tag)
  fields.tags.value=[...selected].join(', ')
 })
 createDialog.showModal()
}
form.onsubmit=async event=>{
 event.preventDefault()
 if(form.inert)return
 const group=fields.group.value.trim(),folder=fields.folder.value.trim()
 const tags=[...new Set(fields.tags.value.split(/[,，]/).map(t=>t.trim().replace(/^#/,'')).filter(Boolean))]
 const error=el('createError')
 if(group.length>100||folder.length>48)return error.textContent='项目名最多 100 字，文件夹最多 48 字'
 if(folder&&(!group||/[\\/]/.test(folder)))return error.textContent='请选择项目，文件夹名称不能含路径分隔符'
 if(tags.length>20||tags.some(t=>t.length>40||t.includes('#')))return error.textContent='最多 20 个标签，每个最多 40 字，不能含 #'
 const n=make(fields.noteTitle.value.trim())
 if(folder)Object.assign(n,{folder,folderProject:group})
 if(tags.length)n.tags=tags
 form.inert=true
 createDialog.oncancel=e=>e.preventDefault()
 try{
  await navigator.locks.request('suiye:memory',()=>navigator.locks.request('suiye:note:'+n.id,async()=>{
   const key='suiye.project.v1.'+n.id
   if(group)localStorage.setItem(key,group)
   try{await persist(n)}catch(err){if(group&&!NoteDB.getItem(prefix+n.id))localStorage.removeItem(key);throw err}
  }))
 }catch{error.textContent='未能创建，请检查存储空间后重试';return}
 finally{form.inert=false;createDialog.oncancel=null}
 createDialog.close()
 if(!notes.some(item=>item.id===n.id))notes.unshift(n)
 el('filter').selectedIndex=0;el('search').value=''
 if(openNote(n)){title.focus();if(innerWidth<=620)showLibrary(false)}
 else{list();statusText('已创建，当前编辑内容已保留')}
}
el('add').onclick=async()=>{if(dirty&&!await save())return;if(create(make()))title.focus()}
// Page teardown cannot await Web Locks. Keep the draft only in this tab.
window.addEventListener('pagehide',()=>{
 if(!dirty)return
 try{sessionStorage.setItem(draftKey,JSON.stringify({note:current,base:versions.get(prefix+current.id)??null}))}catch{}
})
function restoreDraft(){
 try{
  const draft=JSON.parse(sessionStorage.getItem(draftKey))
  if(!draft)return
  const {note,base}=draft,k=prefix+note.id
  const raw=NoteDB.getItem(k)
  if(raw!==JSON.stringify(note)){
   const old=notes.find(n=>n.id===note.id)
   if(old)Object.assign(old,note)
   else notes.unshift(note)
   if(base===null)versions.delete(k)
   else versions.set(k,base)
   openNote(old||note);editSerial++;dirty=true;save()
  }
  sessionStorage.removeItem(draftKey)
 }catch{statusText('草稿恢复失败，请检查本机存储')}
}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
function download(name,text,type='text/plain'){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([text],{type}))
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
async function copy(text,message='已复制'){
 if(!text)return statusText('暂无可复制内容')
 try{await navigator.clipboard.writeText(text);statusText(message)}catch{statusText('复制失败，请手动复制')}
}
el('export').onchange=async e=>{
 const i=e.target.selectedIndex;e.target.selectedIndex=0
 if(i===5||i===7){
  const items=quotes(body.value)
  if(!items.length)return statusText('需先有带来源的摘录')
  // A quoted annotation may itself be part of the source. Never silently edit it.
  if(items.some(m=>suspectAnnotation(m[0]))&&
    !confirm('摘录块内有疑似个人批注，会一并包含在引用流中。继续使用原文吗？取消后可将批注移出引用块。'))return
 }
 const md=reuseMaterial('full')
 if(i===8||i===9){
  const name=exportStem(title.value)
  const images=[]
  let fence=''
  const text=md.split('\n').map(line=>{
   const prev=fence
   fence=nextFence(line,fence)
   if(prev||fence)return line
   if(i===8)return NoteFormat.clean(line)
   return line.replace(/(!\[[^\]\n]*\]\()data:image\/(webp|png|jpeg);base64,([a-zA-Z0-9+/]+=*)\)/g,(_,lead,ext,data)=>{
    const file='image-'+(images.length+1)+'.'+ext
    images.push({file,data})
    return lead+'assets/'+file+')'
   })
  }).join('\n')
  if(i===8)return download(name+'.md',text)
  if(!window.showDirectoryPicker)return statusText('当前浏览器不支持文件夹导出')
  try{
   const root=await window.showDirectoryPicker({mode:'readwrite'})
   const dir=await root.getDirectoryHandle('note-'+crypto.randomUUID(),{create:true})
   async function put(folder,file,content){
    const stream=await (await folder.getFileHandle(file,{create:true})).createWritable()
    try{await stream.write(content);await stream.close()}
    catch(err){await stream.abort().catch(()=>{});throw err}
   }
   if(images.length){
    const assets=await dir.getDirectoryHandle('assets',{create:true})
    for(const {file,data} of images)await put(assets,file,Uint8Array.from(atob(data),c=>c.charCodeAt(0)))
   }
   await put(dir,name+'.md',text)
   statusText('已导出至 '+dir.name+' · '+images.length+' 张图片')
  }catch(err){statusText(err.name==='AbortError'?'已取消导出':'导出失败，请检查目录权限及残留文件')}
  return
 }
 if(i===6||i===7)return openReuse(i===6?'full':'quotes')
 if(i>=1&&i<=3){
  const file=noteFile(title.value,md,['','md','txt','html'][i])
  if(i===3){
   const box=document.createElement('div')
   box.innerHTML=file.text
   for(const remote of box.querySelectorAll('button.remoteImage')){
    const a=document.createElement('a')
    a.href=remote.dataset.src;a.textContent=remote.dataset.alt;remote.replaceWith(a)
   }
   await NoteMedia.hydrate(box,true)
   file.text='<!doctype html><meta charset="utf-8">'+box.innerHTML
  }
  download(file.name,file.text,file.type)
  statusText('已请求下载 '+file.name)
 }
 if(i===4)copy(md,'已复制全文')
 if(i===5)copy(reuseMaterial('quotes'),'已复制引用流')
}
function snapshot(damaged,withTrash=false){
 const rows=[]
 for(const k of NoteDB.keys()){
  if(!k.startsWith(prefix))continue
  const raw=NoteDB.getItem(k)
  if(raw===null)continue
  const n=parseStoredNote(raw,k.slice(prefix.length))
  if(!n){
   if(!damaged)throw Error('笔记记录异常')
   damaged.push({key:k,raw})
  }else if(withTrash||!n.deletedAt)rows.push(n)
 }
 for(const n of notes)if(n.time<=0&&!rows.some(row=>row.id===n.id))rows.push(n)
 return rows
}
el('import').onclick=()=>el('file').click()
el('file').onchange=async e=>{
 const files=Array.from(e.target.files);e.target.value=''
 let file=files[0]
 const split=files.length>1||/\.suiye$/i.test(file?.name)
 if(split){
  try{file=await joinVolumes(files)}
  catch{return statusText('分卷校验失败，请同时选择同一套全部 .suiye 文件')}
 }
 if(!file||!await save())return
 let count=0
 try{
  if(!/\.(json|md|markdown|txt)$/i.test(file.name))return statusText('请选择 JSON、Markdown 或 TXT 文件')
  if(!split&&file.size>16*1024*1024)return statusText('导入文件超过 16 MiB，请拆分后重试')
  const text=await file.text()
  let batch,sourceIds
  if(/\.json$/i.test(file.name)){
   let data=JSON.parse(text)
   if(data?.format==='suiye-lab-2'||data?.format==='suiye-memory-1'){
    if(data.format==='suiye-memory-1'&&file.size>4194304)throw Error()
    if(!await save())return
    return await importPortable(data,file.name,statusText,()=>!dirty)
   }
   if(!data?.format&&data?.app==='SuiyeNote'&&Array.isArray(data.notes)){
    data={format:'suiye-lab-1',notes:data.notes.map(n=>{
     if(typeof n?.content!=='string'||typeof n.title!=='string')throw Error()
     const links=new Map()
     for(const src of [...(Array.isArray(n.sources)?n.sources:[]),{uri:n.url}]){
      if(validSource(src?.uri)&&!links.has(src.uri))links.set(src.uri,{url:src.uri,name:String(src.title||src.displayName||n.title)})
     }
     return {title:n.title,body:n.content,time:n.updated,sourceLinks:[...links.values()]}
    })}
   }
   if(data.format!=='suiye-lab-1'||!Array.isArray(data.notes)||!data.notes.length||
    !data.notes.every(n=>typeof n?.title==='string'&&typeof n.body==='string'&&(!n.clips||Array.isArray(n.clips)&&n.clips.every(c=>Number.isFinite(c?.time)&&(!c.anchor||
    typeof c.anchor.hint==='string'&&c.anchor.hint.length<=48&&[c.anchor.before,c.anchor.after].every(v=>typeof v==='string'&&v.length<=32))))))throw Error()
   const links=data.notes.map(n=>{
    if(n.sourceLinks===undefined)return undefined
    if(!Array.isArray(n.sourceLinks)||!n.sourceLinks.every(l=>validSource(l?.url)&&typeof l.name==='string'))throw Error()
    return n.sourceLinks.map(l=>({url:l.url,name:l.name}))
   })
   sourceIds=data.notes.map(n=>n.id)
   batch=data.notes.map((n,i)=>({...make(n.title,n.body),importIds:lineage(n),createdAt:Number.isFinite(n.createdAt)?n.createdAt:undefined,sourceLinks:links[i],clips:n.clips,time:Number.isFinite(n.time)&&n.time>0?n.time:Date.now()}))
  }else if(/\.(md|markdown|txt)$/i.test(file.name))batch=[make(file.name,text)]
  else throw Error()
  if(!await save())return
  const rows=batch.map((note,index)=>({index,note,project:'',sourceId:sourceIds?.[index]}))
  const candidates=sourceIds?planCopies(rows,false):rows.map(r=>({...r,reason:''}))
  const approved=await reviewCopies(candidates)
  if(!approved)return statusText('已取消导入')
  if(approved.size&&!confirm('导入「'+file.name+'」？\n新增 '+approved.size+' 篇，跳过 '+(batch.length-approved.size)+' 篇笔记。\n保留本地原文，不会覆盖已有笔记。RC2 仅迁移标题、正文、更新时间和网页链接。'))return statusText('已取消导入')
  const apply=async()=>{
   if(dirty)return statusText('状态已变化，请重新导入。')
   const incoming=recheckCopies(sourceIds?planCopies(rows,false):candidates,approved)
   for(const {note} of incoming){await persist(note);notes.unshift(note);count++}
   el('filter').selectedIndex=0;el('search').value='';if(count){notes.sort((a,b)=>b.time-a.time);openNote(incoming[0].note)}else list()
   window.dispatchEvent(new Event('portable-change'))
   statusText('已导入 '+count+' 篇，跳过 '+(batch.length-count)+' 篇笔记')
  }
  if(navigator.locks)await navigator.locks.request('suiye:memory',apply)
  else await apply()
 }catch{list();statusText('导入失败，已新增 '+count+' 篇。请检查格式、大小或空间')}
}
el('copy').onclick=()=>copy(review.answer)
el('append').onclick=()=>{
 if(!proseOnly(body.value+'\n\n## AI 整理').endsWith('## AI 整理')){
  diag('edit.blocked',{reason:'fence'});el('warning').textContent='文末代码块未闭合，请先补齐围栏，再重新生成。';return
 }
 if(stale()||!safeAnswer(body.value,body.value+'\n\n## AI 整理\n'+review.answer,review.answer))return;change(body.value+'\n\n## AI 整理\n'+review.answer);el('actions').hidden=true;save()}
el('replace').onclick=()=>{
 if(!wrongTarget()&&protectedEdit(body.value,review.a,review.b)){el('warning').textContent='原文摘录和围栏代码受保护。';return}
 if(wrongTarget()||!safeAnswer(body.value,body.value.slice(0,review.a)+review.answer+body.value.slice(review.b),review.answer))return
 change(body.value.slice(0,review.a)+review.answer+body.value.slice(review.b));save();el('actions').hidden=true
}
el('create').onclick=async()=>{const r=review;if(dirty&&!await save())return;if(r&&r===review)create(make('AI 整理 · '+title.value,r.answer))}
// A durable destination allows retries to inspect the actual committed note,
 // even when the previous worker disappeared before removing the queue entry.
function alreadyCaptured(item){
 if(!item.destination)return false
 const raw=NoteDB.getItem(prefix+item.destination)
 if(!raw)return false
 const target=parseStoredNote(raw,item.destination)
 if(!target)throw Error('目标记录损坏')
 return target.clips?.some(c=>c.id===item.id)
}
function sameSource(item){
 if(!item.source||item.source.limited)return false
 const id=sourceIdentity(item.source.url)
 if(current.clips?.some(c=>c.limitedSource===id))return false
 return [...sources(current,false).keys()].some(url=>sourceIdentity(url)===id)
}
function capture(item){
 if(!item.destination&&notes.some(n=>n.clips?.some(c=>c.id===item.id)&&versions.get(prefix+n.id)===NoteDB.getItem(prefix+n.id))){
  statusText('此摘录已处理，未重复添加');return true
 }
 if(!item.source)return create({...make(item.title,item.body),id:item.destination||crypto.randomUUID(),clips:[{id:item.id,time:item.time}]})
 const {name,url}=item.source
 const existing=sources(current,false),same=sameSource(item)
 const fresh=current.id.startsWith('demo')||item.newNote
 if(!fresh&&!item.approved&&!same&&existing.size>0)return false
 const label=!fresh&&same?'同页':name.replace(/[\[\]\r\n]/g,' ')
 const block=clipMarkdown(label,url,item.body)
 const clip={id:item.id,time:item.time,...clipMetadata(item)}
 if(item.source.limited)clip.limitedSource=sourceIdentity(url)
 if(fresh)return create({...make(item.title,block),id:item.destination||crypto.randomUUID(),clips:[clip]})
 const a=body.selectionStart,b=body.selectionEnd,top=body.scrollTop
 change(body.value+(body.value?'\n\n---\n\n':'')+block,[...(current.clips||[]),clip])
 body.setSelectionRange(a,b);body.scrollTop=top
 if(!dirty)statusText('✓ 已追加到《'+(current.title||'无标题笔记')+'》')
 return true
}
function waiting(message){
 el('notice').textContent=message
 el('inbox').hidden=!message
 return false
}
async function receive(manual=false){
 const data=store.getKeys?await store.get((await store.getKeys()).filter(k=>k!=='suiyeDaily'&&k!==diagnostics.key)):await store.get(null)
 const win=chrome.windows?(await chrome.windows.getCurrent()).id:null
 const tab=chrome.tabs?.getCurrent?await chrome.tabs.getCurrent():null
 // The shared lock is held by load(). Consume only this window's verified targets.
 let held=0,savedTitle=''
 for(const [k,item] of Object.entries(data).filter(([,n])=>n?.pinned&&n.windowId===win).sort((a,b)=>a[1].time-b[1].time)){
  const id=item.target
  if(k!==item.id||!id||typeof id!=='string'||typeof item.body!=='string'||!item.body.trim()||
     typeof item.source?.name!=='string'||!validSource(item.source.url)||item.source.limited&&!item.approved){
   held++;continue
  }
  try{
   await writeCapture(id,item,quotes,()=>{
    const key=prefix+id
    window.dispatchEvent(new StorageEvent('storage',{key,newValue:NoteDB.getItem(key)}))
   })
   window.dispatchEvent(new Event('note-saved'))
   savedTitle=notes.find(n=>n.id===id)?.title||'无标题笔记'
   if(item.auto)await navigator.locks.request('suiye-target:'+win,async()=>{
    const chosen='chosen:'+win,seed='auto:'+win,s=chrome.storage.session
    const state=await s.get([chosen,seed])
    if(!state[chosen])await s.set({[chosen]:id})
    if(state[seed]===id)await s.remove(seed)
   })
   await store.remove(k);diag('queue.saved',{op:item.diagOp})
  }catch{held++;diag('queue.fail',{op:item.diagOp,reason:'target'})}
 }
 if(savedTitle){
  statusText('已保存至《'+savedTitle+'》')
  if(!held&&!Object.values(data).some(n=>n?.pinned&&n.windowId!==win))await chrome.action.setBadgeText({text:''})
 }
 // Compatibility with pre-0.8 unpinned entries.
 const queued=Object.values(data).filter(n=>!n?.pinned&&typeof n?.body==='string'&&typeof n.id==='string').sort((a,b)=>a.time-b.time)
 const windows=queued.some(n=>n.windowId!=null&&n.windowId!==win)?await chrome.windows.getAll():[]
 const own=n=>n.windowId==null||n.windowId===win
 const orphaned=queued.filter(n=>!own(n)&&!windows.some(w=>w.id===n.windowId))
 const items=queued.filter(own).concat(manual?orphaned:[])
 for(const [i,n] of items.entries()){
  const left=(items.length-i)+' 条摘录待处理'
  if(!await save())return waiting(left+'，请先处理保存问题')
  if(alreadyCaptured(n)||(!n.destination&&n.target&&alreadyCaptured({...n,destination:n.target}))){await store.remove(n.id);continue}
  const mismatch=n.confirmTarget||(n.windowId!=null&&n.windowId!==win)||(n.receiverId!=null&&n.receiverId!==tab?.id)
  if(mismatch&&!manual){diag('queue.window',{op:n.diagOp});return waiting(left+'，请核对目标窗口和笔记')}
  if(!n.target&&!mismatch){n.target=current.id;await store.set({[n.id]:n})}
  if(n.source?.limited&&!manual){diag('queue.pending',{op:n.diagOp,reason:'limited'});return waiting(left+'，链接参数已过滤，请核对来源')}
  if(manual&&(mismatch||!n.source||n.source.limited||n.target!==current.id||(!sameSource(n)&&sources(current,false).size))){
   const append=confirm((!own(n)?'原窗口已关闭。':'')+(n.source?.limited?'参数已过滤，可能无法返回原文：'+n.source.url+'\n':'')+'将「'+n.body.slice(0,46)+'」追加到《'+(current.title||'无标题笔记')+'》？取消可选择新建。')
   if(!append&&!confirm('新建笔记保存此摘录？取消将留在待处理列表。'))return waiting(left)
   n.newNote=!append;n.approved=true;n.target=current.id;n.confirmTarget=false;n.windowId=win;n.receiverId=tab?.id
  }
  if(n.target!==current.id)return waiting(left+'，请确认归属或重试')
  const fresh=!n.source||current.id.startsWith('demo')||n.newNote
  n.destination=fresh?crypto.randomUUID():current.id
  await store.set({[n.id]:n})
  if(n.target!==current.id||dirty||!capture(n)||!await save()||!alreadyCaptured(n))return waiting(left+'，请确认归属或重试')
  await store.remove(n.id);diag('queue.saved',{op:n.diagOp})
 }
 if(!manual&&orphaned.length)return waiting(orphaned.length+' 条来自已关闭窗口，请核对目标笔记')
 waiting(held?held+' 条摘录待核对，请打开侧栏处理':'')
 return true
}
try{
 notes=NoteDB.keys().filter(k=>k.startsWith(prefix)).map(k=>{const raw=NoteDB.getItem(k);versions.set(k,raw);return parseStoredNote(raw,k.slice(prefix.length))}).filter(n=>n&&!n.deletedAt).sort((a,b)=>b.time-a.time)
 examples.forEach(([title,body],i)=>{const id='demo'+i;if(!versions.has(prefix+id))notes.push({id,title,body,time:-i})})
 if(!notes.length)notes.push(make())
 openNote(notes.find(n=>n.id===location.hash.slice(1))||notes.find(n=>n.id===NoteDB.getItem(activeKey))||notes[0],false)
 restoreDraft()
 if(location.hash.startsWith('#ref='))setTimeout(followHash,0)
 if([...versions].some(([k,v])=>!parseStoredNote(v,k.slice(prefix.length))))statusText('有损坏记录已跳过，原始数据已保留')
 if(store){
  const automatic=captureScanner(()=>receive(false))
  const load=(manual=false)=>(manual?navigator.locks.request('suiye-capture',()=>receive(true)):automatic())
   .catch(()=>waiting('摘录未完成，请检查存储空间'))
  watchCaptures(()=>load(),450)
  let workspaceWindow
  let workspaceId
  chrome.tabs.getCurrent().then(tab=>{workspaceWindow=tab?.windowId;workspaceId=tab?.id})
  chrome.tabs.onAttached.addListener((id,info)=>{if(id===workspaceId)workspaceWindow=info.newWindowId})
  el('retryClip').onclick=()=>load(true)
  chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
   const {receiver,type,windowId}=msg
   if(workspaceWindow===windowId&&handleReceipt(msg,sender,reply,id=>{
    const key=prefix+id
    window.dispatchEvent(new StorageEvent('storage',{key,newValue:NoteDB.getItem(key)}))
   }))return true
   if(type==='collectWorkspace'&&sender.id===chrome.runtime.id&&workspaceWindow===windowId){
    load().then(reply)
    return true
   }
   if(!receiver||sender.id!==chrome.runtime.id)return
   chrome.tabs.getCurrent().then(tab=>{if(tab.id===receiver)load().then(reply)})
   return true
  })
  load();if(!location.hash.startsWith('#ref='))history.replaceState(null,'',location.pathname)
 }
}catch(e){statusText('本地数据无法读取，请检查浏览器设置');console.error(e)}






// External appends are never silently written over an open editor.
window.addEventListener('storage',e=>{
 if(e.key?.startsWith('suiye.folder.v1.')){drawCatalog();return}
 if(e.key?.startsWith('suiye.project.v1.')){list();return}
 if(!e.key?.startsWith(prefix))return
 if(!e.newValue){
  if(NoteDB.getItem(e.key)===null){
   if(e.key===prefix+current.id){el('syncNote').hidden=false;statusText('其他窗口已删除此笔记，请另存当前内容')}
   else{versions.delete(e.key);notes=notes.filter(n=>prefix+n.id!==e.key);list()}
   updateTrash()
  }
  return
 }
 if(NoteDB.getItem(e.key)!==e.newValue)return
 const n=parseStoredNote(e.newValue,e.key.slice(prefix.length))
 if(!n){statusText('笔记数据异常，已保留当前内容');return}
 if(n.deletedAt||versions.get(e.key)?.includes('"deletedAt"'))setTimeout(updateTrash,0)
 const old=notes.find(x=>x.id===n.id)
 if(old===current){
  if(versions.get(e.key)===e.newValue)return
  if(!dirty&&!busy&&!review&&!pending&&!composing&&absorbPanel(e.newValue)){
   statusText('已同步侧栏追加内容');return
  }
  if(n.sideRevision&&n.sideRevision!==old.sideRevision&&!n.deletedAt&&!dirty&&!busy&&!review&&!pending&&!composing&&!body.canUndo()&&body.selectionStart===body.selectionEnd&&!document.querySelector('dialog[open]')&&mode===0){
   const y=body.scrollTop,pos=Math.min(body.selectionStart,n.body.length)
   versions.set(e.key,e.newValue);notes.splice(notes.indexOf(old),1,n);current=n
   title.value=n.title;body.load(n.body,n.clips);body.setSelectionRange(pos,pos);body.scrollTop=y
   el('syncNote').hidden=true;list();render();statusText('已同步侧栏修改');return
  }
  if(review?.target)refreshActions()
  statusText('其他页面已更新，重新载入可查看')
  el('syncNote').hidden=false
  return
 }
 if(old)notes.splice(notes.indexOf(old),1)
 if(!n.deletedAt)notes.unshift(n)
 versions.set(e.key,e.newValue);list()
})
el('syncNote').onclick=()=>{
 if(dirty){statusText('请先另存未保存修改');el('rescue').hidden=false;return}
 diag('sync.reload');location.reload()
}

// Freeze the displayed revisions before confirmation. Recheck under each note lock.
function refreshPurge(){
 const select=el('purgeTarget'),old=select.value
 select.replaceChildren()
 for(const k of NoteDB.keys()){
  if(!k.startsWith(prefix))continue
  const n=parseStoredNote(NoteDB.getItem(k),k.slice(prefix.length))
  if(n?.deletedAt&&prefix+n.id===k&&n.id!==current?.id)
   select.add(new Option((n.title||'无标题笔记')+' · '+new Date(n.deletedAt).toLocaleString(),k))
 }
 if([...select.options].some(o=>o.value===old))select.value=old
 el('purgeOptions').hidden=!select.length
}
el('recycleTab').addEventListener('click',refreshPurge)
el('vault').addEventListener('close',()=>{el('purgeOptions').open=false})
async function purge(all){
 const select=el('purgeTarget')
 const batch=[...(all?select.options:select.selectedOptions)].map(o=>[o.value,NoteDB.getItem(o.value)])
 if(!batch.length||!confirm('永久删除'+(all?'全部 '+batch.length+' 篇笔记':'「'+select.selectedOptions[0].text+'」')+'？不可撤销。保留编号与删除时间以防旧备份误恢复。历史快照、已导出文件及独立记忆仍保留。'))return
 el('purgeOne').disabled=el('purgeAll').disabled=true
 let count=0,failed=0,cleanupFailed=0
 try{
  const copies=new Map()
  for(const key of NoteDB.keys()){
   if(!key.startsWith('suiye.recovery.side.'))continue
   const id=key.slice('suiye.recovery.side.'.length,key.lastIndexOf('.'))
   if(!copies.has(id))copies.set(id,[])
   copies.get(id).push(key)
  }
  for(const [k,raw] of batch){
   const id=k.slice(prefix.length)
   const before=count
   await navigator.locks.request('suiye:memory',()=>navigator.locks.request('suiye:note:'+id,async()=>{
    if(!raw||!k.startsWith(prefix)||id===current?.id||NoteDB.getItem(k)!==raw)return
    const n=parseStoredNote(raw,id)
    if(!n?.deletedAt||n.id!==id)return
    const when=Date.now()
    if(!validIdentity(id))throw Error('无法记录删除身份')
    for(const source of lineage(n,true))protectDeleted(source,when)
    await NoteDB.write(k,null)
    versions.delete(k);count++
    localStorage.removeItem('suiye.pin.'+id)
    localStorage.removeItem('suiye.project.v1.'+id)
    for(const key of copies.get(id)||[])localStorage.removeItem(key)
   })).catch(()=>{
    if(count===before)failed++
    else cleanupFailed++
   })
  }
 }catch{statusText('部分记录无法清理，请核对回收站')}
 finally{
  el('purgeOne').disabled=el('purgeAll').disabled=false
  updateTrash()
  if(el('vault').open){
   el('safety').click();el('recycleTab').click()
   el('vaultMsg').textContent='已永久删除 '+count+' 篇，跳过 '+(batch.length-count-failed)+' 篇'+
    (failed?'，失败 '+failed+' 篇':'')+(count<batch.length?'，请检查存储空间或笔记状态后重试。':'')+
    (cleanupFailed?'，另有 '+cleanupFailed+' 篇附属记录未清理完毕。':'')
  }
 }
}
el('clearProtection').onclick=async()=>{
 if(!confirm('清除后旧备份可能重新导入已删除笔记。确定清除所有删除保护记录？'))return
 try{await navigator.locks.request('suiye:memory',()=>{
  for(const k of NoteDB.keys())if(k.startsWith(deletionKey))localStorage.removeItem(k)
  el('vaultMsg').textContent='已清除删除保护记录'
 })}catch{el('vaultMsg').textContent='未能完成清理，请重试'}
}
el('purgeOne').onclick=()=>purge(false)
el('purgeAll').onclick=()=>purge(true)
for(const name of ['Font','Size','Tint']){
 const control=el('reader'+name),key='suiye.reader.'+name
 const apply=async()=>{
  const custom=!!control.value&&control.value!=='system'
  document.body.classList.toggle('custom'+name,custom)
  document.body.style.setProperty('--reader-'+name.toLowerCase(),control.value+(name==='Size'?'px':''))
  window.dispatchEvent(new Event('resize'))
 }
 try{
  const value=NoteDB.getItem(key)
  if([...control.options].some(o=>o.value===value))control.value=value
 }catch{}
 if(name==='Size'){
  const size=control.cloneNode(true)
  size.id='quickSize';size.title='阅读字号';size.setAttribute('aria-label','阅读字号')
  size.options[0].textContent='Aa';size.value=control.value
  el('more').before(size)
  size.onchange=()=>{control.value=size.value;control.dispatchEvent(new Event('change'))}
  window.addEventListener('storage',e=>{
   if(e.key===key){control.value=e.newValue||'';size.value=control.value;apply()}
  })
  control.addEventListener('change',()=>size.value=control.value)
 }
 apply()
 control.onchange=()=>{
  apply()
  try{localStorage.setItem(key,control.value)}catch{el('vaultMsg').textContent='外观只在本次打开期间生效'}
 }
}
{
 const sync=el('syncSize')
 sync.checked=NoteDB.getItem('suiye.reader.Sync')!=='off'
 sync.onchange=()=>{try{localStorage.setItem('suiye.reader.Sync',sync.checked?'on':'off')}catch{sync.checked=!sync.checked;statusText('外观保存失败')}}
 for(const name of ['Spacing','Width']){
  const control=el('reading'+name),k='suiye.reader.'+name
  const apply=()=>document.body.style.setProperty('--reading-'+name.toLowerCase(),control.value+(name==='Width'?'px':''))
  const saved=NoteDB.getItem(k)
  if([...control.options].some(o=>o.value===saved))control.value=saved
  apply()
  control.onchange=()=>{apply();try{localStorage.setItem(k,control.value)}catch{statusText('本次外观未记住')}}
 }
}
WorkspaceUI.setupDisk({statusText,serialize(full){
 const damaged=[]
 const {data,skipped}=makeBackup(full,Date.now(),crypto.randomUUID(),damaged,true)
 if(skipped||damaged.length)throw Error('partial')
 const raw=JSON.stringify(data)
 if(new Blob([raw]).size>16*1024*1024)throw Error('oversize')
 return raw
}})

el('chatMode').onclick=()=>{
 if(!setAssistantMode(false))return
 el('assistant').classList.add('chatting')
 el('analysisMode').setAttribute('aria-pressed','false')
 el('chatMode').setAttribute('aria-pressed','true')
 window.dispatchEvent(new Event('chat-selection'))
 el('chatInput').focus()
}
if(store)chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(m.type!=='chatConfig'||sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('panel.html'))return
 chrome.tabs.getCurrent().then(tab=>{
  if(tab.id===m.tab&&tab.windowId===m.windowId)reply(window.quickChat.settings())
 }).catch(()=>reply(null))
 return true
})
function localHash(ref){
 return '#ref='+encodeURIComponent(JSON.stringify([ref.id,ref.pos,ref.end||0,ref.signature]))
}
function followHash(){
 if(!location.hash.startsWith('#ref='))return
 try{
  const [id,pos,end,signature]=JSON.parse(decodeURIComponent(location.hash.slice(5)))
  if(typeof id==='string'&&Number.isSafeInteger(pos)&&Number.isSafeInteger(end)&&pos>=-1&&end>=0&&(!end||end>pos)&&window.quickChat.locate({id,pos,end,signature}))return
 }catch{}
 statusText('本地引用已变化、不可用或存在未保存修改，请核对原笔记')
}
window.addEventListener('hashchange',followHash)
window.addEventListener('reader-target',e=>{e.detail.id=current?.id})
window.addEventListener('reader-clip',e=>{
 const d=e.detail
 d.result=(async()=>{
  const note=current
  if(!note||busy||pending||review||composing)return '请先结束编辑或 AI 任务'
  if(note.id!==d.noteId)return '目标笔记已切换，请重新打开阅读器'
  if(!d.text.trim()||d.text.length>128000)return '请选取 1 到 128000 字符'
  if((dirty||saving)&&!await save()||current!==note||dirty||!currentVersion()||note.body!==body.value)return '笔记已变化，请先核对正文'
  const safe=s=>s.replace(/[\\[\]<>!*_~#|&\x60]/g,'\\$&')
  const block='> 本地摘录 · '+safe(d.name)+'\n> '+safe(d.text).replace(/\n/g,'\n> ')
  const next=body.value+(body.value?'\n\n':'')+block
  if(!proseOnly(next).endsWith(block))return '请先闭合笔记中的代码围栏'
  const addition=block+(d.thought.trim()?'\n\n我的想法：'+encodeThought(safe(d.thought.trim())):'')
  const offset=next.length-block.length
  const matches=()=>current===note&&body.value.startsWith(addition,offset)
  d.retry=async()=>{
   if(!matches())return '正文或笔记已变化，请关闭阅读器核对，未重复追加'
   if(!await save()||dirty||!matches()||!currentVersion()||!note.body.startsWith(addition,offset))
    return '摘录已写入编辑区，保存未确认。请检查可用空间后重试保存，或关闭后导出正文。'
   return ''
  }
  change(next.slice(0,offset)+addition)
  return d.retry()
 })()
})
window.quickChat={
 link(ref){return location.href.split('#')[0]+localHash(ref)},
 context(){return {unsaved:dirty||composing||!!saving,id:current?.id||'',title:title.value||'无标题笔记',length:body.selectionEnd-body.selectionStart}},
 local(kind,label){
  if(!current||!currentVersion()||composing||current.body!==body.value)return
  const s=body.value
  if(kind==='link'&&s)return {ref:{id:current.id,pos:-1,end:0,signature:anchorHint(current.id,s)}}
  let from=0,to=s.length
  if(kind==='selection'){from=body.selectionStart;to=body.selectionEnd}
  if(kind==='section'||kind==='paragraph'){
   let bounds
   try{bounds=kind==='section'?sectionBounds(s,body.selectionStart):locateEdit('paragraph')}catch{return}
   if(!bounds)return
   from=bounds.from;to=bounds.to
  }
  const text=s.slice(from,to),id=current.id
  if(!text.trim()||text.length>24000)return
  const name=label+' · '+(current.title||'未命名').slice(0,60)
  return {kind:'local:'+kind+':'+id+':'+from+':'+to,text,label:name,ref:{id,pos:from,end:to,label:name,signature:anchorHint(id,text),sourceGroup:localStorage.getItem('suiye.project.v1.'+id)||''}}
 },
 notes:()=>notes.filter(n=>n.time>0).map(({id,title})=>({id,title})),
 locate(ref){
  const n=notes.find(n=>n.id===ref.id)
  if(!n||busy||pending||review||dirty||composing||versions.get(prefix+n.id)!==NoteDB.getItem(prefix+n.id))return false
  const text=ref.end?n.body.slice(ref.pos,ref.end):ref.pos<0?n.body:quotes(n.body).find(m=>m.index===ref.pos)?.[0]
  if(!text||anchorHint(n.id,text)!==ref.signature)return false
  if(n!==current&&!openNote(n,false))return false
  mode=0;view();body.locate(Math.max(0,ref.pos))
  if(ref.end)body.setSelectionRange(ref.pos,ref.end)
  return true
 },
 task(id,text){
  if(id==='edit'){
   if(!setAssistantMode(true))return
   el('editQuestion').value=text;updateEditHint();el('editQuestion').focus()
  }else if(setAssistantMode(false))preview(id)
 },
 suggest(answer){
  if(dirty||busy||pending||review||composing)return '请先保存笔记或结束当前任务'
  try{
   const target=locateEdit(body.selectionStart===body.selectionEnd?'insert':'selection')
   if(setAssistantMode(true))showSuggestion({note:current,epoch,original:body.value,a:body.selectionStart,b:body.selectionEnd,target,task:'基于当前材料重新整理',op:diagnostics.op()},answer)
   return ''
  }catch(e){return e.message}
 },
 settings(){
  const p=providers.get(activeVendor)
  const url=activeVendor==='qwen'&&activeSpace?'https://'+activeSpace+'.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions':p.url
  return {url,model:p.model,key:token}
 },
 material(kind){
  if(!currentVersion())return ''
  if(kind==='section'||kind==='paragraph')return reuseMaterial(kind)
  if(kind==='selection')return body.value.slice(body.selectionStart,body.selectionEnd)
  return kind==='quotes'?reuseMaterial('quotes'):body.value
 },
 async createFromAnswer(text){
  const note=current
  if(dirty&&!await save()||current!==note)return statusText("笔记状态已变化，请重新核对")
  if(busy||review||pending||composing||!safeAnswer('',text,text))return statusText('请先结束编辑任务或核对回答中的来源')
  create(make('AI 整理 · '+(current.title||'无标题笔记'),text))
 },
 remember(text){memoryStore.draft(text)},
 insert(text){
  const next=body.value+'\n\n## AI 整理\n'+text
  if(composing||busy||review?.target||!el('syncNote').hidden||!safeAnswer(body.value,next,text)||
    !proseOnly(body.value+'\n\n## AI 整理').endsWith('## AI 整理'))return false
  change(next);return true
 },
 preview(text,kind){
  openReuse(kind||scopeKinds[range.selectedIndex],'custom',text)
 }
}

function currentVersion(){const k=prefix+current.id;return NoteDB.getItem(k)===(versions.get(k)??null)}
