#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""核实「A 类残留」的性质：被保护跳过（var() fallback 内 / 浅底段值 / 白名单外令牌）"""
import re, subprocess
from collections import Counter

TOP = r'E:/Heartflow'
SRC = TOP + '/heartflow/project/frontend/src'
TOK = SRC + '/assets/design-tokens.css'

ALLOW = ('--text-', '--bg-', '--accent', '--accent2', '--accent-blue', '--accent-cyan',
         '--accent-purple', '--success', '--success-light', '--warning', '--error', '--danger',
         '--card-bg', '--card-border', '--border-light', '--hf-text', '--hf-bg', '--hf-surface')

def nh(h):
    h = h.lower()
    return '#' + ''.join(c * 2 for c in h[1:]) if len(h) == 4 else h
def nr(i):
    return 'rgba(' + re.sub(r'\s+', '', i) + ')'

lines = open(TOK, encoding='utf-8').read().split('\n')
scope = 'root'
dark_vals, light_vals, offallow_vals = set(), set(), set()
for line in lines:
    s = line.strip()
    if s.startswith('/*') or s.startswith('*'):
        continue
    sel = re.match(r'^\s*([^{}]+?)\s*\{', line)
    if sel:
        sc = sel[1].strip()
        scope = 'light' if re.search(r'\[data-bg\s*=\s*["\']?light', sc, re.I) else (
            'root' if sc.startswith(':root') else 'other')
        continue
    m = re.match(r'\s*(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*;', line)
    if not m:
        continue
    name, v = m.group(1), m.group(2).strip()
    key = nh(v) if v.startswith('#') else nr(v[v.index('(') + 1:v.rindex(')')])
    if not any(name.startswith(p) for p in ALLOW):
        offallow_vals.add(key)
    elif scope == 'light':
        light_vals.add(key)
    else:
        dark_vals.add(key)

st = subprocess.run(['git', 'status', '--porcelain'], cwd=TOP, capture_output=True,
                    text=True, encoding='utf-8', errors='replace').stdout
others = set()
for l in st.split('\n'):
    if len(l) < 4:
        continue
    c, p = l[:2], l[3:].strip()
    if c != '??' and c.strip():
        others.add(p.replace('\\', '/'))

HEX = re.compile(r'(?<![0-9A-Za-z#-])#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})(?![0-9A-Za-z-])')
RGBA = re.compile(r'rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*(?:,\s*([0-9.]+)\s*)?\)', re.I)
VARFALL = re.compile(r'var\(\s*--[a-zA-Z0-9_-]+\s*,')

cat = Counter()
examples = {}
import os
for dp, dn, fns in os.walk(SRC):
    dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.') and d != '__tests__']
    for fn in fns:
        if not fn.endswith(('.vue', '.css')):
            continue
        p = os.path.join(dp, fn)
        rp = 'heartflow/' + os.path.relpath(p, TOP).replace(os.sep, '/')
        if rp in others:
            continue
        t = open(p, encoding='utf-8', errors='replace').read()
        if fn.endswith('.vue'):
            t = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', t, re.S))
        t = re.sub(r'/\*.*?\*/', ' ', t, flags=re.S)
        if 'design-tokens.css' in p:
            continue  # 令牌源本身（脚本刻意排除，防递归）
        for ln in t.split('\n'):
            # 括号感知地剔除 var(--x, <fallback>) 的 fallback 内容（受保护，不该计入残留）
            prot = ''
            i = 0
            while i < len(ln):
                m = re.search(r'var\(\s*--[a-zA-Z0-9_-]+\s*,', ln[i:])
                if not m:
                    prot += ln[i:]
                    break
                prot += ln[i:i + m.start()]
                j = i + m.end()
                depth = 1
                while j < len(ln) and depth:
                    if ln[j] == '(':
                        depth += 1
                    elif ln[j] == ')':
                        depth -= 1
                    j += 1
                prot += 'var(--x)'
                i = j
            def handle(m):
                key = m.group(0)
                k = nh(key) if key.startswith('#') else nr(key[key.index('(') + 1:key.rindex(')')])
                if k in offallow_vals:
                    cat['白名单外令牌值（如 --brand-*/--amber-*）'] += 1
                elif k in light_vals:
                    cat['浅底段同值（脚本有意不替换）'] += 1
                elif k in dark_vals:
                    cat['深底同值（应已清零！）'] += 1
                    examples.setdefault('深底同值', (rp, ln.strip()[:120]))
                else:
                    cat['非令牌色（C 类装饰色）'] += 1
                return ''
            for m in HEX.finditer(prot):
                handle(m)
            for m in RGBA.finditer(prot):
                handle(m)

print('=== 干净文件中裸色的性质分解 ===')
for k, v in cat.most_common():
    print('  %-34s %d 处' % (k, v))
if '深底同值' in examples:
    print('\n  ⚠️ 深底同值残留样例：', examples['深底同值'])
