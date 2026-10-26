#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""计算强档前景在浅底的专用令牌值（暖墨基色 × alpha）"""
def lum(rgb):
    def f(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)

def ratio(a, b):
    la, lb = lum(a), lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)

BG = (245, 243, 238)
INK = (31, 27, 22)

print('=== 暖墨 rgba(31,27,22, α) 在浅底 #f5f3ee 上的对比度 ===')
print(f"{'α':<8}{'合成色':<20}{'对比度':<10}{'AA'}")
for a in (0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90, 0.92, 0.95, 1.0):
    comp = tuple(round(INK[i] * a + BG[i] * (1 - a)) for i in range(3))
    cr = ratio(comp, BG)
    print(f'{a:<8}{str(comp):<20}{cr:<10.2f}{"✓" if cr >= 4.5 else "✗"}')

print()
print('=== 结论：浅底专用前景令牌档位 ===')
for n, deep_a in ((10, 0.40), (11, 0.55), (12, 0.70)):
    # 找最小 alpha 使对比度 ≥ 4.5（保证可读且不过重）
    chosen = None
    for a in [x / 100 for x in range(40, 101)]:
        comp = tuple(round(INK[i] * a + BG[i] * (1 - a)) for i in range(3))
        if ratio(comp, BG) >= 4.5:
            chosen = (a, comp, ratio(comp, BG))
            break
    a, comp, cr = chosen
    print(f'  white-{n}（深底 α={deep_a}）→ 浅底 rgba(31,27,22,{a})  合成{comp}  对比度 {cr:.2f} ✓')
