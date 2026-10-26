#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""全项目 UI 维度量化审计（针对 .vue 文件）。"""
import os, re, json, sys
from collections import defaultdict, Counter

ROOT = os.path.join(os.path.dirname(__file__), '..', 'src')
ROOT = os.path.abspath(ROOT)

VUE = []
for dp, dn, fn in os.walk(ROOT):
    for f in fn:
        if f.endswith('.vue'):
            VUE.append(os.path.join(dp, f))
VUE.sort()

def read(p):
    with open(p, 'r', encoding='utf-8', errors='replace') as fh:
        return fh.read()

HEX_RE = re.compile(r'#([0-9a-fA-F]{3,8})\b')
RGB_RE = re.compile(r'\brgba?\(\s*[\d.]+\s*[, ]\s*[\d.]+\s*[, ]\s*[\d.]+')
VAR_RE = re.compile(r'var\(\s*--[\w-]+')
MEDIA_RE = re.compile(r'@media')
PX_RE = re.compile(r'(\d+(?:\.\d+)?)px')
FONT_RE = re.compile(r'font-size\s*:\s*([^;]+);')
WIDTH_RE = re.compile(r'(?:^|[\s;])width\s*:\s*([^;]+);')
Z_RE = re.compile(r'z-index\s*:\s*([^;]+);')
POS_RE = re.compile(r'position\s*:\s*(fixed|absolute)')
IMPORTANT_RE = re.compile(r'!important')
THEME_RE = re.compile(r'data-bg\s*=\s*["\']light["\']|prefers-color-scheme|\[data-theme')
SCOPED_CLASS_RE = re.compile(r'<style[^>]*scoped')

def split_style(s):
    out = []
    i = 0
    while True:
        a = s.find('<style', i)
        if a < 0: break
        b = s.find('>', a)
        c = s.find('</style>', b)
        out.append(s[b+1:c])
        i = c + 1
    return out

agg = {
    'files': 0,
    'with_media': 0,
    'with_theme': 0,
    'with_important': 0,
    'hex_total': 0,
    'rgb_total': 0,
    'var_color_total': 0,
    'fixed_width_total': 0,
    'zindex_total': 0,
    'pos_fixed_abs': 0,
    'font_sizes': Counter(),
    'px_values': Counter(),
    'z_values': Counter(),
}
per_file = []
no_media_views = []

for p in VUE:
    s = read(p)
    styles = split_style(s)
    style_text = '\n'.join(styles)
    rel = os.path.relpath(p, ROOT)
    is_view = '/views/' in rel
    rec = {'file': rel, 'view': is_view}
    # media
    has_media = bool(MEDIA_RE.search(style_text))
    if has_media: agg['with_media'] += 1
    rec['media'] = has_media
    # theme
    has_theme = bool(THEME_RE.search(s))
    if has_theme: agg['with_theme'] += 1
    rec['theme'] = has_theme
    # important
    imp = len(IMPORTANT_RE.findall(style_text))
    agg['with_important'] += (1 if imp else 0)
    rec['important'] = imp
    # colors
    hexs = HEX_RE.findall(style_text)
    # filter out things like #fff inside var names? var() uses --name not hex. ok
    rgbs = RGB_RE.findall(style_text)
    # exclude rgba in var fallback like var(--x, rgba(...))? keep but note
    vars_ = VAR_RE.findall(style_text)
    rec['hex'] = len(hexs); rec['rgb'] = len(rgbs); rec['var'] = len(vars_)
    agg['hex_total'] += len(hexs); agg['rgb_total'] += len(rgbs); agg['var_color_total'] += len(vars_)
    # fixed widths
    fw = WIDTH_RE.findall(style_text)
    fw_real = [w.strip() for w in fw if 'px' in w and not w.strip().startswith('var') and not w.strip().startswith('100%') and 'auto' not in w]
    rec['fixed_width'] = len(fw_real)
    agg['fixed_width_total'] += len(fw_real)
    # z-index
    zs = Z_RE.findall(style_text)
    rec['zindex'] = len(zs)
    agg['zindex_total'] += len(zs)
    for z in zs:
        agg['z_values'][z.strip()] += 1
    # position fixed/abs
    pa = len(POS_RE.findall(style_text))
    rec['pos_fixed_abs'] = pa
    agg['pos_fixed_abs'] += pa
    # font sizes
    fs = FONT_RE.findall(style_text)
    for f in fs:
        agg['font_sizes'][f.strip()] += 1
    # px values
    for m in PX_RE.findall(style_text):
        try:
            agg['px_values'][float(m)] += 1
        except: pass
    per_file.append(rec)
    if is_view and not has_media:
        no_media_views.append(rel)

agg['files'] = len(VUE)
agg['views'] = sum(1 for r in per_file if r['view'])

# top offenders
top_hex = sorted([(r['file'], r['hex']+r['rgb']) for r in per_file], key=lambda x:-x[1])[:25]
top_fw = sorted([(r['file'], r['fixed_width']) for r in per_file], key=lambda x:-x[1])[:25]
top_z = sorted([(r['file'], r['zindex']) for r in per_file], key=lambda x:-x[1])[:25]
top_imp = sorted([(r['file'], r['important']) for r in per_file], key=lambda x:-x[1])[:25]

out = {
    'agg': agg,
    'no_media_views': no_media_views,
    'no_media_views_count': len(no_media_views),
    'top_hex_rgb': top_hex,
    'top_fixed_width': top_fw,
    'top_zindex': top_z,
    'top_important': top_imp,
    'distinct_font_sizes': len(agg['font_sizes']),
    'distinct_px_values': len(agg['px_values']),
    'top_px_values': agg['px_values'].most_common(30),
    'top_z_values': agg['z_values'].most_common(20),
}
print(json.dumps(out, ensure_ascii=False, indent=2))
