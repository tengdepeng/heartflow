# -*- coding: utf-8 -*-
"""第十五波值守恒 + 纯度核验
颜色：逐 hunk 对，移除 rgba/#hex 多重集 == 新增 var(--token) 求值多重集；剥离颜色后文本一致
缓动：minus 含裸 ease/linear ⇒ plus 含 var(--hf-ease-*) 且令牌定义值与关键字语义等价
"""
import re, subprocess, sys, collections

TOP = 'E:/Heartflow'
SRC = 'heartflow/project/frontend/src'
CSS = TOP + '/' + SRC + '/assets/design-tokens.css'
LIST = 'E:/Heartflow/heartflow/audit/_wave15_my_files.txt'

def git(*a):
    return subprocess.run(['git', '-C', TOP] + list(a), capture_output=True, text=True).stdout

# ---------- 解析令牌定义（:root 深底段） ----------
def parse_tokens():
    tok = {}
    ease = {}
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
        if m and scope == 'root':
            name, val = m.group(1), m.group(2).strip()
            if name.startswith('--hf-ease-'):
                ease[name] = val
            tok[name] = val
    return tok, ease

TOK, EASE = parse_tokens()
if not EASE:
    print('❌ 未解析到任何 --hf-ease-* 令牌定义'); sys.exit(1)

# 关键字 → 语义值（CSS 规范等价）
KW = {
    'ease': 'cubic-bezier(0.25, 0.1, 0.25, 1)',
    'linear': 'linear',
    'ease-in': 'cubic-bezier(0.42, 0, 1, 1)',
    'ease-out': 'cubic-bezier(0, 0, 0.58, 1)',
    'ease-in-out': 'cubic-bezier(0.42, 0, 0.58, 1)',
}

def canon_rgba(r, g, b, a):
    return 'rgba(%g,%g,%g,%g)' % (float(r), float(g), float(b), float(a if a not in (None, '') else 1))

RGBA_RE = re.compile(r'rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+)\s*)?\)')
HEX_RE = re.compile(r'#([0-9a-fA-F]{3,8})\b')
VAR_RE = re.compile(r'var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*)\s*)?\)')
EASE_KW_RE = re.compile(r'(?<![a-zA-Z-])(ease-in-out|ease-in|ease-out|ease|linear)(?![a-zA-Z-])')
EASE_KW_AT = re.compile(r'(ease-in-out|ease-in|ease-out|ease|linear)(?![a-zA-Z-])')
TIMING_RE = re.compile(r'transition[^;:]*:[^;]*', re.I)

def _skip_paren(s, i):
    j, depth, n = i, 0, len(s)
    while j < n:
        if s[j] == '(':
            depth += 1
        elif s[j] == ')':
            depth -= 1
            if depth == 0:
                break
        j += 1
    return j

def strip_vals(s):
    """所有值表达统一归一：rgba/rgb/#hex/非缓动 var → \\x00V\\x00；缓动 var/关键字 → \\x00EASE\\x00"""
    out, i, n = [], 0, len(s)
    while i < n:
        if s.startswith('var(', i):
            j = _skip_paren(s, i)
            name = re.match(r'\s*(--[A-Za-z0-9_-]+)', s[i + 4:j])
            out.append('\x00EASE\x00' if (name and name.group(1).startswith('--hf-ease-')) else '\x00V\x00')
            i = j + 1
        elif s.startswith('rgba(', i) or s.startswith('rgb(', i):
            j = _skip_paren(s, i)
            out.append('\x00V\x00'); i = j + 1
        elif s[i] == '#':
            m = HEX_RE.match(s, i)
            if m:
                out.append('\x00V\x00'); i = m.end()
            else:
                out.append(s[i]); i += 1
        else:
            m = EASE_KW_AT.match(s, i)
            if m and not (i > 0 and (s[i-1].isalnum() or s[i-1] == '-')):
                out.append('\x00EASE\x00'); i = m.end()
            else:
                out.append(s[i]); i += 1
    return ''.join(out)

def color_multiset(s, is_plus):
    """is_plus=True 时把 var(--token) 按令牌定义值归一（求值），与 rgba/#hex 同空间比对"""
    ms = collections.Counter()
    # 先抠掉 var(...)（含嵌套一层）
    i, n, rest = 0, len(s), []
    while i < n:
        if s.startswith('var(', i):
            j, depth = i, 0
            while j < n:
                if s[j] == '(':
                    depth += 1
                elif s[j] == ')':
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            inner = s[i + 4:j]
            name = re.match(r'\s*(--[A-Za-z0-9_-]+)', inner)
            if name and name.group(1) in TOK:
                v = TOK[name.group(1)]
                mv = RGBA_RE.search(v)
                if mv:
                    ms[canon_rgba(*mv.group(1, 2, 3, 4))] += 1
                else:
                    ms[v.replace(' ', '')] += 1
            # 令牌不在 TOK（如 --accent-rgb 通道）：其 fallback/自身不入集合（求值时用通道值，无 fallback 语义）
            i = j + 1
        else:
            rest.append(s[i]); i += 1
    for m in RGBA_RE.finditer(''.join(rest)):
        ms[canon_rgba(*m.group(1, 2, 3, 4))] += 1
    for m in HEX_RE.finditer(''.join(rest)):
        ms['#' + m.group(1).lower()] += 1
    return ms

files = [l.strip() for l in open(LIST, encoding='utf-8') if l.strip()]
bad, conserved, conserved_ease = [], 0, 0
for rel in files:
    d = git('diff', '-U0', '--', rel)
    minus, plus = [], []
    for ln in d.splitlines():
        if ln.startswith('---') or ln.startswith('+++') or ln.startswith('@@'):
            continue
        if ln.startswith('-'):
            minus.append(ln[1:])
        elif ln.startswith('+'):
            plus.append(ln[1:])
    if len(minus) != len(plus):
        bad.append((rel, '增删行数不等 %d/%d' % (len(minus), len(plus)), '', ''))
    for i in range(min(len(minus), len(plus))):
        a, b = minus[i], plus[i]
        # 纯度：剥离所有值表达后文本一致
        if strip_vals(a) != strip_vals(b):
            bad.append((rel, '纯度不符', a, b)); continue
        # 缓动值守恒
        ta, tb = TIMING_RE.search(a), TIMING_RE.search(b)
        if ta and tb and EASE_KW_RE.search(ta.group(0)) and 'var(--hf-ease-' in tb.group(0):
            kw = EASE_KW_RE.search(ta.group(0)).group(1)
            mv = VAR_RE.search(tb.group(0))
            if not mv or not mv.group(1).startswith('--hf-ease-'):
                bad.append((rel, '缓动替换目标非 --hf-ease-*', a, b)); continue
            if EASE.get(mv.group(1)) != KW.get(kw):
                bad.append((rel, '缓动不守恒 %s=%s 但 %s≡%s' % (mv.group(1), EASE.get(mv.group(1)), kw, KW.get(kw)), a, b)); continue
            conserved_ease += 1
            continue
        # 颜色值守恒：多重集
        ma, mb = color_multiset(a, False), color_multiset(b, True)
        if ma == mb:
            conserved += 1
        else:
            diff = {k: (ma.get(k, 0), mb.get(k, 0)) for k in set(ma) | set(mb) if ma.get(k, 0) != mb.get(k, 0)}
            bad.append((rel, '颜色不守恒 %s' % diff, a, b))

print('=== 第十五波值守恒 + 纯度核验 ===')
print('参与比对文件：%d' % len(files))
print('值守恒（颜色）：%d 行' % conserved)
print('值守恒（缓动）：%d 行' % conserved_ease)
if bad:
    print('❌ 异常 %d 项：' % len(bad))
    for rel, why, a, b in bad[:10]:
        print('  [%s] %s' % (rel, why))
        print('    - %s' % a.strip()[:120])
        print('    + %s' % b.strip()[:120])
    sys.exit(1)
print('✅ 全部通过（值守恒 + 纯度 + 缓动等价）')
