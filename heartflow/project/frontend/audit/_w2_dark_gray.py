#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""W2 深色模式：统计「双主题语义灰/彩色」的分布。

⚠️ 修正：必须扫**全部** <style> 块（re.search 只匹配第一个 ⇒ 漏掉后续块）。
"""
import os, re, json, collections

ROOT = 'src'
FG_PROPS = ('color', '-webkit-text-fill-color', 'text-fill-color', 'caret-color')

TW_GRAY = {
    (75, 85, 99): 'gray-600',
    (107, 114, 128): 'gray-500',
    (156, 163, 175): 'gray-400',
    (209, 213, 219): 'gray-300',
    (229, 231, 235): 'gray-200',
    (55, 65, 81): 'gray-700',
    (31, 41, 55): 'gray-800',
    (100, 116, 139): 'slate-500',
    (148, 163, 184): 'slate-400',
    (71, 85, 105): 'slate-600',
    (203, 213, 225): 'slate-300',
    (116, 121, 128): 'gray-600-alt',
    (140, 145, 150): 'gray-500-alt',
    (120, 113, 108): 'stone-500',
    (168, 162, 158): 'stone-400',
}

def slug_for(rgb):
    r, g, b = rgb
    mx, mn = max(rgb), min(rgb)
    if mx - mn <= 8:
        fam = 'gray'
    elif abs(r - g) < 26 and g > b:
        fam = 'moss'
    elif b > r and b > g:
        fam = 'azure'
    elif r > g > b:
        fam = 'warm'
    elif r > b > g:
        fam = 'rose'
    else:
        fam = 'sand'
    return f'{fam}-{r}-{g}-{b}'

def lum(rgb):
    def f(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)

stat = collections.Counter()
files = collections.defaultdict(set)
sites = []
for dp, _, fns in os.walk(ROOT):
    for fn in fns:
        if not fn.endswith('.vue'):
            continue
        p = os.path.join(dp, fn)
        s = open(p, encoding='utf-8', errors='replace').read()
        rel = p.replace(os.sep, '/')
        # ⚠️ 扫全部 style 块
        for m in re.finditer(r'<style[^>]*>(.*?)</style>', s, re.S):
            css = m.group(1)
            for dm in re.finditer(r'([a-z-]+)\s*:\s*([^;{}]+);', css):
                prop = dm.group(1).strip()
                if prop not in FG_PROPS:
                    continue
                val = dm.group(2)
                if 'var(' in val:
                    continue
                for rm in re.finditer(
                    r'\brgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)', val):
                    r, g, b = int(rm.group(1)), int(rm.group(2)), int(rm.group(3))
                    a = rm.group(4)
                    if a is not None and float(a) == 0:
                        continue
                    rgb = (r, g, b)
                    stat[rgb] += 1
                    files[rgb].add(rel)
                    sites.append({
                        'file': rel, 'rgb': list(rgb), 'alpha': a,
                        'tw': TW_GRAY.get(rgb), 'slug': slug_for(rgb),
                        'lum': round(lum(rgb), 4),
                    })

tot = sum(stat.values())
tw_tot = sum(v for k, v in stat.items() if k in TW_GRAY)
print(f'=== 前景色字面量总量: {tot} 处 / {len(stat)} 色相 ===')
print(f'=== Tailwind 灰阶: {tw_tot} 处 ({tw_tot/tot*100:.1f}%) ===\n')
print('=== Tailwind 灰阶明细（深底上对比度不足的元凶）===')
for rgb, name in sorted(TW_GRAY.items(), key=lambda x: -stat[x[0]]):
    if stat[rgb] == 0:
        continue
    print(f'  rgb{rgb}  {name:<12} lum={lum(rgb):.4f}  {stat[rgb]:4d} 处 / {len(files[rgb]):3d} 文件')
print()
print('=== 暗色系前景（lum < 0.25）TOP 20 ===')
dark = [(k, v) for k, v in stat.items() if lum(k) < 0.25]
for rgb, v in sorted(dark, key=lambda x: -x[1])[:20]:
    print(f'  rgb{rgb}  lum={lum(rgb):.4f}  {v:4d} 处 / {len(files[rgb]):3d} 文件'
          + (f'  [{TW_GRAY[rgb]}]' if rgb in TW_GRAY else ''))
print(f'  小计 {sum(v for _, v in dark)} 处 / {len(dark)} 色相')
json.dump(sites, open('audit/_w2_dark_sites.json', 'w', encoding='utf-8'), ensure_ascii=False)
print('\n→ audit/_w2_dark_sites.json')
