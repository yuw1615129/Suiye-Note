import {createApp,onMounted,onBeforeUnmount} from 'vue'
import {createEditor,type EditorHooks,type EditorPort} from './cm6.js'

const active=new WeakSet<HTMLElement>()
export function attachEditor(host:HTMLElement, hooks:EditorHooks):EditorPort {
 if(active.has(host)||host.querySelector('.cm-editor'))throw Error('编辑器已挂载')
 let editor:EditorPort | undefined
 let release:(()=>void)|undefined
 let composing=false
 const listeners=new AbortController()
 function composition(value:boolean){
  if(value===composing)return
  composing=value
  hooks.composition(value)
 }
 const app=createApp({
  name:'EditorHost',
  setup(){
   onMounted(()=>{
    editor=createEditor(host,{...hooks,composing:()=>composing})
    release=editor.destroy.bind(editor)
    const options={signal:listeners.signal,capture:true}
    host.addEventListener('compositionstart',()=>composition(true),options)
    host.addEventListener('compositionend',()=>composition(false),options)
    window.addEventListener('pagehide',event=>{
     if(!event.persisted)dispose()
    },options)
   })
   onBeforeUnmount(()=>{
    listeners.abort()
    release?.()
    editor=undefined
    active.delete(host)
    composition(false)
   })
   return ()=>null
  }
 })
 function dispose(){if(active.has(host))app.unmount()}
 active.add(host)
 try{
  app.mount(host)
  if(!editor)throw Error('编辑器初始化失败')
  const port=editor
  const load=port.load.bind(port)
  port.destroy=dispose
  port.load=(doc,clips)=>{composition(false);load(doc,clips)}
  return port
 }catch(error){
  listeners.abort()
  release?.()
  active.delete(host)
  throw error
 }
}
