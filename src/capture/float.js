;(()=>{
 if(globalThis.stopSuiye)return
 const sensitive=()=>Array.from(document.querySelectorAll('input[type=password],[autocomplete*="cc-" i],[autocomplete~="one-time-code" i],[autocomplete~="current-password" i],[autocomplete~="new-password" i]')).some(field=>field.getClientRects().length>0)||/\/(login|signin|sign-in|checkout|payment|banking|password|reset-password|oauth|mfa)(\/|$)/i.test(location.pathname)
 if(sensitive()||!/^https?:$/.test(location.protocol))return
 const host=document.createElement('div'),root=host.attachShadow({mode:'closed'})
 host.style.cssText='all:initial;position:fixed;z-index:2147483647;display:none'
 root.innerHTML='<style>:host{color-scheme:light}section{font:14px system-ui;color:#312e46;background:white;box-shadow:0 3px 18px #27204c32;border:1px solid #dedbef;padding:4px;border-radius:12px;max-width:min(390px,90vw);overflow-wrap:anywhere}button{border:0;color:inherit;background:white;font:inherit;cursor:pointer;padding:7px 11px;border-radius:8px}button:hover{background:#eeeaff}button:first-child{background:#6249c5;color:white}</style><section role="toolbar" aria-label="随页摘录"></section>'
 const box=root.querySelector('section'),control=new AbortController(),signal=control.signal
 document.documentElement.append(host)
 let timer,seq=0,text='',rect,busy=false
 function hide(){clearTimeout(timer);host.style.display='none';box.replaceChildren();text='';seq++}
 function place(){
  host.style.display='block'
  const w=host.offsetWidth,h=host.offsetHeight
  host.style.left=Math.max(4,Math.min(rect.left,innerWidth-w-6))+'px'
  host.style.top=Math.max(4,Math.min(rect.top>h+6?rect.top-h-6:rect.bottom+6,innerHeight-h-5))+'px'
 }
 function button(label,run){
  const b=document.createElement('button');b.type='button';b.textContent=label
  b.onmousedown=e=>e.preventDefault()
  b.onclick=e=>{if(e.isTrusted&&!busy){if(sensitive())return hide();run()}}
  box.append(b)
 }
 function toast(label,id){
  box.replaceChildren(label)
  if(id)button('撤销',()=>request({type:'undoSelection',id},r=>toast(r?'已撤销':'内容已变化，请到笔记核对')))
  place();timer=setTimeout(hide,id?5000:2400)
 }
 async function request(msg,done){
  const n=seq;busy=true;clearTimeout(timer)
  try{const result=await chrome.runtime.sendMessage(msg);if(n===seq)done(result)}
  catch{if(n===seq)toast('操作未完成，请在侧栏核对')}
  finally{busy=false}
 }
 function save(withThought=false){
  request({type:'selection',text,withThought},r=>{
   if(r?.cancelled){hide();return}
   if(r===null||r===undefined){box.prepend('保存失败，请重试');place();return}
   toast(r?.saved?'✓ 已保存至《'+(r.title||'无标题笔记')+'》':r?'✓ 已保存':'已排队，请在侧栏核对',r?.id)
  })
 }
 function selection(){
  if(busy)return
  hide()
  if(globalThis.suiyeDoc!==location.href)delete globalThis.suiyeDoc
  const sel=getSelection()
  if(!sel?.rangeCount||sel.isCollapsed||document.activeElement?.matches('input,textarea')||document.activeElement?.closest("form")||
   [sel.anchorNode,sel.focusNode].some(n=>{
    const node=n?.nodeType===1?n:n?.parentElement
    return node?.closest('input,textarea,form')||node?.isContentEditable&&globalThis.suiyeDoc!==location.href
   })||sensitive())return
  text=sel.toString().trim()
  if(!text)return
  rect=sel.getRangeAt(0).getBoundingClientRect()
  button('＋ 摘录',()=>save());button('写想法',()=>save(true))
  button('问 AI',()=>request({type:'askSelected',text},ok=>toast(ok===true?'已放入侧栏，未发送':ok==='full'?'材料已满，请缩短选区':'未确认接收，请到侧栏核对')))
  button('存提示词',()=>text.length>5000?toast('超过 5000 字符，未保存'):request({type:'saveWebPrompt',text},ok=>toast(ok?'请在侧栏确认保存':'侧栏未接收，请关闭弹窗后重试')))
  place()
 }
 // Hit test only trusted clicks. Never insert a private annotation into the page.
 let press
 document.addEventListener('mousedown',e=>{press=e.isTrusted?[e.clientX,e.clientY]:null},{signal})
 document.addEventListener('click',e=>{
  if(!e.isTrusted||e.button!==0||busy||sensitive()||!press||Math.hypot(e.clientX-press[0],e.clientY-press[1])>4||
     e.target===host||e.target.closest('a,button,input,textarea,select,[contenteditable]:not([contenteditable="false" i])'))return
  const p=document.caretPositionFromPoint?.(e.clientX,e.clientY)
  if(!p)return
  for(const name of ['suiye-live','suiye-page']){
   for(const r of CSS.highlights?.get(name)||[]){
    if(!r.isPointInRange?.(p.offsetNode,p.offset)||![...r.getClientRects()].some(b=>e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom))continue
    const quote=r.toString().trim()
    if(!quote||quote.length>128000)return
    rect=r.getBoundingClientRect()
    request({type:'inspectHighlight',quote},ok=>{
     if(!ok)toast('请到侧栏「本页摘录」查看想法')
    })
    return
   }
  }
 },{signal})
 document.addEventListener('mouseup',e=>{if(e.isTrusted&&e.button===0&&e.target!==host)selection()},{signal,capture:true})
 document.addEventListener('pointerup',e=>{
  if(e.isTrusted&&e.pointerType==='touch'&&e.target!==host)selection()
 },{signal,capture:true})
 document.addEventListener('keyup',e=>{if(e.key==='Escape')hide();else if(e.isTrusted&&e.shiftKey&&e.key.startsWith('Arrow'))selection()},{signal})
 window.addEventListener('scroll',hide,{signal,capture:true})
 window.addEventListener('resize',hide,{signal})
 globalThis.suiyeSensitive=sensitive
 chrome.runtime.sendMessage({type:'revisitReady'}).catch(()=>{})
 globalThis.stopSuiye=()=>{CSS.highlights?.delete('suiye-page');CSS.highlights?.delete('suiye-live');globalThis.suiyeLive?.clear()
  globalThis.suiyeLiveStyle?.remove();globalThis.suiyePageStyle?.remove()
  delete globalThis.suiyeDoc
  delete globalThis.suiyeSensitive
  control.abort();hide();host.remove();delete globalThis.stopSuiye}
})()
