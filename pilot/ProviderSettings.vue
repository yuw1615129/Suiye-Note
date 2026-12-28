<template>
<div class="provider"><div class="apiFields">
<label>服务商<select id="vendor"></select></label>
<label>模型 ID<input id="modelId" maxlength="120" autocomplete="off" spellcheck="false" /></label></div>
<label id="workspaceRow" hidden>北京工作空间 ID<input id="qwenSpace" autocomplete="off" placeholder="旧版公共端点可留空" /></label><p id="destination"></p><p id="apiError" role="alert" hidden></p>
<label for="key">API Key · 仅本页使用</label><input type="password" autocomplete="off" id="key" aria-label="当前服务商 API Key" placeholder="输入 DeepSeek API Key" /><label><input type="checkbox" id="windowShare">同窗口共享至关窗，清除后两端失效</label><header><button id="forgetKey">清除密钥</button><button id="confirm" class="primary">确认发送</button></header></div>
</template>
