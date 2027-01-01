<script setup lang="ts">
import {ref} from 'vue'
declare const __PILOT_VERSION__:string
function template(){
 const field=document.querySelector<HTMLTextAreaElement>('#diagNote')!
 if(field.value.trim()){tip.value='已保留你的描述，清空后可使用模板';field.focus();return}
 const version=__PILOT_VERSION__
 const agent=navigator.userAgent
 const browser=agent.match(/(Edg|OPR|Chrome|Firefox)\/(\d+)/)
 const os=/Windows/.test(agent)?'Windows':/Android/.test(agent)?'Android':/CrOS/.test(agent)?'ChromeOS':/Macintosh/.test(agent)?'macOS':/Linux/.test(agent)?'Linux':'请填写'
 field.value=['产品名称：随页摘录','插件版本：'+version,
  '浏览器：'+(browser?browser[1].replace(/^Edg$/,'Edge').replace(/^OPR$/,'Opera')+' '+browser[2]:'请填写'),
  '操作系统：'+os,'使用位置：工作台 / 原生侧栏 / 网页摘录（请选填）','','问题描述：','操作步骤：','预期结果：','实际结果：','复现频率：'].join('\n')
 field.dispatchEvent(new Event('input',{bubbles:true}))
 tip.value='请补充复现步骤，分享前检查隐私。不会自动提交。'
 field.focus()
}
const tip=ref('')
async function shareText(save:boolean){
 const note=document.querySelector<HTMLTextAreaElement>('#diagNote')!
 const text=note.value.trim()
 if(!text){tip.value='请先填写问题描述';note.focus();return}
 if(save){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
  link.download='随页摘录-问题描述.txt'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),5000)
  tip.value='已请求下载，仅含问题描述'
  return
 }
 try{await navigator.clipboard.writeText(text);tip.value='已复制问题描述，不含诊断记录'}
 catch{note.select();tip.value='请手动复制选中的文字'}
}
</script>
<template>
<section id="diagView" hidden>
<div class="diagBar"><label><input id="diagOn" type="checkbox" /> 本地诊断</label><button id="diagRefresh">刷新</button><button id="diagClear">清空记录</button></div>
<small>仅保存在本机，最多 200 条，保留 7 天。不会自动上传。</small>
<div class="diagBar"><select id="diagScope" aria-label="事件类型"><option value="">全部类型</option></select><select id="diagDays" aria-label="时间范围"><option value="1">最近 24 小时</option><option value="0.02083333333">最近 30 分钟</option><option value="7">最近 7 天</option></select><label><input type="checkbox" id="diagIssues" /> 仅异常</label></div>
<div class="diagBar"><input id="diagSearch" type="search" placeholder="检索事件名称或事件码" maxlength="80"><label><input type="checkbox" id="diagChain">包含同一次操作</label></div>
<div id="diagCounts"></div><ul id="diagTips" aria-label="本地排查建议" hidden></ul><div id="diagRows"></div>
<p><label for="diagNote">问题描述（选填）</label></p>
<button id="feedbackTemplate" @click="template">填写复现模板</button>
<textarea id="diagNote" rows="6" maxlength="1000" placeholder="请勿填写密钥、链接或私人笔记"></textarea>
<div class="diagBar"><button id="feedbackCopy" @click="shareText(false)">仅复制问题描述</button><button id="feedbackSave" @click="shareText(true)">保存为 TXT</button></div>
<small role="status">{{tip}}</small>
<small>可直接将文字或文件发给试用联系人。如需附带诊断记录，请先生成报告并核对隐私信息。</small>
<div class="diagBar"><select id="diagFormat" aria-label="报告格式"><option>Markdown</option><option>JSON</option></select><button id="diagGenerate">生成报告预览</button></div>
<div id="diagReport" hidden><textarea aria-label="报告预览" id="diagPreview" readonly rows="8"></textarea><div class="diagBar"><button id="diagCopy">复制报告</button><button id="diagAnalyze">用 AI 排查…</button><button id="diagDownload">下载报告</button></div></div>
<p><a id="feedbackLink" href="https://github.com/yuw1615129/Suiye-Note/issues/new" target="_blank" rel="noopener noreferrer">其他渠道 · GitHub Issues ↗</a>
<small>公开问题请先脱敏。若无法访问，请使用上方复制或下载。链接不附带任何数据。</small></p>
<dialog id="diagAI" aria-label="AI 排查" style="max-width:min(540px,86vw)">
<h3>随页笔记 AI 助手 · 独立诊断对话</h3><p id="diagDestination"></p>
<p>仅发送下方预览。首次最多 40 条匿名事件，追问会带上本次诊断问答。不读取普通聊天、问题描述或笔记。请勿输入隐私信息。关闭清除本次对话。</p>
<textarea readonly id="diagPayload" aria-label="将发送的诊断内容" rows="7" style="width:100%"></textarea>
<div class="diagBar"><button id="diagSend">确认发送</button><button id="diagExit">关闭</button></div>
<p id="diagResult" style="white-space:pre-wrap;overflow-wrap:anywhere" role="status"></p>
<section hidden id="diagNext"><textarea id="diagQuestion" rows="2" maxlength="800" aria-label="诊断追问" placeholder="继续追问，例如如何验证原因？"></textarea>
<button id="diagContinue">预览追问</button><button id="diagSave">导出诊断复盘</button></section>
<small id="diagLimit" role="status"></small></dialog>
<small id="diagNotice"   role="status"></small></section>
</template>
