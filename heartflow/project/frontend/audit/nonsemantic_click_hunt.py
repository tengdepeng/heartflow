#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
B1 非语义点击猎手：找 <template> 中带 @click/@click.stop/@click.self 等点击处理，
但本身不是原生交互元素（button/a/input/label/router-link/component 标签）且
未声明 role="button"/role="link"/tabindex 的“裸 div/span/li/i/section”等。

规则：
- 实时读 git status，排除他人并发在途（dirty）文件，只报 clean。
- 仅报“裸容器 + 点击处理”这一最明确的高危子类，避免误伤已声明 role 的自定义控件。
- 过滤已知的合法装饰（@click.self 仅用于遮罩点击关闭，且元素本身无角色时仍算——
  但遮罩通常已是 modal 容器，故额外排除仅含 @click.self 且无内容的纯遮罩 div）。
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
        if len(line) < 4:
            continue
        p = line[3:].strip().strip('"')
        dirty.add(os.path.normpath(os.path.join(ROOT, p)))
    return dirty

DIRTY = git_dirty()

# 原生/语义交互标签（首标签名）
NATIVE_INTERACTIVE = {'button', 'a', 'input', 'label', 'select', 'textarea',
                      'router-link', 'routerlink', 'summary', 'option'}
# 这些被认为是自定义组件（PascalCase 或带前缀），可能内部已声明 role
def is_component(tag):
    return bool(re.match(r'^[A-Z]', tag)) or tag.startswith('app-') or tag.startswith('hf-')

# 点击类事件
CLICK_RE = re.compile(r'@click(?:\.\w+)?\s*=', re.I)
# 已声明语义角色
ROLE_RE = re.compile(r'role\s*=\s*["\']?(button|link|tab|menuitem|checkbox|switch|option|radio)["\']?', re.I)
TABINDEX_RE = re.compile(r'tabindex\s*=', re.I)

# 仅 @click.self 的纯遮罩容器（无文字无子内容）→ 通常是 modal 遮罩，非可聚焦控件，排除
SELF_ONLY_RE = re.compile(r'^\s*@click\.self\s*=', re.I)

def walk():
    for dirpath, _, fnames in os.walk(os.path.join(ROOT, 'src')):
        for fn in fnames:
            if not fn.endswith(('.vue',)):
                continue
            fp = os.path.join(dirpath, fn)
            if fp in DIRTY:
                continue
            yield fp

results = []
for fp in walk():
    try:
        src = open(fp, encoding='utf-8').read()
    except Exception:
        continue
    # 只扫 template 段
    m = re.search(r'<template>(.*?)</template>', src, re.S)
    if not m:
        continue
    tpl = m.group(1)
    # 逐行（粗略）检查：裸容器 + 点击处理
    for i, line in enumerate(tpl.splitlines(), 1):
        s = line.strip()
        if not CLICK_RE.search(s):
            continue
        # 提取本行首个标签名
        tm = re.search(r'<(\w[\w-]*)', s)
        if not tm:
            continue
        tag = tm.group(1).lower()
        if tag in NATIVE_INTERACTIVE or is_component(tag):
            continue
        # 已声明角色/可聚焦 → 合法自定义控件，跳过
        if ROLE_RE.search(s) or TABINDEX_RE.search(s):
            continue
        # 仅 @click.self 的遮罩 div（无其它角色），记为低优先，仍报但标注
        only_self = bool(SELF_ONLY_RE.match(CLICK_RE.search(s).group(0) + ' ') ) and ('@click.' not in s.replace('@click.self',''))
        results.append({
            'file': os.path.relpath(fp, ROOT),
            'line': i,
            'tag': tag,
            'snippet': s[:120],
            'self_only': only_self,
        })

# 去重同文件连续行
out = {'clean_count': len(set(r['file'] for r in results)),
       'total': len(results),
       'items': results}
print(json.dumps(out, ensure_ascii=False, indent=1))
