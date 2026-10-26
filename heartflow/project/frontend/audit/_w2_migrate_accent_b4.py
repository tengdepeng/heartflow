#!/usr/bin/env python3
# W2 第四批：补全第三批未覆盖的强调色「前景文字」迁移。
# 第三批只走了 components/modules 的 color: / -webkit-text-fill-color: 行。
# 本批：
#   1) 扫描范围扩到整个 src（views/layouts/App 等所有 .vue）
#   2) 前景属性扩展到 color / -webkit-text-fill-color / fill / stroke / caret-color
#   3) 仅把行内 var(--accent) / var(--accent-rgb) 替换为文字专用通道
#      --accent-text / --accent-text-rgb（深底提亮 / 浅底加深，stores/style.ts 计算）。
#   4) 不动 background/border/box-shadow/text-shadow/outline/gradient 等。
# 跳过并发(dirty)文件（实时 git status --porcelain 推导）；保留原始换行符；
# 仅当确有替换才写回；幂等。输出变更文件清单到 _w2_b4_files.txt。
import os, re, subprocess

ROOT = 'E:/Heartflow/heartflow/project/frontend/src'
TOP = 'E:/Heartflow'

# 前景属性：值里的 var(--accent) 一律是「作为前景可见色」，替换为文字专用通道安全。
TARGET_RE = re.compile(r'^\s*(color|-webkit-text-fill-color|fill|stroke|caret-color)\s*:')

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
for dp, _, fns in os.walk(ROOT):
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

with open(os.path.join(TOP, 'heartflow/project/frontend/audit/_w2_b4_files.txt'), 'w', encoding='utf-8') as f:
    f.write('\n'.join(changed_files) + ('\n' if changed_files else ''))

print(f'第四批已迁移 {total} 个干净文件：')
for r in changed_files:
    print(' ', r)
