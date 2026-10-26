#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第十波选题普查：lint 护栏未覆盖的两个领域
   ① 颜色（hex / rgb 字面量）—— lint 不检查颜色
   ② .ts 内联样式字符串里的裸 px / 阴影 —— lint 只扫 .vue/.css（.ts 是盲区）
   按「文件是否被他方并发改动」分组。"""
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

HEX = re.compile(r'#[0-9a-fA-F]{3,8}\b')
RGBA = re.compile(r'rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+')
TS_PX = re.compile(r'''['"][^'"]{0,160}?\d+px[^'"]{0,160}?['"]''')
TS_SHADOW = re.compile(r'''['"][^'"]{0,160}?(box-shadow|rgba?\([^'"]*\))[^'"]{0,160}?['"]''')

def kind_of(p):
    rp = 'heartflow/' + os.path.relpath(p, ROOT).replace(os.sep, '/')
    return 'others' if rp in others else 'clean'

color_hits = Counter()
color_files = {'clean': set(), 'others': set()}
distinct_hex = Counter()
ts_px = Counter()
ts_px_files = {'clean': set(), 'others': set()}
ts_shadow = Counter()
ts_shadow_files = {'clean': set(), 'others': set()}

for dp, dn, fns in os.walk(SRC):
    dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.') and d != '__tests__']
    for fn in fns:
        p = os.path.join(dp, fn)
        k = kind_of(p)
        rel = os.path.relpath(p, SRC).replace(os.sep, '/')
        if fn.endswith(('.vue', '.css')):
            t = open(p, encoding='utf-8', errors='replace').read()
            if fn.endswith('.vue'):
                t = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', t, re.S))
            n = len(HEX.findall(t)) + len(RGBA.findall(t))
            if n:
                color_hits[k] += n
                color_files[k].add(rel)
            if k == 'clean':
                for h in HEX.findall(t):
                    distinct_hex[h.lower()] += 1
        elif fn.endswith('.ts'):
            t = open(p, encoding='utf-8', errors='replace').read()
            px = [h for h in TS_PX.findall(t) if 'var(--hf' not in h]
            if px:
                ts_px[k] += len(px)
                ts_px_files[k].add(rel)
            sh = [h for h in TS_SHADOW.findall(t) if 'var(--hf' not in h and 'px' in h[0]]
            if sh:
                ts_shadow[k] += len(sh)
                ts_shadow_files[k].add(rel)

print('=== ① 裸颜色（hex + rgb 字面量，.vue/.css）—— lint 未覆盖 ===')
print('  clean %d 处 / %d 文件   |   others %d 处 / %d 文件'
      % (color_hits['clean'], len(color_files['clean']),
         color_hits['others'], len(color_files['others'])))
print('  干净文件中不同 hex 值 %d 个；出现 ≥3 次的前 20：' % len(distinct_hex))
for h, c in [(h, c) for h, c in distinct_hex.most_common(20) if c >= 3]:
    print('     %3d  %s' % (c, h))
tail = sum(c for h, c in distinct_hex.items() if c < 3)
print('     （其余仅出现 1-2 次的零散值合计 %d 处）' % tail)

print('\n=== ② .ts 内联样式裸 px（lint 盲区，只扫 .vue/.css）===')
print('  clean %d 处 / %d 文件   |   others %d 处 / %d 文件'
      % (ts_px['clean'], len(ts_px_files['clean']), ts_px['others'], len(ts_px_files['others'])))
for f in sorted(ts_px_files['clean'])[:10]:
    print('     %s' % f)

print('\n=== ③ .ts 内联 rgba/box-shadow 字面量 ===')
print('  clean %d 处 / %d 文件   |   others %d 处 / %d 文件'
      % (ts_shadow['clean'], len(ts_shadow_files['clean']),
         ts_shadow['others'], len(ts_shadow_files['others'])))
for f in sorted(ts_shadow_files['clean'])[:10]:
    print('     %s' % f)
