#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第十波纯度校验：区分「我方颜色令牌化改动」与「他人并发改动」
判据（双向）：
  · 删除行必须含裸颜色（hex / rgba）—— 否则说明该行改动与颜色无关
  · 新增行必须含 var(--token) 且不得残留裸颜色 —— 否则说明替换不彻底或误改了别的东西
不满足任一条 ⇒ 判为「非我方纯颜色改动」（应为他人在改的文件）。"""
import re, subprocess, json, os

ROOT = r'E:/Heartflow/heartflow'
# ⚠️ git toplevel 是 E:/Heartflow（cwd 在其子目录 heartflow/）⇒ 路径带 heartflow/ 前缀。
#    统一在 toplevel 执行 git，路径即 toplevel-relative，避免双前缀导致空 diff（假 0 结果）。
TOP = subprocess.run(['git', 'rev-parse', '--show-toplevel'], cwd=ROOT,
                     capture_output=True, text=True, encoding='utf-8').stdout.strip()
HEX = re.compile(r'#[0-9a-fA-F]{3,8}\b')
RGBA = re.compile(r'rgba?\(\s*\d')
VARR = re.compile(r'var\(\s*--[a-zA-Z0-9_-]+')

# 可映射色值集合（与既有令牌定义完全同值者）—— 新增行若仍残留裸色，
# 只有「不可映射」的装饰色才允许；可映射的仍存在 ⇒ 治理遗漏 ⇒ 判非我方。
def nh(h):
    h = h.lower()
    return '#' + ''.join(c * 2 for c in h[1:]) if len(h) == 4 else h
def nr(i):
    return 'rgba(' + re.sub(r'\s+', '', i) + ')'
MAPPABLE = set()
try:
    tsrc = open(ROOT + '/project/frontend/src/assets/design-tokens.css', encoding='utf-8').read()
    for m in re.finditer(r'(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*;', tsrc):
        v = m.group(2).strip()
        MAPPABLE.add(nh(v) if v.startswith('#') else nr(v[v.index('(') + 1:v.rindex(')')]))
except Exception:
    pass

def bare_colors(line):
    """返回该行的裸色键（排除 var() fallback 内与 url(#id) 内）"""
    out = []
    s = re.sub(r'var\(\s*--[a-zA-Z0-9_-]+\s*,\s*[^;{}]*?\)', ' ', line)
    for m in HEX.finditer(s):
        out.append(nh(m.group(0)))
    for m in re.finditer(r'rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)', s, re.I):
        out.append(nr('%s,%s,%s,%s' % (m.group(1), m.group(2), m.group(3),
                                        m.group(4) if m.group(4) is not None else '1')))
    return out

raw = subprocess.run(['git', 'diff', 'HEAD', '--name-only'], cwd=TOP,
                     capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
files = [f.strip() for f in raw.split('\n') if f.strip()]

# 他人并发改动集合（其文件一律不属我方）
st = subprocess.run(['git', 'status', '--porcelain'], cwd=TOP, capture_output=True,
                    text=True, encoding='utf-8', errors='replace').stdout
others = set()
for l in st.split('\n'):
    if len(l) < 4:
        continue
    c, p = l[:2], l[3:].strip()
    if c != '??' and c.strip():
        others.add(p.replace('\\', '/'))

mine, notmine = [], []
for rel in files:
    d = subprocess.run(['git', 'diff', 'HEAD', '--', rel], cwd=TOP,
                       capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
    adds, dels = [], []
    for ln in d.split('\n'):
        if ln.startswith('+++') or ln.startswith('---') or ln.startswith('@@'):
            continue
        if ln.startswith('+'): adds.append(ln[1:])
        elif ln.startswith('-'): dels.append(ln[1:])
    if not adds and not dels:
        continue
    # ① 候选判定：新增行含本波改动签名（var(--hf-overlay-*) / var(--hf-white)）
    #    ⚠️ 不能用 git status 过滤「他人文件」：我改过的文件在 status 里同样是 M，
    #       会把自有改动一并排除。改写脚本本就是在**运行前**按当时 status 排除他人文件的，
    #       故此处以「改动签名」为锚点。
    if rel.endswith('assets/design-tokens.css'):
        # 令牌源：本波只**新增**刻度定义与注释（无删除行）⇒ 属我方
        # 判据：不得出现「CSS 属性声明」形式的外部改动（自定义属性 --x: 不算）
        foreign = [x for x in adds if re.match(r'^\+\s*[a-zA-Z]+[a-zA-Z0-9-]*\s*:', x)]
        if not dels and not foreign and any('--hf-overlay-' in x for x in adds):
            mine.append((rel, len(adds), len(dels)))
        else:
            notmine.append((rel, len(adds), len(dels)))
        continue
    if not any(re.search(r'var\(--hf-(overlay-|white\))', x) for x in adds):
        notmine.append((rel, len(adds), len(dels)))
        continue
    # ② 严格双向判据（可排除「我改 + 他人同时改」的混合文件）：
    #  · 删除行**必须含裸颜色**（原字面量）——否则该行改动与颜色无关 ⇒ 判非我方
    #  · 新增行**必须含 var(--token)**；且残留裸色只能是「不可映射」的装饰色
    dels_all_color = all(bare_colors(x) for x in dels) if dels else False
    adds_clean = all(VARR.search(x) for x in adds) and \
        all(not (c in MAPPABLE) for x in adds for c in bare_colors(x))
    if dels_all_color and adds_clean and len(adds) > 0:
        mine.append((rel, len(adds), len(dels)))
    else:
        notmine.append((rel, len(adds), len(dels)))

print('=== 判定为「我方纯颜色令牌化改动」：%d 文件 / +%d / -%d ===' %
      (len(mine), sum(a for _, a, _ in mine), sum(d for _, _, d in mine)))
print('=== 判定为「非纯颜色改动」（他人并发 / 其它）：%d 文件 ===' % len(notmine))
for rel, a, d in notmine[:20]:
    print('    +%-4d -%-4d %s' % (a, d, rel.replace('heartflow/project/frontend/src/', '')))

with open(os.path.join(ROOT, 'audit/_color_stage_list.txt'), 'w', encoding='utf-8') as f:
    for rel, _, _ in mine:
        f.write(rel + '\n')
print('\n我方清单已写入 audit/_color_stage_list.txt（%d 行）' % len(mine))
