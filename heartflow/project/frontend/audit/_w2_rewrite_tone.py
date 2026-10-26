#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""W2 第一批：深色模式对比度修复 · Tailwind 灰阶收编。

根因：组件内硬编码的**浅底设计值**（Tailwind 灰阶等）在深底上对比度不足。
解法：收编为「深底提亮 / 浅底原值」的双主题令牌。

⚠️ 范围限定：仅在**前景色声明**（color / -webkit-text-fill-color / text-fill-color）
   内替换 hex；背景 / 边框 / 阴影 / 渐变中的同值不动（避免改动非文字视觉）。

值守恒边界：
  · 浅底侧令牌值 = 原 hex 逐字相等 ⇒ 浅底渲染零变化。
  · 深底侧令牌值 = 保色相提亮至对深底面板 AA ≥4.5 ⇒ 这正是 W2 的修复目标。
"""
import os, re, json, collections, subprocess, sys

DRY = '--apply' not in sys.argv
TOP = 'E:/Heartflow'

def git(*a):
    return subprocess.run(['git', '-C', TOP] + list(a), capture_output=True, text=True).stdout

# hex → (浅底原值, 深底提亮值, 可读令牌名)
TONES = {
    '#6b7280': ('#6b7280', '#8d95a4', 'tone-gray-500'),
    '#4b5563': ('#4b5563', '#7d8b9e', 'tone-gray-600'),
    '#7a6c55': ('#7a6c55', '#9c8b6d', 'tone-warm-600'),
    '#4a5a6a': ('#4a5a6a', '#7b8b9c', 'tone-azure-600'),
    '#b04a3a': ('#b04a3a', '#c86a5a', 'tone-rose-600'),
    '#1a1a2e': ('#1a1a2e', '#8a8ab8', 'tone-navy-900'),
    '#1f2937': ('#1f2937', '#7d8ea8', 'tone-gray-800'),
    '#2a1d10': ('#2a1d10', '#a87c4c', 'tone-brown-900'),
    '#4a3b28': ('#4a3b28', '#a2845c', 'tone-brown-700'),
    '#171a15': ('#171a15', '#8a9478', 'tone-moss-900'),
}
HEX2TOK = {h: t[2] for h, t in TONES.items()}
TOK2HEX = {t[2]: h for h, t in TONES.items()}

FG_PROPS = ('color', '-webkit-text-fill-color', 'text-fill-color', 'caret-color')

def dirty_set():
    ours = ('--hf-tone-', '--ink:', 'var(--ink)')
    d = set()
    for line in git('status', '--porcelain').splitlines():
        if not line.strip():
            continue
        p = line[3:].strip().strip('"')
        if '->' in p:
            p = p.split('->')[-1].strip()
        if line[:2].strip() in ('M', '??', 'A', 'AM', 'MM'):
            rel = p.replace('\\', '/')
            if rel.endswith('.vue'):
                d1 = git('diff', '-U0', '--', rel)
                added = [l for l in d1.splitlines() if l.startswith('+') and not l.startswith('+++')]
                if added and all(any(m in l for m in ours) for l in added):
                    continue
            d.add(rel)
    return d

DIRTY = dirty_set()

def process_css(css):
    """返回 (新 css, 改写处数) —— 只在 FG 声明内替换"""
    repls = []
    for dm in re.finditer(r'([a-z-]+)\s*:\s*([^;{}]+);', css):
        prop = dm.group(1).strip()
        if prop not in FG_PROPS:
            continue
        vs, ve = dm.start(2), dm.end(2)
        val = dm.group(2)
        for hexv in TONES:
            for m in re.finditer(r'(?<![0-9a-fA-F])' + re.escape(hexv) + r'(?![0-9a-fA-F])', val):
                repls.append((vs + m.start(), vs + m.end(),
                              f'var(--hf-{HEX2TOK[hexv]})', hexv))
    if not repls:
        return css, 0
    repls.sort(key=lambda x: -x[0])
    out = css
    for s, e, new, _ in repls:
        out = out[:s] + new + out[e:]
    # 值守恒自校验：还原后须与原文逐字节相等
    back = re.sub(r'var\(--hf-(tone-[a-z0-9-]+)\)', lambda m: TOK2HEX.get(m.group(1), m.group(0)), out)
    if back != css:
        return None, -1
    return out, len(repls)

targets = []
for dp, _, fns in os.walk('src'):
    for fn in fns:
        if not fn.endswith('.vue'):
            continue
        p = os.path.join(dp, fn).replace(os.sep, '/')
        s = open(p, encoding='utf-8', errors='replace').read()
        n = 0
        for m in re.finditer(r'<style[^>]*>(.*?)</style>', s, re.S):
            _, c = process_css(m.group(1))
            if c > 0:
                n += c
        if n:
            targets.append((p, n))

print('=' * 74)
print(f'{"DRY-RUN" if DRY else "APPLY"} · W2 第一批 · 深色对比度 · 浅底设计值收编')
print('=' * 74)
print(f'待改写: {sum(n for _, n in targets)} 处 / {len(targets)} 文件\n')

changed = []
for rel, n_expect in sorted(targets):
    if ('heartflow/project/frontend/' + rel) in DIRTY or rel in DIRTY:
        print(f'  ⏭ 并发跳过: {rel} ({n_expect} 处)')
        continue
    s = open(rel, encoding='utf-8', newline='').read()
    box = {'n': 0, 'failed': False}

    def repl_style(m):
        new_css, c = process_css(m.group(2))
        if c == -1:
            box['failed'] = True
            return m.group(0)
        box['n'] += c
        return m.group(1) + new_css + m.group(3)

    s2 = re.sub(r'(<style[^>]*>)(.*?)(</style>)', repl_style, s, flags=re.S)
    total = box['n']
    if box['failed']:
        print(f'  ✗ 值守恒自校验失败: {rel}')
        continue
    if total != n_expect or s2 == s:
        if total != n_expect:
            print(f'  ⚠️  改写数不符 {rel}: 期望 {n_expect} 实得 {total}')
            continue
    if not DRY:
        open(rel, 'w', encoding='utf-8', newline='').write(s2)
    changed.append((rel, total))

print(f'\n{"DRY" if DRY else "APPLY"}：改写 {len(changed)} 文件 / {sum(n for _, n in changed)} 处')
for rel, n in changed:
    print(f'  {n:3d}  {rel}')

# 令牌文本
deep, light = [], []
for hexv, (lv, dv, tok) in TONES.items():
    deep.append(f'  --hf-{tok}: {dv};')
    light.append(f'  --hf-{tok}: {lv};')
open('audit/_w2_tokens.txt', 'w', encoding='utf-8', newline='\n').write(
    '/*DEEP*/\n' + '\n'.join(deep) + '\n\n/*LIGHT*/\n' + '\n'.join(light) + '\n')
print('\n→ audit/_w2_tokens.txt')
