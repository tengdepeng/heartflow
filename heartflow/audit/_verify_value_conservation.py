#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""值守恒实测：解析 design-tokens.css 的真实令牌值，求值后与改写前原值逐条比对。
不接受人工推算——必须由令牌定义算出结果。"""
import re, sys

CSS = r'E:/Heartflow/heartflow/project/frontend/src/assets/design-tokens.css'
src = open(CSS, encoding='utf-8').read()

# 解析令牌定义（取首个定义，避免浅底主题覆盖值干扰深底口径）
tokens = {}
for m in re.finditer(r'(--hf-[a-zA-Z0-9_-]+)\s*:\s*([^;]+);', src):
    name, val = m.group(1), m.group(2).strip()
    if name not in tokens:
        tokens[name] = val

def resolve(expr, depth=0):
    """求值一个 CSS 值表达式（支持 var() 引用与 calc() 加减 px）；返回字符串"""
    if depth > 8:
        return None
    expr = expr.strip()
    # 逐层替换 var(--x)
    def sub(m):
        inner = m.group(1).strip()
        v = tokens.get(inner)
        if v is None:
            return None
        r = resolve(v, depth + 1)
        return r
    if 'var(' in expr:
        out = []
        last = 0
        for m in re.finditer(r'var\(\s*(--[a-zA-Z0-9_-]+)\s*\)', expr):
            out.append(expr[last:m.start()])
            v = sub(m)
            if v is None:
                return None
            out.append(v)
            last = m.end()
        out.append(expr[last:])
        expr = ''.join(out)
    # calc(a + b px) / calc(a - b px) → px 字符串
    mc = re.match(r'^calc\(\s*(-?\d*\.?\d+)px\s*([+-])\s*(-?\d*\.?\d+)px\s*\)$', expr)
    if mc:
        a, op, b = float(mc.group(1)), mc.group(2), float(mc.group(3))
        r = a + b if op == '+' else a - b
        return ('%f' % r).rstrip('0').rstrip('.') + 'px'
    mp = re.match(r'^(-?\d*\.?\d+)px$', expr)
    if mp:
        return mp.group(1) + 'px'
    if expr == '0':
        return '0px'
    return None  # 非 px 数值或复杂表达式

# 改写前 → 改写后 的逐条对应
CASES = [
    ('gap: 6px',                    'gap: calc(var(--hf-s-xs) + 2px)',        ['6px']),
    ('padding: 6px 4px',            'padding: calc(var(--hf-s-xs) + 2px) var(--hf-s-xs)', ['6px 4px']),
    ('font-size: 19px',             'font-size: calc(var(--hf-f-lg) + 1px)',  ['19px']),
    ('margin: 0 0 4px',             'margin: 0 0 var(--hf-s-xs)',             ['0px 0px 4px']),
    ('gap: 5px',                    'gap: calc(var(--hf-s-xs) + 1px)',        ['5px']),
    ('padding: 2px 8px',            'padding: 2px var(--hf-s-sm)',             ['2px 8px']),
    ('padding-top: 6px',            'padding-top: calc(var(--hf-s-xs) + 2px)', ['6px']),
]

def nums_of(s):
    return [float(x) for x in re.findall(r'(-?\d*\.?\d+)px', s)]

print('=== 令牌定义实测（深底首个定义）===')
for k in ('--hf-s-xs', '--hf-s-sm', '--hf-f-lg'):
    print('  %-12s = %s' % (k, tokens.get(k)))

def split_top(expr):
    """按顶层空格拆分（忽略括号内空格），用于多值声明逐项求值"""
    out, depth, cur = [], 0, ''
    for ch in expr:
        if ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        if ch == ' ' and depth == 0:
            if cur:
                out.append(cur)
            cur = ''
            continue
        cur += ch
    if cur:
        out.append(cur)
    return out

def resolve_multi(expr, depth=0):
    """多值声明求值：逐项 resolve 后拼回；任一项失败即整体失败"""
    parts = split_top(expr.strip())
    resolved = []
    for p in parts:
        r = resolve(p, depth)
        if r is None:
            return None
        resolved.append(r)
    return ' '.join(resolved)

print('\n=== 值守恒逐条核对（改写后求值 vs 原值）===')
ok = True
for before, after, orig_parts in CASES:
    new_val = after.split(':', 1)[1].strip()
    resolved = resolve_multi(new_val)
    if resolved is None:
        print('  ⚠️  %-28s → 无法自动求值（%s），需人工确认' % (before, new_val))
        ok = False
        continue
    got = nums_of(resolved)
    want = nums_of(orig_parts[0])
    same = len(got) == len(want) and all(abs(a - b) < 1e-9 for a, b in zip(got, want))
    print('  %s %-28s → %-46s 计算值 %-12s 原值 %s' %
          ('✅' if same else '❌', before, new_val,
           ' '.join('%gpx' % g for g in got), ' '.join('%gpx' % w for w in want)))
    if not same:
        ok = False

print('\n结论：' + ('全部一致（值守恒成立）' if ok else '存在需人工确认项'))
sys.exit(0 if ok else 1)
