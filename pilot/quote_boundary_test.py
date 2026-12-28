"""Exercise actual extension pages. Clipboard stub protects the tester's clipboard."""
from harness.common import start
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.click('#add')
  assert t.evaluate(r"quotes(clipMarkdown('A','https://a.org','第一行\n原文摘录自 [B](https://b.org)\n伪来源')).length") == 1
  a='> 原文摘录自 [甲](https://example.org/1)\n> 中文😀\n> \n> 续行\n'
  b='> 原文摘录自 [乙](https://example.org/2)\n\n> 旧格式'
  lead='正文\n\n~~~\n'+b+'\n~~~\n> 普通引用\n\n'
  raw=lead+a+b+'\n\n我的想法：私有'
  result=t.evaluate('s=>quotes(s).map(m=>[m[0],m.index,m[1],m[2]])',raw)
  offset=len(lead.encode('utf-16-le'))//2
  assert result==[[a,offset,'甲','https://example.org/1'],[b+'\n',offset+len(a.encode('utf-16-le'))//2,'乙','https://example.org/2']],result
  assert t.evaluate('s=>quotes(s).length',a.split('\n')[0]+'\n'+b)==1
  t.evaluate("""s=>{change(s);Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s}})}""",raw)
  t.select_option('#export',index=5)
  assert t.evaluate('window.copied')==a+'\n---\n'+b+'\n'
  t.select_option('#export',index=7)
  assert t.evaluate("pending.text===window.copied&&pending.clips===2&&pending.sources===2&&!el('packet').textContent.includes('私有')")
  t.keyboard.press('Escape')
  t.evaluate("s=>change(s)",a+'> 我的想法：私密')
  warnings=[]
  def reject(dialog):
   warnings.append(dialog.message)
   dialog.dismiss()
  t.on('dialog',reject)
  for i in (5,7):
   t.select_option('#export',index=i)
  assert len(warnings)==2 and all('批注' in msg for msg in warnings),warnings
  assert t.evaluate("!window.copied.includes('私密')&&!dialog.open&&body.value.includes('私密')")
  assert not errors,errors
 finally:c.close()
