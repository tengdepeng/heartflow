#!/usr/bin/env python3
# W2 第五批干跑预览（不写任何文件）
import os, re, subprocess

ROOT = 'E:/Heartflow/heartflow/project/frontend/src'
TOP = 'E:/Heartflow'
TARGET_RE = re.compile(r'^\s*(color|-webkit-text-fill-color|fill|stroke|caret-color)\s*:')

def is_dirty(relpath):
    out = subprocess.run(['git', 'status', '--porcelain', '--', relpath],
                         cwd=TOP, capture_output=True, text=True).stdout.strip()
    return bool(out)

files = []
for dp, _, fns in os.walk(ROOT):
    for fn in fns:
        if fn.endswith('.vue'):
            files.append(os.path.join(dp, fn))

nfiles = 0
nlines = 0
exdirty = 0
per_file = []
for fp in files:
    rel = os.path.relpath(fp, TOP).replace('\\', '/')
    if is_dirty(rel):
        exdirty += 1
        continue
    txt = open(fp, 'rb').read().decode('utf-8')
    cnt = 0
    for line in txt.split('\n'):
        c = line.rstrip('\r')
        if TARGET_RE.match(c) and 'var(--accent, ' in c:
            cnt += 1
    if cnt:
        nfiles += 1
        nlines += cnt
        per_file.append((rel, cnt))

print('DRY-RUN b5: would change', nfiles, 'files /', nlines, 'lines; skipped dirty .vue:', exdirty)
print('--- top files ---')
for rel, cnt in sorted(per_file, key=lambda x: -x[1])[:15]:
    print(f'  {cnt:3d}  {rel}')
