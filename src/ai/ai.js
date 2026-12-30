// Only audited HTTPS endpoints. Model IDs never participate in URL construction.
const providers=new Map(Array.from(providerDefaults,([id,p])=>[id,{...p}]))
const vendor=el('vendor'),modelId=el('modelId')
let activeVendor='deepseek',activeSpace='',authorizing=false,configEpoch=0
for(const [id,p] of providers)vendor.add(new Option(p.name,id))
function apiMessage(message=''){
 el('apiError').textContent=message
 el('apiError').hidden=!message
}
const workspace=el('qwenSpace')
function endpoint(id){
 const w=workspace.value.trim()
 if(id!=='qwen'||!w)return providers.get(id).url
 if(!/^[a-z0-9][a-z0-9-]{0,62}$/i.test(w))return ''
 return 'https://'+w+'.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions'
}
function reusableKey(){
 return vendor.value===activeVendor&&(activeVendor!=='qwen'||workspace.value.trim()===activeSpace)?token:''
}
function destination(){
 const url=endpoint(vendor.value)
 el('destination').textContent=url?'发送至 '+new URL(url).host+' · 使用个人额度，可能计费。切换服务商或空间需填新密钥，确认后生效。':'请检查北京工作空间 ID'
}
workspace.oninput=()=>{key.value='';key.placeholder=reusableKey()?'已配置，留空沿用当前密钥':'请重新输入 API Key';destination()}
function displayProvider(id){
 const p=providers.get(id)
 vendor.value=id
 modelId.value=p.model
 modelId.placeholder='填写可用的模型 ID'
 key.value=''
 key.placeholder=reusableKey()?'已配置，留空沿用当前密钥':'输入 '+p.name+' API Key'
 el('workspaceRow').hidden=id!=='qwen'
 destination()
 apiMessage()
}
vendor.onchange=()=>displayProvider(vendor.value)
function showProvider(){
 el("windowShare").checked=!!windowAI.active
 configEpoch++;workspace.value=activeSpace
 displayProvider(activeVendor)
 el('model').textContent=providers.get(activeVendor).name+' ⚙'
}
showProvider()
function openReuse(type,id,custom,target,direct=false){
 if(busy){statusText('正在生成，可先停止当前请求');return}
 if(review?.target&&!target){el('warning').textContent='请先接受或拒绝当前修改建议。';return}
 const text=target?.material??reuseMaterial(type),items=quotes(text)
 if(/data:image\//i.test(text)){statusText('含内嵌图片，请选择纯文字发送');return}
 const label=target?.label??{full:'全文（含标题）',quotes:'引用流（含出处）',selection:'选中片段',paragraph:'当前段落',section:'当前章节',body:'当前正文'}[type]
 const sourceCount=new Set(items.filter(m=>validSource(m[2])).map(m=>{return sourceIdentity(m[2])})).size
 pending={target,note:current,text,type,label,title:title.value,original:body.value,a:body.selectionStart,b:body.selectionEnd,
  range:type==='selection'?1:type==='quotes'?2:0,epoch,clips:items.length,sources:sourceCount}
 prepareMemories(pending)
 el('composer').hidden=false
 el('aiHeading').textContent=target?'AI 修改预览':'AI 任务预览'
 el('confirm').textContent='确认发送'
 recipe.disabled=!!target
 el('materialInfo').textContent=label+' · '+text.length.toLocaleString()+' 字符 · 材料约 '+Math.ceil(text.length-(text.match(/[\x00-\x7f]/g)?.length||0)*0.75)+' tokens（粗估，发送及回复可能计费）'+(target?'':' · '+items.length+' 条摘录 · '+sourceCount+' 个摘录来源')
 el('managePrompt').open=false
 feedback('')
 loadRecipes(id||(type==='quotes'?'digest':'reading'))
 pickRecipe()
 if(custom){instruction.value=custom;updatePacket()}
 showProvider()
 dialog.showModal()
 dialog.scrollTop=0
 // The direct button uses the same validated request, including permission and stale checks.
 const expanded=target ? editLost&&el('editScope').value==='auto'&&target.kind!=='selection' : analysisLost&&type==='body'
 if(direct&&!expanded&&reusableKey()&&!el('confirm').disabled&&packet.textContent.length<=12000&&
    !suspectAnnotation(text)&&target?.kind!=='document'&&validPacket())void submitPrepared()
 else if(expanded)feedback('选区已取消，发送范围扩大，请核对预览。')
 else if(direct)feedback('请核对材料、范围和服务设置，再确认发送。')
}
function preview(task){
 if(task==='润色文字'){
  if(!setAssistantMode(true))return
  el('editScope').value='selection';updateEditHint()
  return startEdit(null,editPresets[0][1])
 }
 openReuse(scopeKinds[range.selectedIndex],task)
}
el('model').onclick=()=>{
 pending=null;el('composer').hidden=true;el('aiHeading').textContent='AI 服务设置'
 showProvider()
 el('confirm').textContent='本页使用';el('confirm').disabled=false
 dialog.showModal()
}
el('forgetKey').onclick=async()=>{configEpoch++;token='';if(windowAI.active)await windowAI.publish(null);key.value='';key.placeholder='密钥已清除'}
dialog.onclose=()=>{
 if(dialog.open)return // A queued close event belongs to the previous preview.
 workspace.value=activeSpace;displayProvider(activeVendor)
 el('memoryChoices').replaceChildren();key.value='';pending=null;packet.textContent='';instruction.value=''
 el('confirm').textContent='确认发送'
}
el('cancel').onclick=()=>dialog.close()
let running=null
function cancelAI(){
 running?.abort()
 running=null;busy=false;el('stop').hidden=true
 result.textContent='已停止生成'
}
el('stop').onclick=cancelAI
for(const [name,id] of [['✧ 提炼要点','brief'],['☷ 整理大纲','outline'],['◎ 思考题','questions'],['☑ 提取待办','tasks'],['⇄ 来源对比','compare']])
 button(el('tasks'),name,()=>preview(id))
el('openSkills').onclick=()=>preview('reading')
el('send').onclick=()=>openReuse(scopeKinds[range.selectedIndex],'custom',el('question').value.trim()||'总结这段笔记')
el('resetTask').onclick=()=>{
 if((busy||review||el('question').value||el('editQuestion').value)&&!confirm('结束本次任务并清空临时结果和问题？已写入笔记的内容会保留。'))return
 if(busy)cancelAI()
 review=null;el('assistant').classList.remove('priorAnalysis');result.textContent='';el('question').value='';el('editQuestion').value='';el('actions').hidden=true;scope()
}
el('confirm').onclick=submitPrepared
async function submitPrepared(){
 apiMessage()
 if(pending&&!currentVersion()){apiMessage('笔记已在其他窗口修改或删除，请重新载入');return}
 if(authorizing||!dialog.open||pending&&!validPacket())return
 if(pending&&['paragraph','section'].includes(pending.type)&&pending.text!==reuseMaterial(pending.type)){apiMessage('段落或章节已变化，请重新选择');return}
 const id=vendor.value,p=providers.get(id),model=modelId.value.trim()
 if(!p||!model||/[\s\x00-\x1f]/.test(model)){apiMessage('请填写有效的模型 ID');modelId.focus();return}
 if(!key.value.trim()&&!reusableKey()){key.placeholder='请先填写密钥';key.focus();return}
 const url=endpoint(id)
 if(!url){apiMessage('工作空间 ID 无效');return}
 const secret=key.value.trim()||reusableKey(),session=configEpoch,space=id==='qwen'?workspace.value.trim():'',share=el('windowShare').checked
 const original=pending,previewText=packet.textContent
 if(id!=='deepseek'&&globalThis.chrome?.permissions){
  authorizing=true
  const fields=[vendor,modelId,workspace,key,el('windowShare'),el('forgetKey'),el('confirm')]
  fields.forEach(f=>f.disabled=true)
  let allowed=false
  try{
   allowed=await chrome.permissions.request({origins:[new URL(url).origin+'/*']})
  }catch{}finally{
   authorizing=false
   fields.forEach(f=>f.disabled=false)
  }
  if(session!==configEpoch||endpoint(id)!==url||!dialog.open||pending!==original||vendor.value!==id||modelId.value.trim()!==model)return
  if(!allowed){apiMessage('未获得目标域名的访问权限，未发送内容。');return}
  if(pending&&(!currentVersion()||!validPacket()||previewText!==packet.textContent)){apiMessage('内容已变化，请重新确认');return}
 }
 if(share||windowAI.active){
  const fields=[vendor,modelId,workspace,key,el('windowShare'),el('forgetKey'),el('confirm')]
  authorizing=sharingNow=true
  fields.forEach(f=>f.disabled=true)
  try{await windowAI.publish(share?{id,model,url,key:secret,space}:null)}
  catch{apiMessage('窗口共享失败，请重试');return}
  finally{authorizing=sharingNow=false;fields.forEach(f=>f.disabled=false)}
  const v=windowAI.active
  if((share?(!v||v.key!==secret||v.url!==url||v.model!==model||v.id!==id):!!v)||vendor.value!==id||endpoint(id)!==url||modelId.value.trim()!==model||!dialog.open||pending!==original||pending&&(!validPacket()||previewText!==packet.textContent)){apiMessage('配置或内容已变化，请重新确认');return}
 }
 token=secret;activeVendor=id;activeSpace=space;p.model=model
 el('model').textContent=p.name+' ⚙'
 el('model').title=p.name+' · '+model+' · 服务设置'
 dialog.close();if(!pending||busy)return
 const request=pending
 if(request.note!==current||request.epoch!==epoch||request.original!==body.value){
  result.textContent='笔记已变化，请重新预览';el('actions').hidden=true;return
 }
 const {note,system,user}=request
 if(/data:image\//i.test(system+user)){statusText('含内嵌图片，请选择纯文字发送');return}
 if(card.hidden)showCard(true,false)
 review=null;refreshActions()
 setAssistantMode(!!request.target)
 el('assistant').classList.remove('priorAnalysis')
 busy=true;el('actions').hidden=true;result.textContent='正在整理…'
 const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),90000)
 running=controller;el('stop').hidden=false
 request.op=diagnostics.op()
 const info={op:request.op,provider:id,model:diagnostics.model(model),
  scope:request.target?'edit':request.type==='full'?'body':request.type,
  target:request.target?.kind,count:request.text.length}
 const started=performance.now()
 let outcome='ai.network'
 diag('ai.send',info)
 try{
 const r=await fetch(url,{method:'POST',redirect:'error',credentials:'omit',signal:controller.signal,
 headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
 body:JSON.stringify({model,messages:[{role:'system',content:system},{role:'user',content:user}]})})
 if(!r.ok){outcome='ai.http';info.status=r.status}
 else outcome='ai.invalid'
 if(!r.ok){
  const help={401:'请打开服务设置，检查 API Key。',403:'请检查工作空间和模型访问权限。',404:'请检查服务设置中的模型 ID。',429:'请稍后重试，或检查服务商额度及频率限制。'}
  throw Error(p.name+' 请求失败（'+r.status+'） · '+(help[r.status]||(r.status>=500?'服务暂时异常，请稍后重试。':'请检查模型与请求内容。')))
 }
 const choice=(await r.json()).choices?.[0]
 if(request.target&&choice?.finish_reason&&choice.finish_reason!=='stop')throw Error('模型未完整生成建议，请缩小范围后再试。')
 const answer=choice?.message?.content
 if(typeof answer!=='string'||!answer.trim())throw Error('未收到有效内容')
 outcome='ai.ok'
 if(running===controller&&current===note&&request.epoch===epoch){if(request.target){showSuggestion(request,answer);return}
 review={...request,answer};refreshActions();result.innerHTML=renderMd(answer)
 for(const box of result.querySelectorAll('input'))box.disabled=true
 result.scrollTop=0
 el('actions').hidden=false}
 }catch(e){if(running===controller&&current===note&&request.epoch===epoch)result.textContent=e.name==='AbortError'?'请求超时':outcome==='ai.network'?'连接失败，请检查网络和服务设置。':e.name==='SyntaxError'?'响应格式异常，请稍后重试。':e.message}
 finally{
  diag(controller.signal.aborted?(running===controller?'ai.timeout':'ai.abort'):outcome,{...info,ms:Math.round(performance.now()-started)})
  if(running===controller){running=null;busy=false;el('stop').hidden=true}clearTimeout(timer)}
}





el('analysisDirect').onclick=()=>{
 if(busy||dialog.open||review?.target||composing||el('send').disabled)return
 openReuse(scopeKinds[range.selectedIndex],'custom',el('question').value.trim()||'总结这段笔记',null,true)
}
function taskMenus(){
 const mine=savedRecipes()
 for(const edit of [false,true]){
  const s=el(edit?'editTemplate':'analysisTemplate'),field=el(edit?'editQuestion':'question')
  const items=edit?mine:[...recipes.filter(r=>!['polish','custom'].includes(r.id)),...mine]
  s.replaceChildren(new Option(edit?'我的编辑任务':'选择任务并修改提示词',''))
  for(const r of items)s.add(new Option(r.name,r.id))
  s.onchange=()=>{
   const r=items.find(x=>x.id===s.value)
   if(r){field.value=r.prompt;field.focus()}
   s.selectedIndex=0
  }
  el(edit?'saveEditTask':'saveAnalysisTask').onclick=()=>{
   const promptText=field.value.trim()
   if(!promptText||promptText.length>12000){el('warning').textContent='请填写 1–12000 字的要求';return}
   const name=window.prompt('另存为个人提示词，可在任务模板中管理（最多 36 字）')?.trim()
   if(!name)return
   if(name.length>36){el('warning').textContent='名称最多 36 字';return}
   try{
    localStorage.setItem(storedPrefix+crypto.randomUUID(),JSON.stringify({name,prompt:promptText}))
    taskMenus();el('warning').textContent='已保存个人任务'
   }catch{el('warning').textContent='保存失败，请检查可用空间'}
  }
 }
}
taskMenus()
window.addEventListener('storage',e=>{if(e.key?.startsWith(storedPrefix))taskMenus()})
dialog.addEventListener('close',taskMenus)

let inheritedAI=false,sharingNow=false
window.addEventListener('window-ai',({detail:v})=>{
 if(!v&&!inheritedAI)return
 inheritedAI=!!v
 configEpoch++
 token=v?.key||''
 if(v){activeVendor=v.id;activeSpace=v.space||'';providers.get(v.id).model=v.model}
 if(!dialog.open)showProvider()
 else if(!sharingNow){key.value='';dialog.close();statusText('窗口配置已更改，请重新打开设置')}
})
windowAI.refresh()
