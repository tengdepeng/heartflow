# -*- coding: utf-8 -*-
"""第二十波调研 III：非颜色令牌族（圆角/间距/字号/控件高…）「已定义但代码未走令牌」量化。

前提：design-tokens.css :root 段定义了 --hf-r-* / --hf-s-* / --hf-f-* 等刻度，
     但第十三~十九波只治理颜色/缓动/字重 ⇒ 尺寸域可能是从未触碰的处女地。
判据：属性值 == 令牌定义值（同值替换，值守恒，零视觉变更）。
口径：仅 .vue 的 <style> 块 + .css；排除 design-tokens.css 自身与他人并发文件（实时 git status）。
注意：% / 负值 / 复合值单独分类（不参与同值映射判定）。
"""
import os
import re
import subprocess
from collections import Counter, defaultdict

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')
CSS_REL = 'project/frontend/src/assets/design-tokens.css'

# ---------- 实时他人并发集（拒硬编码）----------
raw = subprocess.run(['git', 'status', '--porcelain'], cwd='E:/Heartflow',
                     capture_output=True, text=True, encoding='utf-8',
                     errors='replace').stdout
SKIP = set()
for line in raw.split('\n'):
    if len(line) < 4:
        continue
    code, p = line[:2], line[3:].strip().strip('"')
    if code.strip():
        SKIP.add(p)

# ---------- 1. 解析 :root 非颜色令牌（开块/闭块精确跟踪）----------
src = open(os.path.join(ROOT, CSS_REL), encoding='utf-8').read()
tok_by_val = defaultdict(list)     # '2px' -> ['--hf-r-hair', '--hf-s-xxs']
all_noncolor = []
scope = None
for line in src.split('\n'):
    t = line.strip()
    if t.startswith('/*') or t.startswith('*'):
        continue
    sel = re.match(r'^([^{}]+?)\s*\{', line)
    if sel:
        s = sel[1].strip()
        scope = ('light' if re.search(r'\[data-bg\s*=\s*["\']?light', s, re.I)
                 else ('root' if re.match(r'^:root\b', s) else 'other'))
        continue
    if t.startswith('}'):
        scope = None
        continue
    m = re.search(r'(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);', line)
    if m and scope == 'root':
        name, v = m.group(1), ' '.join(m.group(2).split())
        if re.match(r'^#[0-9a-fA-F]{3,8}$', v) or v.startswith(('rgba(', 'rgb(')):
            continue
        if re.match(r'^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$', v):
            continue                                  # -rgb 通道令牌
        if 'color' in name.lower() or name.startswith('--hf-overlay'):
            continue
        if not re.match(r'^-?[0-9.]+(?:px|rem|em|%)?$', v):
            continue                                  # 只收单一尺寸/数值
        tok_by_val[v].append(name)
        all_noncolor.append((name, v))

print('=' * 70)
print(':root 非颜色令牌 %d 个（可参与同值映射的值槽 %d 个）'
      % (len(all_noncolor), len(tok_by_val)))
groups = defaultdict(list)
for n, v in all_noncolor:
    groups[n.split('-')[2] if len(n.split('-')) > 2 else n].append((n, v))
for g in sorted(groups):
    items = groups[g]
    print('  --hf-%-4s %2d 个： %s' % (g, len(items),
          '  '.join('%s=%s' % (n.replace('--hf-' + g + '-', ''), v) for n, v in items)))
print()

# ---------- 2. 扫描 .vue/.css 中各尺寸的裸值 ----------
PROPS = {
    'border-radius': r'(?<![\w-])border-radius\s*:\s*([^;{}]+)',
    'padding':       r'(?<![\w-])padding(?:-(?:top|right|bottom|left))?\s*:\s*([^;{}]+)',
    'margin':        r'(?<![\w-])margin(?:-(?:top|right|bottom|left))?\s*:\s*([^;{}]+)',
    'gap':           r'(?<![\w-])(?:row-)?gap\s*:\s*([^;{}]+)',
    'font-size':     r'(?<![\w-])font-size\s*:\s*([^;{}]+)',
    'width':         r'(?<![\w-])(?:min-|max-)?width\s*:\s*([^;{}]+)',
    'height':        r'(?<![\w-])(?:min-|max-)?height\s*:\s*([^;{}]+)',
    'top/bottom':    r'(?<![\w-])(?:top|bottom)\s*:\s*([^;{}]+)',
    'left/right':    r'(?<![\w-])(?:left|right)\s*:\s*([^;{}]+)',
    'border-width':  r'(?<![\w-])border(?:-(?:top|right|bottom|left))?-width\s*:\s*([^;{}]+)',
    'inset':         r'(?<![\w-])inset\s*:\s*([^;{}]+)',
}
VAR = re.compile(r'var\(')
SINGLE_LEN = re.compile(r'^(?:-?[0-9.]+(?:px|rem|em|vh|vw)|-?[0-9.]+)$')

hits = defaultdict(Counter)      # prop -> Counter(value)
files = defaultdict(lambda: defaultdict(set))
mapq = defaultdict(Counter)      # prop -> Counter(mapped value)
unmapped = defaultdict(Counter)
nsingle = Counter()

for dp, dn, fns in os.walk(SRC):
    dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.')]
    for fn in fns:
        if not fn.endswith(('.vue', '.css')):
            continue
        p = os.path.join(dp, fn)
        rp = 'heartflow/' + os.path.relpath(p, ROOT).replace(os.sep, '/')
        if rp in SKIP or fn == 'design-tokens.css':
            continue
        rel = os.path.relpath(p, SRC).replace(os.sep, '/')
        t = open(p, encoding='utf-8', errors='replace').read()
        if fn.endswith('.vue'):
            t = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', t, re.S))
        t = re.sub(r'/\*.*?\*/', '', t, flags=re.S)
        for prop, rx in PROPS.items():
            for m in re.finditer(rx, t):
                v = ' '.join(m.group(1).split())
                if not v or VAR.search(v):
                    continue
                parts = v.split()
                if len(parts) != 1:
                    continue                      # 复合值（0 auto / 1px solid…）跳过
                hits[prop][v] += 1
                files[prop][v].add(rel)
                if v in tok_by_val:
                    mapq[prop][v] += 1
                else:
                    unmapped[prop][v] += 1

print('=' * 70)
print('单值尺寸裸值 vs 令牌值槽：可机械同值映射机会')
print('=' * 70)
tot_map = tot_all = 0
rows = []
for prop in PROPS:
    mc = mapq[prop]
    nm = sum(hits[prop].values())
    if nm == 0:
        continue
    mcnt = sum(mc.values())
    tot_map += mcnt
    tot_all += nm
    rows.append((mcnt, prop, nm, mc))
for mcnt, prop, nm, mc in sorted(rows, reverse=True):
    detail = ', '.join('%s→%s×%d' % (v, '/'.join(tok_by_val[v]), n)
                       for v, n in mc.most_common(6))
    print('%-14s %4d 单值处 ⇒ 可映射 %3d  | %s' % (prop, nm, mcnt, detail[:95]))
print()
print('合计：单值裸值 %d 处，其中 **可值守恒映射 %d 处**' % (tot_all, tot_map))

mf = set()
for prop in PROPS:
    for v in mapq[prop]:
        mf |= files[prop][v]
print('涉及文件数：%d' % len(mf))

print()
print('=' * 70)
print('未命中最高频（= 刻度外余值，属设计决策域）')
print('=' * 70)
for prop in sorted(unmapped, key=lambda p: -sum(unmapped[p].values()))[:6]:
    top = ', '.join('%s×%d' % (v, n) for v, n in unmapped[prop].most_common(8))
    print('  %-14s %4d 值/%-4d 处  %s' % (prop, len(unmapped[prop]),
                                          sum(unmapped[prop].values()), top[:80]))
