#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""第十二波值守恒核验（脚本求值，不接受人工推算）：
从实际 diff 提取「原 rgba(R,G,B,A) → 新 rgba(var(--x-rgb), A)」，
回查 design-tokens.css :root 段真实定义，逐条比对通道值与 alpha。
同时做行级颜色多重集比对（第十一波口径）与自引用/未定义令牌扫描。
"""
import os, re, sys, subprocess, collections

AUDIT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(AUDIT, '..', 'project', 'frontend'))
TOP = subprocess.run(['git', 'rev-parse', '--show-toplevel'], cwd=ROOT,
                     capture_output=True, text=True).stdout.strip().replace('\\', '/')
TOKENS = os.path.join(ROOT, 'src', 'assets', 'design-tokens.css')

def git(*a):
    return subprocess.run(['git'] + list(a), cwd=TOP, capture_output=True, text=True).stdout

# ---- 解析 :root 段 -rgb 令牌真实定义 ----
lines = open(TOKENS, encoding='utf-8').read().split('\n')
scope = 'other'
RGBDEF = {}
for ln in lines:
    t = ln.strip()
    if t.startswith('/*') or t.startswith('*'):
        continue
    sel = re.match(r'^([^{}]+?)\s*\{', ln)
    if sel:
        s = sel.group(1).trim() if hasattr(sel.group(1), 'trim') else sel.group(1).strip()
        scope = 'light' if re.search(r'\[data-bg\s*=\s*["\']?light', s) else ('root' if s.startswith(':root') else 'other')
        continue
    m = re.match(r'\s*(--[A-Za-z0-9_-]+-rgb)\s*:\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*;', ln)
    if m and scope == 'root':
        RGBDEF.setdefault(m.group(1), (int(m.group(2)), int(m.group(3)), int(m.group(4))))
print('=== :root 段 -rgb 定义（%d）===' % len(RGBDEF))
for k, v in RGBDEF.items():
    print('   %-24s %s' % (k, v))

# ---- 收集我方改动文件的 diff ----
myfiles = [ln.strip() for ln in open(os.path.join(AUDIT, '_wave12_my_files.txt'), encoding='utf-8') if ln.strip()]
print('\n=== 我方改动文件：%d ===' % len(myfiles))

NUM = re.compile(r'rgba\(\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*,\s*([0-9.]+%?)\s*\)')
TOK = re.compile(r'rgba\(\s*var\(\s*(--[A-Za-z0-9_-]+)\s*\)\s*,\s*([0-9.]+%?)\s*\)')

def norm_a(a):
    a = a.strip()
    if a.endswith('%'):
        return round(float(a[:-1]) / 100.0, 6)
    return round(float(a), 6)

def multiset(line):
    """行内颜色多重集：(r,g,b,alpha) —— 令牌需解析为真实通道值"""
    ms = []
    for m in NUM.finditer(line):
        ms.append((int(m.group(1)), int(m.group(2)), int(m.group(3)), norm_a(m.group(4))))
    for m in TOK.finditer(line):
        name = m.group(1)
        trip = RGBDEF.get(name)
        if trip is None:
            ms.append(('UNDEFINED', name, norm_a(m.group(2)), None))
        else:
            ms.append((trip[0], trip[1], trip[2], norm_a(m.group(2))))
    return collections.Counter(ms)

bad = []
undefined = []
pairs = collections.Counter()
checked_lines = 0
conserved = 0
total_repl = 0

for rel in myfiles:
    d = git('diff', '-U0', '--', rel)
    minus, plus = [], []
    for ln in d.splitlines():
        if ln.startswith('---') or ln.startswith('+++'):
            continue
        if ln.startswith('-'):
            minus.append(ln[1:])
        elif ln.startswith('+'):
            plus.append(ln[1:])
    # 按序配对（本改写是行内替换，行数一一对应）
    n = min(len(minus), len(plus))
    for i in range(n):
        a, b = minus[i], plus[i]
        ma, mb = multiset(a), multiset(b)
        # 本波的改写特征：原侧含数字 rgba、新侧含令牌 rgba
        is_repl = bool(NUM.search(a)) and bool(TOK.search(b))
        if is_repl:
            checked_lines += 1
            if ma == mb:
                conserved += 1
            else:
                bad.append((rel, a.strip()[:80], b.strip()[:80],
                            '多重集不等 %s vs %s' % (sorted(ma.elements()), sorted(mb.elements()))))
            continue
        if ma == mb:
            continue
        # 逐项核对：差异必须是「数字三元组 → 令牌同值」
        da = ma - mb
        db = mb - ma
        if not da or not db:
            bad.append((rel, a.strip()[:80], b.strip()[:80], '多重集差集不对称'))
            continue
        for k, cnt in da.items():
            if k[0] == 'UNDEFINED':
                undefined.append((rel, k[1]))
                continue
            # 在新增侧找 (同通道, 同 alpha)
            match = [kk for kk in db.elements() if kk[:3] == k[:3] and kk[3] == k[3]]
            if len(match) < cnt:
                bad.append((rel, a.strip()[:80], b.strip()[:80], '未找到等价令牌替换 %s' % (k,)))
            else:
                total_repl += cnt
                pairs[(k,)] = pairs.get((k,), 0) + cnt
        for k, cnt in db.items():
            if k[0] == 'UNDEFINED':
                undefined.append((rel, k[1]))
            else:
                ma2 = [kk for kk in da.elements() if kk[:3] == k[:3] and kk[3] == k[3]]
                if len(ma2) < cnt:
                    bad.append((rel, a.strip()[:80], b.strip()[:80], '新增侧多出令牌 %s' % (k,)))

print('\n=== 值守恒核验 ===')
print('发生替换的行：%d ；其中值守恒：%d' % (checked_lines, conserved))
print('等价替换计数：%d' % total_repl)
print('不符：%d' % len(bad))
for b in bad[:10]:
    print('   ❌', b)
print('未定义令牌引用：%d' % len(undefined))
for u in undefined[:10]:
    print('   ❌', u)

# ---- 自引用扫描：var(--x, ...含 --x...) ----
print('\n=== 自引用 / 循环引用扫描 ===')
selfref = 0
for rel in myfiles:
    d = git('diff', '-U0', '--', rel)
    for ln in d.splitlines():
        if not ln.startswith('+') or ln.startswith('+++'):
            continue
        for m in re.finditer(r'var\(\s*(--[A-Za-z0-9_-]+)\s*,', ln):
            name = m.group(1)
            start = m.end()
            depth, i = 1, start
            while i < len(ln) and depth > 0:
                if ln[i] == '(':
                    depth += 1
                elif ln[i] == ')':
                    depth -= 1
                    if depth == 0:
                        break
                i += 1
            fb = ln[start:i]
            if re.search(r'(?<![A-Za-z0-9_-])' + re.escape(name) + r'(?![A-Za-z0-9_-])', fb):
                selfref += 1
                print('   ❌ 自引用:', rel.split('/')[-1], ln.strip()[:90])
print('自引用：%d 处' % selfref)

ok = (not bad) and (not undefined) and selfref == 0
print('\n=== 结论：%s ===' % ('值守恒 ✅ 全部通过' if ok else '❌ 存在问题'))
sys.exit(0 if ok else 1)
