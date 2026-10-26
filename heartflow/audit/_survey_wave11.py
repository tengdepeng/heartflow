#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第十一波「建造」前的量化：① 裸装饰色的频次分布与色族结构（设计色板刻度的依据）
   ② 裸投影层的 (y, blur, alpha) 组合分布（设计投影档位的依据）"""
import os, re, subprocess
from collections import Counter, defaultdict

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')
TOP = r'E:/Heartflow'

raw = subprocess.run(['git', 'status', '--porcelain'], cwd=TOP, capture_output=True,
                     text=True, encoding='utf-8', errors='replace').stdout
others = set()
for line in raw.split('\n'):
    if len(line) < 4:
        continue
    code, p = line[:2], line[3:].strip().strip('"')
    if code != '??' and code.strip():
        others.add(p.replace('\\', '/'))

HEX = re.compile(r'(?<![0-9A-Za-z#-])#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})(?![0-9A-Za-z-])')
RGBA = re.compile(r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+)\s*)?\)', re.I)
SHADOW = re.compile(r'box-shadow\s*:\s*([^;{}]+)')

def norm_hex(h):
    h = h.lower()
    return '#' + ''.join(c * 2 for c in h[1:]) if len(h) == 4 else h
def norm_rgba(m):
    r, g, b, a = m
    return 'rgba(%s,%s,%s,%s)' % (r, g, b, a if a is not None else '1')

def strip_fallback(line):
    out, i = '', 0
    while i < len(line):
        m = re.search(r'var\(\s*--[a-zA-Z0-9_-]+\s*,', line[i:])
        if not m:
            out += line[i:]
            break
        out += line[i:i + m.start()]
        j = i + m.end()
        depth = 1
        while j < len(line) and depth:
            if line[j] == '(':
                depth += 1
            elif line[j] == ')':
                depth -= 1
            j += 1
        out += 'var(--x)'
        i = j
    return out

colors = Counter()
color_ctx = defaultdict(Counter)   # 色值 → 出现属性
shadows = Counter()
shadow_forms = Counter()
files_all = set()

for dp, dn, fns in os.walk(SRC):
    dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.') and d != '__tests__']
    for fn in fns:
        if not fn.endswith(('.vue', '.css')):
            continue
        p = os.path.join(dp, fn)
        rp = 'heartflow/' + os.path.relpath(p, TOP).replace(os.sep, '/')
        if rp in others or 'design-tokens.css' in p:
            continue
        t = open(p, encoding='utf-8', errors='replace').read()
        if fn.endswith('.vue'):
            t = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', t, re.S))
        t = re.sub(r'/\*.*?\*/', ' ', t, flags=re.S)
        for ln in t.split('\n'):
            s = strip_fallback(ln)
            # 属性上下文
            pm = re.search(r'([a-zA-Z-]+)\s*:\s*', s)
            prop = pm.group(1) if pm else '?'
            for m in HEX.finditer(s):
                v = norm_hex(m.group(0))
                colors[v] += 1
                color_ctx[v][prop] += 1
            for m in RGBA.finditer(s):
                v = norm_rgba(m.groups())
                colors[v] += 1
                color_ctx[v][prop] += 1
            sm = SHADOW.search(s)
            if sm and 'var(--hf' not in sm.group(1):
                val = sm.group(1).strip()
                shadow_forms[re.sub(r'\s+', ' ', val)] += 1
                for layer in re.split(r',(?![^()]*\))', val):
                    lm = re.match(r'^(inset\s+)?(?:([\d.]+)px\s+)?([\d.]+)px\s+([\d.]+)px\s+rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$',
                                  re.sub(r'\s+', ' ', layer.strip()))
                    if lm:
                        shadows[(lm.group(2) or '0', lm.group(3), lm.group(4),
                                 lm.group(8), 'inset' if lm.group(1) else 'no')] += 1

print('=== ① 裸装饰色：总计 %d 处 / %d 个色值 ===' % (sum(colors.values()), len(colors)))
print('  频次分布：', end=' ')
buckets = Counter()
for v, c in colors.items():
    if c >= 100: buckets['≥100'] += 1
    elif c >= 20: buckets['20-99'] += 1
    elif c >= 5: buckets['5-19'] += 1
    elif c >= 2: buckets['2-4'] += 1
    else: buckets['=1'] += 1
print(dict(buckets))
print('  ---- 前 30 色值（累计覆盖）----')
cum = 0
for v, c in colors.most_common(30):
    cum += c
    ctx = color_ctx[v].most_common(2)
    print('    %4d  %-26s 主用于 %s' % (c, v, ' / '.join('%s×%d' % x for x in ctx)))
print('  前 30 覆盖 %d 处（占 %d 处的 %.0f%%）' % (cum, sum(colors.values()), 100.0*cum/max(1,sum(colors.values()))))

# 色族：白色透明叠加族
white_alpha = {v: c for v, c in colors.items() if v.startswith('rgba(255,255,255,')}
black_alpha = {v: c for v, c in colors.items() if v.startswith('rgba(0,0,0,')}
print('\n  白色透明叠加族：%d 个色值 / %d 处' % (len(white_alpha), sum(white_alpha.values())))
print('    ', ' '.join('%s×%d' % (v.replace('rgba(255,255,255,', 'w').replace(')', ''), c)
                       for v, c in sorted(white_alpha.items(), key=lambda x: -x[1])))
print('  黑色透明族：%d 个色值 / %d 处' % (len(black_alpha), sum(black_alpha.values())))
print('    ', ' '.join('%s×%d' % (v.replace('rgba(0,0,0,', 'b').replace(')', ''), c)
                       for v, c in sorted(black_alpha.items(), key=lambda x: -x[1])))

print('\n=== ② 裸投影层：%d 处 ===' % sum(shadows.values()))
print('  (x偏移, y偏移, blur, alpha, inset) 组合：%d 种' % len(shadows))
for k, c in shadows.most_common(20):
    print('    %4d  x=%-4s y=%-4s blur=%-4s a=%-5s %s' % (c, k[0], k[1], k[2], k[3], k[4]))
print('  ---- 完整声明形态 top 8 ----')
for v, c in shadow_forms.most_common(8):
    print('    %4d  %s' % (c, v[:100]))
