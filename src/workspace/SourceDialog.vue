<script setup lang="ts">
import DialogHeading from '../shared/DialogHeading.vue'
import {onMounted,onBeforeUnmount} from 'vue'
function invalidAddress(event:Event){
 const field=event.target as HTMLInputElement
 field.setAttribute('aria-invalid','true')
 const error=document.getElementById('sourceError')
 if(error)error.textContent=field.validity.valueMissing?'请填写网页地址。':'请填写完整网址，例如 https://example.org/article'
}
function clearInvalid(event:Event){
 (event.target as HTMLInputElement).removeAttribute('aria-invalid')
}
onMounted(()=>{
 const dialog=document.getElementById('sourceDialog')!
 const reset=()=>dialog.querySelector('#sourceUrl')?.removeAttribute('aria-invalid')
 dialog.addEventListener('close',reset)
 onBeforeUnmount(()=>dialog.removeEventListener('close',reset))
})
</script>
<template>
<DialogHeading heading="添加与管理来源" title-id="sourceTitle" close-id="closeSource" close-label="关闭来源窗口" />
<form id="sourceForm">
<label>网页地址（必填）<input id="sourceUrl" aria-describedby="sourceError sourceHint" @invalid="invalidAddress" @input="clearInvalid" type="url" placeholder="https://example.org/article" required /></label>
<label>网页标题（可选）<input id="sourceLabel" maxlength="160" placeholder="默认使用网站域名" /></label>
<label id="quoteField">摘录正文（可选）<textarea id="quoteText" rows="4" placeholder="粘贴要保留的原文"></textarea></label>
<p id="sourceHint" aria-live="polite"></p>
<p id="sourceError" role="alert"></p>
<div class="sourceActions"><button id="cancelLinkEdit" type="button" hidden>取消编辑</button><button id="saveSource" type="submit" class="primary">关联网页</button></div>
</form>
<details id="sourceHelp"><summary>如何使用网页摘录</summary>安装扩展后，在网页上选中文字，右键选择「摘录到随页笔记」。直接打开 HTML 时，可在这里粘贴原文。关联链接随 JSON 备份保存，不计入摘录。</details>
<p id="quoteOriginHint" hidden>正文摘录的出处单独保留。点击笔记标题下的「定位」可跳到相应摘录，在正文中修改。</p>
<section id="linkManager"><strong>已关联网页</strong><div id="savedLinks"></div></section>
</template>
