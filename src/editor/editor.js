const card=el('assistant'),grip=el('grip')
const narrow=matchMedia('(max-width:1000px)')
function layoutPreference(k,v){
 try{
  if(v===undefined)return localStorage.getItem('suiye.ui.'+k)
  localStorage.setItem('suiye.ui.'+k,String(v))
 }catch{}
}
const compactLibrary=matchMedia('(max-width:620px)')
function showLibrary(open,save=true){
 const key=compactLibrary.matches?'mobileLibrary':'library'
 if(open===undefined)open=(layoutPreference(key)??(compactLibrary.matches?'0':'1'))==='1'
 el('library').hidden=!open
 document.body.classList.toggle('libraryClosed',!open)
 const toggle=el('toggleLibrary')
 toggle.setAttribute('aria-expanded',String(open))
 toggle.title=open?'收起笔记栏':'展开笔记栏'
 toggle.setAttribute('aria-label',toggle.title);toggle.title+=' (Alt+B)'
 toggle.textContent=open?'◧':'☰ 笔记'
 if(save)layoutPreference(key,Number(open))
}
showLibrary(undefined,false)
compactLibrary.addEventListener('change',()=>showLibrary(undefined,false))
el('toggleLibrary').onclick=()=>{
 showLibrary(true)
 el('closeLibrary').focus()
}
el('closeLibrary').onclick=()=>{showLibrary(false);el('toggleLibrary').focus()}
let preferred=Number(layoutPreference('width'))||350
function resizeCard(px){
 const max=Math.max(304,Math.min(650,innerWidth-(narrow.matches?28:Math.max(0,el("library").offsetWidth)+440)))
 const width=Math.min(max,Math.max(304,px))
 document.body.style.setProperty('--ai',width+'px')
 grip.setAttribute('aria-valuemin',304);grip.setAttribute('aria-valuemax',max)
 grip.setAttribute('aria-valuenow',width)
 return width
}
function setZen(on){
 document.body.classList.toggle('zen',on)
 el('zen').textContent=on?'退出专注':'专注'
 el('zen').setAttribute('aria-pressed',String(on))
}
el('zen').onclick=()=>setZen(!document.body.classList.contains('zen'))
function showCard(open,save=true){
 if(open&&document.body.classList.contains('zen'))setZen(false)
 card.hidden=!open
 document.body.classList.toggle('focus',!open)
 if(open&&document.getElementById('docIndex')?.hidden===false&&getComputedStyle(el('docIndex')).position==='absolute')treeMode(false,false)
 el('assist').hidden=open
 el('assist').setAttribute('aria-expanded',String(open))
 if(save)layoutPreference(narrow.matches?'overlay':'open',Number(open))
}
function restoreCard(){
 const saved=layoutPreference(narrow.matches?'overlay':'open')
 showCard(!narrow.matches&&saved==='1',false)
 resizeCard(preferred)
}
restoreCard()
window.addEventListener('resize',()=>resizeCard(preferred))
narrow.addEventListener('change',()=>{
 // Keep an open drawer visible when moving to the desktop layout.
 if(!narrow.matches&&!card.hidden)resizeCard(preferred)
 else restoreCard()
})
el('assist').onclick=()=>{showCard(true);el('hideAI').focus()}
el('hideAI').onclick=()=>{showCard(false);el('assist').focus()}
let dragStart,dragWidth
grip.onpointerdown=e=>{
 if(e.button!==0)return
 dragStart=e.clientX;dragWidth=Number(grip.getAttribute('aria-valuenow'))
 grip.setPointerCapture(e.pointerId)
}
grip.onpointermove=e=>{
 if(grip.hasPointerCapture(e.pointerId))preferred=resizeCard(dragWidth+dragStart-e.clientX)
}
grip.onlostpointercapture=()=>layoutPreference('width',preferred)
grip.ondblclick=()=>{preferred=resizeCard(350);layoutPreference('width',preferred)}
grip.onkeydown=e=>{
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return
 e.preventDefault();preferred=resizeCard(preferred+(e.key==='ArrowLeft'?20:-20));layoutPreference('width',preferred)
}
const editorActions=editingCommands(body,change,scope,statusText,save)
const {inline,linesAction,codeBlock,insertTable,insertLink,editorShortcut,listKind}=editorActions
function showInsert(open){
 el('insertMenu').hidden=!open
 el('more').setAttribute('aria-expanded',String(open))
}
el('more').onclick=()=>showInsert(el('insertMenu').hidden)
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.extras'))showInsert(false)})
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.isComposing||dialog.open||el('sourceDialog').open||el('memoryDialog').open)return
 if(!el('insertMenu').hidden){showInsert(false);el('more').focus()}
 else setZen(false)
})
const workspaceTools=mountTools(el('format'),el('body'),editorActions,quotes,statusText,el('insertMenu'),()=>showInsert(false))
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.repeat||!e.altKey||e.code!=='KeyB'||document.querySelector('dialog[open]')||document.body.classList.contains('zen'))return
 e.preventDefault()
 el(el('library').hidden?'toggleLibrary':'closeLibrary').click()
})

const libGrip=el('libGrip')
let libWidth=Number(layoutPreference('libraryWidth'))||240
function resizeLibrary(px,save=false){
 const max=Math.max(200,Math.min(420,innerWidth-(innerWidth>1000&&!card.hidden?770:440)))
 const width=Math.round(Math.max(200,Math.min(max,px)))
 document.body.style.setProperty('--library-width',width+'px')
 for(const [k,v] of Object.entries({min:200,max,now:width}))libGrip.setAttribute('aria-value'+k,String(v))
 if(save){libWidth=width;layoutPreference('libraryWidth',width)}
}
libGrip.onpointerdown=e=>{e.preventDefault();libGrip.setPointerCapture(e.pointerId)}
libGrip.onpointermove=e=>{if(libGrip.hasPointerCapture(e.pointerId))resizeLibrary(e.clientX)}
libGrip.onlostpointercapture=()=>resizeLibrary(Number(libGrip.getAttribute('aria-valuenow')),true)
libGrip.ondblclick=()=>resizeLibrary(240,true)
libGrip.onkeydown=e=>{
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return
 e.preventDefault();resizeLibrary(libWidth+(e.key==='ArrowLeft'?-20:20),true)
}
window.addEventListener('resize',()=>resizeLibrary(libWidth))
resizeLibrary(libWidth)
