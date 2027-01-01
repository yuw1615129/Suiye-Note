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

def release_notes(rows,expected):
 import re
 sections=[]
 previous=None
 if not rows or rows[0]['version']!=expected:raise ValueError('Missing current changelog')
 for row in rows:
  v=row['version']
  if not re.fullmatch(r'(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}',v):raise ValueError('Invalid version')
  key=tuple(map(int,v.split('.')))
  if previous and key>=previous:raise ValueError('Duplicate or unordered version '+v)
  previous=key
  if type(row['internal']) is not bool or not row['title'].strip() or not row['changes']:raise ValueError(v)
  if v=='1.1.2' and not row['internal']:raise ValueError('Internal candidate')
  label='（内部候选版，未独立发布）' if row['internal'] else ''
  lines=['# '+v+' · '+row['title']+label,'']
  for entry in row['changes']:
   if entry['kind'] not in ('新增','优化','修复','安全','内部','记录') or not entry['text'].strip():raise ValueError(v)
   lines.append('- 【'+entry['kind']+'】'+entry['text'])
  sections.append('\n'.join(lines)+'\n')
 return '\n'.join(sections),sections[0]

def check_notes(write=False):
 rows=json.loads((root/'src/shared/changelog.json').read_text('utf8'))
 markdown,draft=release_notes(rows,version)
 if json.loads((root/'public/manifest.json').read_text('utf8'))['version']!=version:raise ValueError('Manifest version mismatch')
 path=root/'CHANGELOG.md'
 if write:path.write_bytes(markdown.encode())
 if path.read_text('utf8')!=markdown:raise ValueError('Run npm run changelog')
 return draft

def fingerprint():
 check_notes()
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

if __name__=='__main__':
 import argparse
 parser=argparse.ArgumentParser()
 parser.add_argument('--write',action='store_true')
 draft=check_notes(parser.parse_args().write)
 (root/'build').mkdir(exist_ok=True)
 (root/'build/RELEASE.md').write_bytes(draft.encode())
