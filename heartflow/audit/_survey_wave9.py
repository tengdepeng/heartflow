#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第九波选题量化：① 裸投影层中「精确命中刻度」的比例（可值守恒令牌化）
   ② 全树发丝级间距（≤3px）规模（决定能否加窄口径 lint 规则）
   按「文件是否被他方并发改动」分组。"""
import os, re, subprocess
from collections import Counter, defaultdict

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

# ---- 投影刻度（深底，L228-234）----
TIERS = {
    '0 2px 8px rgba(0, 0, 0, 0.12)': 'xs',
    '0 4px 16px rgba(0, 0, 0, 0.3)': 'sm',
    '0 6px 24px rgba(0, 0, 0, 0.2)': 'md',
    '0 8px 32px rgba(0, 0, 0, 0.3)': 'lg',
    '0 12px 48px rgba(0, 0, 0, 0.5)': 'xl',
    '0 20px 60px rgba(0, 0, 0, 0.5)': '2xl',
    '-4px 0 28px rgba(0, 0, 0, 0.38)': 'drawer',
}

def norm(v):
    """归一化：去空格、小数去尾零"""
    v = re.sub(r'\s+', ' ', v.strip())
    v = re.sub(r'\b0+(\d)', r'\1', v)
    return v

NORM_TIERS = {norm(k): v for k, v in TIERS.items()}
# lint 的裸投影判据：黑色投影且 y 偏移（x=0, y>=1）
ELEV = re.compile(r'^0\s+\d+(?:\.\d+)?px\s+\d+(?:\.\d+)?px\s+(-?\d+(?:\.\d+)?px\s+)?rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,')

def split_top_layers(s):
    out, depth, cur = [], 0, ''
    for ch in s:
        if ch == '(': depth += 1
        elif ch == ')': depth -= 1
        if ch == ',' and depth == 0:
            out.append(cur.strip()); cur = ''; continue
        cur += ch
    if cur.strip(): out.append(cur.strip())
    return out

shadow_stats = defaultdict(lambda: {'hit': 0, 'miss': 0, 'files': set()})
miss_vals = Counter()
spacing_hairline = defaultdict(list)   # ≤3px 的间距声明
spacing_exact = Counter()             # 刻度精确值

def walk_src():
    for dirpath, dirnames, filenames in os.walk(SRC):
        dirnames[:] = [d for d in dirnames if d != 'node_modules' and not d.startswith('.') and d != '__tests__']
        for fn in filenames:
            if fn.endswith(('.vue', '.css')):
                yield os.path.join(dirpath, fn)

for p in walk_src():
    rp = 'heartflow/' + os.path.relpath(p, ROOT).replace('\\', '/')
    kind = 'others' if rp in others else 'clean'
    text = open(p, encoding='utf-8', errors='replace').read()
    if p.endswith('.vue'):
        text = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', text, re.S))
    rel = os.path.relpath(p, SRC).replace('\\', '/')
    for i, ln in enumerate(text.split('\n'), 1):
        s = ln.strip()
        if s.startswith('/*') or s.startswith('*'):
            continue
        m = re.search(r'box-shadow\s*:\s*([^;]+)', s)
        if m and 'var(' not in m.group(1):
            for layer in split_top_layers(m.group(1)):
                if ELEV.match(layer):
                    key = norm(layer)
                    if key in NORM_TIERS:
                        shadow_stats[kind]['hit'] += 1
                    else:
                        shadow_stats[kind]['miss'] += 1
                        miss_vals[layer[:48]] += 1
                    shadow_stats[kind]['files'].add(rel)
        # 间距发丝值（≤3px）
        for pm in re.finditer(r'(?:padding|margin|gap)(?:-(?:top|right|bottom|left))?\s*:\s*([^;{}]+)', s):
            v = pm.group(1)
            if 'var(' in v or 'calc(' in v:
                continue
            nums = [float(x) for x in re.findall(r'(-?\d*\.?\d+)px', v)]
            if nums and all(n <= 3 for n in nums) and any(n > 0 for n in nums):
                spacing_hairline[kind].append((rel, i, v.strip()[:40]))

print('=== ① 裸投影层（lint 判据：黑色投影 + y 偏移）===')
for kind in ('clean', 'others'):
    st = shadow_stats.get(kind)
    if not st:
        print('  %-8s 0' % kind); continue
    print('  %-8s 命中刻度 %3d 处 + 刻度外 %3d 处（涉及 %d 文件）'
          % (kind, st['hit'], st['miss'], len(st['files'])))

print('\n=== 刻度外的高频值（前 15，可评估是否该新增档位）===')
for v, c in miss_vals.most_common(15):
    print('  %3d  %s' % (c, v))

print('\n=== ② 全树发丝级间距（全部值 ≤3px）===')
for kind in ('clean', 'others'):
    lst = spacing_hairline.get(kind, [])
    print('  %-8s %d 处' % (kind, len(lst)))
    if kind == 'clean':
        c = Counter(v for _, _, v in lst)
        for v, n in c.most_common(10):
            print('        %3d  %s' % (n, v))
        print('        示例文件:')
        for rel, i, v in lst[:8]:
            print('          %s:%d  %s' % (rel, i, v))
