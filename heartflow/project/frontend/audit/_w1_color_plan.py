#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
W1 第三批 · 彩色前景色通道扩展（设计阶段分析，不改业务代码）

背景：W1 前两批已把「浅色（近中性）前景色」收编为 --hf-ink-* 通道，
      但「硬编码彩色」前景色（饱和度 >0.30）仍有 688 处 —— 浅底上不可读。
      本批把彩色也纳入同一范式：抽 RGB 通道，浅底翻转为**保色相**的深色版。

与前批的差异：
  · 浅色系（近中性）：浅底 = 同色相深墨（L→0.20、饱和 ×0.62）
  · 彩色系：浅底 = 保色相但压明度（L→0.34、饱和上限 0.62），
            不能压到 0.20 —— 那会让彩色变成近黑、失去强调语义
"""
import os, re, json, collections, colorsys

ROOT = 'src'
OUT = 'audit/_w1_color_map.json'
THRESHOLD = 3

FG_PROPS = ('color', '-webkit-text-fill-color', 'text-fill-color', 'caret-color')

def is_colorful(r, g, b):
    mx, mn = max(r, g, b), min(r, g, b)
    if mx == 0:
        return False
    sat = (mx - mn) / mx
    return sat > 0.30 and mx > 90

def is_pale(r, g, b):
    mx, mn = max(r, g, b), min(r, g, b)
    return 150 <= mx <= 255 and (mx - mn) <= 60

def slug_for(rgb):
    r, g, b = rgb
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

def deepen(rgb, l_target, s_cap):
    r, g, b = rgb
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    ns = min(s, s_cap)
    nr, ng, nb = colorsys.hls_to_rgb(h, l_target, ns)
    return (round(nr * 255), round(ng * 255), round(nb * 255))

def rel_lum(rgb):
    def f(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)

def contrast(a, b):
    la, lb = rel_lum(a), rel_lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)

LIGHT_BG = (245, 243, 238)

# ---------- 扫描 ----------
hits = collections.defaultdict(list)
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
        for dm in re.finditer(r'([a-z-]+)\s*:\s*([^;{}]+);', css):
            prop = dm.group(1).strip()
            if prop not in FG_PROPS:
                continue
            val = dm.group(2)
            if 'var(' in val:
                continue
            for rm in re.finditer(r'\brgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)', val):
                r, g, b = int(rm.group(1)), int(rm.group(2)), int(rm.group(3))
                a = rm.group(4)
                if a is not None and float(a) == 0:
                    continue
                if not is_colorful(r, g, b):
                    continue
                alpha = float(a) if a is not None else 1.0
                hits[(r, g, b)].append({'file': p.replace('\\', '/'), 'alpha': alpha, 'raw': rm.group(0)})
                alpha_by_rgb[(r, g, b)].add(alpha)
                total += 1

selected = {k: v for k, v in hits.items() if len(v) >= THRESHOLD}
skipped = {k: v for k, v in hits.items() if len(v) < THRESHOLD}

print('=' * 78)
print('W1 第三批 · 彩色前景色通道映射表')
print('=' * 78)
print(f"{'slug':<22}{'深底 RGB':<18}{'浅底深色':<18}{'对比度':<9}{'处数':<7}{'文件'}")
print('-' * 78)

mapping = {}
fails = []
for rgb, occ in sorted(selected.items(), key=lambda x: -len(x[1])):
    slug = slug_for(rgb)
    # 彩色：保色相压明度。但固定 L 目标对高饱和金/黄不足（金色 L=0.34 仅 4.29），
    # 故改为「自适应」：从 L=0.34 起逐步压深，直到对浅底对比度 ≥ 4.6（留安全余量）。
    # 这样既保住强调语义（不压成近黑），又保证可读。
    ink = None
    for l_t in (0.34, 0.32, 0.30, 0.28, 0.26, 0.24, 0.22, 0.20):
        cand = deepen(rgb, l_t, 0.62)
        if contrast(cand, LIGHT_BG) >= 4.6:
            ink = cand
            break
    if ink is None:
        ink = deepen(rgb, 0.20, 0.62)
    cr = contrast(ink, LIGHT_BG)
    files = len({o['file'] for o in occ})
    mapping[slug] = {
        'deep': list(rgb), 'ink': list(ink), 'contrast_on_light': round(cr, 2),
        'occurrences': len(occ), 'files': files,
        'alphas': sorted(alpha_by_rgb[rgb]), 'sites': occ,
    }
    flag = '' if cr >= 4.5 else '  ⚠️'
    if cr < 4.5:
        fails.append((slug, cr))
    print(f'{slug:<22}{str(list(rgb)):<18}{str(list(ink)):<18}{cr:<9.2f}{len(occ):<7}{files}{flag}')

print('-' * 78)
print(f'收编色相 {len(mapping)} 个 / 覆盖 {sum(v["occurrences"] for v in mapping.values())} 处'
      f'（总彩色前景色 {total} 处）')
print(f'跳过长尾 {len(skipped)} 色相 / {sum(len(v) for v in skipped.values())} 处')
if fails:
    print(f'⚠️ 浅底对比度 <4.5 的: {[(s, c) for s, c in fails]}')
    print('   → 需对这几个色相单独压深（逐个调整 L 目标）')
else:
    print(f'✅ 全部达 WCAG AA（最低 {min(v["contrast_on_light"] for v in mapping.values()):.2f}）')

os.makedirs('audit', exist_ok=True)
out = {
    'threshold': THRESHOLD,
    'total_color_fg': total,
    'selected_hues': len(mapping),
    'selected_occurrences': sum(v['occurrences'] for v in mapping.values()),
    'mapping': {k: {kk: vv for kk, vv in v.items() if kk != 'sites'} for k, v in mapping.items()},
    'sites': {k: v['sites'] for k, v in mapping.items()},
}
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print(f'\n映射表已落盘: {OUT}')
