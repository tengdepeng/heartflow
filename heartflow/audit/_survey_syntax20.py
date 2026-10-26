# -*- coding: utf-8 -*-
"""第二十波前期调研：未被任何改写脚本覆盖的颜色书写形态量化。

已覆盖（第十二/十七/十八/十九波）：rgba(R,G,B,a) 基色 + #rrggbb 实色
本探针摸底未覆盖形态：
  A. rgb(R,G,B)      三参（无 alpha）
  B. #rgb / #rgba    3/4 位简写
  C. 命名颜色         white/black/red/... /transparent/currentColor
  D. rgba(var(), a)  已令牌化（对照，确认不重复）
  E. gray/grey 系    命名灰阶（可归一到 --hf-* 灰阶？）
口径：仅 .vue 的 <style> 块 + .css；排除 design-tokens.css 与「他人并发」文件（实时 git status）。
"""
import os
import re
import subprocess
from collections import Counter, defaultdict

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')

# ---- 实时推导他人并发文件（拒硬编码快照）----
raw = subprocess.run(['git', 'status', '--porcelain'], cwd='E:/Heartflow',
                     capture_output=True, text=True, encoding='utf-8',
                     errors='replace').stdout
SKIP = set()
for line in raw.split('\n'):
    if len(line) < 4:
        continue
    code, p = line[:2], line[3:].strip().strip('"')
    if code.strip():
        SKIP.add(p)

# ---- 令牌值域（:root 段实色 / -rgb 伴生），判断是否可映射到既有令牌 ----
css = open(os.path.join(SRC, 'assets/design-tokens.css'), encoding='utf-8').read()
HEXVAL = {}      # '#rrggbb' -> token
RGBVAL = {}      # (r,g,b)   -> [tokens]
HEXTOK = {}      # '#rrggbb' -> [tokens]
scope = 'other'
for line in css.split('\n'):
    t = line.strip()
    if t.startswith('/*') or t.startswith('*'):
        continue
    sel = re.match(r'^([^{}]+?)\s*\{', line)
    if sel:
        s = sel[1].strip()
        scope = ('light' if re.search(r'\[data-bg\s*=\s*["\']?light', s, re.I)
                 else ('root' if re.match(r'^:root\b', s) else 'other'))
        continue
    mh = re.search(r'(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;', line)
    if mh and scope == 'root':
        HEXTOK.setdefault(mh.group(2).lower(), []).append(mh.group(1))
    mr = re.search(r'(--[a-zA-Z0-9_-]+-rgb)\s*:\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*;', line)
    if mr and scope == 'root':
        RGBVAL.setdefault((int(mr.group(2)), int(mr.group(3)), int(mr.group(4))),
                          []).append(mr.group(1))
for h, toks in HEXTOK.items():
    trip = (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16))
    RGBVAL.setdefault(trip, []).extend(t + '(=实色)' for t in toks)

NAMED = ['white', 'black', 'red', 'green', 'blue', 'gray', 'grey', 'silver',
         'gold', 'orange', 'purple', 'yellow', 'transparent', 'currentcolor',
         'inherit', 'initial', 'unset', 'revert']


def short_to_long(h):
    """#abc -> #aabbcc ; #abcd -> #aabbccdd"""
    b = h[1:]
    if len(b) == 3:
        return '#' + ''.join(c * 2 for c in b)
    if len(b) == 4:
        return '#' + ''.join(c * 2 for c in b[:3]) + b[3] * 2  # alpha 仅占位
    return None


A = Counter(); A_files = defaultdict(set); A_tok = {}
B = Counter(); B_files = defaultdict(set)
C = Counter(); C_files = defaultdict(set)

RGB3 = re.compile(r'\brgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)')
SHORT = re.compile(r'#([0-9a-fA-F]{3,4})\b(?![0-9a-fA-F])')
HEX6 = re.compile(r'#([0-9a-fA-F]{6})\b(?![0-9a-fA-F])')

for dp, dn, fns in os.walk(SRC):
    dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.')]
    for fn in fns:
        if not fn.endswith(('.vue', '.css')):
            continue
        p = os.path.join(dp, fn)
        rp = 'heartflow/' + os.path.relpath(p, ROOT).replace(os.sep, '/')
        if rp in SKIP or fn == 'design-tokens.css':
            continue
        rel = os.path.relpath(p, SRC).replace(os.sep, '/')
        t = open(p, encoding='utf-8', errors='replace').read()
        if fn.endswith('.vue'):
            t = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', t, re.S))
        t = re.sub(r'/\*.*?\*/', '', t, flags=re.S)
        # A. rgb() 三参
        for m in RGB3.finditer(t):
            trip = (int(m.group(1)), int(m.group(2)), int(m.group(3)))
            key = 'rgb(%s, %s, %s)' % trip
            A[key] += 1
            A_files[key].add(rel)
            A_tok.setdefault(key, RGBVAL.get(trip, []))
        # B. 短 hex（先移除 6/8 位，避免误伤）
        t2 = HEX6.sub(' ', t)
        t2 = re.sub(r'#[0-9a-fA-F]{8}\b', ' ', t2)
        for m in SHORT.finditer(t2):
            key = '#' + m.group(1)
            B[key] += 1
            B_files[key].add(rel)
        # C. 命名颜色（属性值位置，排除 var()/字符串）
        for name in NAMED:
            for m in re.finditer(r':[^;{}]*?(?<![-\w])' + name + r'(?![-\w(])[^;{}]*', t, re.I):
                frag = m.group(0).lower()
                if '#' in frag or 'rgb' in frag or 'var(' in frag:
                    continue
                C[name] += 1
                C_files[name].add(rel)

print('=' * 62)
print('A. rgb(R,G,B) 三参（无 alpha）—— 从未被任何脚本处理')
print('=' * 62)
tot = sum(A.values())
print('合计 %d 处 / %d 个唯一值 / %d 文件' % (tot, len(A), len(set().union(*A_files.values())) if A_files else 0))
mapto = sum(n for k, n in A.items() if A_tok.get(k))
print('其中「值命中既有 :root 令牌」：%d 处（%d 个唯一值）——可机械收敛' %
      (mapto, sum(1 for k in A if A_tok.get(k))))
print()
for k, n in A.most_common(15):
    tk = A_tok.get(k)
    print('  ×%-4d %-22s -> %s' % (n, k, ','.join(tk[:3]) if tk else '（无令牌可用）'))
print()
print('可映射明细（值 = 既有令牌）：')
for k, n in sorted(((k, n) for k, n in A.items() if A_tok.get(k)),
                   key=lambda x: -x[1]):
    print('  ×%-4d %-26s -> %s' % (n, k, ','.join(A_tok[k])))

print()
print('=' * 62)
print('B. #rgb / #rgba 短写')
print('=' * 62)
print('合计 %d 处 / %d 个唯一值' % (sum(B.values()), len(B)))
for k, n in B.most_common(15):
    longform = short_to_long(k.lower())
    tk = HEXTOK.get(longform, []) if longform and len(longform) == 7 else []
    print('  ×%-4d %-8s (=%-9s) -> %s' % (n, k, longform or '?', ','.join(tk) if tk else '（无令牌）'))

print()
print('=' * 62)
print('C. 命名颜色（含 transparent/currentColor 等关键字）')
print('=' * 62)
print('合计 %d 处' % sum(C.values()))
for k, n in C.most_common(15):
    print('  ×%-4d %-14s  %s' % (n, k, sorted(C_files[k])[:2]))
