import {readFileSync} from 'node:fs'
const {version}=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8'))
import vue from '@vitejs/plugin-vue'
export default ({mode})=>({

 publicDir:false, plugins:[vue()],
 define:{__PILOT_VERSION__:JSON.stringify(version),'process.env.NODE_ENV':'"production"'},
 build:{emptyOutDir:!['workspace','editor','recall'].includes(mode),outDir:'build',lib:{entry:mode==='recall'?'src/highlight/recall.ts':mode==='editor'?'src/editor/cm6.js':mode==='workspace'?'src/workspace/workspace.ts':'src/sidepanel/main.ts',formats:['iife'],name:mode==='recall'?'Recall':mode==='editor'?'PanelEditor':mode==='workspace'?'WorkspaceUI':'PanelPilot',fileName:()=>mode==='recall'?'recall.js':mode==='editor'?'panel-editor.js':mode==='workspace'?'workspace-vue.js':'panel-vue.js'}}
})
