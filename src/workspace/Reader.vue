<script setup lang="ts">
import {checkMarkup,docxText} from './docx'
import {ref,shallowRef} from 'vue'
type Doc={name:string,text:string}
const docs=shallowRef<Doc[]>([]),index=ref(0),status=ref(''),loading=ref(false)
const dialog=ref<HTMLDialogElement>(),article=ref<HTMLElement>(),picker=ref<HTMLInputElement>()
const selection=ref(''),thought=ref(''),target=ref('')
const confirm=window.confirm.bind(window)
// A retry may flush the existing edit, never insert it a second time.
const retry=shallowRef<null|(()=>Promise<string>)>(null)
let generation=0
let noteId=''
function open(){
 const targetInfo={id:''}
 window.dispatchEvent(new CustomEvent('reader-target',{detail:targetInfo}))
 noteId=targetInfo.id
 target.value=(document.getElementById('title') as HTMLInputElement).value||'无标题笔记'
 dialog.value!.showModal()
}
function clear(){retry.value=null;generation++;noteId="";target.value="";loading.value=false;docs.value=[];index.value=0;selection.value='';thought.value='';status.value=''}
function pick(i:number){
 if(retry.value||writing.value)return
 if(thought.value&&!confirm('切换文档将放弃未保存的想法，继续吗？'))return
 index.value=i;selection.value='';thought.value='';status.value=''
 if(article.value)article.value.scrollTop=0
}
function htmlText(raw:string){
 // Template contents stay inert. Only extracted text ever reaches the live DOM.
 checkMarkup(raw)
 const template=document.createElement('template')
 template.innerHTML=raw
 const root=template.content
 root.querySelectorAll('head,title,script,style,template,iframe,object,embed,svg,noscript,[hidden]').forEach(n=>n.remove())
 root.querySelectorAll('h1,h2,h3,h4,h5,h6,p,div,li,tr,section,br,article').forEach(n=>n.after('\n'))
 return root.textContent?.replace(/\n{3,}/g,'\n\n').trim()||''
}
async function read(f:File){
 if(/\.docx$/i.test(f.name))return docxText(await f.arrayBuffer())
 if(!/\.(html?|md|markdown|txt)$/i.test(f.name))throw Error('请选择 DOCX、HTML、Markdown 或 TXT')
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
 return /\.html?$/i.test(f.name)?htmlText(raw):raw.replace(/\r\n?/g,'\n')
}
async function load(){
 if(retry.value||writing.value||loading.value)return
 const files=Array.from(picker.value!.files||[]);picker.value!.value=''
 if(!files.length)return
 if(files.length+docs.value.length>8||files.some(f=>f.size>4*1024*1024)){status.value='最多 8 份文档，每份不超过 4 MiB';return}
 const task=++generation
 loading.value=true;status.value='正在本机读取…'
 try{
  const added:Doc[]=[]
  let total=docs.value.reduce((sum,d)=>sum+d.text.length,0)
  for(const f of files){
   if(task!==generation)return
   const text=await read(f)
   if(task!==generation)return
   if(!text.trim()||text.includes('\0'))throw Error('未找到可阅读的文本')
   total+=text.length
   if(total>4000000)throw Error('本次阅读合计不能超过 400 万字符')
   added.push({name:f.name.split(/[\\/]/).pop()!.replace(/[\r\n\u202a-\u202e]/g,' '),text})
  }
  const at=docs.value.length
  docs.value=docs.value.concat(added);status.value='';pick(at)
 }catch(e){if(task===generation)status.value=e instanceof TypeError?'请使用 UTF-8 文本文件':'读取失败：'+(e as Error).message}
 finally{if(task===generation)loading.value=false}
}
function select(){
 if(retry.value||writing.value||loading.value)return
 const s=getSelection()
 if(!s?.rangeCount||s.isCollapsed||!article.value?.contains(s.getRangeAt(0).commonAncestorContainer))return
 const next=s.toString().trim()
 if(next.length>128000){
  status.value='选区超过 128000 字符，请缩小范围'
  selection.value=''
  return
 }
 if(next!==selection.value&&thought.value&&!confirm('更换选区会放弃当前想法，继续吗？'))return
 if(next!==selection.value)thought.value=''
 selection.value=next;status.value=''
}
const writing=ref(false)
async function clip(){
 if(writing.value||!selection.value)return
 const detail={retry:retry.value,noteId,name:docs.value[index.value].name,text:selection.value,thought:thought.value,result:Promise.resolve('未连接编辑器')}
 writing.value=true
 try{
  if(retry.value)detail.result=retry.value()
  else window.dispatchEvent(new CustomEvent('reader-clip',{detail}))
  const error=await detail.result
  retry.value=error?detail.retry:null
  if(error){status.value=error;return}
  selection.value='';thought.value='';status.value='已保存至当前笔记，可在正文撤销'
 }catch{retry.value=detail.retry;status.value='无法确认保存，请先核对正文'}finally{writing.value=false}
}
</script>
<template>
<button id="readLocal" @click="open">打开本地文档…</button>
<Teleport to="body">
<dialog id="localReader" ref="dialog" aria-label="本地阅读" @close="clear" @cancel="e=>{if(writing||thought&&!confirm('放弃未保存的想法？'))e.preventDefault()}">
<header><strong>本地阅读</strong><button :disabled="loading||writing||!!retry" @click="picker?.click()">选择文件…</button>
<input ref="picker" id="readerFiles" type="file" multiple hidden accept=".html,.htm,.md,.markdown,.txt,.docx" @change="load">
<button :disabled="writing" @click="!thought||confirm('放弃未保存的想法？')?dialog?.close():null">关闭</button></header>
<small>DOCX 正文 · HTML 纯文字 · Markdown 原文 · TXT　仅在本机读取，关闭后清空。摘录包含文件名，不记录磁盘路径。</small>
<div class="docTabs" style="max-height:20vh;overflow:auto"><button v-for="(d,i) in docs" :key="i" :aria-pressed="i===index" :disabled="writing||!!retry" @click="pick(i)">{{d.name}}</button></div>
<article ref="article" tabindex="0" @mouseup="select" @keyup="select" @touchend="select">{{docs[index]?.text||'选择本地文件后，划选需要保留的文字。'}}</article>
<small v-if="selection">已选 {{selection.length}} 字符 · {{selection.slice(0,80)}}</small>
<textarea :disabled="writing||loading||!!retry" v-if="selection||thought" v-model="thought" maxlength="4000" placeholder="我的想法（可选）"></textarea>
<footer><button class="primary" :disabled="!selection||writing||loading" @click="clip">{{retry?'重试保存':'摘录到'}}「{{target}}」</button><span role="status">{{status}}</span></footer>
</dialog>
</Teleport>
</template>
