#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第十一波「建造」对象量化：只对**可建刻度**的裸色排名
   排除：① 用户数据色（B 类）② 与既有令牌同值（A 类，已治理）③ 令牌源本身
   并按「色族」分组，输出建造刻度的候选档位。"""
import os, re, subprocess
from collections import Counter, defaultdict

TOP = r'E:/Heartflow'
SRC = TOP + '/heartflow/project/frontend/src'
TOK = SRC + '/assets/design-tokens.css'

# ---- 用户数据色池（排除 style.ts = 风格包主题定义）----
userdata = set()
stores = os.path.join(SRC, 'stores')
for fn in os.listdir(stores):
    if not fn.endswith('.ts') or fn == 'style.ts':
        continue
    t = open(os.path.join(stores, fn), encoding='utf-8', errors='replace').read()
    for m in re.finditer(r"""['"](#[0-9a-fA-F]{3,8})['"]""", t):
        h = m.group(1).lower()
        userdata.add('#' + ''.join(c * 2 for c in h[1:]) if len(h) == 4 else h)

# ---- 令牌同值集合（深底段、白名单前缀）----
ALLOW = ('--text-', '--bg-', '--accent', '--accent2', '--accent-blue', '--accent-cyan',
         '--accent-purple', '--success', '--success-light', '--warning', '--error', '--danger',
         '--card-bg', '--card-border', '--border-light', '--hf-text', '--hf-bg', '--hf-surface')
def nh(h):
    h = h.lower()
    return '#' + ''.join(c * 2 for c in h[1:]) if len(h) == 4 else h
def nr(i):
    return 'rgba(' + re.sub(r'\s+', '', i) + ')'
tokvals = set()
scope = 'root'
for line in open(TOK, encoding='utf-8').read().split('\n'):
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
    if not any(m.group(1).startswith(p) for p in ALLOW):
        continue
    v = m.group(2).strip()
    key = nh(v) if v.startswith('#') else nr(v[v.index('(') + 1:v.rindex(')')])
    if scope != 'light':
        tokvals.add(key)

# ---- 干净文件裸色统计 ----
raw = subprocess.run(['git', 'status', '--porcelain'], cwd=TOP, capture_output=True,
                     text=True, encoding='utf-8', errors='replace').stdout
others = set()
for l in raw.split('\n'):
    if len(l) < 4:
        continue
    c, p = l[:2], l[3:].strip()
    if c != '??' and c.strip():
        others.add(p.replace('\\', '/'))

HEX = re.compile(r'(?<![0-9A-Za-z#-])#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})(?![0-9A-Za-z-])')
RGBA = re.compile(r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+)\s*)?\)', re.I)

def strip_fallback(line):
    out, i = '', 0
    while i < len(line):
        m = re.search(r'var\(\s*--[a-zA-Z0-9_-]+\s*,', line[i:])
        if not m:
            out += line[i:]; break
        out += line[i:i + m.start()]
        j = i + m.end(); depth = 1
        while j < len(line) and depth:
            if line[j] == '(': depth += 1
            elif line[j] == ')': depth -= 1
            j += 1
        out += 'var(--x)'; i = j
    return out

def family(v):
    if v.startswith('rgba(255,255,255,'):
        return '白色叠加'
    if v.startswith('rgba(0,0,0,'):
        return '黑色叠加'
    if v.startswith('rgba('):
        return '带色叠加'
    if v == '#ffffff' or v == '#fff':
        return '纯白'
    return '实色'

fam_count = defaultdict(Counter)
tot = 0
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
            for m in HEX.finditer(s):
                v = nh(m.group(0))
                if v in userdata or v in tokvals:
                    continue
                fam_count[family(v)][v] += 1; tot += 1
            for m in RGBA.finditer(s):
                r, g, b, a = m.groups()
                v = nr('%s,%s,%s,%s' % (r, g, b, a if a is not None else '1'))
                if v in userdata or v in tokvals:
                    continue
                fam_count[family(v)][v] += 1; tot += 1

print('=== 可建刻度的裸色（已排除用户数据色 / 令牌同值）：%d 处 ===' % tot)
for fam in ('白色叠加', '黑色叠加', '带色叠加', '纯白', '实色'):
    c = fam_count.get(fam)
    if not c:
        continue
    print('\n【%s】%d 个色值 / %d 处' % (fam, len(c), sum(c.values())))
    for v, n in c.most_common(14):
        print('    %4d  %s' % (n, v))

# 白色/黑色叠加：alpha 阶候选（按覆盖度贪心取档）
print('\n=== 建造建议：白色/黑色叠加 alpha 阶（档位值取自现存值 ⇒ 值守恒）===')
for fam, prefix in (('白色叠加', 'w'), ('黑色叠加', 'b')):
    c = fam_count[fam]
    alphas = {}
    for v, n in c.items():
        a = v[v.rindex(',') + 1:v.rindex(')')]
        alphas[a] = alphas.get(a, 0) + n
    ranked = sorted(alphas.items(), key=lambda x: -x[1])
    tot_a = sum(alphas.values())
    print('  %s：%d 个 alpha 档 / %d 处；前 10 档覆盖 %d 处（%.0f%%）'
          % (fam, len(alphas), tot_a, sum(n for _, n in ranked[:10]),
             100.0 * sum(n for _, n in ranked[:10]) / max(1, tot_a)))
    print('     ' + '  '.join('%s:%d' % (a, n) for a, n in ranked[:12]))
