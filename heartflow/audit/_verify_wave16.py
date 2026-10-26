# -*- coding: utf-8 -*-
"""第十六波值守恒 + 纯度核验（覆盖 rgba 基色维 + font-weight 两域）。
值守恒判据：
  - rgba：被移除的 rgba(R,G,B,a) 多重集 == 被新增的 rgba(var(--x-rgb),a) 经令牌定义解析后的多重集；
  - font-weight：被移除的数值多重集 == 被新增的 var(--hf-fw-*) 经令牌定义解析后的数值多重集。
纯度判据：把两侧的颜色/字重表达统一归一为占位符后，行文本须逐字一致（抓标识符损坏/他人改动混入）。
"""
import re, subprocess, sys
from collections import Counter

TOP = 'E:/Heartflow'
LIST = 'E:/Heartflow/heartflow/audit/_wave16_my_files.txt'
CSS = 'E:/Heartflow/heartflow/project/frontend/src/assets/design-tokens.css'


def git(*a):
    r = subprocess.run(['git'] + list(a), cwd=TOP, capture_output=True, text=True)
    return r.stdout


# ---- 解析令牌定义（:root 段；按开块选择器行驱动作用域）----
RGB_CH = {}   # --x-rgb -> (r,g,b)
FW_VAL = {}   # --hf-fw-* -> int
scope = 'root'
for line in open(CSS, encoding='utf-8'):
    t = line.strip()
    if t.startswith('/*') or t.startswith('*'):
        continue
    sel = re.match(r'^\s*([^{}]+?)\s*\{', line)
    if sel:
        s = sel.group(1).strip()
        if 'data-bg' in s and 'light' in s:
            scope = 'light'
        elif s.startswith(':root'):
            scope = 'root'
        else:
            scope = 'other'
        continue
    m = re.search(r'(--[A-Za-z0-9_-]+)\s*:\s*([^;]+);', line)
    if not m or scope != 'root':
        continue
    name, val = m.group(1), m.group(2).strip()
    if name.endswith('-rgb'):
        parts = [p.strip() for p in val.split(',')]
        if len(parts) == 3 and all(p.isdigit() for p in parts):
            RGB_CH[name] = tuple(int(p) for p in parts)
    elif name.startswith('--hf-fw-'):
        if val.isdigit():
            FW_VAL[name] = int(val)

print('令牌解析：-rgb 通道 %d 个，字重 %d 档' % (len(RGB_CH), len(FW_VAL)))


def canon_rgba(r, g, b, a):
    return 'rgba(%g,%g,%g,%g)' % (float(r), float(g), float(b), float(a if a not in (None, '') else 1))


RGBA_LIT = re.compile(r'rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+))?\s*\)')
RGBA_VAR = re.compile(r'rgba\(\s*var\((--[A-Za-z0-9_-]+)\)\s*(?:,\s*([0-9.]+))?\s*\)')
FW_NUM = re.compile(r'font-weight\s*:\s*(\d+)')
FW_VAR = re.compile(r'font-weight\s*:\s*var\((--[A-Za-z0-9_-]+)\)')
HEX_RE = re.compile(r'#[0-9a-fA-F]{3,8}')


def strip_vals(s):
    """纯度归一：颜色/字重表达统一为同型占位符。
    ⚠️ 字重必须先于通用 var( 分支匹配（wave15 占位符类型不一致教训）：
       font-weight: 600 与 font-weight: var(--hf-fw-*) 须归为同一占位符。"""
    out, i, n = [], 0, len(s)
    while i < n:
        m = FW_NUM.match(s, i) or FW_VAR.match(s, i)
        if m:
            out.append('\x00FW\x00')
            i = m.end()
            continue
        if s.startswith('var(', i) or s.startswith('rgba(', i) or s.startswith('rgb(', i):
            j, depth = i, 0
            while j < n:
                if s[j] == '(':
                    depth += 1
                elif s[j] == ')':
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            out.append('\x00V\x00')
            i = j + 1
        elif s[i] == '#':
            m = HEX_RE.match(s, i)
            if m:
                out.append('\x00V\x00')
                i = m.end()
            else:
                out.append(s[i])
                i += 1
        else:
            out.append(s[i])
            i += 1
    return ''.join(out)


bad, checked, conserved = [], 0, 0
for rel in [l.strip() for l in open(LIST, encoding='utf-8') if l.strip()]:
    d = git('diff', '-U0', '--', rel)
    minus, plus = [], []
    for ln in d.splitlines():
        if ln.startswith('---') or ln.startswith('+++') or ln.startswith('@@'):
            continue
        if ln.startswith('-'):
            minus.append(ln[1:])
        elif ln.startswith('+'):
            plus.append(ln[1:])
    if not minus and not plus:
        continue
    if len(minus) != len(plus):
        bad.append((rel, '增删行数不等 %d/%d' % (len(minus), len(plus)), '', ''))
    for a, b in zip(minus, plus):
        checked += 1
        if strip_vals(a) != strip_vals(b):
            bad.append((rel, '纯度不符', a, b))
            continue
        # 颜色多重集
        a_rg = Counter(canon_rgba(*m.groups()) for m in RGBA_LIT.finditer(a))
        b_rg = Counter()
        for m in RGBA_VAR.finditer(b):
            ch = RGB_CH.get(m.group(1))
            if ch is None:
                bad.append((rel, '令牌无定义 %s' % m.group(1), a, b))
                b_rg = None
                break
            b_rg[canon_rgba(ch[0], ch[1], ch[2], m.group(2))] += 1
        if b_rg is None:
            continue
        for m in RGBA_LIT.finditer(b):
            b_rg[canon_rgba(*m.groups())] += 1
        # 字重多重集
        a_fw = Counter(int(m.group(1)) for m in FW_NUM.finditer(a))
        b_fw = Counter()
        for m in FW_VAR.finditer(b):
            v = FW_VAL.get(m.group(1))
            if v is None:
                bad.append((rel, '字重令牌无定义 %s' % m.group(1), a, b))
                b_fw = None
                break
            b_fw[v] += 1
        if b_fw is None:
            continue
        for m in FW_NUM.finditer(b):
            b_fw[int(m.group(1))] += 1
        if a_rg == b_rg and a_fw == b_fw:
            conserved += 1
        else:
            bad.append((rel, '值不守恒 颜色 %s vs %s / 字重 %s vs %s' % (dict(a_rg), dict(b_rg), dict(a_fw), dict(b_fw)), a, b))

print('比对行数：%d ；值守恒：%d ；不符：%d' % (checked, conserved, len(bad)))
for rel, why, a, b in bad[:10]:
    print('  ❌ %s | %s' % (rel, why))
    if a:
        print('     - %s' % a.strip()[:120])
    if b:
        print('     + %s' % b.strip()[:120])
sys.exit(1 if bad else 0)
