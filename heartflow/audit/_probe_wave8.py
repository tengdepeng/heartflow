#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第八波明细探查：① 6 个干净文件的裸 font-weight；② design-tokens.css 里的 legacy 裸缓动"""
import os, re, subprocess

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')

# ---- 取得 git 状态，区分干净/他人并发 ----
raw = subprocess.run(['git', 'status', '--porcelain'], cwd=ROOT,
                     capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
others = set()
for line in raw.split('\n'):
    if len(line) < 4:
        continue
    code, p = line[:2], line[3:].strip().strip('"')
    if code != '??' and code.strip():
        others.add(p)

FW = re.compile(r'(?<![A-Za-z0-9_-])font-weight\s*:\s*([^;{}\n]+)')
print('=== ① 干净文件中的裸 font-weight（第六波遗留）===')
tot = 0
for dirpath, dirnames, filenames in os.walk(SRC):
    dirnames[:] = [d for d in dirnames if d != 'node_modules' and not d.startswith('.')]
    for fn in filenames:
        if not fn.endswith(('.vue', '.css')):
            continue
        p = os.path.join(dirpath, fn)
        rp = 'heartflow/' + os.path.relpath(p, ROOT).replace('\\', '/')
        if rp in others:
            continue
        text = open(p, encoding='utf-8', errors='replace').read()
        if fn.endswith('.vue'):
            text = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', text, re.S))
        for i, ln in enumerate(text.split('\n'), 1):
            m = FW.search(ln)
            if not m:
                continue
            v = m.group(1).strip()
            if 'var(' in v:
                continue
            print('  %-58s %s' % (rp.replace('heartflow/project/frontend/src/', ''), v))
            tot += 1
print('  合计 %d 处' % tot)

print('\n=== ② design-tokens.css 中的裸缓动（legacy 别名；令牌定义本身除外）===')
p = os.path.join(SRC, 'assets/design-tokens.css')
KW = re.compile(r'(?<![A-Za-z0-9_-])(ease-in-out|ease-in|ease-out|ease|linear)(?![A-Za-z0-9_-])')
CB = re.compile(r'cubic-bezier\([^)]*\)')
lines = open(p, encoding='utf-8', errors='replace').read().split('\n')
for i, ln in enumerate(lines, 1):
    s = ln.strip()
    if not s or s.startswith('--hf-ease-'):
        continue
    if 'cubic-bezier(' in s or KW.search(s):
        print('  L%-4d %s' % (i, s[:120]))

print('\n=== ③ --hf-ease-* 令牌定义（确认 11 档）===')
for i, ln in enumerate(lines, 1):
    if ln.strip().startswith('--hf-ease-'):
        print('  L%-4d %s' % (i, ln.strip()[:110]))
