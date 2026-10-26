#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""普查 .ts 文件中的裸缓动 / 裸字重（判断第七波排除 .ts 的取舍是否需要修正）"""
import os, re, subprocess
from collections import Counter

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')

raw = subprocess.run(['git', 'status', '--porcelain'], cwd=ROOT,
                     capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
others = set()
for line in raw.split('\n'):
    if len(line) < 4:
        continue
    code, p = line[:2], line[3:].strip().strip('"')
    if code != '??' and code.strip():
        others.add(p)

# 字符串字面量里的裸缓动（如 transition: '0.2s ease'）
KW = re.compile(r'(?<![A-Za-z0-9_-])(ease-in-out|ease-in|ease-out|ease|linear)(?![A-Za-z0-9_-])')
CB = re.compile(r'cubic-bezier\(')
FW = re.compile(r'fontWeight\s*:\s*[\'"]?\s*(\d{3})')
FWSTR = re.compile(r'font-weight\s*:\s*[\'"]?\s*(\d{3})')

kinds = Counter()
detail = []
for dirpath, dirnames, filenames in os.walk(SRC):
    dirnames[:] = [d for d in dirnames if d != 'node_modules' and not d.startswith('.')]
    for fn in filenames:
        if not fn.endswith('.ts'):
            continue
        p = os.path.join(dirpath, fn)
        rp = 'heartflow/' + os.path.relpath(p, ROOT).replace('\\', '/')
        text = open(p, encoding='utf-8', errors='replace').read()
        lines = text.split('\n')
        for i, ln in enumerate(lines, 1):
            s = ln.strip()
            if s.startswith('//') or s.startswith('*') or s.startswith('/*'):
                continue
            if KW.search(s) or CB.search(s):
                kind = 'others' if rp in others else 'clean'
                kinds['ease-' + kind] += 1
                detail.append(('ease', kind, rp.replace('heartflow/project/frontend/src/', ''), i, s[:110]))
            for m in list(FW.finditer(ln)) + list(FWSTR.finditer(ln)):
                kind = 'others' if rp in others else 'clean'
                kinds['fw-' + kind] += 1
                detail.append(('fw', kind, rp.replace('heartflow/project/frontend/src/', ''), i, s[:110]))

print('=== .ts 文件裸值统计 ===')
for k, v in sorted(kinds.items()):
    print('  %-14s %d' % (k, v))
print('\n=== 明细（最多 40 条）===')
for d in detail[:40]:
    print('  [%s|%s] %s:%d  %s' % d)
