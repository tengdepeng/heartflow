#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
W1 · 浅色模式止血 · 墨色通道收编（设计阶段分析脚本，不改业务代码）

目标：把组件内硬编码的「浅色前景色 rgba(R,G,B,α)」改写为
      「rgba(var(--hf-ink-<slug>-rgb), α)」，
      其中 --hf-ink-<slug>-rgb 的 :root 值 = 原 R,G,B（逐字相等 ⇒ 深底零视觉变化），
      [data-bg="light"] 段改为该色相的深墨版 ⇒ 浅底自动反相可读。

关键设计（值守恒论证）：
  · 深底态：var(--hf-ink-x-rgb) 解析为 "R, G, B"，与原字面量逐字节相同
    ⇒ rgba(var(--hf-ink-x-rgb), α) === rgba(R, G, B, α) ⇒ 零视觉变化
  · 浅底态：翻转该通道为深墨 ⇒ 文字自动变深可读
  · alpha 留在使用处 ⇒ 同一色相的所有 alpha 档共享一个通道，改一处生效全部

本脚本只做「分析与清单生成」，实际改写由独立改写脚本执行（带边界断言）。
"""
import os, re, json, collections

ROOT = 'src'
OUT = 'audit/_w1_ink_map.json'

# ---------- 1. 扫描：找出所有「作为前景色使用的浅色 rgba 字面量」 ----------
def is_pale(r, g, b):
    mx, mn = max(r, g, b), min(r, g, b)
    return 150 <= mx <= 255 and (mx - mn) <= 60

FG_PROPS = ('color', '-webkit-text-fill-color', 'text-fill-color', 'caret-color')

hits = collections.defaultdict(list)   # (r,g,b) -> [{file, line, prop, alpha, raw}]
alpha_by_rgb = collections.defaultdict(set)
total = 0

for dp, _, fns in os.walk(ROOT):
    for fn in fns:
        if not fn.endswith('.vue'):
            continue
        p = os.path.join(dp, fn)
        s = open(p, encoding='utf-8', errors='replace').read()
        m = re.search(r'<style[^>]*>(.*?)</style>', s, re.S)
        if not m:
            continue
        css = m.group(1)
        css_off = s[:m.start()].count('\n') + 1
        for dm in re.finditer(r'([a-z-]+)\s*:\s*([^;{}]+);', css):
            prop = dm.group(1).strip()
            if prop not in FG_PROPS:
                continue
            val = dm.group(2)
            line = css_off + css[:dm.start()].count('\n')
            for rm in re.finditer(
                r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)', val):
                r, g, b = int(rm.group(1)), int(rm.group(2)), int(rm.group(3))
                a = rm.group(4)
                if a is not None and float(a) == 0:
                    continue
                if not is_pale(r, g, b):
                    continue
                alpha = float(a) if a is not None else 1.0
                hits[(r, g, b)].append({
                    'file': p.replace('\\', '/'),
                    'line': line,
                    'prop': prop,
                    'alpha': alpha,
                    'raw': rm.group(0),
                })
                alpha_by_rgb[(r, g, b)].add(alpha)
                total += 1

# ---------- 2. 只收编出现 >= N 次的色相（控制 token 规模） ----------
THRESHOLD = 3
selected = {rgb: v for rgb, v in hits.items() if len(v) >= THRESHOLD}
skipped = {rgb: v for rgb, v in hits.items() if len(v) < THRESHOLD}

# ---------- 3. 为每个色相生成 slug（可读、稳定） ----------
def slug_for(rgb):
    r, g, b = rgb
    # 色相命名：按 RGB 关系归类到语义桶，避免 35 个无语义代号
    mx, mn = max(rgb), min(rgb)
    if mx == mn:
        fam = 'gray'
    elif r >= g >= b:
        fam = 'warm'
    elif r >= b >= g:
        fam = 'rose'
    elif b >= r >= g:
        fam = 'cool'
    elif b >= g >= r:
        fam = 'azure'
    elif g >= r >= b:
        fam = 'moss'
    else:
        fam = 'sand'
    return f'{fam}-{r}-{g}-{b}'

# ---------- 4. 计算浅底墨色（保持色相比例，压低明度到可读区间） ----------
import colorsys

def ink_for(rgb, l_target=0.20, s_scale=0.62):
    r, g, b = rgb
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    ns = min(s * s_scale, 0.40)
    nr, ng, nb = colorsys.hls_to_rgb(h, l_target, ns)
    return (round(nr * 255), round(ng * 255), round(nb * 255))

def contrast_ink(ink, bg=(245, 243, 238)):
    def lum(c):
        def f(x):
            x /= 255
            return x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4
        return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
    l1, l2 = lum(ink), lum(bg)
    return (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)

# ---------- 5. 生成映射表 ----------
mapping = {}
print('=' * 78)
print('W1 墨色通道映射表（深底值 = 原字面量，浅底值 = 深墨版）')
print('=' * 78)
print(f'{"slug":<22}{"深底 RGB":<18}{"浅底墨色":<18}{"对比度":<9}{"处数":<7}{"文件"}')
print('-' * 78)

for rgb, occ in sorted(selected.items(), key=lambda x: -len(x[1])):
    slug = slug_for(rgb)
    ink = ink_for(rgb)
    cr = contrast_ink(ink)
    files = len({o['file'] for o in occ})
    mapping[slug] = {
        'deep': list(rgb),
        'ink': list(ink),
        'contrast_on_light': round(cr, 2),
        'occurrences': len(occ),
        'files': files,
        'alphas': sorted(alpha_by_rgb[rgb]),
        'sites': occ,
    }
    print(f'{slug:<22}{str(list(rgb)):<18}{str(list(ink)):<18}{cr:<9.2f}{len(occ):<7}{files}')

print('-' * 78)
print(f'收编色相 {len(mapping)} 个 / 覆盖 {sum(v["occurrences"] for v in mapping.values())} 处')
print(f'跳过长尾 {len(skipped)} 个色相 / {sum(len(v) for v in skipped.values())} 处')
mincr = min(v['contrast_on_light'] for v in mapping.values())
print(f'浅底墨色最低对比度: {mincr}  {"✅ 全部达 AA(4.5)" if mincr >= 4.5 else "⚠️ 有低于 AA 者，需人工调"}')

# ---------- 6. 落盘 ----------
os.makedirs('audit', exist_ok=True)
out = {
    'threshold': THRESHOLD,
    'total_pale_fg_literals': total,
    'selected_hues': len(mapping),
    'selected_occurrences': sum(v['occurrences'] for v in mapping.values()),
    'skipped_hues': len(skipped),
    'skipped_occurrences': sum(len(v) for v in skipped.values()),
    'min_ink_contrast': mincr,
    'mapping': {k: {kk: vv for kk, vv in v.items() if kk != 'sites'} for k, v in mapping.items()},
    'sites': {k: v['sites'] for k, v in mapping.items()},
}
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print(f'\n映射表已落盘: {OUT}')
