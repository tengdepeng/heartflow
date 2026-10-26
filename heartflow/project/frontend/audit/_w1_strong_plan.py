#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
强档白叠加作前景的收编方案分析

现状：--hf-overlay-white-10/11/12（alpha .4/.55/.7）被 46 处用作**文字色**。
      但这 3 档在深底上是「半透明白字」⇒ 浅底上必须变深墨字。
      弱档 white-1..9 已整体翻转为暖墨（第二批），但强档语义分化
      （46 前景 / 13 背景 / 5 边框）不能整体翻转。

方案：把「作前景」的 46 处改用**语义文字令牌** —— 文字令牌在浅底由
      LIGHT_FLIP / CSS 段统一翻转，无需新增令牌。

映射依据（alpha → 语义档）：
  white-10 (.40) → var(--text-dim)      （深底 .48，最接近 .40）
  white-11 (.55) → var(--text-secondary)（深底 .55，**逐字相等**）
  white-12 (.70) → var(--text-bright)   （深底 .70，**逐字相等**）

value 守恒性核验：
  · white-11 (.55) = --text-secondary 深底值 rgba(232,224,216,.55)  → 完全等价
  · white-12 (.70) = --text-bright    深底值 rgba(232,224,216,.70)  → 完全等价
  · white-10 (.40) → --text-dim 深底值 rgba(232,224,216,.48)      → alpha 差 .08（视觉可忽略量级）
    ※ 严格逐字守恒做不到（--text-* 族没有 .40 档），故此档单列说明
"""
import os, re, collections

ROOT = 'src'

MAP = {10: '--text-dim', 11: '--text-secondary', 12: '--text-bright'}

hits = collections.defaultdict(list)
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
                    hits[int(n)].append((rel, val.strip()))

print('=== 强档前景 46 处的完整声明（供逐处核对）===')
for n in sorted(hits):
    print(f'\n--- white-{n} → {MAP[n]} （{len(hits[n])} 处）---')
    for rel, val in hits[n]:
        print(f'  {rel}')
        print(f'      {val}')

# 唯一声明形态统计（确认改写形态唯一，便于机械替换）
print('\n=== 声明形态唯一性 ===')
forms = collections.Counter()
for n, lst in hits.items():
    for rel, val in lst:
        forms[(n, val)] += 1
for (n, val), c in forms.most_common():
    print(f'  white-{n}  {val}   ×{c}')
print(f'\n共 {len(forms)} 种形态 / {sum(forms.values())} 处')
