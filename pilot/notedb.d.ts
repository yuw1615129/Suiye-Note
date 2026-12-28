declare const NoteDB:{ready:Promise<void>,visit(url:string,accept:(key:string,raw:string|null)=>boolean|void):Promise<void>,getItem(key:string):string|null,keys():string[],readonly active:boolean}
