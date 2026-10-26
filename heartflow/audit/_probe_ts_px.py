#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""逐处列出 .ts 内联裸 px（clean 文件），用于甄别「可令牌化 / 不可动」"""
import os, re, subprocess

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

STR = re.compile(r'''(['"`])([^'"`]{0,200}?\d+(?:\.\d+)?px[^'"`]{0,200}?)\1''')
TARGETS = [
    'engine/data-port-converter.ts',
    'engine/rendering/animation-pipeline.ts',
    'main.ts',
    'modules/customization/carrier-advanced.ts',
    'modules/customization/layouts.ts',
    'modules/customization/useRoomShellAppearance.ts',
    'modules/customization/workspace-advanced.ts',
    'modules/design-tokens/schema.ts',
    'modules/launcher/space3d.ts',
    'modules/visualization/chart-interaction.ts',
]
for rel in TARGETS:
    p = os.path.join(SRC, rel)
    if not os.path.exists(p):
        continue
    rp = 'heartflow/' + os.path.relpath(p, ROOT).replace(os.sep, '/')
    if rp in others:
        print('\n### %s  ⚠️ 他人并发改动中，跳过' % rel)
        continue
    lines = open(p, encoding='utf-8', errors='replace').read().split('\n')
    print('\n### %s' % rel)
    for i, ln in enumerate(lines, 1):
        s = ln.strip()
        if s.startswith('//') or s.startswith('*') or s.startswith('/*'):
            continue
        for m in STR.finditer(ln):
            body = m.group(2)
            if 'var(--hf' in body:
                continue
            print('  L%-5d %s' % (i, body[:150]))
