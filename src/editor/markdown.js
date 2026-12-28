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
      const lead=line.match(/^\s*(`{3,}|~{3,})(.*)$/)
      if(!fence&&!lead)return line
      if(!fence)fence=lead[1]
      else if(lead&&lead[1][0]===fence[0]&&lead[1].length>=fence.length&&!lead[2].trim())fence=''
      return ' '.repeat(line.length)
    }).join('\n')
  }
  function toPlainText(md){
    let inside=false
    const out=[],node=document.createElement('div')
    for(const line of md.split('\n')){
      if(/^\s*```/.test(line)){inside=!inside;continue}
      if(inside){out.push(line);continue}
      node.innerHTML=inlineFmt(line.replace(/^#{1,4} |^> ?/,''))
      for(const link of node.querySelectorAll('a'))link.append(' ('+link.getAttribute('href')+')')
      out.push(node.textContent)
    }
    return out.join('\n')
  }
  function cells(line){
    return line.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(cell=>cell.trim().replace(/\\\|/g,'|'))
  }
  function tableRow(row,tag){
    return '<tr>'+row.map(cell=>'<'+tag+'>'+inlineFmt(cell)+'</'+tag+'>').join('')+'</tr>'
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
      if (c === '`') {
        cEnd = s.indexOf('`', i + 1);
        if (cEnd !== -1) {
          out += '<code class="nb-inline-code">' + escHtml(s.slice(i + 1, cEnd)) + '</code>';
          i = cEnd + 1; continue;
        }
      }
      if (c === '~' && s[i+1] === '~') {
        var stop = s.indexOf('~~', i+2);
        if (stop > i+2) {
          out += '<del>' + inlineFmt(s.slice(i+2,stop)) + '</del>';
          i = stop+2; continue;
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

  function renderMd(src) {
    var lines = String(src || '').split('\n');
    var html = '', inCode = false, codeBuf = [], i, line, hm;
    var olSeq = 0, olNest = -1; // 有序列表序号：连续同层递增、嵌套重计、其他行重置（主流预览行为）
    for (i = 0; i < lines.length; i++) {
      line = lines[i];
      if (/^\s*```/.test(line)) {
        if (inCode) { html += '<pre class="nb-code"><code>' + escHtml(codeBuf.join('\n')) + '</code></pre>'; codeBuf = []; inCode = false; }
        else { inCode = true; }
        continue;
      }
      if (inCode) { codeBuf.push(line); continue; }
      if(line.includes('|') && lines[i+1]?.includes('|')){
        const headers=cells(line),rules=cells(lines[i+1])
        if(headers.length===rules.length && rules.every(cell=>/^:?-{3,}:?$/.test(cell))){
          html+='<div class="md-table"><table><thead>'+tableRow(headers,'th')+'</thead><tbody>'
          i++
          while(lines[i+1]?.includes('|') && cells(lines[i+1]).length===headers.length){
            html+=tableRow(cells(lines[++i]),'td')
          }
          html+='</tbody></table></div>'
          continue
        }
      }
      // 非有序行重置序号（任意块类型打断递增，与主流预览一致）
      if (!/^\s*\d+\.\s+/.test(line)) { olSeq = 0; olNest = -1; }
      if (/^\s*- \[( |x|X)\] /.test(line)) {
        var checked = line.trim()[3] !== ' ';
        var nestT = 0;
        var mT = line.match(/^(\s+)/);
        if (mT) nestT = Math.min(3, Math.floor(mT[1].length / 2));
        var stT = nestT > 0 ? ' style="margin-left:' + (nestT * 16) + 'px"' : '';
        html += '<label class="nb-todo"' + stT + '><input type="checkbox" data-line="' + i + '"' + (checked ? ' checked' : '') + '>' +
          '<span' + (checked ? ' class="nb-todo-done"' : '') + '>' + inlineFmt(line.replace(/^\s*- \[[ xX]\] /, '')) + '</span></label>';
        continue;
      }
      if (/^>\s?/.test(line)) {
        html += '<blockquote class="nb-quote">' + inlineFmt(line.replace(/^>\s?/, '')) + '</blockquote>';
        continue;
      }
      if (/^---+$/.test(line.trim())) { html += '<hr>'; continue; }
      hm = line.match(/^(#{1,4})\s+(.*)/);
      if (hm) {
        var lv = hm[1].length;
        html += '<h' + lv + ' class="nb-h' + lv + '">' + inlineFmt(hm[2]) + '</h' + lv + '>';
        continue;
      }
      if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
        // 嵌套层级：行首 2 空格缩进（主流笔记：子列表）
        var nest = 0;
        var m2 = line.match(/^(\s+)/);
        if (m2) nest = Math.min(3, Math.floor(m2[1].length / 2));
        var ol = /^\s*\d+\.\s+/.test(line);
        // 序号：嵌套层级变化/打断后新列表 → 从源码 marker 数字继续（与编辑态文本一致，如被打断的 2. 仍渲染 2.）；
        // 连续同层 → 递增（主流行为）
        if (ol) {
          var marker = parseInt(line.match(/^\s*(\d+)\.\s+/)[1], 10) || 1;
          if (nest !== olNest) { olSeq = marker; } else { olSeq++; }
          olNest = nest;
        }
        var body = ol ? line.replace(/^\s*\d+\.\s+/, '') : line.replace(/^\s*[-*+]\s+/, '');
        var bullet = ol ? (olSeq + '.') : '•';
        var lsStyle = nest > 0 ? ' style="margin-left:' + (nest * 16) + 'px"' : '';
        html += '<div class="nb-li"' + lsStyle + '>' + bullet + ' ' + inlineFmt(body) + '</div>';
        continue;
      }
      if (!line.trim()) { html += '<div style="height:8px"></div>'; continue; }
      html += '<p>' + inlineFmt(line) + '</p>';
    }
    if (inCode && codeBuf.length) html += '<pre class="nb-code"><code>' + escHtml(codeBuf.join('\n')) + '</code></pre>';
    return html;
  }
