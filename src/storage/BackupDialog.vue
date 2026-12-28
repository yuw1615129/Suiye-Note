<script setup lang="ts">
import DialogHeading from '../shared/DialogHeading.vue'
</script>
<template>
<DialogHeading heading="导出备份" title-id="backupTitle" close-id="closeBackup" close-label="取消备份" />
<label><input type="radio" name="backupMode" value="full" id="backupFull" checked /><span><b>全量备份</b><small>笔记、来源、项目绑定、全部记忆与个人提示词。建议使用当前版本恢复。</small></span></label>
<label><input type="radio" name="backupMode" value="notes" id="backupNotes" /><span><b>仅备份笔记</b><small>含来源和摘录，兼容旧版工作台。</small></span></label>
<label><input id="splitBackup" type="checkbox"><span>分卷备份 · 每卷 1 MiB<small>逐卷下载，恢复时同时选择全部 .suiye 文件。明文保存，最多 64 MiB。</small></span></label>
<div id="volumeLinks" style="max-height:24vh;overflow:auto"></div>
<button id="rescueRaw"  hidden>单独导出异常原始记录</button>
<p id="backupSummary" role="status"></p>
<small>文件为明文 JSON，请妥善保管。不导出服务密钥配置、诊断日志或回收站。</small>
<header class="dialogActions"><button id="cancelBackup">取消</button><button id="confirmBackup" class="primary">导出备份</button></header>
</template>
