"""Build the extension and certify only full test runs."""
from pathlib import Path
import json, shutil, subprocess, sys, tempfile, os, zipfile
here=Path(__file__).resolve().parent
root=here.parent
os.chdir(root)
from release_inputs import version,fingerprint,assets,check_assets,check_notes
from hashlib import sha256
if not __debug__:raise RuntimeError('Tests require assertions')
import argparse
parser=argparse.ArgumentParser()
parser.add_argument('--area',action='append')
parser.add_argument('--build-only',action='store_true')
args=parser.parse_args()
if args.area and args.build_only:parser.error('Choose build or tests')
subprocess.run([sys.executable,'-X','utf8','scripts/audit.py'],check=True)
before=fingerprint()
lock=json.loads((root/'package-lock.json').read_text('utf8'))
if version!=lock['version'] or version!=lock['packages']['']['version']:raise RuntimeError('Package version mismatch')
vue=json.loads((root/'node_modules/vue/package.json').read_text('utf8'))['version']
if vue!=lock['packages']['node_modules/vue']['version']:raise RuntimeError('Installed Vue version mismatch')

subprocess.run(['npm.cmd' if os.name=='nt' else 'npm','run','compile'],check=True)
(root/'build/RELEASE.md').write_bytes(check_notes().encode())
def write(file,text):
 file.write_text(text,encoding='utf8')
def load(file):
 return file.read_text(encoding='utf8')
with tempfile.TemporaryDirectory(dir=root/'build') as tmp:
 work=Path(tmp)
 ext=work/'ext'
 ext.mkdir()
 for name,path in assets.items():shutil.copyfile(path,ext/name)
 base=root/'public'
 write(ext/'THIRD-PARTY.txt',load(root/'THIRD_PARTY_NOTICES.md')+'\n'+load(root/'LICENSE')+'\n'+load(base/'THIRD-PARTY.txt')+f'\nVue {vue}\n'+load(root/'node_modules/vue/LICENSE')+'\nMermaid 13.0.0\n'+load(root/'node_modules/mermaid/LICENSE')+'\n'+load(root/'node_modules/mermaid/THIRD_PARTY_NOTICES'))
 shutil.copyfile(base/'manifest.json',ext/'manifest.json')
 base=root/'src/styles'
 for css,extra in [('panel.css','tokens.css'),('style.css','workspace.css')]:
  shared=''
  if css=='panel.css':
   shared='\n'.join(line.replace('#body ', '#panelEdit ') for line in load(base/'style.css').splitlines()
                    if line.startswith(('#body .','.clipControls','.sourceJump')) and not line.startswith(('#body .cm-content{','#body .cm-scroller{')))
  write(ext/css,load(base/css)+'\n'+load(base/'theme.css')+'\n'+shared+'\n'+load(base/extra))
 check_assets(lambda name:(ext/name).read_bytes(),[p.name for p in ext.iterdir()])
 for script in ext.glob('*.js'):subprocess.run(['node','--check',str(script)],check=True)
 if fingerprint()!=before:raise RuntimeError('Sources changed during build')
 ext=ext.rename(root/'build/ext')
 if args.build_only:sys.exit(0)
 flags=[arg for area in args.area or [] for arg in ['--area',area]]
 subprocess.run([sys.executable,'-X','utf8','tests/harness/runner.py',str(ext),*flags],check=True)
 if fingerprint()!=before:raise RuntimeError('Sources changed during tests')
 if args.area:sys.exit(0)
 dest=root/'build'/f'Suiye-Note-{version}.zip'
 with zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(ext.iterdir()):z.writestr(zipfile.ZipInfo(f.name),f.read_bytes(),zipfile.ZIP_DEFLATED)
 with zipfile.ZipFile(dest) as z:
  assert not z.testzip() and all(z.read(f.name)==f.read_bytes() for f in ext.iterdir())
 if fingerprint()!=before:raise RuntimeError('Sources changed during verification')
 write(root/'build/verified.json',json.dumps(dict(sources=before,bundle=sha256(dest.read_bytes()).hexdigest())))
 print(dest)
