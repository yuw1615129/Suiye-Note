// RC2 content.js — Markdown renderer
  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function findLinkEnd(s, from) {
    var depth = 0, i;
    for (i = from; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') { if (depth === 0) return i; depth--; }
    }
    return -1;
  }
  // 修复：查找 ** 闭合对，跳过属于 ***（加粗+斜体边界）的前两颗星——
  // 原 indexOf 在 `**bold *ital***` 上命中 12-13 的边界星，把加粗提前截断
  function findBoldEnd(s, from) {
    var j = from, k;
    while (j < s.length) {
      k = s.indexOf('**', j);
      if (k === -1) return -1;
      if (s[k + 2] !== '*') return k;
      j = k + 1;
    }
    return -1;
  }

  // Keep offsets stable for outline jumps and source extraction.
  function proseOnly(text){
    let fence=''
    return text.split('\n').map(line=>{
      const next=nextFence(line,fence)
      if(!next&&!fence)return line
      fence=next
      return ' '.repeat(line.length)
    }).join('\n')
  }
  function nextFence(line,active){
    const lead=line.match(/^\s*(\x60{3,}|~{3,})(.*)$/)
    if(!lead)return active
    if(!active)return lead[1]
    return lead[1][0]===active[0]&&lead[1].length>=active.length&&!lead[2].trim()?'':active
  }
  function toPlainText(md){
    let inside=''
    const out=[],node=document.createElement('div')
    for(const line of md.split('\n')){
      const next=nextFence(line,inside)
      if(next!==inside){inside=next;continue}
      if(inside){out.push(line);continue}
      node.innerHTML=inlineFmt(line.replace(NoteFormat.alignment,'').replace(/^#{1,6} |^> ?/,''))
      for(const link of node.querySelectorAll('a'))link.append(' ('+link.getAttribute('href')+')')
      out.push(node.textContent)
    }
    return out.join('\n')
  }
  function cells(line){
    return line.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(cell=>cell.trim().replace(/\\\|/g,'|'))
  }
  function renderTable(rows,layout){
    const attrs=new Map(),width=rows[0].length
    if(layout&&width<=32&&rows.length*width<=5000){
      for(const entry of layout.split(';')){
        const [r,c,h,w]=entry.split(',').map(Number)
        if(!h||!w||c+w>width||r+h>rows.length)continue
        const area=[]
        check:for(let y=r;y<r+h;y++)for(let x=c;x<c+w;x++){
          const key=y*width+x
          if(attrs.has(key)||((x!==c||y!==r)&&rows[y][x]))break check
          area.push(key)
        }
        if(area.length!==h*w)continue
        for(const k of area)attrs.set(k,null)
        attrs.set(area[0],' rowspan="'+h+'" colspan="'+w+'"')
      }
    }
    const cross=Array.from(attrs.entries()).some(([k,v])=>k<width&&v&&!v.startsWith(' rowspan="1"'))
    return '<div class="md-table"><table>'+(cross?'<tbody>':'<thead>')+rows.map((row,r)=>{
      const tag=r?'td':'th'
      const body=row.map((cell,c)=>{
        const attr=attrs.get(r*width+c)
        if(attr===null)return ''
        const content=cell.split(/(子表 \d+<!--slot:[a-f0-9]{32}:\d+-->)/).map(part=>{
          const slot=part.match(/^(子表 \d+)<!--slot:([a-f0-9]{32}:\d+)-->$/)
          return slot?'<span data-slot="'+slot[2]+'">'+slot[1]+'</span>':inlineFmt(part)
        }).join('')
        return '<'+tag+(attr||'')+'>'+content+'</'+tag+'>'
      }).join('')
      return '<tr>'+body+'</tr>'+(!r&&!cross?'</thead><tbody>':'')
    }).join('')+'</tbody></table></div>'
  }
  function attachTables(html){
    const template=document.createElement('template')
    template.innerHTML=html
    const root=template.content
    const slots=new Map(Array.from(root.querySelectorAll('[data-slot]'),n=>[n.dataset.slot,n]))
    for(const label of root.querySelectorAll('[data-child]')){
      const slot=slots.get(label.dataset.child)
      let table=label.nextElementSibling
      while(table?.style.height==='8px')table=table.nextElementSibling
      if(slot&&table?.classList.contains('md-table')&&!table.contains(slot)){
        slot.replaceWith(table);label.remove();slots.delete(label.dataset.child)
      }
    }
    return template.innerHTML
  }

  /* ============================================================
   *  Markdown 渲染（预览区）
   * ============================================================ */
  // V1.8.6.5 协议白名单（P0.5-20）：拦截 javascript:/data: 等可执行协议
  function safeUrl(u) {
    var s = String(u || '').trim();
    return /^(https?:\/\/|mailto:)/i.test(s) ? s : '';
  }
  function inlineFmt(s) {
    var out = '', i = 0, c, cEnd, cb, cp, bEnd, iEnd;
    while (i < s.length) {
      c = s[i];
      if(c==='<'&&s.startsWith('<span style="',i)){
        const item=NoteFormat.parts(s.slice(i,s.indexOf("</span>",i)+7))[0]
        if(item&&item.start===0){out+=NoteFormat.renderItem(item);i+=item.end;continue}
      }
      if (c === '`') {
        cEnd = s.indexOf('`', i + 1);
        if (cEnd !== -1) {
          out += '<code class="nb-inline-code">' + escHtml(s.slice(i + 1, cEnd)) + '</code>';
          i = cEnd + 1; continue;
        }
      }
      if(s.startsWith('***',i)){
        const end=s.indexOf('***',i+3)
        if(end>i+3){out+='<strong><em>'+inlineFmt(s.slice(i+3,end))+'</em></strong>';i=end+3;continue}
      }
      if (c === '~' && s[i+1] === '~') {
        var stop = s.indexOf('~~', i+2);
        if (stop > i+2) {
          out += '<del>' + inlineFmt(s.slice(i+2,stop)) + '</del>';
          i = stop+2; continue;
        }
      }
      if(c==='!'&&s[i+1]==='['){
        const close=s.indexOf('](',i+2)
        if(close>=0&&(cp=findLinkEnd(s,close+2))!==-1){
          const url=s.slice(close+2,cp),alt=escHtml(s.slice(i+2,close)||'图片')
          if(/^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/i.test(url)){
            out+='<img class="noteVisual" style="max-width:100%" alt="'+alt+'" src="'+url+'">'
            i=cp+1;continue
          }
          if(/^https?:\/\/[^\s]+$/i.test(url)&&URL.canParse(url)){
            out+='<button type="button" class="remoteImage" data-src="'+escHtml(url)+'" data-alt="'+alt+'">加载外部图片 · '+alt+'</button>'
            i=cp+1;continue
          }
        }
      }
      if (c === '[') {
        cb = s.indexOf(']', i);
        if (cb !== -1 && s[cb + 1] === '(') {
          cp = findLinkEnd(s, cb + 2);
          if (cp !== -1) {
            var u = safeUrl(s.slice(cb + 2, cp));
            if (u) {
              out += '<a href="' + escHtml(u) + '" target="_blank" rel="noopener" class="nb-link">' +
                     escHtml(s.slice(i + 1, cb)) + '</a>';
            } else {
              out += escHtml(s.slice(i, cp + 1));
            }
            i = cp + 1; continue;
          }
        }
      }
      if (c === '*' && s[i + 1] === '*') {
        bEnd = findBoldEnd(s, i + 2);
        if (bEnd !== -1) { out += '<strong>' + inlineFmt(s.slice(i + 2, bEnd)) + '</strong>'; i = bEnd + 2; continue; }
      }
      if (c === '*' && s[i + 1] !== '*') {
        // 修复：闭合星须为「孤星」（跳过 ** 成对记号），*foo **bar** baz* 不再被拆成三个 <em>
        var iScan = i + 1;
        iEnd = -1;
        while (iScan < s.length) {
          if (s[iScan] === '*' && s[iScan + 1] === '*') { iScan += 2; continue; }
          if (s[iScan] === '*') { iEnd = iScan; break; }
          iScan++;
        }
        if (iEnd !== -1) { out += '<em>' + inlineBold(s.slice(i + 1, iEnd)) + '</em>'; i = iEnd + 1; continue; }
      }
      out += escHtml(c);
      i++;
    }
    return out;
  }

  // 修复：*斜体* 内嵌 **加粗** 的两段式渲染（先剥 ** 对，非粗段回 inlineFmt；
  // 解决原单扫描把 *foo **bar** baz* 拆成 <em>foo </em>**bar**<em> baz</em> 的错位）
  function inlineBold(s) {
    var out = '', i = 0, be, nx;
    while (i < s.length) {
      if (s[i] === '*' && s[i + 1] === '*') {
        be = findBoldEnd(s, i + 2);
        if (be !== -1) { out += '<strong>' + inlineFmt(s.slice(i + 2, be)) + '</strong>'; i = be + 2; continue; }
      }
      nx = s.indexOf('**', i);
      if (nx === -1) { out += inlineFmt(s.slice(i)); break; }
      out += inlineFmt(s.slice(i, nx));
      i = nx;
    }
    return out;
  }

// Only these exact, editor-generated attributes are eligible for rendering.
const NoteFormat=(()=>{
 const span=/<span style="((?:color:#[a-f0-9]{6};)?(?:background-color:#[a-f0-9]{6};)?(?:font-size:(?:12|14|16|18|22|28)px;)?(?:text-decoration:underline;)?)"(?: title="([^"<>\r\n]{1,3000})")?>([^<\r\n]+)<\/span>/g
 const alignment=/<!--align:(left|center|right|justify)-->$/
 function parts(line){
  return Array.from(line.matchAll(span),m=>{
   const end=m.index+m[0].length,stop=end-7
   const title=(m[2]||'').replace(/&quot;/g,'"').replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&amp;/g,'&')
   return {start:m.index,from:stop-m[3].length,to:stop,end,style:m[1],title,text:m[3]}
  })
 }
 function styled(text,style,title){
  const attrs=title?' title="'+escHtml(title)+'"':''
  return '<span style="'+style+'"'+attrs+'>'+text+'</span>'
 }
 function renderItem(item){
  const comment=item.title?'<small class="localComment">批注 · '+escHtml(item.title)+'</small>':''
  return styled(inlineFmt(item.text),item.style,item.title)+comment
 }
 function clean(text){
  if(!text.includes('<'))return text
  return text.replace(/<!--(?:merge:[0-9,;]+|(?:slot|child):[a-f0-9]{32}:\d+)-->/g,'').replace(span,(_m,_css,_title,content)=>content).replace(/<!--align:(left|center|right|justify)-->/g,'')
 }
 return {parts,styled,alignment,renderItem,clean}
})()
  function renderMd(src,thoughts=false) {
    var lines = String(src || '').split('\n');
    var html = '', inCode = '', diagram=false, codeBuf = [], i, line, hm;
    const stack=[]
    function closeList(){html+='</li></'+stack.pop().tag+'>'}
    for (i = 0; i < lines.length; i++) {
      line = lines[i];
      if(!/^\s*(?:[-*+]|\d+\.)\s+/.test(line)||line.includes('|')&&lines[i+1]?.includes('|')){
        while(stack.length)closeList()
      }
      const next=nextFence(line,inCode)
      if(next!==inCode){
        if(next)diagram=line.trim().slice(next.length).trim().toLowerCase()==='mermaid'
        if(inCode){html+='<pre class="nb-code"'+(diagram?' data-mermaid':'')+'><code>'+escHtml(codeBuf.join('\n'))+'</code></pre>';codeBuf=[]}
        inCode=next
        continue
      }
      if (inCode) { codeBuf.push(line); continue; }
      if(thoughts&&/^我的想法：.+/.test(line)){
        const parts=[line.slice('我的想法：'.length)]
        while(lines[i+1]?.startsWith('想法续行：'))parts.push(lines[++i].slice('想法续行：'.length))
        html+='<details class="previewThought" open><summary>我的批注</summary>'+escHtml(parts.join('\n'))+'</details>'
        continue
      }
      const child=line.match(/^(子表 \d+)<!--child:([a-f0-9]{32}:\d+)-->$/)
      if(child){html+='<p data-child="'+child[2]+'">'+child[1]+'</p>';continue}
      const quoted=line.startsWith('>') && lines[i+1]?.startsWith('>')
      const rowText=value=>quoted?value.replace(/^>\s?/,''):value
      if(line.includes('|') && lines[i+1]?.includes('|')){
        const headers=cells(rowText(line)),rules=cells(rowText(lines[i+1]))
        if(headers.length===rules.length && rules.every(cell=>/^:?-{3,}:?$/.test(cell))){
          if(quoted)html+='<blockquote class="nb-quote">'
          const rows=[headers]
          i++
          while(lines[i+1]?.includes('|') && lines[i+1].startsWith('>')===quoted && cells(rowText(lines[i+1])).length===headers.length){
            rows.push(cells(rowText(lines[++i])))
          }
          const layout=lines[i+1]?.match(/^<!--merge:((?:\d{1,4},\d{1,2},\d{1,4},\d{1,2};?)+)-->$/)
          if(layout)i++
          html+=renderTable(rows,layout?.[1])
          if(quoted)html+='</blockquote>'
          continue
        }
      }
      const alignment=line.match(NoteFormat.alignment)
      const align=alignment?'text-align:'+alignment[1]+';':''
      if(align)line=line.slice(0,alignment.index)
      const alignAttr=align?' style="'+align+'"':''
      if (/^>\s?/.test(line)) {
        html += '<blockquote class="nb-quote"'+alignAttr+'>' + inlineFmt(line.replace(/^>\s?/, '')) + '</blockquote>';
        continue;
      }
      if (/^---+$/.test(line.trim())) { html += '<hr>'; continue; }
      hm = line.match(/^(#{1,6})\s+(.*)/);
      if (hm) {
        var lv = hm[1].length;
        html += '<h' + lv + ' class="nb-h' + lv + '"'+alignAttr+'>' + inlineFmt(hm[2]) + '</h' + lv + '>';
        continue;
      }
      if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
        const m=line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/)
        const depth=Math.min(24,Math.floor(m[1].replace(/\t/g,'  ').length/2))
        const tag=m[2].endsWith('.')?'ol':'ul'
        while(stack.length&&stack.at(-1).depth>depth)closeList()
        if(stack.at(-1)?.depth===depth&&stack.at(-1).tag!==tag)closeList()
        if(stack.at(-1)?.depth===depth)html+='</li>'
        else{
          stack.push({depth,tag})
          html+='<'+tag+(tag==='ol'?' start="'+(parseInt(m[2],10)||1)+'"':'')+'>'
        }
        const task=m[2]==='-'&&m[3].match(/^\[([ xX])\] (.*)$/)
        if(task){
          const checked=task[1]!==' '
          html+='<li class="nb-li" style="list-style:none;'+align+'"><label class="nb-todo"><input type="checkbox" data-line="'+i+'"'+(checked?' checked':'')+'><span'+(checked?' class="nb-todo-done"':'')+'>'+inlineFmt(task[2])+'</span></label>'
        }else html+='<li class="nb-li"'+alignAttr+'>'+inlineFmt(m[3])
        continue;
      }
      if (!line.trim()) { html += '<div style="height:8px"></div>'; continue; }
      html += '<p'+alignAttr+'>' + inlineFmt(line) + '</p>';
    }
    if (inCode && codeBuf.length) html += '<pre class="nb-code"><code>' + escHtml(codeBuf.join('\n')) + '</code></pre>';
    while(stack.length)closeList()
    return html.includes('data-child="')?attachTables(html):html;
  }
