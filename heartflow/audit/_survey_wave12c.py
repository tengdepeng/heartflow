#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""第十二波疑点排查：白/黑叠加 514+203 处为何未被第十一波收敛？
按「所在声明属性」与「α 是否在 --hf-overlay-* 档位内」两维分解。
"""
import os, re, subprocess, collections

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'project', 'frontend'))
TOP = subprocess.run(['git', 'rev-parse', '--show-toplevel'], cwd=ROOT,
                     capture_output=True, text=True).stdout.strip().replace('\\', '/')
TOKENS = os.path.join(ROOT, 'src', 'assets', 'design-tokens.css')

def git(*a):
    return subprocess.run(['git'] + list(a), cwd=TOP, capture_output=True, text=True).stdout

status = git('status', '--porcelain')
dirty, untracked = set(), set()
for line in status.splitlines():
    if not line.strip():
        continue
    xy, p = line[:2], line[3:].strip().strip('"')
    (untracked if '??' in xy else dirty).add(p)

# 读 overlay 档位
tsrc = open(TOKENS, encoding='utf-8').read()
ov_w, ov_b = {}, {}
for m in re.finditer(r'(--hf-overlay-(white|black)-\d+)\s*:\s*rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)', tsrc):
    d = ov_w if m.group(2) == 'white' else ov_b
    d[m.group(1)] = float(m.group(6))
print('=== 既有叠加档位 ===')
print('white:', sorted(set(ov_w.values())))
print('black:', sorted(set(ov_b.values())))

def strip_comments(t):
    out, i, n = [], 0, len(t)
    while i < n:
        if t.startswith('/*', i):
            j = t.find('*/', i + 2); i = n if j < 0 else j + 2; continue
        if t.startswith('//', i):
            j = t.find('\n', i); i = n if j < 0 else j; continue
        out.append(t[i]); i += 1
    return ''.join(out)

def strip_var(t):
    t = re.sub(r'var\(\s*--[A-Za-z0-9-]+\s*,\s*([^()]*?)\)', 'var()', t)
    return re.sub(r'var\(\s*--[A-Za-z0-9-]+\s*\)', 'var()', t)

RGBA = re.compile(r'rgba\(\s*([0-9]{1,3})\s*[,\s]\s*([0-9]{1,3})\s*[,\s]\s*([0-9]{1,3})\s*[,\s/]\s*([0-9.]+)\s*%?\s*\)')

prop_of = collections.Counter()
samples = collections.defaultdict(list)
detail = collections.Counter()
# 追加：A 类 alpha 变体（基色 = 既有 -rgb 令牌）按 fallback 维度分解
RGBTOK = {(232, 224, 216): '--text-primary-rgb', (212, 165, 116): '--accent-rgb',
          (42, 36, 30): '--bg-card-rgb', (13, 11, 9): '--bg-primary-rgb'}
a_hit = collections.Counter()   # (inFallback, inGradient) -> count
a_files = set()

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
            texts = [m.group(1) for m in re.finditer(r'<style\b[^>]*>(.*?)</style>',
                     open(full, encoding='utf-8', errors='ignore').read(), re.S)]
        else:
            continue
        for t in texts:
            t = strip_var(strip_comments(t))
            for ln in t.split('\n'):
                s = ln.strip()
                prop = re.match(r'([a-z-]+)\s*:', s)
                pname = prop.group(1) if prop else '(inline/other)'
                inshade = 'shadow' in pname
                # fallback 区间：本行所有 var(--x, ...) 的 fallback 覆盖的字符范围
                fb_ranges = []
                for fm in re.finditer(r'var\(\s*(--[A-Za-z0-9-]+)\s*,', ln):
                    start = fm.end()
                    d, i, n = 1, start, len(ln)
                    while i < n and d > 0:
                        if ln[i] == '(':
                            d += 1
                        elif ln[i] == ')':
                            d -= 1
                            if d == 0:
                                break
                        i += 1
                    fb_ranges.append((start, i))
                ingrad = 'gradient(' in ln
                for m in RGBA.finditer(ln):
                    r, g, b = int(m.group(1)), int(m.group(2)), int(m.group(3))
                    a = float(m.group(4))
                    infb = any(s <= m.start() < e for s, e in fb_ranges)
                    if (r, g, b) in RGBTOK and not inshade:
                        a_hit[(infb, ingrad)] += 1
                        a_files.add(rel)
                    base = 'white' if (r, g, b) == (255, 255, 255) else ('black' if (r, g, b) == (0, 0, 0) else None)
                    if base is None:
                        continue
                    scale = ov_w if base == 'white' else ov_b
                    inscale = any(abs(v - a) < 1e-9 for v in scale.values())
                    prop_of[(base, inshade, inscale)] += 1
                    detail[(base, pname if inshade else '(非投影)')] += 1
                    if len(samples[(base, inshade, inscale)]) < 4:
                        samples[(base, inshade, inscale)].append('%s:%d %s' % (rel.split('/')[-1], 0, s[:90]))

print()
print('=== 白/黑叠加残留分解（干净文件）===')
print('(基色, 是否在 shadow 属性内, α是否在档位内) -> 处数')
for k, v in sorted(prop_of.items(), key=lambda x: -x[1]):
    print('   %-8s inShadow=%-5s α在档位=%-5s  %d 处' % (k[0], k[1], k[2], v))
print()
print('按属性名（仅投影类）:')
for k, v in detail.most_common():
    if k[1] != '(非投影)':
        print('   %-8s %-20s %d' % (k[0], k[1], v))
print()
print('α 在档位内、且不在投影属性 ⇒ 属第十一波遗漏，样例：')
for s in samples.get(('white', False, True), [])[:4]:
    print('   ', s)
for s in samples.get(('black', False, True), [])[:2]:
    print('   ', s)

print()
print('=== A 类 alpha 变体（基色 = 既有 -rgb 令牌，非投影）分解 / %d 文件 ===' % len(a_files))
tot = 0
for k, v in sorted(a_hit.items(), key=lambda x: -x[1]):
    print('   在var()fallback内=%-5s 在gradient内=%-5s  %d 处' % (k[0], k[1], v))
    tot += v
print('   合计: %d 处' % tot)
