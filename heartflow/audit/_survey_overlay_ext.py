#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""叠加档扩充量化（第十八波候选）：黑叠加余留 + 浅底墨色叠加。

口径：clean 文件（实时 git status 排除 M/??）、.vue <style> + .css、
剥离注释、box-shadow/drop-shadow/text-shadow 声明行不计（归投影刻度）、
var() 引用整体剥离后统计（fallback 内的自引用同值按第十三波门控保留，单独计数）。
"""
import os, re, subprocess
from collections import Counter, defaultdict

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')

raw = subprocess.run(['git', 'status', '--porcelain'], cwd='E:/Heartflow',
                     capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
others = set()
for line in raw.split('\n'):
    if len(line) < 4:
        continue
    code, p = line[:2], line[3:].strip().strip('"')
    if code != '??' and code.strip():
        others.add(p)

RGBA_RE = re.compile(r'rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+))?\s*\)')
SHADOW_LINE = re.compile(r'(box-shadow|drop-shadow|text-shadow)\s*:', re.I)
# 黑/墨两族的刻度内 alpha（来自 design-tokens.css 实测）
BLACK_SCALE = {'.06', '.08', '.12', '.15', '.16', '.18', '.20', '.25', '.30', '.35', '.40', '.50', '.60'}
# 浅底段文字色通道（L551-591 实测）
INK = (31, 27, 22)

def canon(a):
    if a is None:
        return '1.00'
    f = float(a)
    return ('%.2f' % f)

groups = defaultdict(lambda: {'n': 0, 'files': set(), 'samples': []})

def add(tag, ch, alpha, rel, ln):
    g = groups[(tag, ch, alpha)]
    g['n'] += 1
    g['files'].add(rel)
    if len(g['samples']) < 3:
        g['samples'].append((rel, ln.strip()[:100]))

for dp, dn, fns in os.walk(SRC):
    dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.') and d != '__tests__']
    for fn in fns:
        if not fn.endswith(('.vue', '.css')):
            continue
        p = os.path.join(dp, fn)
        rp = 'heartflow/' + os.path.relpath(p, ROOT).replace(os.sep, '/')
        if rp in others:
            continue
        if os.path.basename(p) == 'design-tokens.css':
            continue
        rel = os.path.relpath(p, SRC).replace(os.sep, '/')
        t = open(p, encoding='utf-8', errors='replace').read()
        if fn.endswith('.vue'):
            t = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', t, re.S))
        t = re.sub(r'/\*.*?\*/', '', t, flags=re.S)
        for ln in t.split('\n'):
            if SHADOW_LINE.search(ln):
                continue
            line = re.sub(r'var\([^()]*\)', '', ln)   # 剥离 var() 引用（含 fallback）
            for m in RGBA_RE.finditer(line):
                ch = (int(m.group(1)), int(m.group(2)), int(m.group(3)))
                a = canon(m.group(4))
                if ch == (0, 0, 0):
                    tag = '黑·刻度内' if ('.' + a.lstrip('0') if a != '1.00' else 'solid') in BLACK_SCALE or a == '1.00' else '黑·刻度外'
                    if a == '1.00':
                        tag = '黑·实色'
                    else:
                        key = ('%.2f' % float(a))
                        tag = '黑·刻度内' if key in {('%.2f' % float(x)) for x in BLACK_SCALE} else '黑·刻度外'
                    add(tag, ch, a, rel, ln)
                elif ch == INK:
                    add('墨(31,27,22)', ch, a, rel, ln)

print('=== 汇总（clean 文件、非投影、剥离 var()）===')
agg = defaultdict(int)
for (tag, ch, a), g in groups.items():
    agg[tag] += g['n']
for k, v in sorted(agg.items(), key=lambda x: -x[1]):
    print('  %-14s %d 处' % (k, v))

for tag in ['黑·刻度外', '黑·实色', '墨(31,27,22)']:
    rows = [(a, g) for (t, ch, a), g in groups.items() if t == tag]
    if not rows:
        continue
    print('\n=== %s：按 alpha 频次 ===' % tag)
    for a, g in sorted(rows, key=lambda x: -x[1]['n']):
        print('  α=%-6s ×%-4d 文件 %d 个 | %s' % (a, g['n'], len(g['files']), g['samples'][0][0]))
    print('  合计 %d 处 / %d 个 alpha 档 / %d 文件' % (
        sum(g['n'] for _, g in rows), len(rows), len(set().union(*[g['files'] for _, g in rows]))))
