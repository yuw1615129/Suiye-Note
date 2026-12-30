export interface EditorHooks {
 changed(clips:unknown):void
 selected():void
 shortcut(event:KeyboardEvent):void
 composition(active:boolean):void
 quotes(text:string):RegExpMatchArray[]
 button(parent:HTMLElement,label:string,click:()=>void):HTMLButtonElement
 statusText(message:string):void
 inline(marker:string):void
 insertLink():void
 tools?():{linesAction(kind:string):void;codeBlock():void;insertTable():void;insertDiagram():void;pickImage():void}|undefined
 askSelection?(task:string,text:string):void
 polish():void
}
export interface EditorPort {
 readonly value:string
 readonly selectionStart:number
 readonly selectionEnd:number
 pickImage():void
 selectionMark():string | undefined
 scrollTop:number
 focus():void
 setSelectionRange(anchor:number,head:number):void
 locate(position:number):void
 folded(from:number,to:number):boolean
 toggleSection(from:number,to:number):void
 load(doc:string,clips?:unknown):void
 appendRemote(insert:string,clips?:unknown):void
 replace(text:string,clips?:unknown):void
 source(enabled:boolean):void
 undo():boolean
 canUndo():boolean
 destroy():void
}
export function createEditor(host:HTMLElement,hooks:EditorHooks & {composing():boolean}):EditorPort
