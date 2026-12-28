const sourceManager=(()=>{
 const panel=el('sourceDialog'),form=el('sourceForm'),error=el('sourceError')
 const text=el('quoteText'),address=el('sourceUrl'),label=el('sourceLabel')
 let target,editing,draft
 function update(){
  const quote=!editing&&!!text.value.trim()
  el('quoteField').hidden=!!editing
  el('cancelLinkEdit').hidden=!editing
  el('sourceTitle').textContent=editing?'编辑关联网页':'添加与管理来源'
  el('saveSource').textContent=editing?'保存修改':quote?'追加摘录':'关联网页'
  el('sourceHint').textContent=editing?'只修改关联链接，正文中的摘录及出处保持不变。':
   quote?'原文和来源将追加到正文末尾，可撤销。':'留空只关联网页，填写原文后将追加摘录。'
  error.textContent=''
 }
 function list(){
  const links=target.sourceLinks||[],box=el('savedLinks')
  box.replaceChildren()
  el('linkManager').hidden=!links.length
  el('quoteOriginHint').hidden=!quotes(target.body).length
  for(const item of links){
   if(!validSource(item.url))continue
   const row=document.createElement('div'),name=document.createElement('span')
   name.textContent=item.name+' · '+new URL(item.url).hostname
   name.title=item.url;row.append(name)
   const editLink=button(row,editing===item?'编辑中':'编辑',()=>begin(item))
   const unlink=button(row,'移除',event=>{
    event.preventDefault()
    remove(target,item)
   })
   editLink.disabled=unlink.disabled=!!editing
   box.append(row)
  }
 }
 function begin(item){
  draft=[address.value,label.value,text.value]
  editing=item;address.value=item.url;label.value=item.name;text.value=''
  update();list();address.focus()
 }
 function open(item){
  target=current;editing=null;draft=null;form.reset()
  el('sourceHelp').open=false
  if(item)begin(item)
  else{update();list()}
  panel.showModal();address.focus()
 }
 function validTarget(note,item){
  if(note!==current||item&&!note.sourceLinks?.includes(item)||
     NoteDB.getItem(prefix+note.id)!==(versions.get(prefix+note.id)??null)){
   const msg='笔记或关联链接已变化，请重新载入后核对。'
   if(panel.open)error.textContent=msg
   else statusText(msg)
   return false
  }
  return true
 }
 async function remove(note,item){
  if(!validTarget(note,item)||!confirm('移除关联链接「'+item.name+'」？正文和摘录将保留。'))return
  note.sourceLinks=note.sourceLinks.filter(l=>l!==item)
  edit()
  if(panel.open)list()
  if(await save()&&current===note)statusText('已移除关联链接，正文未改动')
 }
 el('cancelLinkEdit').onclick=()=>{
  editing=null
  address.value=draft[0];label.value=draft[1];text.value=draft[2]
  update();list();address.focus()
 }
 el('addSource').onclick=()=>open()
 el('closeSource').onclick=()=>panel.close()
 form.oninput=update
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!panel.open||!validTarget(target,editing))return
  if(!validSource(address.value)){error.textContent='请输入有效的 HTTP 或 HTTPS 网页地址，不能包含账户或密码。';return}
  let clean
  try{clean=captureUrl(address.value)}catch(e){error.textContent=e.message;return}
  if(clean.limited&&!confirm('路径编码异常或部分参数已过滤，可能无法返回原文。使用以下地址？\n'+clean.url))return
  const note=target,url=clean.url
  const name=label.value.replace(/[\[\]\r\n]/g,' ').trim()||new URL(url).hostname
  let message
  if(editing||!text.value.trim()){
   const links=note.sourceLinks||[]
   if(links.some(l=>l!==editing&&l.url===url)||(editing?.url!==url&&sources(note,false).has(url))){
    error.textContent='此网页已关联当前笔记。';return
   }
   note.sourceLinks=editing?links.map(l=>l===editing?{name,url}:l):[...links,{name,url}]
   message=editing?'已更新关联网页':'已关联网页'
   edit()
  }else{
   const block=clipMarkdown(name,url,text.value)
   const before=body.value?body.value+'\n\n---\n\n':''
   const next=before+block
   if(!quotes(next).some(m=>m.index===before.length)){
    error.textContent='请先闭合笔记末尾的代码块，再添加摘录。';return
   }
   mode=0
   change(next,[...(note.clips||[]),{id:crypto.randomUUID(),time:Date.now(),hint:anchorHint(url,text.value),...(clean.limited?{limitedSource:sourceIdentity(url)}:{})}])
   lastClip=quotes(next).length-1
   body.locate(before.length)
   message='已追加摘录'
  }
  panel.close()
  if(await save()&&current===note)statusText('✓ '+message)
 }
 return {open,remove}
})()
