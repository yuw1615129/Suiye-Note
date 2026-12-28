<script setup lang="ts">
import DialogHeading from '../shared/DialogHeading.vue'
import DiagnosticsView from '../diagnostics/DiagnosticsView.vue'
import {onMounted} from 'vue'
declare const notes:unknown[],memoryStore:{all():unknown[]}
declare function backupPrompts():{prompts:unknown[]}
const databaseActive=NoteDB.active
const node=(id:string)=>document.getElementById(id)!
function measureSpace(){
 try{
  let total=0,notes=0
  for(const key of NoteDB.keys()){
   const size=key.length+(NoteDB.getItem(key)?.length||0)
   total+=size
   if(key.startsWith('suiye-lab:'))notes+=size
  }
  const mib=(units:number)=>(units/524288).toFixed(2)+' MiB'
  node('spaceReport').textContent=(databaseActive?'活动数据约（不含旧库副本）':'本地键值数据约 ')+mib(total)+'，其中笔记与回收站 '+mib(notes)+'。按 UTF-16 估算，不含快照与对话历史。'+(total>=2097152?'建议先导出备份再清理回收站。':'')
 }catch{node('spaceReport').textContent='无法估算本机数据，请检查存储权限'}
}
function action(id:string){
 document.querySelector<HTMLDialogElement>('#vault')!.close()
 node(id).click()
}
function trash(active:boolean){
 node('recycleTab').setAttribute('aria-pressed',String(active))
 node('recycleView').hidden=!active
 node('protection').hidden=active
}
function recycle(){
 node('dataTab').click()
 node('dataTab').setAttribute('aria-pressed','false')
 trash(true)
}
onMounted(()=>{
 node('vault').addEventListener('close',()=>{
  trash(false)
  document.querySelector<HTMLDetailsElement>('#storageTools')!.open=false
 })
 node('safety').addEventListener('click',()=>{
  try{
   const stamp=Number(NoteDB.getItem('suiye.export.requested'))
   node('lastExport').textContent=stamp>0?'上次请求导出 · '+new Date(stamp).toLocaleString():'尚未请求导出备份'
   node('localSummary').textContent=notes.length+' 篇笔记（含示例） · '+memoryStore.all().length+' 条记忆 · '+backupPrompts().prompts.length+' 个个人提示词'
  }catch{
   node('localSummary').textContent='部分本机数据无法读取'
   node('lastExport').textContent=''
  }
 })
})
</script>
<template>
<DialogHeading heading="数据与安全" title-id="vaultTitle" close-id="closeVault" close-label="关闭数据与安全" />
<div class="diagBar"><button id="dataTab" aria-pressed="true" @click="trash(false)">数据保护</button><button id="recycleTab" aria-pressed="false" @click="recycle">回收站</button><button id="diagTab" @click="trash(false)" aria-pressed="false">诊断与反馈</button></div>
<DiagnosticsView />
<section id="vaultData"><div id="recycleView" hidden><p>当前笔记</p><button id="trashNote">移入回收站</button><p>回收站 · 保留至恢复</p><div id="trashed"></div>
<button id="clearProtection">清除删除保护记录…</button><details id="purgeOptions"><summary>永久删除…</summary>
<small>删除本机回收站记录和对应项目绑定。快照、导出文件及独立记忆仍会保留。</small>
<select id="purgeTarget" aria-label="选择永久删除的笔记"></select>
<button id="purgeOne">永久删除所选</button><button id="purgeAll">清空回收站</button></details></div>
<div id="protection">
<details id="reading"><summary>阅读外观</summary>
<label>正文字体 <select id="readerFont"><option value="system">系统默认</option><option value="serif">宋体</option><option value="sans-serif">黑体</option></select></label>
<label>字号 <select id="readerSize"><option value="">默认</option><option>14</option><option>16</option><option>18</option><option>20</option><option>22</option><option>24</option></select></label>
<label><input type="checkbox" id="syncSize" checked>同步侧栏与工作台字号</label>
<label>行距 <select id="readingSpacing"><option>1.5</option><option selected>1.7</option><option>2</option></select></label>
<label>正文宽度 <select id="readingWidth"><option value="680">紧凑</option><option selected value="800">标准</option><option value="960">宽松</option></select></label>
<label>侧栏底色透明度 <select id="readerTint"><option value="">默认</option><option value="0.5">50%</option><option value="0.18">82%</option></select></label>
<small>仅调整笔记栏和 AI 助手底色，文字保持清晰。</small></details>
<details id="diskSettings"><summary>自动保存到磁盘 · 可选</summary>
<small>自动写入明文 JSON，会覆盖上一次镜像。请使用新文件，另行保留历史备份。</small>
<label>保存范围 <select id="diskScope"><option value="notes">已保存笔记与来源</option><option value="full">全量 · 含项目绑定、记忆和个人提示词</option></select></label>
<label><input type="checkbox" id="diskRemember"> 记住文件并在下次打开时尝试恢复</label>
<button id="diskToggle" disabled>选择新文件并开启</button><button id="diskNow" hidden>立即备份</button><button id="diskResume" hidden>授权恢复</button>
<small id="diskState" role="status">未开启</small><small id="diskHistory"></small></details>
<div class="localCard"><b>本机数据</b><div id="localSummary"></div><small id="lastExport"></small></div>
<div class="backupActions"><button id="vaultBackup" @click="action('backup')">导出备份</button><button id="vaultImport" @click="action('import')">导入恢复</button></div>
<p>本机快照 · 最近三个有更新的日期</p><small>仅含已保存笔记和来源。项目绑定、记忆和提示词请用全量备份。清除浏览器数据会丢失，请定期导出。下载快照后从「导入笔记」恢复。</small><div id="copies"></div>
<details id="storageTools"><summary>高级设置 · 存储检查</summary><button id="measureSpace" @click="measureSpace">估算本地占用</button><small id="spaceReport" role="status"></small><button id="switchStore">{{ databaseActive ? "校验并回写旧库" : "切换至 IndexedDB（可选）" }}</button><small>请先备份并关闭其他工作台和侧栏。仅切换笔记和回收站。旧库保留切换时的副本，包含之后删除的内容。降级前必须回写，空间不足请勿降级。</small><button id="trial">{{ databaseActive ? "校验当前数据副本" : "演练迁移并校验" }}</button><small>临时复制笔记与回收站、项目绑定、记忆、提示词和删除标记到 IndexedDB，逐键校验后删除测试库。不会切换主存储。</small></details></div><p id="vaultMsg"  role="status"></p></section>
</template>
