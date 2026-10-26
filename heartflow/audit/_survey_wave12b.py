#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""第十二波精确量化：带 alpha 的 rgba 中，「基色通道」与既有 -rgb 令牌同值的规模。
只收 :root 深底段定义（浅底段同值在默认深底会变值 ⇒ 第十波教训）。
"""
import os, re, sys, json, subprocess, collections

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'project', 'frontend'))
TOP = subprocess.run(['git', 'rev-parse', '--show-toplevel'], cwd=ROOT,
                     capture_output=True, text=True).stdout.strip().replace('\\', '/')
TOKENS = os.path.join(ROOT, 'src', 'assets', 'design-tokens.css')

def git(*a):
    return subprocess.run(['git'] + list(a), cwd=TOP, capture_output=True, text=True).stdout

# ---------- 解析 design-tokens.css 的 :root 深底段 -rgb 定义 ----------
src = open(TOKENS, encoding='utf-8').read()
lines = src.split('\n')
# 按开块选择器行切段
segments = []   # (selector, [lines])
cur_sel = ':root'
cur = []
depth = 0
for ln in lines:
    s = ln.strip()
    if depth == 0 and s.endswith('{') and not s.startswith('/*'):
        cur_sel = s[:-1].strip()
        cur = []
        depth = 1
        continue
    if depth >= 1:
        cur.append(ln)
        depth += ln.count('{') - ln.count('}')
        if depth <= 0:
            segments.append((cur_sel, cur))
            depth = 0
print('=== design-tokens.css 顶层段 ===')
for sel, body in segments:
    if sel in (':root', '[data-bg="light"]', '[data-bg=\'light\']'):
        print('  段:', sel, ' 行数', len(body))

root_rgb = {}
for sel, body in segments:
    if sel != ':root':
        continue
    for ln in body:
        m = re.match(r'\s*(--[A-Za-z0-9-]+-rgb)\s*:\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*;', ln)
        if m:
            root_rgb[m.group(1)] = (int(m.group(2)), int(m.group(3)), int(m.group(4)))
print()
print('=== :root 深底段 -rgb 通道令牌（%d 个）===' % len(root_rgb))
for k, v in root_rgb.items():
    print('   %-28s %s' % (k, v))

# 同时收集深底段的实色令牌（--x: #hex），供交叉检查
root_hex = {}
for sel, body in segments:
    if sel != ':root':
        continue
    for ln in body:
        m = re.match(r'\s*(--[A-Za-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;', ln)
        if m:
            root_hex[m.group(1)] = m.group(2).lower()

# ---------- 用户数据色（B 类，必须排除）----------
status = git('status', '--porcelain')
dirty, untracked = set(), set()
for line in status.splitlines():
    if not line.strip():
        continue
    xy, p = line[:2], line[3:].strip().strip('"')
    (untracked if '??' in xy else dirty).add(p)

stores_dir = os.path.join(ROOT, 'src', 'stores')
user_colors = set()
for fn in sorted(os.listdir(stores_dir)):
    if not fn.endswith('.ts') or fn == 'style.ts':
        continue
    t = open(os.path.join(stores_dir, fn), encoding='utf-8', errors='ignore').read()
    for m in re.finditer(r'#([0-9a-fA-F]{6})\b', t):
        h = m.group(1).lower()
        user_colors.add((int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)))
print()
print('=== B 类用户数据色（stores/*.ts，排除 style.ts）：%d 个通道值 ===' % len(user_colors))
print('  ', sorted(user_colors)[:10])

# 冲突检查：某个 -rgb 令牌的通道值是否同时是用户数据色
conflict = {k: v for k, v in root_rgb.items() if v in user_colors}
print('冲突（令牌通道值 == 用户数据色，必须谨慎）:', conflict if conflict else '无')

# ---------- 全树扫描带 alpha 的 rgba ----------
RGBA = re.compile(r'rgba\(\s*([0-9]{1,3})\s*[,\s]\s*([0-9]{1,3})\s*[,\s]\s*([0-9]{1,3})\s*[,\s/]\s*([0-9.]+)\s*%?\s*\)')

def strip_comments(t):
    out, i, n = [], 0, len(t)
    while i < n:
        if t.startswith('/*', i):
            j = t.find('*/', i + 2)
            i = n if j < 0 else j + 2
            continue
        if t.startswith('//', i):
            j = t.find('\n', i)
            i = n if j < 0 else j
            continue
        out.append(t[i]); i += 1
    return ''.join(out)

def strip_var(t):
    t = re.sub(r'var\(\s*--[A-Za-z0-9-]+\s*,\s*([^()]*?)\)', 'var()', t)
    t = re.sub(r'var\(\s*--[A-Za-z0-9-]+\s*\)', 'var()', t)
    return t

hit = collections.Counter()      # (token, alpha) -> count
hit_files = collections.defaultdict(set)
nonalp = collections.Counter()   # 基色不匹配任何令牌的
by_base = collections.Counter()  # 基色 -> count（未命中时）
total_alpha = 0

for dirpath, dirnames, filenames in os.walk(os.path.join(ROOT, 'src')):
    dirnames[:] = [d for d in dirnames if d not in ('node_modules', '.git', 'dist')]
    for fn in filenames:
        full = os.path.join(dirpath, fn)
        rel = os.path.relpath(full, TOP).replace('\\', '/')
        if rel in dirty or rel in untracked:
            continue
        if fn.endswith('.css'):
            if 'design-tokens' in fn:
                continue
            texts = [open(full, encoding='utf-8', errors='ignore').read()]
        elif fn.endswith('.vue'):
            texts = [m.group(1) for m in
                     re.finditer(r'<style\b[^>]*>(.*?)</style>',
                                 open(full, encoding='utf-8', errors='ignore').read(), re.S)]
        else:
            continue
        for t in texts:
            t = strip_var(strip_comments(t))
            for m in RGBA.finditer(t):
                r, g, b = int(m.group(1)), int(m.group(2)), int(m.group(3))
                a = m.group(4)
                total_alpha += 1
                if (r, g, b) in user_colors:
                    continue   # B 类，跳过
                tok = next((k for k, v in root_rgb.items() if v == (r, g, b)), None)
                if tok:
                    hit[(tok, a)] += 1
                    hit_files[tok].add(rel)
                else:
                    nonalp[(r, g, b, a)] += 1
                    by_base[(r, g, b)] += 1

print()
print('=== 全树（干净文件）带 alpha 的 rgba：%d 处 ===' % total_alpha)
print('命中 -rgb 令牌基色：%d 处 / %d 个 (令牌,alpha) 组合 / %d 文件'
      % (sum(hit.values()), len(hit), len({f for s in hit_files.values() for f in s})))
print()
print('按令牌聚合 TOP：')
agg = collections.Counter()
for (tok, a), c in hit.items():
    agg[tok] += c
for tok, c in agg.most_common():
    alphas = sorted({a for (t, a) in hit if t == tok},
                    key=lambda x: -sum(v for (t, a), v in hit.items() if t == tok and a == x))
    print('   %-26s %4d 处  α档 %s' % (tok, c, alphas[:12]))
print()
print('(令牌,alpha) TOP 20：')
for (tok, a), c in hit.most_common(20):
    print('   rgba(var(%s), %s)  ×%d' % (tok, a, c))
print()
print('未命中（基色不在 -rgb 令牌内）：%d 处 / %d 值' % (sum(nonalp.values()), len(nonalp)))
print('未命中基色 TOP 15：')
for k, v in by_base.most_common(15):
    hexs = '#%02x%02x%02x' % k
    maybe = [n for n, h in root_hex.items() if h == hexs]
    print('   %-14s %-9s ×%-4d %s' % (str(k), hexs, v, ('= ' + ','.join(maybe)) if maybe else ''))

json.dump({'hits': {f'{t}|{a}': c for (t, a), c in hit.items()},
           'rgb_tokens': {k: list(v) for k, v in root_rgb.items()}},
          open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '_wave12_rgba.json'), 'w'),
          ensure_ascii=False, indent=1)
