#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""深色模式对比度问题面 · 静态交叉验证（与真机探针互为印证）"""
import os, re, collections

ROOT = 'src'
FG_PROPS = ('color', '-webkit-text-fill-color', 'text-fill-color', 'caret-color')

def is_pale(r, g, b):
    mx, mn = max(r, g, b), min(r, g, b)
    return 150 <= mx <= 255 and (mx - mn) <= 60

# ① 前景色用低 alpha 的 rgba(浅色, α)（α < 0.5）—— 深底上这些是「弱文字」
weak = collections.Counter()
weakfiles = collections.defaultdict(set)
# ② 元素 opacity 压低（<0.5）导致的对比度衰减
lowop = collections.Counter()
opfiles = collections.defaultdict(set)
# ③ 前景色直接用深色系（深底上不可读）
darkfg = collections.Counter()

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
        for dm in re.finditer(r'([a-z-]+)\s*:\s*([^;{}]+);', css):
            prop = dm.group(1).strip()
            val = dm.group(2)
            if prop in FG_PROPS and 'var(' not in val:
                for rm in re.finditer(
                        r'\brgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)', val):
                    r, g, b, a = int(rm.group(1)), int(rm.group(2)), int(rm.group(3)), float(rm.group(4))
                    if a == 0:
                        continue
                    if is_pale(r, g, b) and a < 0.5:
                        weak[a] += 1
                        weakfiles[rel].add(a)
                    elif not is_pale(r, g, b) and a < 0.5 and max(r, g, b) < 90:
                        darkfg[(r, g, b, a)] += 1
            if prop == 'opacity':
                for rm in re.finditer(r'opacity:\s*([\d.]+)', val):
                    o = float(rm.group(1))
                    if 0 < o < 0.5:
                        lowop[o] += 1
                        opfiles[rel].add(o)

print('=' * 76)
print('深色模式问题面 · 静态交叉验证')
print('=' * 76)
print(f'\n① 前景色用「浅色 + 低 alpha(<0.5)」⇒ 弱文字')
tot = sum(weak.values())
for a, n in sorted(weak.items()):
    print(f'   α={a:<6} {n:5d} 处')
print(f'   合计 {tot} 处 / {len(weakfiles)} 文件')

print(f'\n② 元素 opacity 压到 <0.5（深底上文字被整体拉淡）')
tot2 = sum(lowop.values())
for o, n in sorted(lowop.items()):
    print(f'   opacity={o:<6} {n:5d} 处')
print(f'   合计 {tot2} 处 / {len(opfiles)} 文件')

print(f'\n③ 前景色直接用深色系（深底上不可读）')
tot3 = sum(darkfg.values())
for (r, g, b, a), n in sorted(darkfg.items(), key=lambda x: -x[1])[:12]:
    print(f'   rgba({r},{g},{b},{a})  {n} 处')
print(f'   合计 {tot3} 处')

print('\n=== ①② 集中在哪些文件 ===')
both = collections.Counter()
for f in set(weakfiles) | set(opfiles):
    both[f] = len(weakfiles.get(f, ())) + len(opfiles.get(f, ()))
for f, n in both.most_common(15):
    print(f'   {n:4d}  {f}')
