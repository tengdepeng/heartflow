# -*- coding: utf-8 -*-
"""第十九波值守恒 + 纯度核验（rgba 基色维；新增 3 个 -rgb 伴生令牌 + DENY 测试文件修复）。

值守恒判据：
  - 64 个改写文件：被移除的 rgba(R,G,B,a) 多重集 == 被新增的
    rgba(var(--x-rgb),a) 经 design-tokens.css 实解析后的多重集；
  - design-tokens.css（附加性改动）：每条新增 --x-rgb: R,G,B 的通道
    必须与 :root 段基色令牌 --x 的定义值通道相等；且无任何删除行。
纯度判据：两侧颜色/var() 表达统一占位后行文本逐字一致（抓标识符损坏/他人混入）。
"""
import re, subprocess, sys
from collections import Counter

TOP = 'E:/Heartflow'
LIST = 'E:/Heartflow/heartflow/audit/_wave19_my_files.txt'
CSS_REL = 'heartflow/project/frontend/src/assets/design-tokens.css'
CSS = 'E:/Heartflow/heartflow/project/frontend/src/assets/design-tokens.css'


def git(*a):
    r = subprocess.run(['git'] + list(a), cwd=TOP, capture_output=True, text=True)
    return r.stdout


# ---- 解析令牌定义（:root 段；按开块选择器行驱动作用域）----
RGB_CH = {}     # --x-rgb -> (r,g,b)
BASE_CH = {}    # --x -> (r,g,b)（实色/带色基色令牌的通道）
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
    elif val.startswith('#'):
        h = val.lower()
        if len(h) == 4:
            h = '#' + ''.join(c * 2 for c in h[1:])
        if len(h) == 7:
            BASE_CH[name] = (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16))
    elif val.startswith('rgba('):
        inner = val[5:-1]
        parts = [p.strip() for p in inner.split(',')]
        if len(parts) >= 3 and all(p.isdigit() for p in parts[:3]):
            BASE_CH[name] = (int(parts[0]), int(parts[1]), int(parts[2]))

print('令牌解析：-rgb 通道 %d 个、基色令牌 %d 个' % (len(RGB_CH), len(BASE_CH)))

NEW19 = ['--hf-white-rgb', '--success-rgb', '--amber-700-rgb']
missing = [t for t in NEW19 if t not in RGB_CH]
print('第十九波新伴生令牌缺失：%s' % (missing or '无'))
# 三令牌均有实色基色：伴生通道必须等于基色令牌通道
for t in NEW19:
    base = t[:-4]
    if base not in BASE_CH:
        print('  ❌ %s 无实色基色令牌 %s' % (t, base))
        sys.exit(1)
    if RGB_CH.get(t) != BASE_CH[base]:
        print('  ❌ %s 通道 %s != %s 通道 %s' % (t, RGB_CH.get(t), base, BASE_CH[base]))
        sys.exit(1)
print('伴生令牌 ↔ 基色令牌通道一致性：OK（white/success/amber-700）')


def canon_rgba(r, g, b, a):
    return 'rgba(%g,%g,%g,%g)' % (float(r), float(g), float(b), float(a if a not in (None, '') else 1))


RGBA_LIT = re.compile(r'rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+))?\s*\)')
RGBA_VAR = re.compile(r'rgba\(\s*var\((--[A-Za-z0-9_-]+)\)\s*(?:,\s*([0-9.]+))?\s*\)')
HEX_RE = re.compile(r'#[0-9a-fA-F]{3,8}')


def strip_vals(s):
    """纯度归一：颜色/var() 表达统一为同型占位符（rgba 与 var 归同一占位）。"""
    out, i, n = [], 0, len(s)
    while i < n:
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
        a_rg = Counter(canon_rgba(*m.groups()) for m in RGBA_LIT.finditer(a))
        # ⚠️ 减侧也可能含既有 rgba(var(--x), a) 形态（本次未改的相邻值）——
        #    须同样解析并入多重集，否则「行内有未改 var 形式」必然误报（wave15 同型教训）
        for m in RGBA_VAR.finditer(a):
            ch = RGB_CH.get(m.group(1))
            if ch is None:
                bad.append((rel, '减侧令牌无定义 %s' % m.group(1), a, b))
                a_rg = None
                break
            a_rg[canon_rgba(ch[0], ch[1], ch[2], m.group(2))] += 1
        if a_rg is None:
            continue
        b_rg = Counter()
        ok = True
        for m in RGBA_VAR.finditer(b):
            ch = RGB_CH.get(m.group(1))
            if ch is None:
                bad.append((rel, '令牌无定义 %s' % m.group(1), a, b))
                ok = False
                break
            b_rg[canon_rgba(ch[0], ch[1], ch[2], m.group(2))] += 1
        if not ok:
            continue
        for m in RGBA_LIT.finditer(b):
            b_rg[canon_rgba(*m.groups())] += 1
        if a_rg == b_rg:
            conserved += 1
        else:
            bad.append((rel, '值不守恒 %s vs %s' % (dict(a_rg), dict(b_rg)), a, b))

# ---- design-tokens.css 附加性核验：新增行须全部为合法伴生定义，零删除 ----
d = git('diff', '-U0', '--', CSS_REL)
dminus = [l[1:] for l in d.splitlines() if l.startswith('-') and not l.startswith('---')]
dplus = [l[1:] for l in d.splitlines() if l.startswith('+') and not l.startswith('+++')]
print('design-tokens.css：删除 %d 行 / 新增 %d 行' % (len(dminus), len(dplus)))
if dminus:
    bad.append((CSS_REL, '令牌源出现删除行（应为纯附加）', dminus[0], ''))
DEF = re.compile(r'^\s*(--[A-Za-z0-9_-]+-rgb)\s*:\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*;')
added_defs = 0
in_comment = False
for ln in dplus:
    if in_comment:
        if '*/' in ln:
            in_comment = False
        continue
    if '/*' in ln and '*/' not in ln:
        in_comment = True
        continue
    m = DEF.match(ln)
    if not m:
        # 注释行允许；其它形态报错
        if not ln.strip().startswith(('/*', '*', '//')) and ln.strip():
            bad.append((CSS_REL, '非预期新增行形态', ln, ''))
        continue
    added_defs += 1
    name = m.group(1)
    ch = (int(m.group(2)), int(m.group(3)), int(m.group(4)))
    base = name[:-4]
    if base not in BASE_CH:
        bad.append((CSS_REL, '伴生令牌无对应基色令牌 %s' % name, ln, ''))
    elif BASE_CH[base] != ch:
        bad.append((CSS_REL, '伴生通道与基色不等 %s: %s vs %s' % (name, ch, BASE_CH[base]), ln, ''))
print('design-tokens.css 新增伴生定义 %d 条，全部通过基色一致性' % added_defs)

# ---- 颜色脚本 1 处专项：Output.vue var(--green, #34d399) -> var(--success, #34d399) ----
OUT_REL = 'heartflow/project/frontend/src/views/Output.vue'
d = git('diff', '-U0', '--', OUT_REL)
ominus = [l[1:] for l in d.splitlines() if l.startswith('-') and not l.startswith('---')]
oplus = [l[1:] for l in d.splitlines() if l.startswith('+') and not l.startswith('+++')]
fb_bad = []
if len(ominus) != 1 or len(oplus) != 1:
    fb_bad.append('Output.vue 改动行数应为 1/1，实为 %d/%d' % (len(ominus), len(oplus)))
else:
    a, b = ominus[0], oplus[0]
    if 'var(--green, #34d399)' not in a:
        fb_bad.append('减侧未见 var(--green, #34d399)：%s' % a.strip()[:100])
    # wave13 既定模式：fallback 内的同值 hex 映射为另一个令牌（非替换主引用）
    if 'var(--green, var(--success))' not in b:
        fb_bad.append('增侧未见 var(--green, var(--success))：%s' % b.strip()[:100])
    # 值守恒判据：--success 定义值必须 == #34d399（52,211,153），且 --green 全树无定义
    succ = BASE_CH.get('--success')
    if succ != (52, 211, 153):
        fb_bad.append('--success 通道 %s != (52,211,153)' % (succ,))
    green_def = subprocess.run(['git', 'grep', '-n', '--', r'--green\s*:'],
                               cwd=TOP, capture_output=True, text=True).stdout.strip()
    if green_def:
        fb_bad.append('--green 竟有定义（映射会改视觉）：%s' % green_def[:120])
if fb_bad:
    for x in fb_bad:
        bad.append((OUT_REL, 'fallback 回收专项 | ' + x, '', ''))
    print('Output.vue fallback 回收专项：❌ %s' % fb_bad)
else:
    print('Output.vue fallback 回收专项：OK（var(--green,#34d399) -> var(--green,var(--success))，值守恒）')

print('比对行数：%d ；值守恒：%d ；不符：%d' % (checked, conserved, len(bad)))
for rel, why, a, b in bad[:10]:
    print('  ❌ %s | %s' % (rel, why))
    if a:
        print('     - %s' % a.strip()[:120])
    if b:
        print('     + %s' % b.strip()[:120])
sys.exit(1 if bad else 0)
