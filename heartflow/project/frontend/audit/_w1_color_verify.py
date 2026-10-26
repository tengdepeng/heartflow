#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
提取本轮（W1 第三批）彩色通道改写的文件清单 + 校验 diff 纯度

⚠️ 关键坑：`git diff -- <path>` 的 path 必须是**相对 toplevel** 的路径
   （git 输出即此形态，含 heartflow/project/frontend/ 前缀），
   且**必须在 toplevel 目录执行** —— 在子目录（project/frontend）执行会
   **静默返回空 diff**（退出码 0、无输出），曾导致误判「0 文件」。
"""
import json, subprocess

TOP = subprocess.run(['git', 'rev-parse', '--show-toplevel'],
                     capture_output=True, text=True).stdout.strip()

def git(*args):
    return subprocess.run(['git', '-C', TOP] + list(args),
                          capture_output=True, text=True).stdout

CMAP = json.load(open('audit/_w1_color_map.json', encoding='utf-8'))['mapping']
color_tokens = [f'var(--hf-ink-{s}-rgb)' for s in CMAP]

# ⚠️ pathspec 也是相对 toplevel ⇒ 用完整前缀（`-- src` 在 -C TOP 下匹配不到）
SRC_SPEC = 'heartflow/project/frontend/src'
names = [l for l in git('diff', '--name-only', '--', SRC_SPEC).splitlines() if l.strip()]

mine = []
for f in names:
    d = git('diff', '-U0', '--', f)
    added = [l for l in d.splitlines() if l.startswith('+') and not l.startswith('+++')]
    if any(t in l for l in added for t in color_tokens):
        mine.append(f)

print(f'toplevel: {TOP}')
print(f'工作区 src 下有改动的文件: {len(names)}')
print(f'本轮彩色通道改写文件: {len(mine)}')
for f in mine:
    print('  ', f)

print('\n=== diff 纯度校验（+行数 应 = -行数，纯替换）===')
bad = []
for f in mine:
    ns = git('diff', '--numstat', '--', f).strip()
    if ns:
        a, d, _ = ns.split('\t')
        if a != d:
            bad.append((f, a, d))
if bad:
    print(f'  ⚠️ 行数不等 {len(bad)} 个:')
    for f, a, d in bad:
        print(f'     +{a} -{d}  {f}')
else:
    print('  ✅ 全部等量（纯替换）')

print('\n=== 非彩色通道的混入检查 ===')
other = []
for f in mine:
    d = git('diff', '-U0', '--', f)
    for l in d.splitlines():
        if l.startswith('+') and not l.startswith('+++') and 'hf-ink-' in l:
            if not any(t in l for t in color_tokens):
                other.append((f, l[:80]))
if other:
    print(f'  ⚠️ {len(other)} 处非彩色通道的 hf-ink 改动:')
    for f, l in other[:10]:
        print(f'     {f}: {l}')
else:
    print('  ✅ 无混入')

with open('audit/_w1_color_addlist.txt', 'w', encoding='utf-8', newline='\n') as fh:
    fh.write('\n'.join(mine))
print('\n清单已写入 audit/_w1_color_addlist.txt')
