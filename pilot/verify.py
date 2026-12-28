"""Isolated side-panel experiment. Never write into the stable extension."""
from pathlib import Path
import json, shutil, subprocess, sys, tempfile, os, zipfile
here=Path(__file__).resolve().parent
root=here.parent
os.chdir(here)
from release_inputs import version,fingerprint,pilotfiles,assets,check_assets
from hashlib import sha256
if not __debug__:raise RuntimeError('Tests require assertions')
import argparse
areas={
 'ci_ready':'diag_retention_test diag_test fixes_test idb_test multi_project_test sharing_test skills_test vault_test',
 'check107':'live_quote_test context_test chat_layout_test research_flow_test ai_delivery_test',
 'check106':'context_test chat_layout_test research_flow_test ai_delivery_test',
 'check105':'research_flow_test chat_layout_test context_test chat_test flow_test',
 'check104':'chat_test research_flow_test chat_layout_test context_test',
 'check103':'chat_test providers_test prompts_test context_test',
 'check102':'flow_test context_test assistant_test chat_layout_test ai_errors',
 'workflow':'editor_stability_test sources toolbar_parity_test restore_test quote_boundary_test outline_state_test flow_test layout_test workspace_test navigation_test polish_test',
 'journey':'journey_test scale_test history_test fixes_test sharing_test',
 'capture':'annotation_test closed_test highlighting_test web_reading_test reading_test capture_recovery_test queue_isolation_test',
 'panel':'component_test layout_test polish_test recall_index_test revisit_test panel_test',
 'chat':'prompts_test diagnostic_chat_test multi_project_test chat_layout_test ai_delivery_test research_flow_test context_test assistant_test chat_test ai_ui_test edit_test skills_test history_test research_test',
 'storage':'read_budget_test idb_test volumes_test migration_test tombstone_test disk_test concurrency_test backup2_test history_test vault_test'
}
parser=argparse.ArgumentParser()
parser.add_argument('--area',choices=areas,action='append')
selected=parser.parse_args().area
before=fingerprint()
lock=json.loads((here/'package-lock.json').read_text('utf8'))
if version!=lock['version'] or version!=lock['packages']['']['version']:raise RuntimeError('Package version mismatch')
vue=json.loads((here/'node_modules/vue/package.json').read_text('utf8'))['version']
if vue!=lock['packages']['node_modules/vue']['version']:raise RuntimeError('Installed Vue version mismatch')

subprocess.run(['npm.cmd' if os.name=='nt' else 'npm','run','build'],check=True)
inventory=json.loads((root/'scripts/files.json').read_text())
def write(file,text):
 file.write_text(text,encoding='utf8')
def load(file):
 return file.read_text(encoding='utf8')
with tempfile.TemporaryDirectory(dir=here) as tmp:
 work=Path(tmp)
 ext=work/'ext'
 ext.mkdir()
 for name,path in assets.items():shutil.copyfile(path,ext/name)
 base=root/'ext'
 write(ext/'THIRD-PARTY.txt',load(root/'THIRD_PARTY_NOTICES.md')+'\n'+load(root/'LICENSE')+'\n'+load(base/'THIRD-PARTY.txt')+f'\nVue {vue}\n'+load(here/'node_modules/vue/LICENSE'))
 manifest=json.loads(load(base/'manifest.json'))
 if manifest['version']!='0.5.9':raise ValueError('Expected UI Lab 0.5.9')
 manifest['permissions'].append('offscreen')
 manifest['optional_host_permissions']+=['http://*/*','https://*/*']
 manifest['version']=version
 manifest['name']='随页摘录'
 manifest['description']='划词保存网页原文与出处，跨站收集到同一篇笔记，回访高亮，整理并导出 Markdown。AI 功能可选。'
 write(ext/'manifest.json',json.dumps(manifest,ensure_ascii=False,indent=2))
 for css,extra in [('panel.css','tokens.css'),('style.css','workspace.css')]:
  shared=''
  if css=='panel.css':
   shared='\n'.join(line.replace('#body ', '#panelEdit ') for line in load(base/'style.css').splitlines()
                    if line.startswith(('#body .','.clipControls','.sourceJump')) and not line.startswith(('#body .cm-content{','#body .cm-scroller{')))
  write(ext/css,load(base/css)+'\n'+load(here/'theme.css')+'\n'+shared+'\n'+load(here/extra))
 check_assets(lambda name:(ext/name).read_bytes(),[p.name for p in ext.iterdir()])
 shutil.copytree(root/'harness',work/'harness',ignore=shutil.ignore_patterns('__pycache__'))
 for f in ['run_all.py',*inventory['tests']]:shutil.copyfile(root/f,work/f)
 shutil.copyfile(here/'ai-contract.mjs',work/'harness/ai-contract.mjs')
 for test in [here/'ai_errors.py',here/'sources.py',*sorted(here.glob('*_test.py'))]:
  if test.name not in pilotfiles:raise ValueError(test.name+' missing from source inventory')
  shutil.copyfile(test,work/test.name)
 for script in ext.glob('*.js'):subprocess.run(['node','--check',str(script)],check=True)
 (work/'screenshots').mkdir()
 if selected:
  if os.environ.get('SUIYE_HEADED')=='1':
   common=work/'harness/common.py'
   write(common,load(common).replace('headless=True','headless=False'))
  tests=dict.fromkeys(name for area in selected for name in areas[area].split())
  for name in tests:
   print('Running',name,flush=True)
   subprocess.run([sys.executable,'-X','utf8',name+'.py'],cwd=work,check=True,timeout=120)
  if fingerprint()!=before:raise RuntimeError('Sources changed during tests')
  print('Incremental PASS',len(tests))
  sys.exit(0)
 subprocess.run([sys.executable,'-X','utf8','run_all.py'],cwd=work,check=True)
 shutil.copyfile(work/'screenshots/target061.png',here/'build/target061.png')
 shutil.copyfile(work/'screenshots/workspace.png',here/'build/workspace.png')
 for shot in (work/'screenshots').glob('*06[3456].png'):shutil.copyfile(shot,here/'build'/shot.name)
 dest=here/'build'/f'Suiye-Vue-Pilot-{version}.zip'
 with zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(ext.iterdir()):z.writestr(zipfile.ZipInfo(f.name),f.read_bytes(),zipfile.ZIP_DEFLATED)
 with zipfile.ZipFile(dest) as z:
  assert not z.testzip() and all(z.read(f.name)==f.read_bytes() for f in ext.iterdir())
 if fingerprint()!=before:raise RuntimeError('Sources changed during verification')
 write(here/'build/verified.json',json.dumps(dict(sources=before,bundle=sha256(dest.read_bytes()).hexdigest())))
 print(dest)
