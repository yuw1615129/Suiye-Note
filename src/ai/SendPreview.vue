<script setup lang="ts">
import DialogHeading from '../shared/DialogHeading.vue'
import ProviderSettings from './ProviderSettings.vue'
</script>
<template>
<DialogHeading title-id="aiHeading" heading="复用笔记" close-id="cancel" close-label="关闭预览" />

<div id="composer">
<div id="materialInfo"></div>
<small id="memoryHint" hidden>本次记忆 · 此范围不携带记忆。可在「当前正文」或「准备全文材料…」中选用。</small><details id="memoryPicker"><summary id="memoryCount">本次记忆 · 未使用</summary>
<small>最多勾选 3 条，仅用于本次发送。取消勾选后可复制或下载材料。</small>
<div id="memoryChoices"></div></details>
<label for="recipe">任务模板</label><select id="recipe"></select>
<p id="recipeHint"></p>
<label for="instruction">本次处理要求（可编辑）</label><textarea id="instruction" rows="4" maxlength="12000"></textarea>
<details id="managePrompt"><summary>管理我的提示词</summary>
<div><input id="promptName" maxlength="36" placeholder="模板名称" aria-label="模板名称" /><button id="savePrompt">保存</button><button id="removePrompt">删除</button></div>
<small>仅保存在本机此工作台。保存处理要求，不保存笔记材料。</small></details>
<p id="recipeError" role="status"></p>
<header><b>发送内容预览</b><small id="sizeInfo"></small></header>
<pre id="packet" tabindex="0" aria-label="发送内容预览"></pre>
<div class="packetActions"><button id="copyPacket">复制提示词和材料</button><button id="downloadPacket">下载 Markdown</button><button id="downloadSkill" title="只导出处理规则，不含笔记">导出 SKILL.md</button></div>
</div>
<ProviderSettings />
</template>
