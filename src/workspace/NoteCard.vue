<script setup lang="ts">
defineProps<{mark?:()=>void,pin:()=>void,organized:boolean,pinned:boolean,title:string,path:string,preview:string,details:string,sample:boolean,active:boolean,select:()=>void,more:(event:MouseEvent)=>void}>()
</script>
<template>
 <button type="button" :class="{on:active}" :aria-current="active?'true':undefined" :title="title" @click="select" @contextmenu.prevent="more">
  <span :class="{sample}">{{ title }}</span>
  <small>{{ preview }}</small>
  <small v-if="path" class="notePath" :title="path">{{ path }}</small>
  <small>{{ details }}</small>
 </button>
 <input type="button" class="noteMore" value="⋯" :aria-label="'管理笔记 '+title" title="管理笔记" @click="more">
 <input v-if="!sample" type="button" class="rowPin" :aria-pressed="pinned" :value="pinned?'★':'☆'" :title="pinned?'取消置顶':'置顶笔记'" @click="pin">
 <input v-if="mark" type="button" class="rowMark" :aria-pressed="organized" :value="organized?'✓':'○'" :title="organized?'移回待整理':'标记已整理'" @click="mark">
</template>
