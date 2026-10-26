#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""W2：按探针报出的问题类名，直接定位其 CSS 定义（含 color 与 opacity）。"""
import os, re, json, collections

data = json.load(open('audit/ui_probe_deep_src.json', encoding='utf-8'))
# 统计问题类
cls_count = collections.Counter()
cls_pages = collections.defaultdict(set)
for nm, lst in data.items():
    for it in lst:
        cls_count[it['cls']] += 1
        cls_pages[it['cls']].add(nm)

print('=== 问题类 TOP 12（按出现次数）===')
for c, n in cls_count.most_common(12):
    print(f'  {n:4d}  .{c:<26} 页面: {",".join(sorted(cls_pages[c]))}')

# 收集所有 .vue 的 style 全文
styles = {}
for dp, _, fns in os.walk('src'):
    for fn in fns:
        if not fn.endswith('.vue'):
            continue
        p = os.path.join(dp, fn)
        s = open(p, encoding='utf-8', errors='replace').read()
        css = '\n'.join(m.group(1) for m in re.finditer(r'<style[^>]*>(.*?)</style>', s, re.S))
        styles[p.replace(os.sep, '/')] = css

def find_rule(cls):
    """找出包含该类名的 CSS 规则体（精确类选择器优先）"""
    out = []
    pat = re.compile(r'([^{}]*)\{([^{}]*)\}', re.S)
    for path, css in styles.items():
        for m in pat.finditer(css):
            sel = m.group(1)
            body = m.group(2)
            # 精确类 token 匹配（避免 .body 命中 .body-chip）
            if re.search(r'\.' + re.escape(cls) + r'(?![\w-])', sel):
                out.append((path, sel.strip()[-120:], body.strip()))
    return out

print()
for cls in [c for c, _ in cls_count.most_common(6)]:
    print(f'\n{"="*66}')
    print(f'=== .{cls}  ({cls_count[cls]} 处) ===')
    rules = find_rule(cls)
    shown = 0
    for path, sel, body in rules:
        if 'color' not in body and 'opacity' not in body:
            continue
        print(f'  {path}')
        print(f'    sel: {sel}')
        for line in body.splitlines():
            if re.search(r'color|opacity|background', line):
                print(f'      {line.strip()[:90]}')
        shown += 1
        if shown >= 3:
            break
    if not shown:
        print('  （未找到含 color/opacity 的规则 —— 可能颜色来自继承或父级）')
