#!/usr/bin/env python3
# W2 第三批：把前景（color / -webkit-text-fill-color）上的强调色用法
#   var(--accent)        -> var(--accent-text)
#   var(--accent-rgb)    -> var(--accent-text-rgb)   （仅当出现在 color: 行的 rgba() 中）
# 迁移到专用文字通道 --accent-text（深底提亮 / 浅底加深，由 stores/style.ts 计算）。
# 只改 color / -webkit-text-fill-color 行；不动 background/border/fill 等。
# 跳过并发(dirty)文件；保留原始换行符（CRLF/LF 原样），仅当确有替换才写回。幂等。
import os, re, subprocess

ROOT = 'E:/Heartflow/heartflow/project/frontend/src'
TOP = 'E:/Heartflow'

TARGET_RE = re.compile(r'^\s*(color|-webkit-text-fill-color)\s*:')

def is_dirty(relpath):
    out = subprocess.run(['git', 'status', '--porcelain', '--', relpath],
                         cwd=TOP, capture_output=True, text=True).stdout.strip()
    return bool(out)

def migrate(text):
    lines = text.split('\n')
    out = []
    changed = False
    for line in lines:
        cr = line.endswith('\r')
        content = line[:-1] if cr else line
        if TARGET_RE.match(content) and 'var(--accent' in content:
            nc = content.replace('var(--accent-rgb)', 'var(--accent-text-rgb)') \
                       .replace('var(--accent)', 'var(--accent-text)')
            if nc != content:
                changed = True
                content = nc
        out.append(content + ('\r' if cr else ''))
    return '\n'.join(out), changed

files = []
for base in ['components', 'modules']:
    for dp, _, fns in os.walk(os.path.join(ROOT, base)):
        for fn in fns:
            if fn.endswith('.vue'):
                files.append(os.path.join(dp, fn))

total = 0
changed_files = []
for fp in files:
    rel = os.path.relpath(fp, TOP).replace('\\', '/')
    if is_dirty(rel):
        continue
    with open(fp, 'rb') as f:
        raw = f.read()
    text = raw.decode('utf-8')
    new, changed = migrate(text)
    if changed:
        with open(fp, 'wb') as f:
            f.write(new.encode('utf-8'))
        changed_files.append(rel)
        total += 1

print(f'已迁移 {total} 个干净文件：')
for r in changed_files:
    print(' ', r)
