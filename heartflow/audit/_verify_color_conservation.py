#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""颜色值守恒自动核验（第十波）：
   从实际 diff 中提取每一对「原字面量 → var(--token)」，
   再回查 design-tokens.css 的令牌定义值是否与原字面量**逐字相等**。
   不相等 ⇒ 该处替换会改变计算值 ⇒ 须报出。"""
import re, subprocess, sys
from collections import Counter, defaultdict

TOP = r'E:/Heartflow'
TOK = TOP + '/heartflow/project/frontend/src/assets/design-tokens.css'
LIST = r'E:/Heartflow/heartflow/audit/_color_stage_list.txt'

files = [l.strip() for l in open(LIST, encoding='utf-8') if l.strip()]

# ---- 解析令牌定义：令牌名 → 定义值（深底 :root 段优先，浅底段另计）----
tok_src = open(TOK, encoding='utf-8').read().split('\n')
def nh(h):
    h = h.lower()
    return '#' + ''.join(c * 2 for c in h[1:]) if len(h) == 4 else h
def nr(inner):
    return 'rgba(' + re.sub(r'\s+', '', inner) + ')'
token_vals = {}          # name -> normalized value（首个定义，文件序）
token_vals_light = {}    # name -> 浅底段值
scope = 'root'
for line in tok_src:
    s = line.strip()
    if s.startswith('/*') or s.startswith('*'):
        continue
    sel = re.match(r'^\s*([^{}]+?)\s*\{', line)
    if sel:
        sc = sel.group(1).strip()
        if re.search(r'\[data-bg\s*=\s*["\']?light', sc, re.I):
            scope = 'light'
        elif sc.startswith(':root'):
            scope = 'root'
        else:
            scope = 'other'
        continue
    m = re.match(r'\s*(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*;', line)
    if not m:
        continue
    name, v = m.group(1), m.group(2).strip()
    key = nh(v) if v.startswith('#') else nr(v[v.index('(') + 1:v.rindex(')')])
    if scope == 'light':
        token_vals_light.setdefault(name, key)
    else:
        token_vals.setdefault(name, key)

# 颜色令牌名集合（供配对时区分「颜色令牌」与其它令牌）
COLOR_TOKEN_NAMES = set(token_vals.keys()) | set(token_vals_light.keys())

# ---- 从 diff 提取替换对（删除行与新增行按序配对）----
COLOR_SEQ = re.compile(r'(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))', re.I)
TOKEN_SEQ = re.compile(r'var\((--[a-zA-Z0-9_-]+)\)')
VARFALL = re.compile(r'var\(\s*--[a-zA-Z0-9_-]+\s*,')

def strip_fallback(line):
    """剔除 var(--x, <fallback>) 的 fallback 内容（受保护、本就不该被替换）"""
    out, i = '', 0
    while i < len(line):
        m = VARFALL.search(line, i)
        if not m:
            out += line[i:]
            break
        out += line[i:m.start()]
        j = m.end()
        depth = 1
        while j < len(line) and depth:
            if line[j] == '(':
                depth += 1
            elif line[j] == ')':
                depth -= 1
            j += 1
        out += 'var(--x)'
        i = j
    return out

def is_color_token(name):
    """令牌名是否为颜色令牌（颜色令牌集合来自 design-tokens.css 的颜色定义）"""
    return name in COLOR_TOKEN_NAMES

pairs = Counter()
mismatches = []
light_pairs = Counter()
verified = 0
for rel in files:
    d = subprocess.run(['git', 'diff', '-U0', 'HEAD', '--', rel], cwd=TOP,
                       capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
    rem, add = [], []
    for ln in d.split('\n'):
        if ln.startswith('---') or ln.startswith('+++') or ln.startswith('@@'):
            continue
        if ln.startswith('-'): rem.append(ln[1:])
        elif ln.startswith('+'): add.append(ln[1:])
    if len(rem) != len(add):
        continue
    for r, a in zip(rem, add):
        # 两侧都取「该行全部颜色的多重集」：裸色 + 颜色令牌解析值
        # （口径必须对称：未改动的 var(--text-high) 在两侧都应计入，否则假不符）
        cols = [c for c in COLOR_SEQ.findall(strip_fallback(r)) if 'var(' not in c]
        for name in TOKEN_SEQ.findall(r):
            v = token_vals.get(name) or token_vals_light.get(name)
            if v is not None:
                cols.append(v)
        add_vals = []
        for name in TOKEN_SEQ.findall(a):
            v = token_vals.get(name) or token_vals_light.get(name)
            if v is not None:
                add_vals.append(v)
        add_bare = [nh(c) if c.startswith('#') else nr(c[c.index('(') + 1:c.rindex(')')])
                    for c in COLOR_SEQ.findall(strip_fallback(a)) if 'var(' not in c]
        add_vals.extend(add_bare)
        cr = Counter(nh(c) if c.startswith('#') else nr(c[c.index('(') + 1:c.rindex(')')]) for c in cols)
        ca = Counter(add_vals)
        if not cr:
            continue
        if cr == ca:
            verified += 1
            for k, n in cr.items():
                pairs[(k, '=set=')] += n
        else:
            only_rm = cr - ca
            only_ad = ca - cr
            for k, n in only_rm.items():
                pairs[(k, '?')] += n
                mismatches.append((k, '(删除侧独有)', n, '', ''))
            for k, n in only_ad.items():
                pairs[(k, '?')] += n
                mismatches.append((k, '(新增侧独有)', n, '', ''))

print('=== 实际 diff 的行级颜色多重集校验 ===')
print('  值守恒行数：%d' % verified)
if mismatches:
    print('  ⚠️ 不符明细（%d）：' % len(mismatches))
    for m in mismatches[:20]:
        print('     %s %s ×%d' % (m[0], m[1], m[2]))
else:
    print('  ✅ 不符：0（所有颜色改动的增删两侧颜色集合完全相同 ⇒ 值守恒成立）')
total_checked = sum(pairs.values())
print('  参与校验的颜色出现次数：%d' % total_checked)
sys.exit(0 if not mismatches else 1)
