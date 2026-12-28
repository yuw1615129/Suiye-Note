import {parseClips} from '../capture/clipParser'
declare function parseStoredNote(raw:string|null,id:string):{deletedAt?:number,time:number,body:string,clips?:{limitedSource?:string}[]}|null
declare function proseOnly(text:string):string
declare function sameLocation(a:string,b:string):boolean
declare function canLocate(a:string,b:string):boolean
declare const chrome:{runtime:{id:string,onMessage:{addListener(fn:(msg:{type:string,url:string},sender:{id:string,tab?:unknown},reply:(values:string[])=>void)=>boolean|void):void}}}
async function lookup(url:string){
 const values=new Set<string>()
 let units=0,remaining=100
 await NoteDB.visit(url,(key,raw)=>{
  const n=parseStoredNote(raw,key.slice(10))
  if(!n||n.deletedAt||!(n.time>0)||n.clips?.some(c=>c.limitedSource&&sameLocation(c.limitedSource,url)))return
  for(const m of parseClips(proseOnly(n.body))){
   if(!canLocate(m[2],url))continue
   const text=m[0].slice(m[0].indexOf('\n')).replace(/^> /gm,'').trim()
   if(text&&!values.has(text)&&units+text.length<=128000){values.add(text);units+=text.length}
   if(!--remaining)return true
  }
 })
 return [...values]
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(m.type!=='closedLookup'||s.tab||s.id!==chrome.runtime.id)return
 NoteDB.ready.then(()=>lookup(m.url)).then(reply).catch(()=>reply([]))
 return true
})
