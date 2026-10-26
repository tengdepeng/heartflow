#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把「我方纯色清单」转为 LF 并用 git add 精确暂存（逐文件，失败即报错）"""
import subprocess, sys

TOP = r'E:/Heartflow'
LIST = r'E:/Heartflow/heartflow/audit/_color_stage_list.txt'

raw = open(LIST, 'rb').read()
raw = raw.replace(b'\r\n', b'\n')
open(LIST, 'wb').write(raw)
paths = [p.strip() for p in raw.decode('utf-8').split('\n') if p.strip()]
print('清单文件：%d 条（已转 LF）' % len(paths))

failed = []
for p in paths:
    r = subprocess.run(['git', 'add', '--', p], cwd=TOP,
                       capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode != 0:
        failed.append((p, r.stderr.strip()))
if failed:
    print('❌ 暂存失败 %d 个：' % len(failed))
    for p, e in failed[:10]:
        print('   %s  %s' % (p, e))
    sys.exit(1)
print('✅ 全部暂存成功')
st = subprocess.run(['git', 'diff', '--cached', '--name-only'], cwd=TOP,
                    capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
staged = [l for l in st.split('\n') if l.strip()]
print('暂存区文件数：%d' % len(staged))
extra = set(staged) - set(paths)
missing = set(paths) - set(staged)
if extra:
    print('❌ 暂存区出现清单外文件 %d 个：' % len(extra))
    for f in list(extra)[:10]:
        print('   ' + f)
if missing:
    print('❌ 清单内未暂存 %d 个：' % len(missing))
    for f in list(missing)[:10]:
        print('   ' + f)
if not extra and not missing:
    print('✅ 暂存区与清单完全一致')
