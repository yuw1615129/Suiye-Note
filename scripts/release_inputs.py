from pathlib import Path
import json
from hashlib import sha256

here=Path(__file__).resolve().parent
root=here.parent
version=json.loads((root/'package.json').read_text('utf8'))['version']
inventory=json.loads((root/'scripts/files.json').read_text('utf8'))
assets={name:root/path for name,path in inventory['assets'].items()}
generated={'manifest.json','THIRD-PARTY.txt','style.css','panel.css'}
pageScripts=inventory['pages']

def fingerprint():
 names=json.loads((here/'sources.json').read_text('utf8'))
 if names!=sorted(set(names)):raise ValueError('Source inventory order or duplicates')
 result={}
 for name in names:
  path=root/name
  if path.is_symlink() or not path.resolve().is_relative_to(root):raise ValueError(name)
  result[name]=sha256(path.read_bytes()).hexdigest()
 return result

def check_assets(read,names):
 manifest=json.loads(read('manifest.json'))
 if manifest['version']!=version or {k:v for k,v in manifest.items() if 'permissions' in k}!=inventory['permissions']:
  raise ValueError('Version or permission drift')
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
