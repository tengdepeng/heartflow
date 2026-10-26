#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""W2：把深色探针的违规条目按「精确类 token → 真实 color 声明 → 色相」聚合。

反查改进：探针用 `sel.includes('.'+cls)` 子串匹配会误匹配（.body 命中 .body-chip）。
本脚本用「精确类 token」正则匹配规则选择器，且优先取颜色类声明。
"""
import os, re, json, collections

data = json.load(open('audit/ui_probe_deep_src.json', encoding='utf-8'))

# 收集所有规则
rules = []
for dp, _, fns in os.walk('src'):
    for fn in fns:
        if not fn.endswith('.vue'):
            continue
        p = os.path.join(dp, fn).replace(os.sep, '/')
        s = open(p, encoding='utf-8', errors='replace').read()
        css = '\n'.join(m.group(1) for m in re.finditer(r'<style[^>]*>(.*?)</style>', s, re.S))
        for m in re.finditer(r'([^{}]*)\{([^{}]*)\}', css, re.S):
            sel = m.group(1).strip()
            body = m.group(2)
            cm = re.search(r'(?:^|;)\s*color\s*:\s*([^;]+)', body)
            om = re.search(r'(?:^|;)\s*opacity\s*:\s*([\d.]+)', body)
            if not cm:
                continue
            rules.append({
                'file': p, 'sel': sel, 'color': cm.group(1).strip(),
                'opacity': float(om.group(1)) if om else None,
                'body': body,
            })

def find_exact(cls):
    """精确类 token 匹配（.cls 不被 .cls-xxx 命中）"""
    out = []
    tok = re.compile(r'\.' + re.escape(cls) + r'(?![\w-])')
    for r in rules:
        for part in r['sel'].split(','):
            if tok.search(part):
                out.append((part.strip(), r))
                break
    return out

color_c = collections.Counter()
color_files = collections.defaultdict(set)
opacity_c = collections.Counter()
no_rule = collections.Counter()
samples = {}
for nm, lst in data.items():
    for it in lst:
        cls = it['cls']
        hits = find_exact(cls)
        if not hits:
            no_rule[cls] += 1
            continue
        # 取第一条 color 声明（非 var 的优先）
        picked = None
        for part, r in hits:
            if 'var(' not in r['color']:
                picked = (part, r); break
        if not picked:
            picked = hits[0]
        part, r = picked
        key = r['color']
        color_c[key] += 1
        color_files[key].add(r['file'])
        if r['opacity'] is not None and r['opacity'] < 0.95:
            opacity_c[f'{key} + opacity {r["opacity"]}'] += 1
        samples.setdefault(key, (nm, cls, part[:70], r['file']))

tot = sum(color_c.values())
print(f'=== 深色违规 {tot} 处，按真实 color 声明聚合 ===\n')
for k, v in color_c.most_common(20):
    nm, cls, part, f = samples[k]
    print(f'  {v:4d}  {k:<34} .{cls:<24} {f.split("/")[-1]}')
print(f'\n=== 未能定位规则（颜色来自继承/父级）: {sum(no_rule.values())} 处 ===')
for c, v in no_rule.most_common(8):
    print(f'  {v:4d}  .{c}')
print(f'\n=== 其中叠加了 opacity 压低的: {sum(opacity_c.values())} 处 ===')
for k, v in opacity_c.most_common(14):
    print(f'  {v:4d}  {k}')
json.dump({k: v for k, v in color_c.items()}, open('audit/_w2_color_map.json', 'w', encoding='utf-8'),
          ensure_ascii=False, indent=1)
print('\n→ audit/_w2_color_map.json')
