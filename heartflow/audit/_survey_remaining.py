#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""设计令牌治理 · 剩余裸值普查（第八波选题依据）
按「文件是否被他方并发改动」分组，区分【可立即治理】与【须排除】。
"""
import os, re, subprocess, json
from collections import Counter, defaultdict

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')

# ---- git status：区分 untracked(??) / 他人并发(M/A) ----
raw = subprocess.run(['git', 'status', '--porcelain'], cwd=ROOT,
                     capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
untracked, others = set(), set()
for line in raw.split('\n'):
    if len(line) < 4:
        continue
    code, path = line[:2], line[3:].strip().strip('"')
    path = path.replace('\\/', '/')
    if code == '??':
        untracked.add(path)
    elif code.strip():
        others.add(path)

def rel_repo(p):
    return 'heartflow/' + os.path.relpath(p, ROOT).replace('\\', '/')

# 裸 timing-function：关键字须为独立词（前后不可为 [A-Za-z0-9_-]）
KW = re.compile(r'(?<![A-Za-z0-9_-])(ease-in-out|ease-in|ease-out|ease|linear)(?![A-Za-z0-9_-])')
CB = re.compile(r'cubic-bezier\(')
FW = re.compile(r'(?<![A-Za-z0-9_-])font-weight\s*:\s*(?!var\()([0-9]{2,3}|bold|normal|light|medium|semibold|black|extrabold)(?![A-Za-z0-9_-])')
SHADOW = re.compile(r'(?<![A-Za-z0-9_-])box-shadow\s*:\s*(?!none|var\()')

buckets = defaultdict(lambda: {'files': set(), 'hits': 0})
files_by_kind = defaultdict(list)
for dirpath, dirnames, filenames in os.walk(SRC):
    dirnames[:] = [d for d in dirnames if d not in ('node_modules',) and not d.startswith('.')]
    for fn in filenames:
        if not fn.endswith(('.vue', '.css')):
            continue
        p = os.path.join(dirpath, fn)
        rp = rel_repo(p)
        if rp in untracked:
            kind = 'untracked(??)'
        elif rp in others:
            kind = 'others(M/A)'
        else:
            kind = 'CLEAN'
        try:
            text = open(p, encoding='utf-8', errors='replace').read()
        except Exception:
            continue
        # 仅统计 CSS 区域：.vue 只看 <style> 内
        if fn.endswith('.vue'):
            blocks = re.findall(r'<style[^>]*>(.*?)</style>', text, re.S)
            text = '\n'.join(blocks)
        n_ease = len(KW.findall(text)) + len(CB.findall(text))
        n_fw = len(FW.findall(text))
        n_sh = len(SHADOW.findall(text))
        for kindname, n in (('ease', n_ease), ('fontWeight', n_fw), ('shadow', n_sh)):
            if n:
                b = buckets[(kindname, kind)]
                b['files'].add(rp)
                b['hits'] += n
                files_by_kind[(kindname, kind)].append((rp, n))

print('=== 剩余裸值普查（.vue <style> + .css）===')
for kindname in ('ease', 'fontWeight', 'shadow'):
    print('\n【%s】' % kindname)
    for kind in ('CLEAN', 'others(M/A)', 'untracked(??)'):
        b = buckets.get((kindname, kind))
        if not b:
            print('  %-14s 0' % kind)
            continue
        print('  %-14s %3d 处 / %3d 文件' % (kind, b['hits'], len(b['files'])))
        if kind == 'CLEAN':
            for rp, n in sorted(files_by_kind[(kindname, kind)], key=lambda x: -x[1])[:20]:
                print('        %3d  %s' % (n, rp))

print('\n=== CLEAN 文件中的裸 easing 明细（可立即治理）===')
tot = 0
for rp, n in sorted(files_by_kind[('ease', 'CLEAN')], key=lambda x: -x[1]):
    p = os.path.join(ROOT, rp.replace('heartflow/', '', 1))
    text = open(p, encoding='utf-8', errors='replace').read()
    if rp.endswith('.vue'):
        text = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', text, re.S))
    vals = Counter()
    for m in KW.finditer(text):
        vals[m.group(1)] += 1
    for m in CB.finditer(text):
        vals['cubic-bezier'] += 1
    tot += n
    print('  %-72s %s' % (rp.replace('heartflow/project/frontend/src/', ''), dict(vals)))
print('  合计 %d 处' % tot)
