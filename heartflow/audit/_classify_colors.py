#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""颜色治理可行性分类（第十波）：
   A 类 = 与 design-tokens.css 既有令牌定义**完全同值** → 可令牌化（值守恒）
   B 类 = 出现在 stores/ 等用户数据配色板中 → **必须保留字面量**（用户可自定义）
   C 类 = 其余零散装饰色 → 提示级存量（需色板刻度才能收敛）
"""
import os, re, subprocess
from collections import Counter, defaultdict

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')
TOKENS_CSS = os.path.join(SRC, 'assets/design-tokens.css')

raw = subprocess.run(['git', 'status', '--porcelain'], cwd=ROOT,
                     capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
others = set()
for line in raw.split('\n'):
    if len(line) < 4:
        continue
    code, p = line[:2], line[3:].strip().strip('"')
    if code != '??' and code.strip():
        others.add(p)

# ---- 解析 design-tokens.css 的颜色令牌定义 ----
tok_src = open(TOKENS_CSS, encoding='utf-8').read()
DEF = re.compile(r'(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*;')

def norm_hex(h):
    """3 位简写展开为 6 位；6 位原样保留（⚠️ 不可对 6 位做逐字加倍，那会改值）"""
    h = h.lower()
    if len(h) == 4:
        return '#' + ''.join(c * 2 for c in h[1:])
    return h

value2tokens = defaultdict(list)
for m in DEF.finditer(tok_src):
    v = m.group(2).lower().strip()
    if v.startswith('#'):
        v = norm_hex(v)
    value2tokens[v].append(m.group(1))
print('=== design-tokens.css 中的颜色令牌（值 → 令牌名）===')
for v, names in sorted(value2tokens.items(), key=lambda x: -len(x[1]))[:14]:
    print('  %-28s %s' % (v, ', '.join(names[:3])))

# ---- 用户数据配色板（标签/关系人等**用户自定义**色）→ 不可令牌化 ----
# ⚠️ 必须排除 stores/style.ts：那是**风格包主题定义**（会被注入为 CSS 变量），
#    属主题色而非用户数据；若一并排除，会把主题色误判为「必须保留字面量」。
USERDATA_SKIP = {'style.ts'}
userdata = set()
for dp, dn, fns in os.walk(os.path.join(SRC, 'stores')):
    for fn in fns:
        if not fn.endswith('.ts') or fn in USERDATA_SKIP:
            continue
        t = open(os.path.join(dp, fn), encoding='utf-8', errors='replace').read()
        for m in re.finditer(r"""['"](#[0-9a-fA-F]{6})['"]""", t):
            userdata.add(norm_hex(m.group(1)))
print('\n=== stores/ 中的用户数据色池（排除风格包主题定义）：%d 个 hex（不可令牌化）===' % len(userdata))

# ---- 统计 A/B/C 三类（clean 文件的 .vue/.css）----
HEX = re.compile(r'#[0-9a-fA-F]{3,8}\b')
A = Counter(); Afiles = defaultdict(set)
B = Counter(); Bfiles = defaultdict(set)
C = Counter(); Cfiles = defaultdict(set)

def norm_hex(h):
    h = h.lower()
    if len(h) == 4:
        return '#' + ''.join(c * 2 for c in h[1:])
    return h

for dp, dn, fns in os.walk(SRC):
    dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.') and d != '__tests__']
    for fn in fns:
        if not fn.endswith(('.vue', '.css')):
            continue
        p = os.path.join(dp, fn)
        rp = 'heartflow/' + os.path.relpath(p, ROOT).replace(os.sep, '/')
        if rp in others:
            continue
        rel = os.path.relpath(p, SRC).replace(os.sep, '/')
        t = open(p, encoding='utf-8', errors='replace').read()
        if fn.endswith('.vue'):
            t = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', t, re.S))
        for h in HEX.findall(t):
            h = norm_hex(h)
            if h in value2tokens:
                A[h] += 1; Afiles[h].add(rel)
            elif h in userdata:
                B[h] += 1; Bfiles[h].add(rel)
            else:
                C[h] += 1; Cfiles[h].add(rel)

print('\n=== A 类：与既有令牌同值（可安全令牌化，值守恒）===')
print('  %d 个色值 / %d 处 / %d 文件' % (len(A), sum(A.values()), len(set().union(*Afiles.values())) if Afiles else 0))
for h, c in A.most_common(12):
    print('    %3d  %-10s → %s' % (c, h, ','.join(value2tokens[h][:2])))

print('\n=== B 类：用户数据配色（必须保留字面量）===')
print('  %d 个色值 / %d 处' % (len(B), sum(B.values())))
for h, c in B.most_common(6):
    print('    %3d  %s' % (c, h))

print('\n=== C 类：零散装饰色（需色板刻度才能收敛）===')
print('  %d 个色值 / %d 处' % (len(C), sum(C.values())))
for h, c in C.most_common(8):
    print('    %3d  %s' % (c, h))
print('  C 类中仅出现 1 次的色值: %d 个' % sum(1 for c in C.values() if c == 1))
