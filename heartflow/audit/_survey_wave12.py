#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""第十二波调查：
1) 工作区残留：区分「我方未提交的令牌改动」与「他人并发改动」
2) 剩余裸色的结构量化：按色相族 + 饱和度 + 明度分层，判断是否存在可建造的 ramp
"""
import os, re, sys, json, subprocess, collections

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'project', 'frontend'))
TOP = subprocess.run(['git', 'rev-parse', '--show-toplevel'], cwd=ROOT,
                     capture_output=True, text=True).stdout.strip().replace('\\', '/')

def git(*a):
    return subprocess.run(['git'] + list(a), cwd=TOP, capture_output=True, text=True).stdout

# ---------- 1. 工作区残留归属 ----------
status = git('status', '--porcelain')
dirty = set()
untracked = set()
for line in status.splitlines():
    if not line.strip():
        continue
    xy = line[:2]
    p = line[3:].strip().strip('"')
    if '??' in xy:
        untracked.add(p)
    else:
        dirty.add(p)

mined = []   # 疑似我方残留（删裸色 + 加令牌）
pure_other = []
for p in sorted(dirty):
    if not (p.endswith('.vue') or p.endswith('.css')):
        continue
    d = git('diff', '-U0', '--', p)
    minus_color = 0
    plus_token = 0
    for ln in d.splitlines():
        if ln.startswith('-') and not ln.startswith('---'):
            if re.search(r'#[0-9a-fA-F]{3,8}\b|rgba?\(', ln):
                minus_color += 1
        elif ln.startswith('+') and not ln.startswith('+++'):
            if 'var(--hf-' in ln:
                plus_token += 1
    if minus_color >= 1 and plus_token >= 1:
        mined.append((p, minus_color, plus_token))
    elif plus_token >= 1:
        mined.append((p, minus_color, plus_token))
print('=== 1. 工作区残留归属（已跟踪 .vue/.css）===')
print('dirty .vue/.css 文件数:', len([p for p in dirty if p.endswith(('.vue', '.css'))]))
print('含「我方令牌改动签名」的文件数:', len(mined))
for p, a, b in mined[:15]:
    print('   %-70s 删裸色%-4d 加令牌%d' % (p.split('/')[-1], a, b))
if len(mined) > 15:
    print('   ... 另 %d 个' % (len(mined) - 15))
print('未跟踪(??) 文件数:', len(untracked))

# ---------- 2. 剩余裸色结构量化 ----------
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

HEX = re.compile(r'#([0-9a-fA-F]{3,8})\b')
RGB = re.compile(r'rgba?\(\s*([0-9]{1,3})\s*[,\s]\s*([0-9]{1,3})\s*[,\s]\s*([0-9]{1,3})\s*(?:[,\s/]\s*([0-9.]+)\s*%?\s*)?\)')

def strip_comments_vue(src):
    out = []
    i = 0
    n = len(src)
    while i < n:
        if src.startswith('/*', i):
            j = src.find('*/', i + 2)
            i = n if j < 0 else j + 2
            continue
        if src.startswith('//', i):
            j = src.find('\n', i)
            i = n if j < 0 else j
            continue
        out.append(src[i]); i += 1
    return ''.join(out)

def style_blocks(src):
    """取 .vue 的 <style> 块内容（保留行号无必要，仅聚合）"""
    blocks = []
    for m in re.finditer(r'<style\b[^>]*>(.*?)</style>', src, re.S):
        blocks.append(m.group(1))
    return blocks

def norm_hex(h):
    h = h.lower()
    if len(h) == 3:
        return '#' + ''.join(c * 2 for c in h)
    if len(h) == 4:
        return '#' + ''.join(c * 2 for c in h[:3])
    if len(h) == 6:
        return '#' + h
    if len(h) == 8:
        return '#' + h[:6]
    return '#' + h

def rgb_to_hsl(r, g, b):
    r, g, b = r / 255.0, g / 255.0, b / 255.0
    mx, mn = max(r, g, b), min(r, g, b)
    l = (mx + mn) / 2.0
    if mx == mn:
        h = s = 0.0
    else:
        d = mx - mn
        s = d / (2 - mx - mn) if l > 0.5 else d / (mx + mn)
        if mx == r:
            h = ((g - b) / d) % 6
        elif mx == g:
            h = (b - r) / d + 2
        else:
            h = (r - g) / d + 4
        h *= 60
    return h, s, l

counter = collections.Counter()      # 色值 -> 次数
where = collections.defaultdict(list)

def scan_text(text, path, clean_files_only):
    # 剥离 var(...) fallback：把 var(--x, fallback) 的 fallback 去掉
    t = re.sub(r'var\(\s*--[A-Za-z0-9-]+\s*,\s*([^()]*?)\)', 'var()', text)
    t = re.sub(r'var\(\s*--[A-Za-z0-9-]+\s*\)', 'var()', t)
    for m in HEX.finditer(t):
        counter[norm_hex(m.group(1))] += 1
        if len(where[norm_hex(m.group(1))]) < 3:
            where[norm_hex(m.group(1))].append(path)
    for m in RGB.finditer(t):
        r, g, b = int(m.group(1)), int(m.group(2)), int(m.group(3))
        a = m.group(4)
        key = 'rgb(%d,%d,%d)' % (r, g, b) if a is None else 'rgba(%d,%d,%d,%s)' % (r, g, b, a)
        counter[key] += 1
        if len(where[key]) < 3:
            where[key].append(path)

skipped_dirty = 0
for dirpath, dirnames, filenames in os.walk(os.path.join(ROOT, 'src')):
    dirnames[:] = [d for d in dirnames if d not in ('node_modules', '.git', 'dist')]
    for fn in filenames:
        full = os.path.join(dirpath, fn)
        rel = os.path.relpath(full, TOP).replace('\\', '/')
        if rel in dirty or rel in untracked:
            skipped_dirty += 1
            continue
        if fn.endswith('.css'):
            if 'design-tokens' in fn:
                continue
            try:
                scan_text(strip_comments_vue(open(full, encoding='utf-8', errors='ignore').read()), rel, True)
            except Exception:
                pass
        elif fn.endswith('.vue'):
            try:
                src = open(full, encoding='utf-8', errors='ignore').read()
            except Exception:
                continue
            for b in style_blocks(src):
                scan_text(strip_comments_vue(b), rel, True)

print()
print('=== 2. 剩余裸色结构（已提交且未被他人占用的文件）===')
print('跳过 dirty/untracked 文件:', skipped_dirty)
print('不同色值数:', len(counter), ' 总出现:', sum(counter.values()))

# 分类：实色 vs 带 alpha
solid = collections.Counter()
alpha = collections.Counter()
for k, v in counter.items():
    if k.startswith('#'):
        if len(k) == 7:
            solid[k] += v
        elif len(k) == 9:
            alpha[k] += v
    else:
        m = RGB.fullmatch(k if k.endswith(')') else k + ')')
        a = m.group(4) if m else None
        if a is None or float(a) >= 1:
            r, g, b = int(m.group(1)), int(m.group(2)), int(m.group(3))
            solid['rgb(%d,%d,%d)' % (r, g, b)] += v
        else:
            alpha[k] += v
print('实色 %d 值 / %d 处 ；带 alpha %d 值 / %d 处'
      % (len(solid), sum(solid.values()), len(alpha), sum(alpha.values())))

# 实色按色相族 + 明度分层
buckets = collections.Counter()
buckets_n = collections.Counter()
for k, v in solid.items():
    if k.startswith('#'):
        h = k[1:]
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    else:
        m = re.match(r'rgb\((\d+),(\d+),(\d+)\)', k)
        r, g, b = int(m.group(1)), int(m.group(2)), int(m.group(3))
    hh, ss, ll = rgb_to_hsl(r, g, b)
    if ss < 0.08:
        fam = '中性(灰)'
    else:
        fam = 'H%d' % (int(hh) // 30 * 30)
    lv = int(ll * 10) * 10
    buckets[(fam, lv)] += v
    buckets_n[(fam, lv)] += 1

print()
print('实色按「色相族 × 明度档」聚合（次数 >= 20）:')
for (fam, lv), v in sorted(buckets.items(), key=lambda x: -x[1]):
    if v >= 20:
        print('   %-10s L%-3d  出现%4d 处 / %3d 个不同值' % (fam, lv, v, buckets_n[(fam, lv)]))

print()
print('实色 TOP 30:')
for k, v in solid.most_common(30):
    print('   %-26s ×%-5d  %s' % (k, v, ', '.join(x.split('/')[-1] for x in where[k][:2])))

print()
print('带 alpha 的色值 TOP 20:')
for k, v in alpha.most_common(20):
    print('   %-26s ×%-5d  %s' % (k, v, ', '.join(x.split('/')[-1] for x in where[k][:2])))

json.dump({'solid': dict(solid), 'alpha': dict(alpha)},
          open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '_wave12_colors.json'), 'w'),
          ensure_ascii=False, indent=1)
