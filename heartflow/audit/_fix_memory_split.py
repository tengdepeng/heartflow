#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 MEMORY.md 中被粘连的「第十波 + 第九波残尾」一行拆成两条"""
import re

P = r'E:/Heartflow/heartflow/.workbuddy/memory/MEMORY.md'
s = open(P, encoding='utf-8').read()

# 定位粘连点：「）。：新增」—— 第十波段末 + 第九波残尾开头
pat = re.compile(r'(（pathspec 须相对 git toplevel）。)(：新增\*\*)')
m = pat.search(s)
if not m:
    # 退一步：找 '）。：' 形态
    pat = re.compile(r'(。)(：新增\*\*发丝级间距)')
    m = pat.search(s)
    if not m:
        print('未找到粘连点，未改动')
        raise SystemExit(1)
    repl = m.group(1) + '\n- **第九波（2026-10-22，提交 907f51bd）· lint 门禁在已提交状态首次全绿**' + m.group(2)
else:
    repl = m.group(1) + '\n- **第九波（2026-10-22，提交 907f51bd）· lint 门禁在已提交状态首次全绿**' + m.group(2)

s = s[:m.start()] + repl + s[m.end():]
open(P, 'w', encoding='utf-8').write(s)
print('已拆分粘连行')

# 复核
lines = open(P, encoding='utf-8').read().split('\n')
for i, ln in enumerate(lines, 1):
    if '第九波' in ln or '第十波' in ln:
        head = ln[:60].replace('\n', ' ')
        print('  L%-3d %s ... (长度 %d)' % (i, head, len(ln)))
