// Native dialogs share the same extension-only store on both surfaces.
function promptCenter(use,filter=''){
 if(document.querySelector('dialog[open]'))return false
 const {d,f,field,out,submit}=PromptStore.form()
 d.id='promptCenter'
 d.querySelector('strong').textContent=use?'选择提示词':'提示词中心'
 const editor=document.createElement('section')
 editor.innerHTML='<input type="search" placeholder="搜索名称或正文" aria-label="搜索提示词"><select aria-label="筛选分类"><option value="">全部分类</option></select><select aria-label="筛选项目"><option value="">全部项目</option></select><select aria-label="筛选状态"><option value="">全部</option><option value="favorite">★ 常用</option><option value="pending">待整理</option><option value="recent">最近使用</option></select><div class="promptRows"></div>'
 f.querySelector('header').after(editor)
 const search=editor.querySelector('input'),[cat,project,status]=editor.querySelectorAll('select'),rows=editor.lastChild
 const area=f.querySelector('textarea'),info=f.querySelector('small')
 area.readOnly=!!use
 const controls=document.createElement('div')
 controls.className='promptTools'
 area.parentNode.after(controls)
 function action(label,run){
  const b=document.createElement('button')
  b.type='button';b.textContent=label;b.onclick=run;controls.append(b);return b
 }
 const add=action('＋ 新建',()=>choose(null))
 const original=action('查看原文',()=>{
  const preview=document.createElement('dialog')
  preview.className='promptBox'
  const text=document.createElement('textarea')
  text.readOnly=true;text.rows=10;text.value=item.original
  const back=document.createElement('button')
  back.textContent='返回';back.onclick=()=>preview.close()
  preview.onclose=()=>preview.remove()
  preview.append(text,back);document.body.append(preview);preview.showModal()
 })
 const restore=action('恢复原文',()=>{area.value=item.original;dirty=true})
 const copy=action('复制',async()=>{try{await navigator.clipboard.writeText(area.value);out.textContent='已复制'}catch{out.textContent='复制失败，请手动复制'}})
 const remove=action('删除',async()=>{
  if(!item||!confirm('删除提示词《'+item.name+'》？'))return
  if(f.inert)return
  f.inert=true
  try{await PromptStore.change(item,null);dirty=false;refresh();choose(null)}catch(e){out.textContent=e.message}
  finally{f.inert=false}
 })
 const flags=document.createElement('div')
 flags.className='promptFlags'
 flags.innerHTML='<label><input type="checkbox" name="favorite">常用</label><label><input type="checkbox" name="pending">待整理</label>'
 controls.before(flags)
 for(const c of PromptStore.categories)cat.add(new Option(c,c))
 status.value=filter
 let item=null,dirty=false,items=[],visible=[],limit=50
 const discard=()=>!dirty||confirm('放弃尚未保存的提示词修改？')
 function choose(p){
  if(!discard())return
  item=p;dirty=false;out.textContent=''
  field('label').value=p?.name||''
  field('category').value=p?.category||'未分类'
  field('project').value=p?.project||''
  for(const k of ['pending','favorite'])field(k).checked=!!p?.[k]
  area.value=p?.prompt||''
  info.textContent=[p?.source?.url&&new URL(p.source.url).hostname,p?.updatedAt&&'更新 '+new Date(p.updatedAt).toLocaleString(),p?.uses&&'调用 '+p.uses+' 次'].filter(Boolean).join(' · ')
  if(p?.createdAt)info.append(' · 创建 '+new Date(p.createdAt).toLocaleDateString())
  if(p?.lastUsed)info.append(' · 最近调用 '+new Date(p.lastUsed).toLocaleDateString())
  if(p?.source?.url){
   const link=document.createElement('a')
   link.href=p.source.url;link.textContent=' 查看来源 ↗';link.target='_blank';link.rel='noopener noreferrer'
   info.append(link)
  }
  original.hidden=!p?.original;restore.hidden=!p?.original||!!use;remove.hidden=!p||!!use
  submit.disabled=!!use&&!p
  for(const b of rows.children)b.setAttribute('aria-pressed',String(b.dataset.key===p?.id))
 }
 function draw(){
  const query=search.value.trim().toLowerCase()
  visible=items.filter(p=>(!cat.value||cat.value===(p.category||'未分类'))&&(!project.value||project.value===p.project)&&
    (!status.value||(status.value==='recent'?p.lastUsed:p[status.value]))&&
    (!query||p.name.toLowerCase().includes(query)||p.prompt.toLowerCase().includes(query)))
  visible.sort((a,b)=>status.value==='recent'?(b.lastUsed||0)-(a.lastUsed||0):
   Number(!!b.favorite)-Number(!!a.favorite)||(b.lastUsed||b.updatedAt||0)-(a.lastUsed||a.updatedAt||0))
  rows.replaceChildren()
  for(const p of visible.slice(0,limit)){
   const b=document.createElement('button')
   b.type='button';b.dataset.key=p.id;b.textContent=(p.favorite?'★ ':'')+p.name+(p.pending?' · 待整理':'')
   b.setAttribute('aria-pressed',String(item?.id===p.id));b.onclick=()=>choose(p);rows.append(b)
  }
  if(!visible.length)rows.textContent='暂无匹配提示词'
  if(visible.length>limit){
   const more=document.createElement('button')
   more.type='button';more.textContent='查看更多';more.onclick=()=>{limit+=50;draw()};rows.append(more)
  }
 }
 function refresh(){
  items=PromptStore.list()
  const names=new Set([...PromptStore.projects(),...items.map(p=>p.project).filter(Boolean)])
  for(const select of [project,field('project')]){
   const existing=new Set(Array.from(select.options,o=>o.value))
   for(const x of names)if(!existing.has(x))select.add(new Option(x,x))
  }
  draw()
 }
 for(const node of [search,cat,project,status])node.oninput=()=>{
  limit=50;draw();if(!dirty)choose(visible[0]||null)
 }
 f.oninput=e=>{if(!editor.contains(e.target)&&!use)dirty=true}
 f.onkeydown=e=>{if(e.target===search&&e.key==='Enter')e.preventDefault()}
 d.oncancel=e=>{if(f.inert||!discard())e.preventDefault()}
 for(const b of f.querySelectorAll('header button,footer [type=button]'))b.onclick=()=>{if(discard())d.close()}
 if(use){
  flags.hidden=add.hidden=true
  for(const k of ['label','category','project'])field(k).disabled=true
 }
 submit.textContent=use?'插入草稿':'保存修改'
 f.onsubmit=async e=>{
  e.preventDefault()
  if(f.inert||submit.disabled)return
  f.inert=true;submit.disabled=true
  try{
   if(use){
    if(!item||PromptStore.read(item.id)?.raw!==item.raw)throw Error('提示词已变化，请重新选择')
    if(!use(item.prompt))return
    d.close()
    await PromptStore.touch(item)
    return
   }
   const id=await PromptStore.change(item,{name:field('label').value,prompt:area.value,category:field('category').value,project:field('project').value,favorite:field('favorite').checked,pending:field('pending').checked})
   dirty=false;refresh();choose(PromptStore.read(id));out.textContent='已保存'
  }catch(e){out.textContent=e.message}
  finally{f.inert=false;submit.disabled=false}
 }
 refresh();choose(visible[0]||null)
 document.body.append(d);d.showModal();search.focus()
 return true
}
document.addEventListener('click',e=>{
 if(e.target.closest?.('#promptHub'))promptCenter()
})
