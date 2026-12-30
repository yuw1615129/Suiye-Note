<script setup lang="ts">
import DialogHeading from '../shared/DialogHeading.vue'
</script>
<template>
<DialogHeading heading="记忆中心" title-id="memoryHeading" close-id="closeMemory" close-label="关闭记忆中心" />
<p class="memoryIntro"><strong>记忆保存在本机</strong>，发送前需手动勾选。全量备份包含记忆，自动快照和仅笔记备份不包含记忆。请勿保存密钥。</p>
<details id="projectSettings"><summary>项目与分类 · <span id="boundProject"></span></summary><form id="projectForm"><label for="projectName">当前笔记的项目</label>
<div class="memoryRow"><input id="projectName" placeholder="输入项目名，留空解除关联" list="knownProjects" maxlength="48" /><datalist id="knownProjects"></datalist><button type="submit">应用</button></div></form>
<form id="categoryForm" class="categoryFields">
<label>一级文件夹<input id="noteFolder" list="folderNames" maxlength="48" placeholder="项目内新建或选择，留空移出" /></label>
<datalist id="folderNames"></datalist>
<label>标签<input id="noteTags" maxlength="500" placeholder="用逗号分隔，可跨项目搜索" /></label>
<button>保存分类</button>
<small>搜索框输入 @项目、/文件夹 或 #标签。可在笔记库的项目与标签中管理文件夹。</small>
</form></details>
<div class="memoryRow"><b>我的记忆</b><button id="newMemory" class="primary" aria-controls="memoryForm" aria-expanded="false">＋ 新增记忆</button></div>
<small id="memoryNotice" role="status"></small>
<form id="memoryForm" hidden>
<div class="memoryRow"><select id="memoryScope" aria-label="记忆范围"><option value="">个人 · 所有笔记</option><option>当前项目</option></select><button type="button" id="useSelection">填入选中文字</button></div>
<textarea id="memoryText" aria-describedby="memoryNotice" placeholder="例如：整理阅读报告时，保留原文出处。" aria-label="记忆内容" maxlength="500" rows="3" required></textarea>
<div class="memoryRow"><button type="button" id="cancelEdit" hidden>取消编辑</button><button type="submit" id="saveMemory" class="primary">保存记忆</button></div>
</form>
<header><select id="memoryFilter" aria-label="浏览记忆"><option value="current">个人与当前项目</option><option value="all">全部本机记忆</option><option value="personal">仅个人</option><option value="project">仅当前项目</option><option value="paused">全部已暂停</option></select></header>
<input id="memorySearch" placeholder="搜索记忆或项目" aria-label="搜索记忆或项目" />
<div class="memoryRow"><small id="memoryCapacity" role="status"></small><button type="button" id="resetMemorySearch" hidden>查看全部</button></div><div id="memoryList"></div>
<div class="memoryRow"><button id="exportMemory">导出记忆</button><button id="importMemory">导入为暂停状态</button><input id="memoryFile" type="file" accept=".json" hidden /></div>
</template>
