import subprocess, os, re
AUDIT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(AUDIT, '..', 'project', 'frontend'))
TOP = subprocess.run(['git', 'rev-parse', '--show-toplevel'], cwd=ROOT,
                     capture_output=True, text=True).stdout.strip().replace('\\', '/')
print('TOP =', TOP, '| ROOT =', ROOT)
lines = [l.strip() for l in open(os.path.join(AUDIT, '_wave12_my_files.txt'), encoding='utf-8') if l.strip()]
print('files =', len(lines), '| first =', repr(lines[0]))
for rel in lines[:3]:
    d = subprocess.run(['git', 'diff', '-U0', '--', rel], cwd=TOP, capture_output=True, text=True)
    print('---', rel.split('/')[-1], 'rc=', d.returncode, 'len=', len(d.stdout))
    print(repr(d.stdout[:200]))
    if d.stderr:
        print('stderr:', d.stderr[:200])
