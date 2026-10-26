#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""第十二波纯度校验（判据必须双向，第七波教训）：
  · 被删行必须命中目标模式（含数字 rgba 的带 alpha 颜色）
  · 被加行必须含 rgba(var(--*-rgb), ...)
  · 更强判据：把两侧所有 rgba(...) 归一化为占位符后，剩余文本必须逐字相同
    ⇒ 可抓出「标识符被损坏」与「混入他人改动」（注释类改动也能抓到）
"""
import os, re, sys, subprocess

AUDIT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(AUDIT, '..', 'project', 'frontend'))
TOP = subprocess.run(['git', 'rev-parse', '--show-toplevel'], cwd=ROOT,
                     capture_output=True, text=True).stdout.strip().replace('\\', '/')

def git(*a):
    return subprocess.run(['git'] + list(a), cwd=TOP, capture_output=True, text=True).stdout

# ⚠️ 用手工括号扫描而非正则：rgba(var(--x-rgb), 0.55) 含嵌套括号，
#    正则 (?:[^()]|\([^()]*\))* 会灾难性回溯（实测超时）。
def strip_rgba(s):
    out, i, n = [], 0, len(s)
    while i < n:
        if s.startswith('rgba(', i):
            j, depth = i + 5, 1
            while j < n and depth > 0:
                if s[j] == '(':
                    depth += 1
                elif s[j] == ')':
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            out.append('\x00')
            i = j + 1
        else:
            out.append(s[i]); i += 1
    return ''.join(out)
NUM = re.compile(r'rgba\(\s*[0-9]{1,3}\s*,\s*[0-9]{1,3}\s*,\s*[0-9]{1,3}\s*,')
TOK = re.compile(r'rgba\(\s*var\(\s*--[A-Za-z0-9_-]+-rgb\s*\)\s*\,')

def skeleton(s):
    return strip_rgba(s)

myfiles = [l.strip() for l in open(os.path.join(AUDIT, '_wave12_my_files.txt'), encoding='utf-8') if l.strip()]
bad_pattern = []
bad_skeleton = []
total_pairs = 0
files_with_diff = 0

# 单次 git 调用取全部我方文件（逐文件调 129 次子进程在 vitest 并发时极慢）
CHUNK = 60
pairbuf = {}
for s in range(0, len(myfiles), CHUNK):
    chunk = myfiles[s:s + CHUNK]
    # --cached：对暂存区做「反选终检」（第七波教训：注释类并发改动能骗过文件级校验）
    base = ['diff', '--cached', '-U0'] if '--cached' in sys.argv else ['diff', '-U0']
    d = git(*base, '--', *chunk)
    cur = None
    for ln in d.splitlines():
        if ln.startswith('diff --git'):
            cur = ln.split(' b/')[-1]
            pairbuf.setdefault(cur, [[], []])
            continue
        if ln.startswith('---') or ln.startswith('+++') or ln.startswith('@@'):
            continue
        if cur is None:
            continue
        if ln.startswith('-'):
            pairbuf[cur][0].append(ln[1:])
        elif ln.startswith('+'):
            pairbuf[cur][1].append(ln[1:])

for rel in myfiles:
    if rel not in pairbuf:
        continue
    minus, plus = pairbuf[rel]
    if not minus and not plus:
        continue
    files_with_diff += 1
    if len(minus) != len(plus):
        bad_pattern.append((rel, '增删行数不等 %d/%d' % (len(minus), len(plus)), '', ''))
    n = min(len(minus), len(plus))
    for i in range(n):
        a, b = minus[i], plus[i]
        total_pairs += 1
        # 双向判据
        if not NUM.search(a):
            bad_pattern.append((rel, '被删行未命中数字 rgba', a.strip()[:90], b.strip()[:90]))
        if not TOK.search(b):
            bad_pattern.append((rel, '被加行未含 -rgb 令牌', a.strip()[:90], b.strip()[:90]))
        # 强判据：剥离颜色后必须逐字相同
        if skeleton(a) != skeleton(b):
            bad_skeleton.append((rel, a.strip()[:100], b.strip()[:100]))

print('=== 纯度校验 ===')
print('我方文件：%d ；有 diff 的：%d ；行对：%d' % (len(myfiles), files_with_diff, total_pairs))
print('双向判据不符：%d' % len(bad_pattern))
for x in bad_pattern[:10]:
    print('   ❌', x[0].split('/')[-1], '|', x[1], '|', x[2], '→', x[3])
print('剥离颜色后文本不一致：%d' % len(bad_skeleton))
for x in bad_skeleton[:10]:
    print('   ❌', x[0].split('/')[-1])
    print('       -', x[1])
    print('       +', x[2])

ok = not bad_pattern and not bad_skeleton
print('\n=== 结论：%s ===' % ('纯度 ✅ 通过（增删仅颜色部分，无标识符损坏、无他人改动混入）' if ok else '❌ 存在问题'))
sys.exit(0 if ok else 1)
