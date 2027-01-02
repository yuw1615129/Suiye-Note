import {parseClips} from '../capture/clipParser'
declare function proseOnly(text:string):string
declare function parseStoredNote(raw:string|null,id:string):Note|null
declare function anchorHint(url:string,text:string):string
declare function captureUrl(url:string):{url:string,limited:boolean}
type Note={id:string,title:string,body:string,time:number,deletedAt?:number}
export type Ref={id:string,pos:number,end?:number,sourceGroup?:string,group?:string,signature:string,label:string,url?:string}
export type Material={uid?:string,rev?:string,kind:string,label:string,text:string,ref?:Ref}
export type Turn={question:string,answer:string,label:string,refs?:(Ref|null)[]}
export const project=(id:string)=>localStorage.getItem('suiye.project.v1.'+id)||''
function read(id:string){
 const n=parseStoredNote(NoteDB.getItem('suiye-lab:'+id),id)
 if(n&&!n.deletedAt&&n.time>0)return n
}
export function noteChoices(n:Note,wholeOnly=false):Material[]{
 const make=(pos:number,text:string,name:string,url?:string)=>{
  const label=name.slice(0,80)||'未命名资料'
  return {kind:'evidence:'+n.id+':'+pos,text,label,ref:{id:n.id,pos,signature:anchorHint(n.id,text),label,url}}
 }
 const choices=[make(-1,n.body,'全文 · '+n.title)]
 if(wholeOnly)return choices
 const prose=proseOnly(n.body)
 for(const m of parseClips(prose)){
  let url
  try{const u=captureUrl(m[2]);if(!u.limited)url=u.url}catch{}
  choices.push(make(m.index!,m[0],'摘录 · '+m[1],url))
 }
 // Only saved Markdown spans are offered. No access to the reader's file cache.
 for(const m of prose.matchAll(/^> 本地摘录 · [^\r\n]+\r?\n> [^\r\n]*(?:\r?\n> [^\r\n]*)*|^我的想法：[^\r\n]+(?:\r?\n想法续行：[^\r\n]*)*/gm)){
  const pos=m.index!,text=n.body.slice(pos,pos+m[0].length)
  const item=make(pos,text,(text.startsWith('>')?'本地摘录':'个人批注')+' · '+n.title)
  if(text.startsWith('我的想法：'))item.text=text.replace(/\r?\n想法续行：/g,'\n')
  item.kind='reading:'+n.id+':'+pos
  Object.assign(item.ref,{end:pos+text.length})
  choices.push(item)
 }
 const stack:{level:number,m:Material}[]=[]
 function finish(end:number){
  const {m}=stack.pop()!,r=m.ref!
  r.end=end;m.text=n.body.slice(r.pos,end);r.signature=anchorHint(n.id,m.text)
 }
 for(const h of prose.matchAll(/^(#{1,6})[ \t]+(.+)$/gm)){
  while(stack.length&&stack.at(-1)!.level>=h[1].length)finish(h.index!)
  const m=make(h.index!,'','章节 · '+n.title.slice(0,30)+' / '+h[2])
  m.kind='section:'+n.id+':'+h.index;stack.push({level:h[1].length,m});choices.push(m)
 }
 while(stack.length)finish(n.body.length)
 return choices
}
export function availableNotes(ids:{id:string,title:string}[],group:string){
 return ids.filter(n=>!group||project(n.id)===group)
}
export function choices(id:string,wholeOnly=false){
 const n=read(id)
 return n?noteChoices(n,wholeOnly):[]
}
// Revalidate only attached notes, once per distinct ID, immediately before sending.
export function unchanged(items:Material[]){
 // A validation pass sees just one snapshot of each note and project. Never cache across sends.
 const snapshots=new Map<string,ReturnType<typeof read>>()
 const groups=new Map<string,string>()
 const byNote=new Map<string,Map<string,Material>>()
 for(const m of items){
  if(!m.ref||m.ref.pos===-2&&m.kind==='web')continue
  const id=m.ref.id
  if(!groups.has(id))groups.set(id,project(id))
  const group=groups.get(id)
  if(m.ref.group&&group!==m.ref.group)return false
  if(m.ref.sourceGroup!==undefined&&group!==m.ref.sourceGroup)return false
  if(!snapshots.has(id))snapshots.set(id,read(id))
  const n=snapshots.get(id)
  if(!n)return false
  if(m.ref.end&&!m.kind.startsWith('section:')&&!m.kind.startsWith('reading:')){
   if(m.kind.startsWith('local:')){
    if(!n||passageText(m.ref,n)!==m.text||m.ref.label!==m.label||!m.label.endsWith(' · '+(n.title||'未命名').slice(0,60)))return false
    if(m.kind.startsWith('local:body:')&&n.body!==m.text)return false
    continue
   }
   if(!n||passageText(m.ref,n)!==m.text||m.label!=='片段 · '+(n.title||'未命名').slice(0,70))return false
   continue
  }
  if(m.ref.pos===-1&&m.kind==='evidence:'+id+':-1'){
   if(n.body!==m.text||m.label!==('全文 · '+n.title).slice(0,80))return false
   continue
  }
  if(!byNote.has(id))byNote.set(id,new Map(noteChoices(n).map(x=>[x.kind,x])))
  if(m.kind==='web'){
   const exact=byNote.get(id)!.get('evidence:'+id+':'+m.ref.pos)
   if(!exact||exact.ref?.signature!==m.ref.signature)return false
   continue
  }
  const now=byNote.get(id)!.get(m.kind)
  if(m.kind.startsWith('reading:')&&now?.ref?.signature!==m.ref.signature)return false
  if(!now||now.text!==m.text||now.label!==m.label)return false
 }
 return true
}
export function citations(t:Turn){
 return [...new Set(Array.from(t.answer.matchAll(/\[(\d{1,6})\]/g),m=>Number(m[1])))].map(num=>({num,source:t.refs?.[num-1]}))
}
export function report(t:Turn){
 const lines=citations(t).map(({num,source:s})=>'['+num+'] '+(s?s.label+(s.url?' <'+s.url+'>':''):'编号无效，需核对'))
 return t.answer+(lines.length?'\n\n## 引用核对\n\n'+lines.join('\n\n'):'')
}

// Scan only on explicit submit. Bound retained text and let a newer query cancel this one.
export async function passages(ids:{id:string}[],query:string,group:string,cancelled:()=>boolean){
 const hits:Material[]=[]
 let tick=performance.now()
 const words=query.split(/\s+/)
 for(const {id} of ids){
  if(performance.now()-tick>10){
   await new Promise(resolve=>setTimeout(resolve,0));tick=performance.now()
   if(cancelled())return []
  }
  const n=read(id)
  if(!n||group&&project(id)!==group)continue
  for(const line of n.body.matchAll(/[^\r\n]+/g)){
   if(/data:image\//i.test(line[0]))continue
   if(!words.every(w=>line[0].includes(w)))continue
   const at=line[0].indexOf(words[0])
   if(at<0)continue
   const pos=line.index!+Math.max(0,at-160),end=Math.min(pos+640,line.index!+line[0].length)
   const text=n.body.slice(pos,end),label='片段 · '+(n.title||'未命名').slice(0,70)
   hits.push({kind:'passage:'+id+':'+pos,text,label,ref:{id,pos,end,label,group,signature:anchorHint(id,text)}})
   if(hits.length===20)return hits
  }
 }
 return hits
}
export function passageText(r:Ref,n=read(r.id)){
 if(!n||!r.end||r.group&&project(r.id)!==r.group)return ''
 const text=n.body.slice(r.pos,r.end)
 return anchorHint(n.id,text)===r.signature?text:''
}
