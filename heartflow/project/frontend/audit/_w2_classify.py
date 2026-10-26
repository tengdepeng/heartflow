#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""W2：深色违规的三类分型 —— ①hex 浅底设计值 ②令牌类（--hf-white/--accent）③opacity 压低。"""
import os, re, json, collections

data = json.load(open('audit/ui_probe_deep_src.json', encoding='utf-8'))

# 收集规则（含 opacity）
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
            om = re.search(r'(?:^|;)\s*opacity\s*:\s*([\d.]+)', body)
            if om:
                rules.append({'file': p, 'sel': sel, 'opacity': float(om.group(1)), 'body': body})

def find_opacity_rules(cls):
    tok = re.compile(r'\.' + re.escape(cls) + r'(?![\w-])')
    out = []
    for r in rules:
        for part in r['sel'].split(','):
            if tok.search(part):
                out.append((part.strip(), r))
                break
    return out

print('=== ③ opacity 压低类：按 opacity 值聚合 ===')
op_agg = collections.Counter()
op_files = collections.defaultdict(set)
op_samples = {}
for nm, lst in data.items():
    for it in lst:
        cls = it['cls']
        hits = find_opacity_rules(cls)
        if not hits:
            continue
        part, r = hits[0]
        key = (r['opacity'], part[:50])
        op_agg[key] += 1
        op_files[key].add(r['file'])
        op_samples.setdefault(key, (nm, cls, r['file']))

for (op, sel), n in op_agg.most_common(20):
    nm, cls, f = op_samples[(op, sel)]
    print(f'  {n:4d}  opacity:{op:<6} {sel:<52} .{cls:<22} {f.split("/")[-1]}')
print(f'\n  合计 {sum(op_agg.values())} 处')

print('\n=== ② 令牌类：var(--hf-white) / var(--accent) 的具体用法 ===')
tok_agg = collections.Counter()
tok_files = collections.defaultdict(set)
for nm, lst in data.items():
    for it in lst:
        src = it['srcDecl']
        if 'var(--' not in src:
            continue
        key = src
        tok_agg[key] += 1
        tok_files[key].add(nm)
for k, n in tok_agg.most_common(14):
    print(f'  {n:4d}  {k:<52} 页面: {",".join(sorted(tok_files[k]))[:44]}')

print('\n=== 各页深色违规量（用于排优先级）===')
pg = sorted(((len(v), k) for k, v in data.items()), reverse=True)
for n, k in pg:
    print(f'  {k:<24} {n}')
