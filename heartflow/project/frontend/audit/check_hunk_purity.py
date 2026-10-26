#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
核验「本波改动文件是否全部为开工前 clean 文件」。

做法：读取本波文件清单，对每个文件用 git diff 提取「我方 hunk」特征
（含 aria-label=" 的新增行），并核对该 hunk 所在文件是否出现在
其它并发改动的文件集合中（他人脏文件集合由 git status 全量推导）。

注意：git status 的脏文件集合包含我自己的改动，故需按「文件是否只含
我方 aria-label 改动」来区分：
  - 若文件 diff 中除 aria-label 外还有其它实质改动 ⇒ 该文件同时含他人改动
    ⇒ 需 hunk 级拆分暂存，不能整文件 add。
输出分两类：SAFE（只含我方改动，可整文件 add）与 MIXED（含他人改动，需拆 hunk）。
"""
import subprocess, re, sys, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

files = [l.strip() for l in open(sys.argv[1], encoding='utf-8') if l.strip()]

def git(*args):
    return subprocess.run(['git'] + list(args), cwd=ROOT,
                          capture_output=True, text=True).stdout

safe, mixed = [], []
for rel in files:
    out = git('diff', '-U0', '--', rel)
    if not out.strip():
        continue
    hunks = re.split(r'(?=^@@ )', out, flags=re.M)
    mine, theirs = 0, 0
    for h in hunks:
        if not h.startswith('@@'):
            continue
        added = [l for l in h.splitlines() if l.startswith('+') and not l.startswith('+++')]
        removed = [l for l in h.splitlines() if l.startswith('-') and not l.startswith('---')]
        # 我方改动特征：新增行全部含 aria-label=，且移除行全部不含
        # （移除行是原按钮文本，本来就没有 aria-label）
        is_mine = (len(added) > 0
                   and all('aria-label=' in a for a in added)
                   and all('aria-label=' not in r for r in removed))
        if is_mine:
            mine += 1
        else:
            theirs += 1
    if theirs == 0:
        safe.append(rel)
    else:
        mixed.append((rel, mine, theirs))

print('SAFE  %d' % len(safe))
for s in safe:
    print('  OK  ', s)
print('MIXED %d  (含他人并发改动 ⇒ 需 hunk 级拆分暂存)' % len(mixed))
for m in mixed:
    print('  MIX %-70s 我方 %d hunk / 他人 %d hunk' % m)
