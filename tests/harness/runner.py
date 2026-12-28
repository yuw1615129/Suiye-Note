"""Run each registered case in a fresh process against an isolated unpacked extension."""
from pathlib import Path
import argparse, json, os, shutil, subprocess, sys, tempfile
tests = Path(__file__).resolve().parents[1]
root = tests.parent

def inventory():
    spec = json.loads((tests/'suites.json').read_text('utf8'))
    cases, groups = spec['cases'], spec['groups']
    discovered = {p.relative_to(root).as_posix() for p in tests.rglob('test_*.py')}
    discovered.add('tests/harness/ai-contract.mjs')
    if set(cases) != discovered or len({Path(p).name.casefold() for p in cases}) != len(cases):
        raise ValueError('Duplicate or unregistered case: '+str(discovered ^ set(cases)))
    for name, group in groups.items():
        if not group or len(group)!=len(set(group)) or set(group)-discovered:
            raise ValueError('Bad test suite '+name)
    return cases,groups

def run(ext, areas, output):
    if not __debug__ or os.environ.get('PYTHONOPTIMIZE'):
        raise RuntimeError('Tests require assertions')
    cases,groups = inventory()
    selected = set().union(*(groups[k] for k in areas)) if areas else set(cases)
    failed = []
    output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        shutil.copytree(ext,work/'ext')
        for folder in ['fixtures','harness']:
            shutil.copytree(tests/folder,work/folder,ignore=shutil.ignore_patterns('__pycache__'))
        common = work/'harness/common.py'
        if os.environ.get('SUIYE_HEADED')=='1':
            common.write_text(common.read_text('utf8').replace('headless=True','headless=False'),encoding='utf8')
        (work/'screenshots').mkdir()
        env = dict(os.environ,PYTHONPATH=str(work),PYTHONDONTWRITEBYTECODE='1')
        for case in cases:
            if case not in selected:continue
            print('Running',case,flush=True)
            cmd = ['node','harness/ai-contract.mjs'] if case.endswith('.mjs') else [sys.executable,'-X','utf8',str(root/case)]
            try:
                if subprocess.run(cmd,cwd=work,env=env,timeout=120).returncode:failed.append(case)
            except subprocess.TimeoutExpired:
                failed.append(case)
        if not failed and not areas and not all((work/'screenshots'/n).exists() for n in ['target061.png','workspace.png']):
            raise RuntimeError('Missing screenshots')
        for shot in (work/'screenshots').glob('*.png'):
            shutil.copyfile(shot,output/shot.name)
    if failed:raise RuntimeError('FAILED '+str(failed))
    print('PASS',len(selected),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('ext',type=Path)
    parser.add_argument('--area',choices=inventory()[1],action='append')
    args=parser.parse_args()
    run(args.ext,args.area,root/'build/screenshots')
