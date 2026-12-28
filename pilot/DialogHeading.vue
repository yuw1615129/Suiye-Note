<script setup lang="ts">
defineProps<{heading:string,titleId:string,closeId:string,closeLabel:string}>()
</script>
<template>
 <header class="dialogHeading">
  <h2 :id="titleId">{{ heading }}</h2>
  <button type="button" :id="closeId" :aria-label="closeLabel" :title="closeLabel">×</button>
 </header>
</template>
