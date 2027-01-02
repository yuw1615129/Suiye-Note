// Bound markup before DOM construction, including tiny repeated elements.
export function checkMarkup(text:string){
 let count=0
 for(let i=text.indexOf('<');i>=0;i=text.indexOf('<',i+1)){
  if(++count>200000)throw Error('文档结构过于复杂，请拆分后再打开')
 }
}
// Read a single bounded WordprocessingML part. No archive extraction or relationship fetching.
const limit=8*1024*1024
function check(valid:boolean){
 if(!valid)throw Error('DOCX 损坏、加密或格式不受支持')
}
const table=Uint32Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)
 return n
})
function checksum(data:Uint8Array){
 let n=0xffffffff
 for(const byte of data)n=(n>>>8)^table[(n^byte)&255]
 return (n^0xffffffff)>>>0
}
async function mainPart(buffer:ArrayBuffer){
 const v=new DataView(buffer),word=(p:number)=>v.getUint16(p,true),num=(p:number)=>v.getUint32(p,true)
 let end=v.byteLength-22
 while(end>=Math.max(0,v.byteLength-65557)&&num(end)!==0x06054b50)end--
 check(end>=0&&num(end)===0x06054b50&&end+22+word(end+20)===v.byteLength&&num(end+4)===0)
 const count=word(end+10),directory=num(end+16)
 check(count<=4096&&directory+num(end+12)===end)
 const name=(p:number,size:number)=>new TextDecoder().decode(new Uint8Array(buffer,p,size))
 let p=directory
 for(let i=0;i<count;i++){
  check(p+46<=end&&num(p)===0x02014b50)
  const size=word(p+28),next=p+46+size+word(p+30)+word(p+32)
  check(next<=end)
  if(name(p+46,size)==='word/document.xml'){
   const method=word(p+10),compressed=num(p+20),length=num(p+24),local=num(p+42)
   check(!(word(p+8)&1)&&(method===0||method===8)&&local+30<=directory&&num(local)===0x04034b50)
   check(word(local+8)===method&&name(local+30,word(local+26))==='word/document.xml')
   if(length>limit)throw Error('Word 正文解压后不能超过 8 MiB')
   const start=local+30+word(local+26)+word(local+28)
   check(start+compressed<=directory)
   const bytes=new Uint8Array(buffer,start,compressed)
   const out=new Uint8Array(length)
   if(method===0){check(length===compressed);out.set(bytes)}
   else{
    const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    let offset=0
    try{
     while(true){
      const {value,done}=await reader.read()
      if(done)break
      check(offset+value.length<=length)
      out.set(value,offset);offset+=value.length
     }
     check(offset===length)
    }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
   }
   check(checksum(out)===num(p+16))
   return new TextDecoder('utf-8',{fatal:true}).decode(out)
  }
  p=next
 }
 throw Error('缺少 Word 正文')
}
export async function docxText(buffer:ArrayBuffer){
 const xml=await mainPart(buffer)
 check(!/<!DOCTYPE|<!ENTITY/i.test(xml))
 checkMarkup(xml)
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 const ns=doc.documentElement.namespaceURI
 check(doc.documentElement.localName==='document'&&!!ns&&['http://schemas.openxmlformats.org/wordprocessingml/2006/main','http://purl.oclc.org/ooxml/wordprocessingml/main'].includes(ns))
 const body=doc.getElementsByTagNameNS(ns,'body')[0]
 check(!!body&&!doc.querySelector('parsererror'))
 const parts:string[]=[]
 const walker=doc.createTreeWalker(body,NodeFilter.SHOW_ELEMENT,{acceptNode(node){
  const e=node as Element
  return e.namespaceURI===ns&&['del','moveFrom','drawing','object','pict'].includes(e.localName)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT
 }})
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  const e=node as Element
  if(e.namespaceURI!==ns)continue
  if(e.localName==='t'){check(!e.firstElementChild);parts.push(e.textContent||'')}
  else if(e.localName==='tab')parts.push('\t')
  else if(['p','br','cr'].includes(e.localName))parts.push('\n')
 }
 return parts.join('').trim()
}
