#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""统计 --hf-white-rgb / --hf-black-rgb 的用途分布（决定浅底能否整体翻转）"""
import os, re, collections

ROOT = 'src'
FG_PROPS = ('color', '-webkit-text-fill-color', 'text-fill-color', 'caret-color')

for token in ('--hf-white-rgb', '--hf-black-rgb'):
    kinds = collections.Counter()
    files = collections.defaultdict(set)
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
                if token not in val:
                    continue
                if prop in FG_PROPS:
                    k = '前景(文字)'
                elif prop.startswith('background'):
                    k = '背景'
                elif prop.startswith('border'):
                    k = '边框'
                elif prop in ('fill', 'stroke'):
                    k = 'SVG fill/stroke'
                elif prop.startswith('box-shadow') or prop == 'text-shadow':
                    k = '阴影'
                else:
                    k = '其他:' + prop
                kinds[k] += 1
                files[k].add(rel)
    tot = sum(kinds.values())
    print(f'=== {token}（{tot} 处）===')
    for k, v in kinds.most_common():
        print(f'  {v:5d}  {k:<22} {len(files[k]):3d} 文件')
    print()
