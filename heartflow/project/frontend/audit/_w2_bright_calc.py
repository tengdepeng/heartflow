#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""W2：验证「深色违规色 = 浅底设计值」假设，并计算深底提亮目标。"""
import re, json, collections

def lum(rgb):
    def f(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)

def ratio(a, b):
    la, lb = lum(a), lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)

def hex2rgb(h):
    h = h.lstrip('#')
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))

def rgb2hex(rgb):
    return '#%02x%02x%02x' % rgb

DEEP_BG = hex2rgb('#141218')      # 深底面板（默认主题 --bg-card 派生）
DEEP_PANEL = hex2rgb('#1a1612')
LIGHT_BG = hex2rgb('#f5f3ee')
LIGHT_PANEL = (255, 255, 255)

cm = json.load(open('audit/_w2_color_map.json', encoding='utf-8'))

# 只处理 hex 字面量
hexes = {k: v for k, v in cm.items() if k.startswith('#') and re.fullmatch(r'#[0-9a-fA-F]{3,6}', k)}

print('=== 假设验证：这些 hex 在浅底/深底的对比度 ===')
print(f'{"色值":<12}{"处数":<7}{"浅底白面板":<13}{"浅底背景":<11}{"深底面板":<11}{"深底背景":<11}{"判定"}')
print('-' * 74)
need_deep = []
for k, n in sorted(hexes.items(), key=lambda x: -x[1]):
    rgb = hex2rgb(k)
    r_lp = ratio(rgb, LIGHT_PANEL)
    r_lb = ratio(rgb, LIGHT_BG)
    r_dp = ratio(rgb, DEEP_PANEL)
    r_db = ratio(rgb, DEEP_BG)
    # 判定：浅底达标 且 深底不达标 ⇒ 典型「浅底设计值」
    if r_lp >= 4.5 and r_dp < 4.5:
        verdict = '★浅底设计值'
        need_deep.append((k, n, rgb, r_dp))
    elif r_lp >= 4.5 and r_dp >= 4.5:
        verdict = '两底皆达标?'
    else:
        verdict = '其他'
    print(f'{k:<12}{n:<7}{r_lp:<13.2f}{r_lb:<11.2f}{r_dp:<11.2f}{r_db:<11.2f}{verdict}')

print()
print(f'=== 判定为「浅底设计值」需在深底提亮的: {len(need_deep)} 色 / {sum(n for _, n, _, _ in need_deep)} 处 ===')

# 计算深底提亮目标：保色相，提明度直到对深底面板 ≥4.5
import colorsys

def deepen_for_deep(rgb, target_ratio=4.5, bg=DEEP_PANEL):
    """保色相饱和，提明度直到达标"""
    h, l, s = colorsys.rgb_to_hls(*[c / 255 for c in rgb])
    best = rgb
    for step in range(0, 101):
        nl = min(0.98, l + step * 0.01)
        nr = tuple(round(c * 255) for c in colorsys.hls_to_rgb(h, nl, s))
        if ratio(nr, bg) >= target_ratio:
            return nr, round(nl, 3)
        best = nr
    return best, round(min(0.98, l + 1.0), 3)

print()
print('=== 深底提亮方案（保色相，对深底面板 #1a1612 达 AA 4.5）===')
plan = {}
for k, n, rgb, r_dp in need_deep:
    nr, nl = deepen_for_deep(rgb)
    print(f'  {k} → {rgb2hex(nr):<10} L={nl:<6} 亮度 {lum(rgb):.3f}→{lum(nr):.3f}  '
          f'对比 {r_dp:.2f}→{ratio(nr, DEEP_PANEL):.2f}  {n} 处')
    plan[k] = {'deep': list(rgb), 'bright': list(nr), 'occurrences': n}
json.dump(plan, open('audit/_w2_bright_map.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('\n→ audit/_w2_bright_map.json')
