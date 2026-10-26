#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""统计待改写文件的行尾基线分布（CRLF 感知）"""
import os, json, subprocess, collections

PLAN = json.load(open('audit/_w1_ink_map.json', encoding='utf-8'))
files = sorted({s['file'] for sites in PLAN['sites'].values() for s in sites})

out = subprocess.run(['git', 'status', '--porcelain'], capture_output=True, text=True)
dirty = set()
for line in out.stdout.splitlines():
    if not line.strip():
        continue
    p = line[3:].strip().strip('"')
    if '->' in p:
        p = p.split('->')[-1].strip()
    if line[:2].strip() in ('M', '??', 'A', 'AM', 'MM'):
        dirty.add(p.replace(chr(92), '/'))

stats = collections.Counter()
crlf_files = []
for rel in files:
    if 'heartflow/project/frontend/' + rel in dirty or rel in dirty:
        continue
    if not os.path.exists(rel):
        continue
    b = open(rel, 'rb').read()
    crlf = b.count(b'\r\n')
    lf = b.count(b'\n') - crlf
    if crlf > 0 and lf == 0:
        stats['CRLF纯'] += 1
        crlf_files.append(rel)
    elif crlf == 0 and lf > 0:
        stats['LF纯'] += 1
    else:
        stats['混合'] += 1

print('可改写文件行尾分布:', dict(stats))
print('CRLF 纯文件数:', len(crlf_files))
print('样例:', crlf_files[:6])
