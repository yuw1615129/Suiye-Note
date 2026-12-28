<script setup lang="ts">
const props=defineProps<{
 label:string,original:string,answer:string,whole:boolean,
 accept:()=>Promise<void>,reject:()=>void,retry:()=>void,remember:()=>void
}>()
const delta=props.answer.length-props.original.length
</script>
<template>
 <strong>{{ label }}</strong>
 <div class="editText">{{ original || '在光标位置插入' }}</div>
 <strong>建议 · {{ delta>0?'+':'' }}{{ delta }} 字符</strong>
 <div class="editText editNew">{{ answer }}</div>
 <div class="editButtons">
  <button type="button" class="primary" id="acceptEdit" @click="accept">{{ whole?'替换整篇正文':'接受修改' }}</button>
  <button type="button" id="rejectEdit" @click="reject">拒绝</button>
  <button type="button" id="retryEdit" @click="retry">重新生成</button>
  <button type="button" id="saveEditMemory" @click="remember">存为记忆</button>
 </div>
</template>
