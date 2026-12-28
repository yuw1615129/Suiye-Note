/** Callers mask fenced code with spaces so these UTF-16 offsets still index the editor. */
export function parseClips(prose:string):RegExpMatchArray[]{
 const clips:RegExpMatchArray[]=[]
 // A second source marker starts its own clip, even without a blank separator.
 // Match each line independently. Keep the original line endings and legacy blank line.
 const header=/^> 原文摘录自 \[([^\r\n]*)\]\((https?:\/\/[^\s]+)\)\r?\n(?:\r?\n)?/gm
 const nextHeader=new RegExp(header.source,'my')
 const line=/> [^\n]*(?:\n|$)/y
 for(const match of prose.matchAll(header)){
  const start=match.index!,body=start+match[0].length
  let end=body
  line.lastIndex=body
  while(line.test(prose)){
   if(prose.startsWith('> 原文摘录自 [',end)){
    nextHeader.lastIndex=end
    if(nextHeader.test(prose))break
   }
   end=line.lastIndex
  }
  if(end===body)continue
  match[0]=prose.slice(start,end)
  clips.push(match)
 }
 return clips
}
