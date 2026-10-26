#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
组件私有色板的浅底适配现状盘点

私有色板 = 组件内定义的 `--xx-*` 颜色变量（非全局令牌）。
问题：它们不随主题翻转 ⇒ 浅底上仍是深底/浅字。
方案：给每个私有色板补 `[data-bg="light"]` 覆写（组件内 scoped）。
"""
import os, re, collections

ROOT = 'src'
SKIP_PREFIX = ('hf-', 'text-', 'bg-', 'border', 'accent', 'success', 'danger',
                'warning', 'error', 'card-', 'shadow', 'z-', 'radius', 'spacing',
                'transition', 'font-', 'amber-', 'brand-', 'ac-', 'z', 'r-', 's-',
                'f-', 'motion', 'duration', 'ease', 'tap-target', 'nav-safe',
                'mirror-self', 'bar-', 'canvas-', 'ambient', 'app-bg', 'hf_')

def is_color(v):
    return bool(re.search(r'#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|\boklch\(', v))

priv = collections.defaultdict(list)   # name -> [(file, value)]
has_light = collections.defaultdict(bool)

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
        rel = p.replace(os.sep, '/')
        light = bool(re.search(r'\[data-bg=["\']light["\']\]', css))
        for dm in re.finditer(r'(--[a-z0-9-]+)\s*:\s*([^;{}]+);', css):
            name, val = dm.group(1), dm.group(2).strip()
            if any(name.startswith('--' + x) for x in SKIP_PREFIX):
                continue
            if not is_color(val):
                continue
            priv[name].append((rel, val))
            if light:
                has_light[name] = True

print('=' * 78)
print('组件私有颜色变量 · 浅底适配现状')
print('=' * 78)
no_flip = {k: v for k, v in priv.items() if not has_light[k]}
print(f'私有颜色变量总数: {len(priv)} 个 / {sum(len(v) for v in priv.values())} 处定义')
print(f'其中已有 [data-bg="light"] 覆写的: {len(priv) - len(no_flip)} 个')
print(f'**浅底无覆写（需修）**: {len(no_flip)} 个 / {sum(len(v) for v in no_flip.values())} 处')
print()
print(f"{'变量名':<26}{'定义':<7}{'文件':<7}{'值'}")
print('-' * 78)
for name, occ in sorted(no_flip.items(), key=lambda x: -len(x[1])):
    f0, v0 = occ[0]
    files = len({o[0] for o in occ})
    print(f'{name:<26}{len(occ):<7}{files:<7}{v0[:40]}')

print()
print('=== 需浅底覆写的变量，按文件分组（可逐文件处理）===')
byfile = collections.defaultdict(list)
for name, occ in no_flip.items():
    for rel, val in occ:
        byfile[rel].append((name, val))
for rel, lst in sorted(byfile.items(), key=lambda x: -len(x[1])):
    print(f'\n  {rel}  ({len(lst)} 个)')
    for n, v in lst:
        print(f'      {n}: {v[:52]}')
