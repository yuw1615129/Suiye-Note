"""Offline release inventory and high-confidence privacy checks. Do not print matches."""
from pathlib import Path
import argparse, hashlib, re, subprocess, sys, zipfile
root=Path(__file__).resolve().parents[1]
from release_inputs import fingerprint,version
rules=[rb'-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----',rb'(?:sk-|gh[pousr]_|github_pat_|AKIA)[a-zA-Z0-9_-]{20,}',rb'https?://[^\s/:]+:[^\s/@]+@',rb'[a-z]:[\\/]users[\\/]',rb'[\w.+-]+@(?:qq|gmail|outlook)\.com']
def check(name,data):
 if name.lower().endswith(('.pem','.key','.crx','.env','.log','.zip')) or any(re.search(r,data,re.I) for r in rules):
  raise ValueError('Review required: '+name)
def audit():
 parser=argparse.ArgumentParser()
 parser.add_argument('--packages',action='store_true')
 args=parser.parse_args()
 allowed=fingerprint()
 if (root/'.git').exists():
  tracked=set(subprocess.check_output(['git','ls-files','-z'],cwd=root).decode().split('\0'))-{''}
  if tracked!=set(allowed):raise ValueError('Source inventory mismatch: '+str(tracked^set(allowed)))
 for name in allowed:
  if name.endswith('.py') and not name.startswith(('tests/','scripts/')):raise ValueError(name)
  if Path(name).name.startswith('test_') and not name.startswith('tests/'):raise ValueError(name)
  if name.endswith('.md'):
   for url in re.findall(r'\]\(([^)]+)\)',(root/name).read_text('utf8')):
    if ':' not in url and not (root/name).parent.joinpath(url.split('#')[0]).exists():raise ValueError(name+' '+url)
  p=root/name
  if not p.is_file() or p.is_symlink() or not p.resolve().is_relative_to(root):raise ValueError(name)
  check(name,p.read_bytes())
 print('Source inventory PASS',len(allowed))
 if not args.packages:return
 d=root/'dist'/version
 for item in ('UI','Source'):
  path=d/(f'Suiye-Note-{version}.zip' if item=='UI' else f'Suiye-Note-Source-{version}.zip')
  if hashlib.sha256(path.read_bytes()).hexdigest()+'  '+path.name not in (d/'SHA256.txt').read_text().splitlines():raise ValueError(path.name)
  with zipfile.ZipFile(path) as z:
   if len(z.namelist())!=len(set(z.namelist())) or z.testzip():raise ValueError('Invalid ZIP')
   files={name:z.read(name) for name in z.namelist()}
   expected=allowed if item=='Source' else {p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in (d/'ext').iterdir()}
   if {k:hashlib.sha256(data).hexdigest() for k,data in files.items()}!=expected:raise ValueError('Asset drift')
   for k,data in files.items():check(k,data)
   print(item,'PASS',len(files))
if __name__=='__main__':audit()
