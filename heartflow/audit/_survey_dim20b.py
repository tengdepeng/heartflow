# -*- coding: utf-8 -*-
"""第二十波调研 IV（精确版）：属性族→令牌族白名单口径的同值映射机会。

修正调研 III 的跨族误映射（0→z-index、font-size:10px→r-md …）：
  · 间距类属性(margin/padding/gap/inset/left/right/top/bottom) 仅映射 --hf-s-*，且排除 0（重置值，非间距语义）
  · border-radius 仅映射 --hf-r-*
  · font-size    仅映射 --hf-f-*
  · z-index      仅映射 --hf-z-* / --z-*（两族并存，须择一并报告歧义）
  · width/height 仅映射 --hf-icon-* / --hf-ctrl-*（且须报告其语义可信度）
"""
import os
import re
import subprocess
from collections import Counter, defaultdict

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')
CSS_REL = 'project/frontend/src/assets/design-tokens.css'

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

# ---- 令牌各族：值 -> [令牌名]（仅 :root）----
src = open(os.path.join(ROOT, CSS_REL), encoding='utf-8').read()
scope = None
FAM = {'r': {}, 's': {}, 'f': {}, 'z': {}, 'hfz': {}, 'icon': {}, 'ctrl': {}}


def fam_of(name):
    for k, pre in (('r', '--hf-r-'), ('s', '--hf-s-'), ('f', '--hf-f-'),
                   ('hfz', '--hf-z-'), ('icon', '--hf-icon-'), ('ctrl', '--hf-ctrl-')):
        if name.startswith(pre):
            return k
    if name.startswith('--z-'):
        return 'z'
    return None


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
    if scope != 'root':
        continue
    m = re.search(r'(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);', line)
    if not m:
        continue
    name, v = m.group(1), ' '.join(m.group(2).split())
    if not re.match(r'^-?[0-9.]+(?:px|rem|em|%)?$', v):
        continue
    k = fam_of(name)
    if k:
        FAM[k].setdefault(v, []).append(name)

print('=' * 72)
print('令牌各族值槽：')
for k, label in (('r', '圆角 --hf-r-*'), ('s', '间距 --hf-s-*'), ('f', '字号 --hf-f-*'),
                 ('hfz', '层级 --hf-z-*'), ('z', '层级 --z-*'),
                 ('icon', '图标 --hf-icon-*'), ('ctrl', '控件 --hf-ctrl-*')):
    if FAM[k]:
        print('  %-18s %2d 值槽：%s' % (label, len(FAM[k]),
              ' '.join('%s=%s' % (v, '/'.join(FAM[k][v])) for v in sorted(FAM[k], key=lambda x: float(x.replace('px', '')) if 'px' in x else 0))))
print()

# ---- 属性族 → 令牌族白名单 ----
MAP = [
    ('间距', ['margin', 'padding', 'gap', 'inset', 'left/right', 'top/bottom'], 's', True),
    ('圆角', ['border-radius'], 'r', True),
    ('字号', ['font-size'], 'f', True),
    ('层级', ['z-index'], 'hfz', True),
    ('尺寸', ['width', 'height'], 'icon', False),
]
RX = {
    'margin': r'(?<![\w-])margin(?:-(?:top|right|bottom|left))?\s*:\s*([^;{}]+)',
    'padding': r'(?<![\w-])padding(?:-(?:top|right|bottom|left))?\s*:\s*([^;{}]+)',
    'gap': r'(?<![\w-])(?:row-|column-)?gap\s*:\s*([^;{}]+)',
    'inset': r'(?<![\w-])inset(?:-(?:inline|block)(?:-start|-end)?|-(?:top|right|bottom|left))?\s*:\s*([^;{}]+)',
    'left/right': r'(?<![\w-])(?:left|right)\s*:\s*([^;{}]+)',
    'top/bottom': r'(?<![\w-])(?:top|bottom)\s*:\s*([^;{}]+)',
    'border-radius': r'(?<![\w-])border-radius\s*:\s*([^;{}]+)',
    'font-size': r'(?<![\w-])font-size\s*:\s*([^;{}]+)',
    'z-index': r'(?<![\w-])z-index\s*:\s*([^;{}]+)',
    'width': r'(?<![\w-])(?:min-|max-)?width\s*:\s*([^;{}]+)',
    'height': r'(?<![\w-])(?:min-|max-)?height\s*:\s*([^;{}]+)',
}
VAR = re.compile(r'var\(')

data = {k: [Counter(), defaultdict(set), Counter()] for k in RX}   # 裸值, 文件, 命中值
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
        for prop, rx in RX.items():
            for m in re.finditer(rx, t):
                v = ' '.join(m.group(1).split())
                if not v or VAR.search(v) or len(v.split()) != 1:
                    continue
                if v.startswith('-') or v.endswith(')') or 'calc' in v:
                    continue
                nn = re.match(r'^(?:-?[0-9.]+)(?:px|rem|em|%)?$', v)
                if not nn:
                    continue
                data[prop][0][v] += 1
                data[prop][1][v].add(rel)

print('=' * 72)
print('属性族白名单口径的可映射机会（clean 已提交文件）')
print('=' * 72)
grand = 0
for label, props, fam, exclude_zero in MAP:
    table = FAM[fam]
    hits = Counter()
    files = set()
    for prop in props:
        for v, n in data[prop][0].items():
            if exclude_zero and v in ('0', '0px'):
                continue
            if fam == 'hfz' and v in FAM['z'] and v not in table:
                continue
            if v in table:
                hits[v] += n
                files |= data[prop][1][v]
    tot = sum(hits.values())
    if tot == 0:
        # 诊断：为什么没命中
        vals = Counter()
        for prop in props:
            vals.update(data[prop][0])
        reason = '无任何裸值' if not vals else '裸值单位/值域与令牌族不匹配（令牌=%s；代码=%s）' % (
            'px 族', ','.join('%s×%d' % (v, n) for v, n in vals.most_common(4)))
        print('%-6s ➜ %-6s  **0 处**（%s）' % (label, fam, reason))
        if vals:
            print('        代码裸值前 6：%s' % ', '.join('%s×%d' % (v, n) for v, n in vals.most_common(6)))
        continue
    grand += tot
    print('%-6s ➜ %-6s  %4d 处 / %2d 文件' % (label, fam, tot, len(files)))
    for v, n in hits.most_common():
        print('          %-8s ×%-4d -> %s' % (v, n, ' / '.join(table[v])))
print()
print('合计：**%d 处** 可信的同值映射机会' % grand)
