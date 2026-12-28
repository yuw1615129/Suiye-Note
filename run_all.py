from pathlib import Path
import subprocess,sys
root=Path(__file__).resolve().parent
commands=[['node','harness/ai-contract.mjs']]+[[sys.executable,'-X','utf8',s.name] for s in sorted(root.glob('*.py')) if s.name!=Path(__file__).name]
failed=[]
for cmd in commands:
 print('Running',cmd[-1],flush=True)
 try:
  if subprocess.run(cmd,cwd=root,timeout=120).returncode:failed.append(cmd[-1])
 except subprocess.TimeoutExpired:failed.append(cmd[-1])
print('FAILED' if failed else 'PASS',failed or len(commands))
sys.exit(bool(failed))
