// Executed in the extension's isolated world following a page context-menu action.
function pageAnchor(mode,expected,needle,context,explain=false){
 const skip=reason=>explain?{skip:reason}:null
 if(location.href!==expected)return '页面已变化，请重试'
 if(mode==='hide'){
  for(const name of ['suiye-page','suiye-live','suiye-found'])CSS.highlights?.delete(name)
  globalThis.suiyeLive?.clear()
  globalThis.suiyeHidden=expected
  return '本页高亮已隐藏，刷新后按原设置显示'
 }
 if(mode==='auto'){
  if(globalThis.suiyeHidden===expected)return
  if(!globalThis.stopSuiye||globalThis.suiyeSensitive?.()||!document.body)return
  mode='restore'
 }
 const selection=getSelection()
 const range=selection?.rangeCount?selection.getRangeAt(0):null
 const excluded='input,textarea,select,script,style,noscript,[contenteditable]:not([contenteditable="false" i]),[hidden],[aria-hidden="true"]'
 if(mode==='capture'&&(!range||range.startContainer.parentElement?.closest(excluded)||range.endContainer.parentElement?.closest(excluded)))return skip('selection')
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
 const nodes=[],chunks=[]
 const block='p,li,div,section,article,blockquote,pre,h1,h2,h3,h4,h5,h6,tr,td,th,header,footer,main,figure,figcaption'
 let size=0,start=-1,node,previous
 while((node=walker.nextNode())){
  if(!node.length||node.parentElement.closest(excluded))continue
  if(size+node.length>2000000||nodes.length>=50000)return mode==='capture'?skip('size'):'页面过长，请手动查找'
  const parent=node.parentElement.closest(block)
  if(size&&(parent!==previous||node.previousSibling?.nodeName==='BR')){
   chunks.push(' ');size++
  }
  previous=parent
  if(range&&node===range.startContainer)start=size+range.startOffset
  nodes.push({node,offset:size});chunks.push(node.data);size+=node.length
 }
 // Normalized positions map back to raw UTF-16 offsets, including block gaps.
 const raw=chunks.join('')
 const normalize=s=>s.replace(/\s+/g,' ')
 const full=normalize(raw)
 const offsets=new Uint32Array(full.length+1)
 let pos=0
 for(let i=0;i<raw.length;i++){
  if(i&&/\s/.test(raw[i])&&/\s/.test(raw[i-1]))continue
  if(i===start)start=pos
  offsets[pos++]=i
 }
 offsets[pos]=raw.length
 // Nodes are ordered by raw offset. Two lower bounds avoid walking all nodes per mark.
 function boundary(offset,end){
  let lo=0,hi=nodes.length
  while(lo<hi){
   const mid=(lo+hi)>>>1,n=nodes[mid],right=n.offset+n.node.length
   if(right<offset||(!end&&right===offset))lo=mid+1
   else hi=mid
  }
  return nodes[lo]
 }
 function span(a,b){
  const first=boundary(offsets[a],false)
  const last=boundary(offsets[b],true)
  if(!first||!last||first.offset>offsets[a]||last.offset>=offsets[b])return null
  const hit=document.createRange()
  hit.setStart(first.node,offsets[a]-first.offset)
  hit.setEnd(last.node,offsets[b]-last.offset)
  return hit
 }
 if(typeof needle==='string')needle=normalize(needle).trim()
 if(mode==='capture'){
  if(full[start]===' ')start++
  if(!needle||start<0||full.slice(start,start+needle.length)!==needle)return skip('mismatch')
  return {before:full.slice(Math.max(0,start-32),start),after:full.slice(start+needle.length,start+needle.length+32)}
 }
 if(!needle||!globalThis.Highlight||!CSS.highlights)return '当前页面不支持高亮'
 if(mode==='restore'){
  delete globalThis.suiyeHidden
  const spans=[]
  for(const value of needle){
   const text=normalize(value).trim()
   if(!text)continue
   const i=full.indexOf(text)
   if(i<0||full.indexOf(text,i+1)!==-1)continue
   const end=i+text.length
   const hit=span(i,end)
   if(hit?.getClientRects().length)spans.push(hit)
  }
  if(!globalThis.suiyePageStyle?.isConnected){
   const style=globalThis.suiyePageStyle=document.createElement('style')
   style.textContent='::highlight(suiye-page){background:#ffe899;color:#242030}'
   document.head.append(style)
  }
  CSS.highlights.set('suiye-page',new Highlight(...spans))
  return '已恢复 '+spans.length+' / '+needle.length+' 条 · 仅高亮唯一匹配'
 }
 const hits=[]
 for(let i=full.indexOf(needle);i!==-1;i=full.indexOf(needle,i+1)){
  hits.push(i)
  if(hits.length>100)return '相同文字过多，未自动定位'
 }
 const candidates=hits.length<=1?hits:hits.filter(i=>context&&(context.before||context.after)&&
  full.slice(0,i).endsWith(context.before)&&full.startsWith(context.after,i+needle.length))
 if(candidates.length!==1)return hits.length?'存在多个匹配或上下文变化，请手动核对':'未找到原文，网页可能已更新'
 const a=candidates[0],b=a+needle.length
 const r=span(a,b)
 if(!r?.getClientRects().length)return '文字不可见，请手动查找'
 const style=document.createElement('style')
 style.textContent='::highlight(suiye-found){background:#ffdf70;color:#242030}'
 document.head.append(style)
 const mark=new Highlight(r)
 CSS.highlights.set('suiye-found',mark)
 window.scrollBy({top:r.getBoundingClientRect().top-innerHeight*.4,behavior:'smooth'})
 setTimeout(()=>{style.remove();if(CSS.highlights.get('suiye-found')===mark)CSS.highlights.delete('suiye-found')},12000)
 return '已定位原文'
}
