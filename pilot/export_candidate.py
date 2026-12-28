"""Export a verified pilot alongside its exact stable base. No Git publication."""
from pathlib import Path
from hashlib import sha256
import json,zipfile,os

here=Path(__file__).resolve().parent
os.chdir(here)
from release_inputs import version,basefiles,pilotfiles,fingerprint,check_assets
root=here.parent
dest=root/'dist'/version
dest.mkdir(parents=True,exist_ok=True)
ui=dest/f'Suiye-UI-Pilot-{version}.zip'
src=dest/f'Suiye-Source-Pilot-{version}.zip'
built=here/'build'/f'Suiye-Vue-Pilot-{version}.zip'
def require(ok,name):
 if not ok:raise ValueError(name)
def publish(path,data):
 if path.exists():
  require(path.read_bytes()==data,str(path)+' already exists with different contents')
 else:
  with path.open('xb') as f:f.write(data)
receipt=json.loads((here/'build/verified.json').read_text('utf8'))
require(receipt['sources']==fingerprint(),'source changed since verification')
require(receipt['bundle']==sha256(built.read_bytes()).hexdigest(),'unverified extension')
with zipfile.ZipFile(built) as z:
 require(not z.testzip(),'zip')
 require("live.js" not in z.namelist(),"duplicate editor")
 m=json.loads(z.read('manifest.json'))
 require(m['version']==version,'version')
 base=json.loads((root/'ext/manifest.json').read_text('utf8'))
 base['permissions'].append('offscreen')
 base['optional_host_permissions']+=['http://*/*','https://*/*']
 for k in ('permissions','optional_host_permissions','host_permissions'):
  require(m[k]==base[k],k)
 check_assets(z.read,z.namelist())
 for name in z.namelist():
  require(Path(name).name==name and name not in ('.','..'),name)
 (dest/'ext').mkdir(exist_ok=True)
 for name in z.namelist():publish(dest/'ext'/name,z.read(name))
publish(ui,built.read_bytes())
from io import BytesIO
stream=BytesIO()
with zipfile.ZipFile(stream,'w') as out:
 for k in basefiles:
  out.writestr(zipfile.ZipInfo(k),(root/k).read_bytes(),zipfile.ZIP_DEFLATED)
 for name in pilotfiles:
  out.writestr(zipfile.ZipInfo('pilot/'+name),Path(name).read_bytes(),zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(stream) as archive:
 require({k:sha256(archive.read(k)).hexdigest() for k in archive.namelist()}==receipt['sources'],'source archive mismatch')
publish(src,stream.getvalue())
with zipfile.ZipFile(src) as z:require(not z.testzip(),'source')
publish(dest/'SHA256.txt',''.join(sha256(f.read_bytes()).hexdigest()+'  '+f.name+'\n' for f in (ui,src)).encode())
print(ui.stat().st_size,src.stat().st_size)
