<script setup lang="ts">
import {ref,watch,shallowRef} from 'vue'
declare const NoteMedia:{summary(text:string):string}
const cardText=(text:string)=>NoteMedia.summary(text)
const props=defineProps<{cards:{time?:number,revise?:(value:string)=>Promise<unknown>,thought?:string,older?:boolean,text:string,annotate?:(erase?:boolean)=>void,ask?:()=>void,copy?:()=>void,link?:()=>void,remove?:()=>void,label?:string,url?:string,locate?:()=>Promise<void>}[]}>()
const list=ref<HTMLElement>()
const emit=defineEmits<{editing:[active:boolean]}>()
const frozen=shallowRef<typeof props.cards>()
const index=ref(-1),value=ref(''),pending=ref(false)
let commit:typeof props.cards[number]['revise']
function begin(i:number,card:typeof props.cards[number]){
 if(!card?.revise||index.value>=0)return
 frozen.value=props.cards;index.value=i;commit=card.revise;value.value=card.thought||card.text
 emit('editing',true)
 requestAnimationFrame(()=>list.value?.querySelector('textarea')?.focus())
}
function cancel(){frozen.value=undefined;index.value=-1;commit=undefined;emit('editing',false)}
async function save(){
 if(pending.value||!value.value.trim())return
 pending.value=true
 try{if(await commit?.(value.value.trim()))cancel()}finally{pending.value=false}
}
const follow=ref(true)
function grow(node:Element){
 const field=node as HTMLTextAreaElement
 field.style.height='auto';field.style.height=Math.min(innerHeight*.6,field.scrollHeight+4)+'px'
}
const vFit={mounted:grow}
const limit=ref(60)
function earlier(){
 const box=list.value
 if(!box)return
 const y=box.scrollHeight
 limit.value+=60
 requestAnimationFrame(()=>{box.scrollTop+=box.scrollHeight-y})
}
watch(()=>props.cards,()=>{if(index.value<0&&list.value&&follow.value)list.value.scrollTop=list.value.scrollHeight},{flush:'post'})
</script>
<template>
 <main ref="list" @scroll="follow=!list||list.scrollHeight-list.clientHeight-list.scrollTop<40">
  <slot v-if="!cards.length"/>
  <button v-if="cards.length>limit&&index<0" @click="earlier">查看更早的内容</button>
  <article :class="{hasThought:card.thought}" v-for="(card,i) in (frozen||cards).slice(-limit)" :key="i"><template v-if="card.url"><a :href="card.url" target="_blank" rel="noopener noreferrer">{{ card.label }} ↗</a><button @click="card.locate?.()">定位原文</button><small v-if="card.time">摘录于 {{new Date(card.time).toLocaleString()}}</small><br></template><template v-if="card.url">{{ card.text }}</template><div v-if="index===i" class="inlineNote">
   <textarea v-fit @input="grow($event.currentTarget as Element)" aria-label="编辑个人内容" v-model="value" :readonly="pending" rows="4" @keydown="e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Escape'&&!pending)cancel();if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();save()}}"></textarea>
   <button :disabled="pending||!value.trim()" @click="save">保存</button> <button :disabled="pending" @click="cancel">取消</button>
  </div><button v-else-if="card.thought||card.revise" class="editPersonal" :class="{personal:card.thought}" :disabled="index>=0" @click="card.thought?card.annotate?.():begin(i,card)">{{cardText(card.thought||card.text)}} ✎</button><small v-if="card.older">下方还有历史想法，本次只修改或删除上方这一条。</small><div v-if="card.url&&index<0" class="clipActions"><button @click="card.annotate?.()">{{card.thought?'修改想法':'添加想法'}}</button><button @click="card.ask?.()">问 AI</button><button @click="card.copy?.()">复制摘录</button><details><summary>更多</summary><button @click="card.link?.()">复制链接</button><button v-if="card.thought" class="deleteThought" @click="card.annotate?.(true)">删除想法</button><button class="removeClip" @click="card.remove?.()">移除</button></details></div></article>
 </main>
</template>
