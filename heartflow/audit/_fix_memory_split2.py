#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""修复 MEMORY.md 中被粘连的「第十一波 + 第十波残尾」行（Edit 吞行事故）"""
import re

P = r'E:/Heartflow/heartflow/.workbuddy/memory/MEMORY.md'
s = open(P, encoding='utf-8').read()

MARK = '：⚠️ **颜色必须先做语义分类**'
WAVE10_HEAD = '- **第十波（2026-10-22，提交 bda40295）· 颜色令牌化（185 文件/566 处，值守恒 100%）**：⚠️ **颜色必须先做语义分类**'

if MARK in s:
    # 找到粘连点：第十一波行末 + 第十波残尾开头
    i = s.index(MARK)
    s = s[:i] + '\n' + WAVE10_HEAD + s[i + len(MARK):]
    open(P, 'w', encoding='utf-8').write(s)
    print('已拆分粘连行')
else:
    print('未发现粘连点（可能已修复）')

# 复核：每条波次应各占一行
print('\n=== 复核 ===')
for i, ln in enumerate(open(P, encoding='utf-8').read().split('\n'), 1):
    for w in ('第九波', '第十波', '第十一波'):
        if w in ln:
            print('  L%-3d %s ... (长度 %d)' % (i, ln[:56], len(ln)))
