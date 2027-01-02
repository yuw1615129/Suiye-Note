<script setup lang="ts">
import {ref,onMounted,onUnmounted} from 'vue'
import Reader from './Reader.vue'
import releases from '../shared/changelog.json'
defineProps<{version:string}>()
const backup=ref<HTMLButtonElement>()
// Shared vault.js replaces the entire label on save. The pilot supplies its own icon.
const labels=new MutationObserver(()=>{
 const text=backup.value?.firstChild
 if(text instanceof Text)text.data=text.data.replace(/^↓\s*/u,'')
})
onMounted(()=>labels.observe(backup.value!,{childList:true}))
onUnmounted(()=>labels.disconnect())
const ctrlSend=ref(localStorage.getItem('suiye.chat.ctrlEnter')==='1')
const shortcutError=ref('')
function saveShortcut(){
 try{
  localStorage.setItem('suiye.chat.ctrlEnter',ctrlSend.value?'1':'0')
  window.dispatchEvent(new Event('chat-shortcut'))
  shortcutError.value=''
 }catch{ctrlSend.value=!ctrlSend.value;shortcutError.value='保存失败，请检查本机空间'}
}
const help=ref<HTMLDialogElement>()
const section=ref('快速开始')
function feedback(){
 help.value?.close()
 document.getElementById('safety')?.click()
 document.getElementById('diagTab')?.click()
 document.getElementById('feedbackTemplate')?.click()
}
</script>
<template>
<header><b class="logo">随页摘录</b><small>{{ version }}</small><button id="closeLibrary" aria-label="收起笔记栏" aria-keyshortcuts="Alt+B" title="收起笔记栏 (Alt+B)"></button></header>
<div id="libGrip" role="separator" tabindex="0" aria-label="调整笔记栏宽度" aria-orientation="vertical" title="拖动调整笔记栏，双击复位"></div>
<div id="libraryTabs"><button id="filesTab">文件目录</button><button id="notesTab">最近编辑</button><button id="classifyNote" title="项目、一级文件夹和标签">分类</button></div>

<div class="newActions"><button class="primary" id="createNote">＋ 新建笔记</button><button id="add" title="不设置分类，直接开始编辑">快速新建</button></div>
<Reader />
<input id="search" placeholder="搜索 · @项目 /文件夹 #标签" aria-label="搜索笔记" />
<details id="catalog"><summary>文件目录 · 项目与标签</summary><div id="categoryTree"></div></details>
<div class="quickFilters" role="group" aria-label="快速筛选">
<button type="button" data-mode="0" title="清空搜索与筛选">全部</button>
<button type="button" data-mode="4" title="含未整理摘录的笔记篇数">待整理 <span id="pendingNotes"></span></button>
<button type="button" data-mode="6" hidden>同项目</button>
</div>
<header><select id="filter" aria-label="筛选笔记"><option>全部 · 最近编辑</option><option>本地笔记</option><option>示例笔记</option><option>含来源</option><option>待整理</option><option>已整理</option><option>同项目</option></select><small id="count"></small></header><nav aria-label="笔记列表"></nav><div id="emptyLibrary" hidden><small role="status" id="emptyHint"></small>
<button type="button" id="assignProject">关联项目</button>
<button type="button" id="clearLibrary">查看全部笔记</button></div>
<div class="management">
<button id="memoryHub" class="memoryEntry"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>记忆中心</button>
<button id="trashHub"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg>回收站 <small id="trashCount"></small></button>
<button id="promptHub"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v13H9l-5 4zM8 9h8M8 13h5"/></svg>提示词中心</button>
<button id="safety"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 11l3 3 5-5"/></svg>数据与安全</button>
</div>
<div class="management files">
<button id="import" title="导入 Markdown、TXT 或恢复 JSON 备份，保留已有笔记"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3M7 8l5-5 5 5M4 15v5h16v-5"/></svg>导入笔记</button><input hidden type="file" id="file" multiple accept=".md,.markdown,.txt,.json,.suiye" />
<div class="backupEntry"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v13M7 11l5 5 5-5M4 15v5h16v-5"/></svg><button ref="backup" id="backup" title="选择全量备份或仅备份笔记">导出备份</button></div>
</div>
<button id="helpHub" @click="help?.showModal()">？ 帮助与反馈</button>
<Teleport to="body"><dialog ref="help" id="helpCenter" aria-labelledby="helpTitle">
 <header><strong id="helpTitle">随页摘录 · {{version}}</strong><button aria-label="关闭帮助" @click="help?.close()">×</button></header>
 <p>把不同网页的原文、出处和自己的想法收进同一篇笔记，整理后可导出带走。</p>
 <div class="helpTabs"><button v-for="tab in ['快速开始','快捷键','版本记录','使用反馈']" :key="tab" :aria-pressed="section===tab" @click="section=tab">{{tab}}</button></div>
 <section v-if="section==='快速开始'">
 <h3>从第一条摘录开始</h3>
 <ol><li>打开普通网页，点击扩展图标。选中文字后点「＋ 摘录」，首次保存自动建笔记。</li>
 <li>在侧栏选择收集目标，跨站时可固定。新网页无法划词时，请再次点扩展图标。</li>
 <li>点个人文字旁的 ✎ 修改，或在「笔记」里编辑整篇并保存。工作台切换笔记不会改变收集目标。</li>
 <li>用「导出」下载文件。换机前另做全量备份，对话历史需单独导出。</li></ol>
 <p>AI 需要自己的密钥。发送前请检查所选材料与历史问答。仅作摘录时无需设置 AI。网页选文点「存提示词」，在侧栏确认后可从「提示词中心」管理。自动命名会在保存前发送选文，默认关闭。</p></section>
 <section v-else-if="section==='快捷键'"><h3>编辑笔记</h3>
 <p>侧栏和工作台共用编辑快捷键。侧栏正文停笔后自动保存，点摘录流里的个人文字可直接改，Ctrl+Enter 保存，Esc 取消。</p>
 <p>格式刷复制选中文字的样式或当前行的标题、引用、列表格式。双击连续使用，Esc 退出。</p>
 <p>F2 重命名笔记，Enter 返回正文，Esc 恢复原名称。</p><p>Ctrl+S 保存　Ctrl+Z 撤销　Ctrl+Shift+Z 重做</p>
 <p>Ctrl+B 加粗　Ctrl+I 斜体　Ctrl+K 链接</p>
 <p>F2 重命名笔记，Enter 返回正文，Esc 恢复原名称。</p><p>Ctrl+Shift+7 / 8 有序 / 无序列表　Tab 调整缩进</p>
 <p>Ctrl+Enter 在待办行切换完成，在想法框提交。AI 对话 Shift+Enter 换行。</p>
 <label><input type="checkbox" id="ctrlSend" v-model="ctrlSend" @change="saveShortcut"> AI 对话改为 Ctrl+Enter 发送，Enter 换行</label><small>{{shortcutError}}</small>
 <small>macOS 使用 ⌘ 替代 Ctrl。浏览器占用快捷键时可用工具栏。</small></section>
 <section v-else-if="section==='版本记录'" id="releaseHistory">
  <div class="releaseIntro">本机版本 {{version}} <a href="https://github.com/yuw1615129/Suiye-Note/releases" target="_blank" rel="noopener noreferrer">GitHub 发布记录 ↗</a></div>
  <details v-for="item in releases" :key="item.version" :open="item.version===version" :data-version="item.version">
   <summary><strong>{{item.version}}</strong> {{item.title}}
    <small v-if="item.internal" class="internal">内部候选版</small>
    <small v-if="item.version===version">当前版本</small>
   </summary>
   <ul><li v-for="change in item.changes" :key="change.text"><span :data-kind="change.kind">{{change.kind}}</span>{{change.text}}</li></ul>
  </details>
 </section>
 <section v-else><h3>告诉我们遇到了什么</h3><p>请说明出现位置、操作步骤、预期和实际结果。请先检查隐私，再选择反馈渠道。</p><p><a href="https://github.com/yuw1615129/Suiye-Note/issues/new" target="_blank" rel="noopener noreferrer">GitHub · yuw1615129/Suiye-Note · 提交问题 ↗</a>（公开可见，请先脱敏）</p><p>诊断报告可选，请先预览，勿填写密钥或私人笔记。此处不会自动上传。</p>
 <button class="primary" id="helpFeedback" @click="feedback">填写反馈与查看诊断</button></section>
</dialog></Teleport>
</template>
