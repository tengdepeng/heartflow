#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第十七波候选量化：裸色「基色 × alpha」四维交叉（先量化再定性）。

回答的设计决策问题：wave12 已把「基色命中既有 -rgb 令牌」的收敛干净（dry=0）。
剩余 7636 处裸色的基色构成如何？
  ① 基色命中某**实色令牌**（有令牌名但无 -rgb 伴生）→ 补伴生令牌即可机械收敛（值守恒）
  ② 基色命中**用户数据色池** → 必须保留字面量（锁死用户自定义 ⇒ 违宪法第二条）
  ③ 基色两者都不命中 → 需新建语义令牌（设计决策）；附色相/明度邻近分析辅助定性

口径（与前序波次一致）：
  - 实时 git status 排除他人 M/??（并发排除清单必须实时推导，禁硬编码快照）
  - 剥离注释（含 .vue <style> 内跨行注释）
  - box-shadow / drop-shadow 声明内不统计（归投影刻度，wave11 约定）
  - 用户数据色判定优先于令牌同值（#f0c040 既是 --warning 又是用户配色池成员 ⇒ DENY 胜出）
"""
import os, re, subprocess, colorsys
from collections import Counter, defaultdict

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')
TOKENS_CSS = os.path.join(SRC, 'assets/design-tokens.css')

# ---- 实时并发排除（wave16 教训：禁硬编码快照）----
raw = subprocess.run(['git', 'status', '--porcelain'], cwd='E:/Heartflow',
                     capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
others = set()
for line in raw.split('\n'):
    if len(line) < 4:
        continue
    code, p = line[:2], line[3:].strip().strip('"')
    if code != '??' and code.strip():
        others.add(p)
print('并发排除（实时 M/A/D 等）: %d 项' % len(others))

def norm_hex(h):
    h = h.lower()
    if len(h) == 4:
        return '#' + ''.join(c * 2 for c in h[1:])
    return h

def hex_channels(h):
    h = norm_hex(h)[1:]
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))

def canon_alpha(a):
    return '%.2f' % float(a)

def strip_comments(t):
    t = re.sub(r'/\*.*?\*/', '', t, flags=re.S)
    return t

# ---- 解析 design-tokens.css：:root 深底段（按开块选择器行驱动，禁关键词匹配）----
tok_src = open(TOKENS_CSS, encoding='utf-8').read()
tok_lines = tok_src.split('\n')
scope = None            # None=未入块 / 'root' / 'light' / 其它
solid_dark = {}         # 通道三元组 → 令牌名（:root 深底段实色）
rgb_dark = {}           # 通道三元组 → -rgb 令牌名
DEF = re.compile(r'(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);')
for ln in tok_lines:
    s = ln.strip()
    if s.startswith('[data-bg="light"]'):
        scope = 'light'; continue
    if s.startswith(':root'):
        scope = 'root'; continue
    if s.startswith('}') and scope is not None:
        scope = None; continue
    if scope not in ('root', 'light'):
        continue
    m = DEF.search(ln)
    if not m:
        continue
    name, val = m.group(1), m.group(2).strip()
    if scope != 'root':      # 只收深底段（浅底重定义会致默认主题视觉变化，wave10 教训）
        continue
    if name.endswith('-rgb'):
        try:
            ch = tuple(int(x.strip()) for x in val.split(','))
            if len(ch) == 3:
                rgb_dark.setdefault(ch, name)
        except ValueError:
            pass
    elif val.startswith('#'):
        solid_dark.setdefault(hex_channels(val), name)
    elif val.startswith('rgba('):
        inner = val[5:-1]
        parts = [x.strip() for x in inner.split(',')]
        if len(parts) >= 3:
            try:
                ch = (int(parts[0]), int(parts[1]), int(parts[2]))
                # rgba 令牌（如 --bg-surface）的通道也作为实色基色候选
                solid_dark.setdefault(ch, name)
            except ValueError:
                pass
print(':root 深底段：实色/带色令牌 %d 个、-rgb 伴生 %d 个' % (len(solid_dark), len(rgb_dark)))

# ---- 用户数据色池（stores/*.ts，排除 style.ts=风格包主题定义）----
userdata = set()
for dp, dn, fns in os.walk(os.path.join(SRC, 'stores')):
    for fn in fns:
        if not fn.endswith('.ts') or fn == 'style.ts':
            continue
        t = open(os.path.join(dp, fn), encoding='utf-8', errors='replace').read()
        for m in re.finditer(r"""['"](#[0-9a-fA-F]{6})['"]""", t):
            userdata.add(hex_channels(m.group(1)))
        # rgba 形式的数据色也收通道
        for m in re.finditer(r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)', t):
            userdata.add((int(m.group(1)), int(m.group(2)), int(m.group(3))))
print('用户数据色通道: %d 个' % len(userdata))

# ---- 扫描 clean 文件的裸色（.vue <style> + .css）----
RGBA_RE = re.compile(r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)')
HEX_RE = re.compile(r'#[0-9a-fA-F]{3,8}\b')
SHADOW_DECL = re.compile(r'(box-shadow|drop-shadow|text-shadow)\s*:', re.I)

# 基色分组: ch -> {'n': 次数, 'alphas': Counter, 'files': set, 'samples': [(prop,line)]}
groups = defaultdict(lambda: {'n': 0, 'alphas': Counter(), 'files': set(), 'samples': []})

def add(ch, alpha, rel, prop, ln):
    g = groups[ch]
    g['n'] += 1
    g['alphas'][alpha] += 1
    g['files'].add(rel)
    if len(g['samples']) < 4:
        g['samples'].append((rel, prop, ln.strip()[:90]))

def scan_text(t, rel):
    # 逐行：先剔阴影声明行（整行跳过），再抠 var() 引用后的 fallback 保护由提取层处理
    for ln in t.split('\n'):
        if SHADOW_DECL.search(ln):
            continue
        # 遮蔽 var(...) 整体（含 fallback）——fallback 内的色在改写时才论安全，
        # 但本调查问的是「散落的基色」，var() 引用本身不是裸色
        line = re.sub(r'var\([^()]*\)', '', ln)
        for m in RGBA_RE.finditer(line):
            ch = (int(m.group(1)), int(m.group(2)), int(m.group(3)))
            alpha = canon_alpha(m.group(4)) if m.group(4) else '1.00'
            add(ch, alpha, rel, 'rgba', ln)
        for m in HEX_RE.finditer(line):
            h = m.group(0)
            if len(h) not in (4, 7):
                continue
            add(hex_channels(h), '1.00', rel, 'hex', ln)

nfiles = 0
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
        t = strip_comments(t)
        scan_text(t, rel)
        nfiles += 1
print('扫描 clean 文件: %d 个；裸色出现总数（含 alpha 拆分）: %d 处 / %d 个基色' %
      (nfiles, sum(g['n'] for g in groups.values()), len(groups)))

# ---- 四维分类 ----
cat1 = []   # 基色命中实色令牌（无 -rgb 伴生）→ 补伴生即可
cat2 = []   # 用户数据色 → 保留
cat3 = []   # 两者都不命中 → 新语义令牌候选
cat0 = []   # 已有 -rgb 伴生（wave12 已收，理论 0）
for ch, g in groups.items():
    if ch in rgb_dark:
        cat0.append((ch, g))
    elif ch in userdata:
        cat2.append((ch, g))
    elif ch in solid_dark:
        cat1.append((ch, g))
    else:
        cat3.append((ch, g))

def hexs(ch):
    return '#%02x%02x%02x' % ch

def show(title, lst, limit=15):
    print('\n=== %s（%d 个基色 / %d 处）===' % (title, len(lst), sum(g['n'] for _, g in lst)))
    for ch, g in sorted(lst, key=lambda x: -x[1]['n'])[:limit]:
        alphas = ' '.join('%s×%d' % (a, c) for a, c in g['alphas'].most_common(6))
        print('  %-9s ×%-4d α[%s]' % (hexs(ch), g['n'], alphas))
        print('            文件 %d 个: %s' % (len(g['files']), ', '.join(sorted(g['files'])[:3])))
        for s in g['samples'][:2]:
            print('            %s:%s' % (s[0], s[2]))

show('① 基色=实色令牌值（补 -rgb 伴生即可机械收敛）', cat1)
show('② 基色=用户数据色（必须保留字面量）', cat2, 10)
show('③ 基色两不命中（新语义令牌候选·设计决策）', cat3, 20)
show('⓪ 基色已有 -rgb 伴生（wave12 已收，应≈0）', cat0, 5)

# ---- ③ 的色相/明度邻近分析（辅助定性：变体 vs 独立语义色）----
print('\n=== ③ 色相邻近分析（与最近实色令牌比：Δhue / Δlight）===')
def hsl(ch):
    h, l, s = colorsys.rgb_to_hls(ch[0]/255, ch[1]/255, ch[2]/255)
    return h*360, l, s
tok_hsl = {ch: hsl(ch) for ch in solid_dark}
rows = []
for ch, g in cat3:
    h, l, s = hsl(ch)
    best = None
    for tch, (th, tl, ts) in tok_hsl.items():
        dh = min(abs(h-th), 360-abs(h-th))
        dl = abs(l-tl)
        score = dh/40 + dl
        if best is None or score < best[0]:
            best = (score, dh, dl, tch)
    if best:
        rows.append((g['n'], ch, best))
for n, ch, (score, dh, dl, tch) in sorted(rows, key=lambda r: -r[0])[:20]:
    verdict = '明度变体?' if dh < 12 and dl > 0.04 else ('同色相?' if dh < 12 else '独立色相')
    print('  %-9s ×%-4d 最近 %-9s Δhue=%5.1f° Δlight=%.3f  → %s'
          % (hexs(ch), n, hexs(tch), dh, dl, verdict))

# ---- ③ 的 alpha 碎片度（一个伴生令牌能收多少处）----
print('\n=== ③ 高频基色的 alpha 分布（碎片度）===')
for ch, g in sorted(cat3, key=lambda x: -x[1]['n'])[:12]:
    print('  %-9s ×%-4d %d 个 alpha 档: %s' %
          (hexs(ch), g['n'], len(g['alphas']),
           ' '.join('%s×%d' % (a, c) for a, c in g['alphas'].most_common(8))))
