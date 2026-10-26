#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""裸投影 83 处重量化（第十八波附产）：box-shadow 声明的刻度归属与值分布。"""
import os, re, subprocess
from collections import Counter, defaultdict

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')

raw = subprocess.run(['git', 'status', '--porcelain'], cwd='E:/Heartflow',
                     capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
others = set()
untracked = set()
for line in raw.split('\n'):
    if len(line) < 4:
        continue
    code, p = line[:2], line[3:].strip().strip('"')
    if code == '??':
        untracked.add(p)
    elif code.strip():
        others.add(p)

groups = defaultdict(lambda: {'n': 0, 'files': set(), 'samples': []})

for dp, dn, fns in os.walk(SRC):
    dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.') and d != '__tests__']
    for fn in fns:
        if not fn.endswith(('.vue', '.css')):
            continue
        p = os.path.join(dp, fn)
        rp = 'heartflow/' + os.path.relpath(p, ROOT).replace(os.sep, '/')
        if rp in others or rp in untracked:
            continue
        if os.path.basename(p) == 'design-tokens.css':
            continue
        rel = os.path.relpath(p, SRC).replace(os.sep, '/')
        t = open(p, encoding='utf-8', errors='replace').read()
        if fn.endswith('.vue'):
            t = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', t, re.S))
        t = re.sub(r'/\*.*?\*/', '', t, flags=re.S)
        # 逐声明扫描（跨行声明用括号感知拼接）
        buf = ''
        for ln in t.split('\n'):
            buf += (' ' if buf else '') + ln.strip()
            if ';' in buf or '{' in buf:
                decl, buf = buf, ''
                m = re.search(r'box-shadow\s*:\s*([^;{}]+)', decl)
                if not m:
                    continue
                val = ' '.join(m.group(1).split())
                if 'var(--hf-shadow' in val:
                    key = '已用刻度'
                else:
                    key = val
                g = groups[key]
                g['n'] += 1
                g['files'].add(rel)
                if len(g['samples']) < 3:
                    g['samples'].append((rel, val[:110]))

scaled = groups.pop('已用刻度', {'n': 0})
print('已用 --hf-shadow-* 刻度的声明：%d 处' % scaled['n'])
print('裸投影（未用刻度）：%d 处 / %d 个唯一值 / %d 文件' % (
    sum(g['n'] for g in groups.values()), len(groups),
    len(set().union(*[g['files'] for g in groups.values()]))))
print('\n=== 按值频次（前 25）===')
for val, g in sorted(groups.items(), key=lambda x: -x[1]['n'])[:25]:
    print('  ×%-3d %s' % (g['n'], val[:120]))
    print('       %s' % ', '.join(sorted(g['files'])[:3]))
tail = [g['n'] for val, g in sorted(groups.items(), key=lambda x: -x[1]['n'])[25:]]
print('\n第 25 名之后：%d 个值 / 合计 %d 处（长尾）' % (len(tail), sum(tail)))
# 现有刻度值
print('\n=== 现有 7+1 档刻度值（design-tokens.css :root）===')
src = open(os.path.join(SRC, 'assets/design-tokens.css'), encoding='utf-8').read()
for m in re.finditer(r'(--hf-shadow-[a-z0-9]+)\s*:\s*([^;]+);', src):
    print('  %-22s %s' % (m.group(1), m.group(2).strip()))
