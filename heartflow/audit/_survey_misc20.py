# -*- coding: utf-8 -*-
"""第二十波调研 II：
PART 1 —— .ts 文件 + .vue 内联 style 绑定中的颜色字符串
  分类：canvas ctx 用（不支持 var()，必须保留） vs DOM style/class 注入（支持 var()，可收敛）
PART 2 —— 非颜色令牌域量化：border-radius / spacing(padding,margin,gap) /
          transition-duration / z-index / font-size / border-width
"""
import os
import re
import subprocess
from collections import Counter, defaultdict

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')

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

HEX6 = re.compile(r'#[0-9a-fA-F]{6}\b')
RGBA = re.compile(r'rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*[\d.]+\s*)?\)')

# canvas 上下文判定：同一文件里出现 canvas 绘制 API，且命中行邻近它是 ctx.*Style
CANVAS_CTX = re.compile(r'\b(fillStyle|strokeStyle|shadowColor)\s*=')
DOM_INJECT = re.compile(
    r"(?:style\s*=|setProperty\s*\(|cssText|:style|innerHTML|insertAdjacentHTML|"
    r"createElement|element\.style|\.style\.|template\s*:|renderToStaticMarkup)")

print('=' * 66)
print('PART 1  .ts 与内联样式中的颜色字符串')
print('=' * 66)

kinds = Counter()
files = defaultdict(set)
canvas_samples = []
dom_samples = []

# 1a. .ts 文件（排除测试）
for dp, dn, fns in os.walk(SRC):
    dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.')]
    for fn in fns:
        if not fn.endswith('.ts') or fn.endswith(('.test.ts', '.spec.ts', '.d.ts')):
            continue
        p = os.path.join(dp, fn)
        rp = 'heartflow/' + os.path.relpath(p, ROOT).replace(os.sep, '/')
        rel = os.path.relpath(p, SRC).replace(os.sep, '/')
        t = open(p, encoding='utf-8', errors='replace').read()
        dirty = rp in SKIP
        for i, ln in enumerate(t.split('\n'), 1):
            hits = HEX6.findall(ln) + RGBA.findall(ln)
            if not hits:
                continue
            if CANVAS_CTX.search(ln):
                k = 'canvas(ctx.*Style)'
            elif DOM_INJECT.search(ln) or re.search(r'`[^`]*`|\'style|\bstyle\b', ln):
                k = 'DOM 注入疑似'
            else:
                k = '数据/常量疑似'
            kinds[(k, 'ts', dirty)] += len(hits)
            files[(k, 'ts', dirty)].add(rel)
            if k == 'canvas(ctx.*Style)' and len(canvas_samples) < 6:
                canvas_samples.append('%s:%d %s' % (rel, i, ln.strip()[:96]))
            if k == 'DOM 注入疑似' and len(dom_samples) < 8:
                dom_samples.append('%s:%d %s' % (rel, i, ln.strip()[:96]))

print('\n[1a] .ts 文件 按调用上下文分类（clean 文件 = 可动）：')
for (k, _, dirty), n in sorted(kinds.items(), key=lambda x: -x[1]):
    print('  %-22s %-8s 合 %3d 处 / %2d 文件' % (k, '(他人并发)' if dirty else '(clean)', n, len(files[(k, 'ts', dirty)])))
print('\n  样本·canvas（不可动，canvas 不解析 var()）：')
for s in canvas_samples:
    print('    ', s)
print('\n  样本·DOM 注入（可动候选）：')
for s in dom_samples:
    print('    ', s)

# 1b. .vue 内联 style 绑定（template 区）
inline = Counter()
inline_files = defaultdict(set)
samples2 = []
for dp, dn, fns in os.walk(SRC):
    dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.')]
    for fn in fns:
        if not fn.endswith('.vue'):
            continue
        p = os.path.join(dp, fn)
        rp = 'heartflow/' + os.path.relpath(p, ROOT).replace(os.sep, '/')
        if rp in SKIP:
            continue
        rel = os.path.relpath(p, SRC).replace(os.sep, '/')
        t = open(p, encoding='utf-8', errors='replace').read()
        tmpl = '\n'.join(re.findall(r'<template[^>]*>(.*?)</template>', t, re.S))
        for i, ln in enumerate(tmpl.split('\n'), 1):
            if 'style' not in ln:
                continue
            hits = HEX6.findall(ln) + RGBA.findall(ln)
            if hits:
                inline['内联'] += len(hits)
                inline_files['内联'].add(rel)
                if len(samples2) < 6:
                    samples2.append('%s:%d %s' % (rel, i, ln.strip()[:96]))
print('\n[1b] .vue <template> 内联 style 绑定中的颜色（clean 文件）：%d 处 / %d 文件'
      % (inline['内联'], len(inline_files['内联'])))
for s in samples2:
    print('    ', s)

print()
print('=' * 66)
print('PART 2  非颜色令牌域量化（clean 已提交口径）')
print('=' * 66)

PROPS = {
    'border-radius': re.compile(r'(?<!-)\bborder-radius\s*:\s*([^;{}]+)'),
    'padding':       re.compile(r'(?<!-)\bpadding(?:-(?:top|right|bottom|left))?\s*:\s*([^;{}]+)'),
    'margin':        re.compile(r'(?<!-)\bmargin(?:-(?:top|right|bottom|left))?\s*:\s*([^;{}]+)'),
    'gap':           re.compile(r'(?<!-)\bgap\s*:\s*([^;{}]+)'),
    'duration':      re.compile(r'(?:transition-duration|animation-duration|transition\s*:|animation\s*:)\s*([^;{}]+)'),
    'z-index':       re.compile(r'(?<!-)\bz-index\s*:\s*([^;{}]+)'),
    'font-size':     re.compile(r'(?<!-)\bfont-size\s*:\s*([^;{}]+)'),
    'border-width':  re.compile(r'(?:border(?:-(?:top|right|bottom|left))?-width)\s*:\s*([^;{}]+)'),
}
UNITOK = re.compile(r'^(?:-?[0-9.]+(?:px|rem|em|%|vh|vw|s|ms)?(?:\s+[0-9.]+(?:px|rem|em|%|s|ms)?)*)$')
VARUSED = re.compile(r'var\(')

stats = {k: [0, 0, Counter()] for k in PROPS}   # [裸值数, 已用var数, Counter(值)]
for dp, dn, fns in os.walk(SRC):
    dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.')]
    for fn in fns:
        if not fn.endswith(('.vue', '.css')):
            continue
        p = os.path.join(dp, fn)
        rp = 'heartflow/' + os.path.relpath(p, ROOT).replace(os.sep, '/')
        if rp in SKIP or fn == 'design-tokens.css':
            continue
        t = open(p, encoding='utf-8', errors='replace').read()
        if fn.endswith('.vue'):
            t = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', t, re.S))
        t = re.sub(r'/\*.*?\*/', '', t, flags=re.S)
        for prop, rx in PROPS.items():
            for m in rx.finditer(t):
                val = ' '.join(m.group(1).split())
                if not val:
                    continue
                if VARUSED.search(val):
                    continue                       # 已走令牌/变量，不统计
                if prop in ('duration', 'z-index') or not UNITOK.match(val):
                    pass
                if not UNITOK.match(val):
                    continue                       # 复合值/函数值不统计为纯裸值
                stats[prop][0] += 1
                stats[prop][2][val] += 1

print('%-16s %8s %8s   %s' % ('属性', '裸值处', '唯一值', '前 5 高频'))
print('-' * 78)
for prop in PROPS:
    n, _, c = stats[prop]
    top = ', '.join('%s×%d' % (v, k) for v, k in c.most_common(5))
    print('%-16s %8d %8d   %s' % (prop, n, len(c), top[:62]))
