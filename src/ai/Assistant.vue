<script setup lang="ts">
import Chat from './Chat.vue'
import EditTools from './EditTools.vue'
declare function setAssistantMode(edit:boolean):boolean
function mode(edit:boolean){setAssistantMode(edit)}
</script>
<template>
<div id="grip" tabindex="0" role="separator" aria-orientation="vertical" aria-label="调整 AI 卡片宽度" title="拖动调整宽度，双击复位"></div>
<header><b>✦ 随页笔记 AI 助手</b><small class="dismissHint">Esc 收起</small><div><button id="model" title="设置服务商、模型与密钥">DeepSeek ⚙</button><button id="hideAI" aria-controls="assistant" aria-label="收起 随页笔记 AI 助手" title="收起 随页笔记 AI 助手"></button></div></header>
<div id="aiModes" role="group" aria-label="AI 工作模式"><button id="chatMode">对话</button><button id="analysisMode" @click="mode(false)" aria-pressed="true">分析整理</button><button id="modifyMode" @click="mode(true)" aria-pressed="false">编辑修改</button></div>
<Chat />
<div class="taskScroll">
<div class="intro"><strong>处理范围</strong><select id="range" aria-label="处理范围"><option>当前正文</option><option disabled>选中片段</option><option>全部摘录</option><option>当前段落</option><option>当前章节</option></select><p id="scope"></p><small id="scopeMemory"></small></div>
<button id="stop" hidden>停止生成</button><div id="tasks"></div>
<div id="skillRow"><button id="openSkills">✦ 任务模板</button><button id="memoryAI" title="管理本机记忆，本次使用的记忆在发送预览中勾选" class="memoryEntry">记忆中心</button><button id="resetTask">新任务</button></div>
<EditTools />
<div id="result"  aria-live="polite"></div><small id="warning" aria-live="polite" role="status"></small><div id="actions" hidden><button id="append">追加</button><button id="replace">替换原选区</button><button id="create">新建为笔记</button><button id="copy">复制</button><button id="saveMemoryFromAI" disabled>存为记忆</button></div>
</div>
<footer id="editFooter"><div class="presetLine"><select id="editTemplate" aria-label="个人编辑任务"></select><button id="pickEditPrompt">我的提示词</button><button id="saveEditTask">另存任务</button></div><textarea id="editQuestion" aria-label="修改要求" placeholder="说明修改要求，留空默认润色"></textarea><header><small>接受后可撤销</small><button id="editStart">预览修改</button><button id="editDirect" class="primary" title="发送修改要求，采纳前不改正文">直接发送 ↑</button></header></footer>
<footer id="askFooter"><div class="presetLine"><select id="analysisTemplate" aria-label="选择可编辑的整理任务"></select><button id="saveAnalysisTask">另存任务</button></div><textarea id="question" placeholder="输入问题，留空默认总结…" aria-label="自定义问题"></textarea><header><small>预览可选记忆</small><button id="send">预览发送</button><button id="analysisDirect" class="primary" title="仅发送所示范围与要求，不带记忆">直接发送 ↑</button></header></footer>
</template>
