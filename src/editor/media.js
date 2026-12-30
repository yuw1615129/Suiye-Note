// Only the isolated renderer loads Mermaid. No extension APIs or network access.
if(location.pathname==='/diagram.html'){
 mermaid.initialize({startOnLoad:false,securityLevel:'strict',htmlLabels:false,
  flowchart:{htmlLabels:false},theme:'default',maxEdges:250,suppressErrorRendering:true})
 window.addEventListener('message',async e=>{
  if(e.source!==parent||typeof e.data!=='string')return
  try{
   const {svg}=await mermaid.render('diagram',e.data)
   const doc=new DOMParser().parseFromString(svg,'image/svg+xml')
   if(doc.documentElement.localName!=='svg'||doc.querySelector('script,foreignObject,image,iframe,object'))throw Error()
   for(const node of doc.querySelectorAll('*')){
    for(const attr of [...node.attributes]){
     if(/^on/i.test(attr.name)||attr.localName==='href'&&!attr.value.startsWith('#'))node.removeAttributeNode(attr)
    }
   }
   const root=doc.documentElement
   const box=root.viewBox.baseVal
   if(box.width&&box.height){
    root.setAttribute('width',String(Math.ceil(box.width)))
    root.setAttribute('height',String(Math.ceil(box.height)))
    root.style.maxWidth='none'
   }
   parent.postMessage(new XMLSerializer().serializeToString(doc),'*')
  }catch{parent.postMessage(null,'*')}
 },{once:true})
}else{
 window.NoteMedia=(()=>{
  let queue=Promise.resolve()
  function diagram(code){
   const job=queue.then(()=>new Promise((resolve,reject)=>{
    if(!code.trim()||code.length>20000||/%%\s*\{|^\s*(---|click\s)/im.test(code))return reject(Error('请检查图表长度或移除配置和交互指令'))
    const frame=document.createElement('iframe')
    frame.style.cssText='position:fixed;left:-4000px;width:1280px;height:800px;visibility:hidden'
    frame.title='离线图表渲染'
    const timer=setTimeout(()=>finish(null),12000)
    function finish(svg){
     clearTimeout(timer);window.removeEventListener('message',receive);frame.remove()
     if(typeof svg==='string'&&svg.startsWith('<svg')&&svg.length<4000000)resolve('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg))
     else reject(Error('图表无法渲染，请检查 Mermaid 语法'))
    }
    function receive(e){if(e.source===frame.contentWindow)finish(e.data)}
    window.addEventListener('message',receive)
    frame.onload=()=>frame.contentWindow?.postMessage(code,'*')
    frame.src='diagram.html'
    document.body.append(frame)
   }))
   queue=job.catch(()=>{})
   return job
  }
  function action(parent,label,fn){
   const b=document.createElement('button')
   b.type='button';b.textContent=label;b.onclick=fn;parent.append(b)
   return b
  }
  function save(url,name){
   const a=document.createElement('a')
   a.download=name;a.href=url;a.click()
  }
  function zoom(src,title,remove){
   const d=document.createElement('dialog'),tools=document.createElement('div'),area=document.createElement('div')
   const img=new Image()
   d.className='mediaZoom';d.setAttribute('aria-label',title)
   img.alt=title;img.referrerPolicy='no-referrer';img.src=src
   let scale=100
   const percent=document.createElement('span')
   function resize(n){
    scale=Math.max(25,Math.min(400,n));percent.textContent=scale+'%'
    img.style.width=scale+'%'
   }
   action(tools,'缩小',()=>resize(scale-25));tools.append(percent)
   action(tools,'放大',()=>resize(scale+25));action(tools,'适应',()=>resize(100));resize(100)
   if(src.startsWith('data:image/svg+xml'))action(tools,'下载 SVG',()=>save(src,'图表.svg'))
   if(src.startsWith('data:'))action(tools,'下载 PNG',()=>{
    if(!img.naturalWidth)return
    const canvas=document.createElement('canvas')
    const factor=Math.min(2,4096/Math.max(img.naturalWidth,img.naturalHeight))
    canvas.width=img.naturalWidth*factor;canvas.height=img.naturalHeight*factor
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    save(canvas.toDataURL(),'笔记图片.png')
   })
   if(remove)action(tools,'移除图片',()=>{d.close();remove()})
   action(tools,'关闭',()=>d.close())
   area.append(img);d.append(tools,area);document.body.append(d)
   d.onclose=()=>d.remove();d.showModal()
  }
  async function hydrate(root,exporting=false){
   for(const pre of root.querySelectorAll('pre[data-mermaid]')){
    if(!exporting&&!pre.isConnected)return
    const code=pre.textContent
    try{
     const src=await diagram(code)
     const img=new Image()
     img.alt='Mermaid 图表';img.src=src;img.className='noteVisual';img.style.maxWidth='100%'
     if(exporting){pre.replaceWith(img);continue}
     const figure=document.createElement('figure'),tools=document.createElement('div')
     figure.className='diagramCard'
     pre.replaceWith(figure);pre.hidden=true
     figure.append(img,pre,tools)
     const toggle=action(tools,'查看源码',()=>{
      img.hidden=!img.hidden;pre.hidden=!img.hidden
      toggle.textContent=img.hidden?'查看图表':'查看源码'
     })
     action(tools,'放大图表',()=>zoom(src,img.alt))
    }catch(error){
     if(!exporting){
      const tip=document.createElement('p')
      tip.textContent=error.message;tip.className='diagramError';pre.before(tip)
     }
    }
   }
  }
  async function embedded(file){
   if(!/^image\/(png|jpeg|webp)$/i.test(file.type)||file.size>10*1024*1024)throw Error('请选择 10 MiB 内的 PNG、JPEG 或 WebP')
   const bitmap=await createImageBitmap(file)
   try{
    if(bitmap.width*bitmap.height>32000000)throw Error('图片像素过多，请缩小后重试')
    const canvas=document.createElement('canvas')
    const ratio=Math.min(1,1920/Math.max(bitmap.width,bitmap.height))
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio))
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
    const src=canvas.toDataURL('image/webp',.9)
    if(src.length>700000)throw Error('压缩后图片仍过大，请裁剪后重试')
    return '!['+(file.name||'截图').replace(/[\[\]\r\n]/g,'').slice(0,80)+']('+src+')'
   }finally{bitmap.close()}
  }
  document.addEventListener('click',e=>{
   const target=e.target
   if(target.matches('img.noteVisual')&&!e.defaultPrevented)zoom(target.src,target.alt)
   if(target.matches('button.remoteImage')){
    if(!confirm('将连接 '+new URL(target.dataset.src).hostname+' 加载图片，对方可获知你的 IP 地址。继续？'))return
    const img=new Image()
    img.alt=target.dataset.alt;img.referrerPolicy='no-referrer';img.className='noteVisual'
    img.onerror=()=>{target.textContent='加载失败，重试';img.replaceWith(target)}
    target.replaceWith(img);img.src=target.dataset.src
   }
  })
  function summary(text){
   return NoteFormat.clean(text).replace(/!\[[^\]\n]*\]\(data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/]+=*\)/gi,'[图片]')
  }
  return {hydrate,diagram,embedded,zoom,summary}
 })()
}
