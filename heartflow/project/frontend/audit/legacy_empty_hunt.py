#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
空态 legacy 猎手：在 clean 文件中找仍手写空态标记的元素——
  - class 含 'empty' 但根节点不是 `hf-empty`（共享 EmptyState 的根 class）
  - 或文本含「暂无 / 还没有 / 空空如也 / 暂无数据 / 尚未」等常见空态文案且
    不在 <EmptyState> 组件内
输出每处：文件、行号、标签、class、片段。
"""
import os, re, json, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def git_dirty():
    try:
        out = subprocess.run(['git', 'status', '--porcelain'], cwd=ROOT,
                             capture_output=True, text=True, check=True).stdout
    except Exception:
        return set()
    dirty = set()
    for line in out.splitlines():
        if len(line) < 4: continue
        p = line[3:].strip().strip('"')
        dirty.add(os.path.normpath(os.path.join(ROOT, p)))
    return dirty

DIRTY = git_dirty()

EMPTY_CLASS_RE = re.compile(r'class\s*=\s*["\']([^"\']*empty[^"\']*)["\']', re.I)
HF_EMPTY_RE = re.compile(r'\bhf-empty\b')
TEXT_RE = re.compile(r'(暂无|还没有|空空如也|暂无数据|尚未|暂无内容|没有(内容|记录|数据)|还未)')

def walk():
    for dp, _, fns in os.walk(os.path.join(ROOT, 'src')):
        for fn in fns:
            if not fn.endswith('.vue'): continue
            fp = os.path.normpath(os.path.join(dp, fn))
            if fp in DIRTY: continue
            yield fp

hits = []
for fp in walk():
    try:
        src = open(fp, encoding='utf-8').read()
    except Exception:
        continue
    m = re.search(r'<template>(.*?)</template>', src, re.S)
    if not m: continue
    tpl = m.group(1)
    for i, line in enumerate(tpl.splitlines(), 1):
        s = line.strip()
        em = EMPTY_CLASS_RE.search(s)
        if em and not HF_EMPTY_RE.search(em.group(1)):
            hits.append({'file': os.path.relpath(fp, ROOT), 'line': i,
                         'kind': 'class', 'snippet': s[:110]})
            continue
        if TEXT_RE.search(s):
            # 排除已在 EmptyState 标签内（粗略：本行含 <EmptyState 或 </EmptyState 或 :title）
            if 'EmptyState' in s or ':title' in s: continue
            hits.append({'file': os.path.relpath(fp, ROOT), 'line': i,
                         'kind': 'text', 'snippet': s[:110]})

from collections import Counter
c = Counter(h['file'] for h in hits)
out = {'clean_files': len(c), 'total': len(hits),
       'by_file': c.most_common(), 'items': hits}
print(json.dumps(out, ensure_ascii=False, indent=1))
