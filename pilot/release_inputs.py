from pathlib import Path
import json
from hashlib import sha256

here=Path(__file__).resolve().parent
root=here.parent
version=json.loads((here/'package.json').read_text('utf8'))['version']
inventory=json.loads((root/'scripts/files.json').read_text('utf8'))
basefiles=['ext/'+k for k in inventory['extension']]+inventory['tests']+'''
run_all.py package.json package-lock.json README.md README.en.md LICENSE THIRD_PARTY_NOTICES.md CONTRIBUTING.md SECURITY.md TRADEMARK.md CHANGELOG.md CODE_OF_CONDUCT.md docs/PRIVACY.md docs/USER_GUIDE.md .gitattributes .github/workflows/check.yml .github/ISSUE_TEMPLATE/bug.md .github/PULL_REQUEST_TEMPLATE.md
.gitignore scripts/audit.py scripts/files.json harness/common.py harness/ai-contract.mjs
harness/ai-prompts.golden.json harness/performance-baseline.json'''.split()
pilotfiles='''.gitignore README.md package.json package-lock.json tsconfig.json vite.config.mjs
 prompt-center.js prompts.js skills.js prompts_test.py cm6.js cm6.d.ts editorHost.ts editor_host_test.py
 commands.js source.js sources.py capture.js editor.js worker.js float.js main.ts clipParser.ts Panel.vue Feed.vue controller.js panel.html tokens.css theme.css
 workspace.ts disk.js disk.d.ts workspace.js workspace.html workspace.css Library.vue NoteCard.vue TopBar.vue
 research.ts diagnostic_chat_test.py multi_project_test.py research_flow_test.py diag-ui.js research_test.py history.ts history_test.py ai.js assistant_test.py context_test.py live_quote_test.py toolbar_parity_test.py vault_test.py restore_test.py tombstone_test.py quote_boundary_test.py outline_state_test.py flow_test.py journey_test.py scale_test.py native_smoke.py Chat.vue chat_test.py chat_layout_test.py ai-contract.mjs ai_errors.py ai_delivery_test.py editor_stability_test.py Assistant.vue EditTools.vue EditSuggestion.vue ProviderSettings.vue SendPreview.vue edit.js
 DialogHeading.vue SafetyDialog.vue BackupDialog.vue backup.js reliability_test.py recall_index_test.py MemoryDialog.vue memory.js DiagnosticsView.vue SourceDialog.vue
 install_current.py capture_recovery_test.py upgrade_check.py anchor.js closed_test.py recall.html recall.ts STORAGE.md notedb.js notedb.d.ts snapshot.js idb_test.py annotation_test.py read_budget_test.py volumes_test.py migration_test.py vault.js highlighting_test.py web_reading_test.py polish_test.py layout_test.py reading_test.py navigation_test.py tools_test.py disk_test.py verify.py benchmark.py component_test.py workspace_test.py dialogs_test.py ai_ui_test.py queue_isolation_test.py export_candidate.py'''.split()+['release_inputs.py']
def fingerprint():
 files=[root/name for name in basefiles]+[here/name for name in pilotfiles]
 return {f.relative_to(root).as_posix():sha256(f.read_bytes()).hexdigest() for f in files}

# One source per shipped file. The four generated assets are assembled separately.
overrides={'prompt-center.js':'prompt-center.js','prompts.js':'prompts.js','skills.js':'skills.js','notedb.js':'notedb.js','snapshot.js':'snapshot.js','recall.html':'recall.html','recall.js':'build/recall.js','anchor.js':'anchor.js','vault.js':'vault.js','diag-ui.js':'diag-ui.js','ai.js':'ai.js','panel-editor.js':'build/panel-editor.js','commands.js':'commands.js','source.js':'source.js','capture.js':'capture.js','editor.js':'editor.js','worker.js':'worker.js','float.js':'float.js','panel.js':'controller.js','panel.html':'panel.html','memory.js':'memory.js',
 'edit.js':'edit.js','backup.js':'backup.js','index.html':'workspace.html','app.js':'workspace.js',
 'workspace-vue.js':'build/workspace-vue.js','panel-vue.js':'build/panel-vue.js'}
generated={'manifest.json','THIRD-PARTY.txt','style.css','panel.css'}
assets={name:root/'ext'/name for name in inventory['extension'] if name!='live.js' and name not in generated}
assets.update({name:here/source for name,source in overrides.items()})
pageScripts={'index':['workspace-vue.js' if s=='live.js' else s for s in inventory['pages']['index']],
 'panel':[*inventory['pages']['panel'],'panel-vue.js']}
for scripts in pageScripts.values():scripts.insert(scripts.index("source-url.js")+1,"capture.js")
for scripts in pageScripts.values():scripts.insert(scripts.index("capture.js")+1,"commands.js");scripts.insert(scripts.index('commands.js')+1,'prompts.js');scripts.insert(scripts.index('prompts.js')+1,'prompt-center.js')
pageScripts['recall']=['markdown.js','source-url.js','recall.js']
for scripts in pageScripts.values():scripts.insert(0,'notedb.js')
pageScripts['recall']=['source-url.js','notedb.js','markdown.js','recall.js']
def check_assets(read,names):
 from html.parser import HTMLParser
 if set(names)!=set(assets)|generated:raise ValueError('Unexpected package contents')
 for name,path in assets.items():
  if read(name)!=path.read_bytes():raise ValueError('Asset drift: '+name)
 class Scripts(HTMLParser):
  def __init__(self):
   super().__init__()
   self.files=[]
  def handle_starttag(self,tag,attrs):
   if tag=='script':self.files.append(dict(attrs).get('src'))
 for page,expected in pageScripts.items():
  parser=Scripts()
  parser.feed(read(page+'.html').decode('utf8'))
  if parser.files!=expected or not set(expected)<=set(assets):raise ValueError('Script order: '+page)
