#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
按 hunk 粒度拆分 git diff 补丁：只保留「属于我方」的 hunk，导出后可用
`git apply --cached --unidiff-zero` 精确写入暂存区，从而不把他人并发改动
裹进我方提交（纪律：非己勿动 / 逐文件精确 add）。

判定规则：hunk 正文（含 +/- 行）命中 MINE_PATTERNS 中任一模式即保留。
"""
import re
import subprocess
import sys

REPO = 'E:/Heartflow'
TARGET = sys.argv[1]          # 仓库相对路径
MINE_PATTERNS = sys.argv[2:]  # 保留该 hunk 的关键词

raw = subprocess.run(
    ['git', 'diff', '-U0', '--', TARGET],
    cwd=REPO, capture_output=True, text=True, encoding='utf-8',
).stdout

if not raw.strip():
    print('NO_DIFF')
    sys.exit(0)

lines = raw.split('\n')
# 头部 = 首个 hunk 之前的所有行
head_end = 0
for i, l in enumerate(lines):
    if l.startswith('@@'):
        head_end = i
        break
header = lines[:head_end]
hunks = []
cur = None
for l in lines[head_end:]:
    if l.startswith('@@'):
        if cur:
            hunks.append(cur)
        cur = [l]
    elif cur is not None:
        cur.append(l)
if cur:
    hunks.append(cur)

kept, dropped = [], []
for h in hunks:
    body = '\n'.join(h[1:])
    if any(p in body for p in MINE_PATTERNS):
        kept.append(h)
    else:
        dropped.append(h)

out = '\n'.join(header + [l for h in kept for l in h])
if not out.endswith('\n'):
    out += '\n'
sys.stdout.write(out)

print(f'# hunk 总数={len(hunks)} 保留={len(kept)} 丢弃={len(dropped)}', file=sys.stderr)
for h in dropped:
    print('# [DROPPED-foreign] ' + h[0], file=sys.stderr)
for h in kept:
    print('# [KEPT-mine]     ' + h[0], file=sys.stderr)
