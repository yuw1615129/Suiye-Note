from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import json
with sync_playwright() as p:
 from harness.common import start
 c,t,url,errors=start(p)
 sent=[]
 def intercept(r):
  sent.append(r.request.post_data_json)
  r.fulfill(json={'choices':[{'message':{'content':'模拟结果'}}]})
 t.route('https://api.deepseek.com/**',intercept)
 t.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s}});void 0")
 t.click('#add')
 t.fill('#title','城市阅读计划')
 t.evaluate("()=>{openReuse('full');dialog.close();openReuse('full')}")
 t.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))")
 assert t.evaluate("!!pending&&packet.textContent.includes('城市阅读计划')")
 t.click('#cancel')
 t.evaluate("openReuse('quotes')")
 assert t.is_disabled('#copyPacket') and t.is_disabled('#confirm')
 t.click('#cancel')
 t.evaluate(r"""change('个人批注：周末去图书馆。\n\n> 原文摘录自 [阅读方法](https://example.org/a)\n\n> 先提出问题，再阅读材料。\n\n个人想法只留在笔记中。')""")
 t.select_option('#export',index=5)
 raw=t.evaluate('window.copied')
 t.select_option('#export','reuse-quotes')
 t.select_option('#recipe','compare')
 assert t.is_disabled('#confirm')
 t.click('#cancel')
 t.evaluate(r"""change(body.value+'\n\n> 原文摘录自 [阅读笔记](https://example.com/b)\n\n> 读完一个章节后，写下仍未解决的问题。')""")
 t.select_option('#export',index=5)
 raw=t.evaluate('window.copied')
 assert '个人' not in raw and '城市' not in raw
 t.select_option('#export','reuse-quotes')
 t.select_option('#recipe','compare')
 from playwright.sync_api import expect
 expect(t.locator('#packet')).to_contain_text(raw)
 expect(t.locator('#confirm')).to_be_enabled()
 t.screenshot(path='screenshots/skills-preview.png')
 preview=t.text_content('#packet')
 assert preview.endswith(raw) and '个人批注' not in preview and '城市阅读' not in preview
 t.click('#copyPacket')
 assert t.evaluate('window.copied')==preview
 for key in ['downloadPacket','downloadSkill']:
  with t.expect_download() as d:t.click('#'+key)
  content=d.value.path().read_text(encoding='utf8')
  if key=='downloadPacket':assert content==preview
  else:assert 'example.org' not in content and 'name: suiye-compare' in content
 assert not sent
 t.fill('#key','fake')
 t.click('#confirm')
 t.wait_for_selector('#actions')
 assert len(sent)==1 and '\n\n'.join(x['content'] for x in sent[0]['messages'])==preview
 t.select_option('#export',index=4)
 full=t.evaluate('window.copied')
 t.select_option('#export','reuse-full')
 assert t.text_content('#packet').endswith(full) and '个人批注' in full and '城市阅读' in full
 t.fill('#instruction','将材料分为三个主题')
 t.click('#managePrompt summary')
 t.fill('#promptName','主题分类')
 t.click('#savePrompt')
 t.click('#cancel')
 t.reload()
 t.select_option('#export','reuse-full')
 t.select_option('#recipe',label='主题分类')
 assert t.input_value('#instruction')=='将材料分为三个主题'
 t.click('#managePrompt summary')
 t.once('dialog',lambda d:d.accept())
 t.click('#removePrompt')
 expect(t.locator('#recipe')).not_to_contain_text('主题分类')
 t.evaluate("change('变更后正文')")
 t.click('#copyPacket')
 assert '已变化' in t.inner_text('#recipeError')
 t.click('#cancel')
 if not t.is_visible('#assistant'):t.click('#assist')
 t.click('#model')
 t.click('#forgetKey')
 t.click('#cancel')
 assert len(sent)==1 and not errors,errors
 print('reuse, isolation, local files, AI preview parity, templates, stale guard passed')
 c.close()
