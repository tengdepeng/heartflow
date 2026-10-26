#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第十波收口辅助：① 精确列出「我方纯色清单」中改动在位的文件（集合交集法）
   ② 列出工作区他人改动（不在我方清单内）"""
import subprocess

TOP = r'E:/Heartflow'
LIST = r'E:/Heartflow/heartflow/audit/_color_stage_list.txt'

mine_all = [l.strip() for l in open(LIST, encoding='utf-8') if l.strip()]
st = subprocess.run(['git', 'status', '--porcelain'], cwd=TOP,
                    capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
modified = set()
untracked = set()
for line in st.split('\n'):
    if len(line) < 4:
        continue
    code, p = line[:2], line[3:].strip()
    p = p.replace('\\', '/')
    if code == '??':
        untracked.add(p)
    elif code.strip():
        modified.add(p)

mine_mod = [f for f in mine_all if f in modified]
mine_gone = [f for f in mine_all if f not in modified]
others = sorted(p for p in modified if p not in set(mine_all))

print('我方纯色清单：%d 文件' % len(mine_all))
print('  改动在位（仍为 M）：%d' % len(mine_mod))
print('  非 M：%d' % len(mine_gone))
for f in mine_gone[:15]:
    print('     非M: %s' % f.replace('heartflow/project/frontend/src/', ''))
print('工作区他人改动（不在我方清单）：%d 文件' % len(others))
for f in others[:15]:
    print('     他人: %s' % f.replace('heartflow/project/frontend/src/', ''))
