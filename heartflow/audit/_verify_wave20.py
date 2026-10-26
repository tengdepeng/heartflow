# -*- coding: utf-8 -*-
"""第二十波核验：间距令牌化的值守恒 + 纯度 + 白名单 + 幂等辅助。

判据（全部基于 design-tokens.css 实解析，不信任人工推算）：
  1. 值守恒：diff 的每个 (-行, +行) 配对 —— 把 + 行里的 var(--hf-s-*) 按其**定义值**还原后，
     空白归一必须与 - 行逐字相等。
  2. 令牌族纪律：本波只允许引入 --hf-s-*（不得出现 --hf-r-*/--hf-f-*/--hf-icon-*/色彩/字重）。
  3. 属性白名单：改动声明的属性必须属于本波白名单（防 width/height 误收）。
  4. 未触碰 design-tokens.css（令牌源）。
  5. 统计：守恒行数、涉及文件数。
"""
import re
import subprocess
import sys

TOP = 'E:/Heartflow'
LIST = 'E:/Heartflow/heartflow/audit/_wave20_my_files.txt'
CSS_REL = 'project/frontend/src/assets/design-tokens.css'


def git(*args):
    return subprocess.run(['git'] + list(args), cwd=TOP, capture_output=True,
                          text=True, encoding='utf-8', errors='replace').stdout


# ---------- 令牌定义值（:root 段实解析）----------
css = open(TOP + '/heartflow/' + CSS_REL, encoding='utf-8').read()
scope = None
NAME2VAL = {}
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
    if t.startswith('}'):
        scope = None
        continue
    if scope != 'root':
        continue
    m = re.search(r'(--hf-s-[a-z0-9]+)\s*:\s*(-?[0-9.]+(?:px|rem|em)?)\s*;', line)
    if m:
        NAME2VAL.setdefault(m.group(1), m.group(2))

if not NAME2VAL:
    print('❌ 未解析到任何 --hf-s-* 令牌定义')
    sys.exit(1)
print('令牌定义值（:root）：%d 个 —— %s'
      % (len(NAME2VAL), ' '.join('%s=%s' % (k.replace('--hf-s-', ''), v)
                                 for k, v in sorted(NAME2VAL.items(),
                                                    key=lambda x: float(x[1].rstrip('premx'))))))

files = [l.strip() for l in open(LIST, encoding='utf-8') if l.strip()]
if CSS_REL and any(f.endswith('design-tokens.css') for f in files):
    print('❌ design-tokens.css 不得被改动')
    sys.exit(1)
print('改动文件 %d 个（均非令牌源）' % len(files))

PROPS_OK = re.compile(
    r'(?<![\w-])(inset[a-z-]*|margin[a-z-]*|padding[a-z-]*|(?:row-|column-)?gap|top|right|bottom|left)\s*:')
BAD_TOK = re.compile(r'var\(--hf-(?:r|f|icon|ctrl|z)-[a-z0-9]+\)|#[0-9a-fA-F]{3,8}\b|rgba?\(')


def red(s):
    """把字符串里的 var(--hf-s-*) 还原为定义值（未知名保留原样，将会在比对时暴露）"""
    return re.sub(r'var\((--hf-s-[a-z0-9]+)\)',
                  lambda m: NAME2VAL.get(m.group(1), m.group(0)), s)


checked = conserved = 0
bad = []
per_tok = {}
for rel in files:
    d = git('diff', '-U0', '--', rel)
    cur_minus = []
    for ln in d.splitlines():
        if ln.startswith('@@'):
            cur_minus = []
            continue
        if ln.startswith('---') or ln.startswith('+++'):
            continue
        if ln.startswith('-'):
            cur_minus.append(ln[1:])
        elif ln.startswith('+'):
            if not cur_minus:
                bad.append((rel, '增行无配对减行', '', ln[:90]))
                continue
            minus = cur_minus.pop(0)
            plus = ln[1:]
            checked += 1
            # 1. 值守恒（两侧同时还原后恒等）
            if red(minus).split() != red(plus).split():
                bad.append((rel, '值不守恒', minus.strip()[:88], plus.strip()[:88]))
                continue
            conserved += 1
            # 2. 令牌族纪律：本行**净引入**的 var() 只允许 --hf-s-*；
            #    行内原有的 #hex/rgba/var(--hf-f-*) 两端共有，值守恒已覆盖 ⇒ 不在此判。
            introduced = set(re.findall(r'var\((--[a-z0-9-]+)\)', plus)) - set(
                re.findall(r'var\((--[a-z0-9-]+)\)', minus))
            for name in introduced:
                if not name.startswith('--hf-s-'):
                    bad.append((rel, '引入了非间距令牌 %s' % name, minus.strip()[:70], plus.strip()[:70]))
            # 统计令牌的**净增量**（第十九波教训：+ 行上的旧 var() 会被重复计入）
            for m in re.finditer(r'var\((--hf-s-[a-z0-9]+)\)', plus):
                per_tok[m.group(1)] = per_tok.get(m.group(1), 0) + 1
            for m in re.finditer(r'var\((--hf-s-[a-z0-9]+)\)', minus):
                per_tok[m.group(1)] = per_tok.get(m.group(1), 0) - 1

print()
print('值守恒：%d/%d 行' % (conserved, checked))
print('引入令牌分布：')
for k, v in sorted(((k, v) for k, v in per_tok.items() if v), key=lambda x: -x[1]):
    print('   %-14s (=%-5s) ×%d' % (k, NAME2VAL.get(k, '?'), v))
print('   合计 %d' % sum(per_tok.values()))

# 4. 属性白名单独立复核（基于改后文件全文：所有含本波新令牌的声明属性必须合法）
print()
viol = []
RX_DIM = re.compile(r'(?<![\w-])([a-z][a-z0-9-]*)\s*:\s*([^;{}]*)var\(--hf-s-[a-z0-9]+\)([^;{}]*)')
for rel in files:
    p = TOP + '/' + rel
    t = open(p, encoding='utf-8', errors='replace').read()
    if rel.endswith('.vue'):
        t = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', t, re.S))
    for m in RX_DIM.finditer(t):
        if not PROPS_OK.search(m.group(0)):
            viol.append((rel, m.group(1), m.group(0).strip()[:60]))
print('属性白名单复核：%s' % ('OK —— 全部为空间语义属性（inset/margin/padding/gap/top/right/bottom/left）'
                             if not viol else '❌ %s' % viol[:5]))

print()
if bad:
    print('❌ 不符 %d 条：' % len(bad))
    for rel, why, a, b in bad[:12]:
        print('   %s | %s' % (rel, why))
        print('       - %s' % a)
        print('       + %s' % b)
    sys.exit(1)
print('✅ 第二十波核验通过：值守恒 %d 行 / 令牌族合规 / 属性白名单合规 / 未触碰令牌源' % conserved)
