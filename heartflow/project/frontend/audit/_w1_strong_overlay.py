#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""定位强档白叠加（white-10/11/12）作前景色用的分布"""
import os, re, collections

ROOT = 'src'
fg = collections.defaultdict(list)

for dp, _, fns in os.walk(ROOT):
    for fn in fns:
        if not fn.endswith('.vue'):
            continue
        p = os.path.join(dp, fn)
        s = open(p, encoding='utf-8', errors='replace').read()
        m = re.search(r'<style[^>]*>(.*?)</style>', s, re.S)
        css = m.group(1) if m else s
        rel = p.replace(os.sep, '/')
        for dm in re.finditer(r'([a-z-]+)\s*:\s*([^;{}]+);', css):
            prop = dm.group(1).strip()
            val = dm.group(2)
            if prop not in ('color', '-webkit-text-fill-color', 'text-fill-color'):
                continue
            for n in re.findall(r'var\(--hf-overlay-white-(\d+)\)', val):
                if int(n) >= 10:
                    fg[int(n)].append(rel)

print('=== 强档白叠加作前景（color 用途）分布 ===')
tot = 0
for n in sorted(fg):
    files = collections.Counter(fg[n])
    tot += len(fg[n])
    print(f'  white-{n}: {len(fg[n])} 处 / {len(files)} 文件')
    for f, c in files.most_common(10):
        print(f'      {c:3d}  {f}')
print(f'\n合计 {tot} 处')
