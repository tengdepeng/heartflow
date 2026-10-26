#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""第十三波值守恒 + 纯度核验（脚本求值，不接受人工推算）。
改写形式：rgba(...)/#hex  → var(--token)（整体替换，与第十二波的「部分替换」不同）。
  · 值守恒：行级颜色多重集比对（把 var(--token) 解析为真实定义值后比对）
  · 纯度：把两侧所有颜色归一化为占位符后，剩余文本必须逐字相同
  · 自引用扫描：var(--x, ...含 --x...)
"""
import os, re, sys, subprocess, collections

AUDIT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(AUDIT, '..', 'project', 'frontend'))
TOP = subprocess.run(['git', 'rev-parse', '--show-toplevel'], cwd=ROOT,
                     capture_output=True, text=True).stdout.strip().replace('\\', '/')
TOKENS = os.path.join(ROOT, 'src', 'assets', 'design-tokens.css')

def git(*a):
    return subprocess.run(['git'] + list(a), cwd=TOP, capture_output=True, text=True).stdout

# ---- 解析 :root 深底段所有颜色令牌（含 rgba/var 组合值）----
lines = open(TOKENS, encoding='utf-8').read().split('\n')
scope = 'other'
DEF = {}
for ln in lines:
    t = ln.strip()
    if t.startswith('/*') or t.startswith('*'):
        continue
    sel = re.match(r'^([^{}]+?)\s*\{', ln)
    if sel:
        s = sel.group(1).strip()
        scope = 'light' if re.search(r'\[data-bg\s*=\s*["\']?light', s) else ('root' if s.startswith(':root') else 'other')
        continue
    m = re.match(r'\s*(--[A-Za-z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^;]*\))\s*;', ln)
    if m and scope == 'root':
        DEF.setdefault(m.group(1), m.group(2).strip())
print('=== :root 段颜色令牌定义：%d 个 ===' % len(DEF))

def norm_hex(h):
    h = h.lower().lstrip('#')
    if len(h) == 3:
        return '#' + ''.join(c * 2 for c in h)
    return '#' + h[:6]

def norm_css_color(v):
    """归一为 (r,g,b,a) 元组供比对；无法解析返回 None"""
    v = v.strip()
    if v.startswith('#'):
        h = norm_hex(v)
        return (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16), 1.0)
    m = re.match(r'rgba?\(\s*([^)]*)\)', v)
    if not m:
        return None
    parts = [p.strip() for p in m.group(1).split(',')]
    if len(parts) < 3:
        return None
    try:
        r, g, b = int(float(parts[0])), int(float(parts[1])), int(float(parts[2]))
    except ValueError:
        return None  # 含 var() 等，无法静态求值
    a = 1.0
    if len(parts) >= 4:
        s = parts[3]
        try:
            a = round(float(s[:-1]) / 100.0, 6) if s.endswith('%') else round(float(s), 6)
        except ValueError:
            return None
    return (r, g, b, a)

# 令牌 → 归一化值（可解析者）
TOKVAL = {k: norm_css_color(v) for k, v in DEF.items()}

def strip_rgba(s):
    """把所有 rgba(...)/rgb(...)/#hex/var(--x) 归一化为占位符。
    ⚠️ 必须含 var(--x)：改写后 fallback 从「字面量」变成「var(--token)」，
       只剥 rgba/#hex 会让两侧文本对不上 ⇒ 假不符（本次实测踩到）。
    ⚠️ 括号感知的手工扫描，不用正则（嵌套括号会灾难性回溯超时）。
    """
    # 先剥无 fallback 的 var(--x)（它是「颜色引用」，两侧语义等价）
    s = re.sub(r'var\(\s*--[A-Za-z0-9_-]+\s*\)', '\x00', s)
    return _strip_literal(s)

def _strip_literal(s):
    out, i, n = [], 0, len(s)
    while i < n:
        if s.startswith('rgba(', i) or s.startswith('rgb(', i):
            j, depth = i + 4 if s.startswith('rgb(', i) else i + 5, 1
            while j < n and depth > 0:
                if s[j] == '(':
                    depth += 1
                elif s[j] == ')':
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            out.append('\x00')
            i = j + 1
        elif s[i] == '#':
            j = i + 1
            while j < n and s[j] in '0123456789abcdefABCDEF':
                j += 1
            out.append('\x00')
            i = j
        else:
            out.append(s[i]); i += 1
    return ''.join(out)

COLOR_RE = re.compile(r'rgba\([0-9\s,.%]*\)|rgb\([0-9\s,.]*\)|#[0-9a-fA-F]{3,8}\b')
VAR_RE = re.compile(r'var\(\s*(--[A-Za-z0-9_-]+)\s*\)')

def color_tokens(line):
    """返回该行颜色的规范化多重集：字面量 → 值元组；var(--x) → 令牌定义值（不可解析则标 UNRESOLVED）"""
    c = collections.Counter()
    for m in COLOR_RE.finditer(line):
        v = norm_css_color(m.group(0))
        c[v if v else ('RAW', m.group(0))] += 1
    for m in VAR_RE.finditer(line):
        name = m.group(1)
        v = TOKVAL.get(name)
        c[v if v else ('UNRESOLVED', name)] += 1
    return c

myfiles = [l.strip() for l in open(os.path.join(AUDIT, '_wave13_my_files.txt'), encoding='utf-8') if l.strip()]
print('=== 我方改动文件：%d ===' % len(myfiles))

CHUNK = 60
pairs = {}
for s in range(0, len(myfiles), CHUNK):
    chunk = myfiles[s:s + CHUNK]
    d = git('diff', '-U0', '--', *chunk)
    cur = None
    for ln in d.splitlines():
        if ln.startswith('diff --git'):
            cur = ln.split(' b/')[-1]
            pairs.setdefault(cur, [[], []])
            continue
        if ln.startswith('---') or ln.startswith('+++') or ln.startswith('@@'):
            continue
        if cur is None:
            continue
        if ln.startswith('-'):
            pairs[cur][0].append(ln[1:])
        elif ln.startswith('+'):
            pairs[cur][1].append(ln[1:])

repl_lines = 0
conserved = 0
bad = []
bad_sk = []
selfref = 0
for rel in myfiles:
    if rel not in pairs:
        continue
    minus, plus = pairs[rel]
    n = min(len(minus), len(plus))
    if len(minus) != len(plus):
        bad.append((rel, '增删行数不等 %d/%d' % (len(minus), len(plus)), '', ''))
    for i in range(n):
        a, b = minus[i], plus[i]
        is_repl = bool(COLOR_RE.search(a)) and bool(VAR_RE.search(b))
        if is_repl:
            repl_lines += 1
            ca, cb = color_tokens(a), color_tokens(b)
            if ca == cb:
                conserved += 1
            else:
                bad.append((rel, '多重集不等 %s vs %s' % (sorted(map(str, ca.elements())), sorted(map(str, cb.elements()))),
                            a.strip()[:90], b.strip()[:90]))
        if strip_rgba(a) != strip_rgba(b):
            bad_sk.append((rel, a.strip()[:100], b.strip()[:100]))
    # 自引用扫描（新增行）
    for ln in plus:
        for m in re.finditer(r'var\(\s*(--[A-Za-z0-9_-]+)\s*,', ln):
            name = m.group(1)
            start, depth, j = m.end(), 1, m.end()
            while j < len(ln) and depth > 0:
                if ln[j] == '(':
                    depth += 1
                elif ln[j] == ')':
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            fb = ln[start:j]
            if re.search(r'(?<![A-Za-z0-9_-])' + re.escape(name) + r'(?![A-Za-z0-9_-])', fb):
                selfref += 1
                print('   ❌ 自引用:', rel.split('/')[-1], ln.strip()[:90])

print()
print('=== 值守恒（行级颜色多重集，脚本解析令牌真实定义后求值）===')
print('发生替换的行：%d ；值守恒：%d ；不符：%d' % (repl_lines, conserved, len(bad)))
for x in bad[:10]:
    print('   ❌', x[0].split('/')[-1], '|', x[1])
    print('       -', x[2])
    print('       +', x[3])
print('=== 纯度（剥离颜色后文本逐字一致）===')
print('不一致：%d' % len(bad_sk))
for x in bad_sk[:10]:
    print('   ❌', x[0].split('/')[-1])
    print('       -', x[1])
    print('       +', x[2])
print('=== 自引用：%d 处 ===' % selfref)

ok = (not bad) and (not bad_sk) and selfref == 0
print('\n=== 结论：%s ===' % ('✅ 值守恒 + 纯度全部通过' if ok else '❌ 存在问题'))
sys.exit(0 if ok else 1)
