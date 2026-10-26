#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""打印候选浮层文件的遮罩行上下文，用于人工分诊（真浮层 vs 装饰层/常驻层）。"""
import os, sys, re, json, io

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OVERLAY_RE = re.compile(r'class="[^"]*(?:overlay|mask|backdrop|scrim)[^"]*"', re.I)

files = json.load(io.open(os.path.join(ROOT, 'audit', '_esc2.json'), encoding='utf-8'))['clean']
only = sys.argv[1:] if len(sys.argv) > 1 else None
for h in files:
    if only and not any(o in h['file'] for o in only):
        continue
    fp = os.path.join(ROOT, h['file'].replace('/', os.sep))
    lines = io.open(fp, encoding='utf-8').read().split('\n')
    print('=' * 70)
    print(h['file'], '(%d lines)' % h['lines'])
    for i, ln in enumerate(lines):
        if OVERLAY_RE.search(ln):
            lo = max(0, i - 2); hi = min(len(lines), i + 4)
            for j in range(lo, hi):
                mark = '>>' if j == i else '  '
                print(' %s %4d| %s' % (mark, j + 1, lines[j].rstrip()[:160]))
            print('  ' + '-' * 40)
