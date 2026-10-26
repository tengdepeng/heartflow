#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
语义缺陷猎手（补充篇只覆盖视觉/对比度维度，本脚本补 ARIA/键盘语义这一维）。

检出类：
  A1 aria-hidden 直接加在可聚焦元素上 ⇒ 键盘能聚焦、但 AT 树里没有（真矛盾）
  A2 aria-hidden 容器内含可聚焦后代 ⇒ 同上
  B  div/span/li 等非交互元素挂 @click 却无 role/tabindex/键盘事件 ⇒ 键盘用户无法触发
  C  button/a 无可访问名（无文本、无 aria-label/title，且非 slot 注入）
  D  <img> 缺 alt
  E  表单控件无可访问名
  U  弱命名（只有 placeholder/title，无 aria-label）——降级提示，不算硬缺陷

每个文件标注 CLEAN / DIRTY（并发占用，实时推导）⇒ 只报 clean 候选。
输出：audit/aria_defects.json + 终端摘要。
"""
import json
import os
import re
import subprocess

REPO = 'E:/Heartflow'
SRC = os.path.join(REPO, 'heartflow/project/frontend/src')
OUT = os.path.join(REPO, 'heartflow/audit/aria_defects.json')

FOCUSABLE = r'<(button\b|a\b[^>]*\bhref|input\b|select\b|textarea\b|\[tabindex\])'
VOID_TAGS = ('input', 'img', 'br', 'hr', 'meta', 'link', 'source')

dirty = set()
st = subprocess.run(['git', 'status', '--porcelain'], cwd=REPO,
                    capture_output=True, text=True, encoding='utf-8').stdout
for line in st.splitlines():
    if len(line) > 3:
        dirty.add(line[3:].strip().replace('\\', '/'))

def is_dirty(rel):
    return ('heartflow/project/frontend/src/' + rel) in dirty

def template_of(text):
    m = re.search(r'<template>(.*?)</template>\s*<script', text, re.S)
    return m.group(1) if m else text

def own_tag(open_tag):
    m = re.match(r'<([A-Za-z][\w-]*)', open_tag)
    return (m.group(1) if m else 'div').lower()

def element_at(tpl, i):
    """返回 i 处元素的**自身**文本（同名标签深度配对）；配不上只返回开标签。"""
    j = tpl.find('>', i)
    if j < 0:
        return '', ''
    open_tag = tpl[i:j + 1]
    name = own_tag(open_tag)
    if name in VOID_TAGS or open_tag.rstrip().endswith('/>'):
        return open_tag, name
    depth = 0
    pat = re.compile(r'<(/?)' + re.escape(name) + r'\b[^>]*?(/?)>', re.I)
    for mm in pat.finditer(tpl, i):
        if mm.group(1) == '/':
            depth -= 1
            if depth == 0:
                return tpl[i:mm.end()], name
        elif mm.group(2) != '/':
            depth += 1
    return open_tag, name

def scan_file(path, rel):
    with open(path, encoding='utf-8', errors='ignore') as f:
        text = f.read()
    tpl = template_of(text)
    out = []
    lineno = lambda pos: tpl[:pos].count('\n') + 1

    # ---- A1 / A2：aria-hidden 与可聚焦性冲突 ----
    for m in re.finditer(r'<[a-zA-Z][^>]*aria-hidden\s*=\s*"true"[^>]*>', tpl):
        block, name = element_at(tpl, m.start())
        open_tag = block[:block.find('>') + 1]
        # A1：aria-hidden 就在这个可聚焦元素自己身上
        if re.search(FOCUSABLE, open_tag):
            out.append({'cls': 'A1-aria-hidden-on-focusable', 'line': lineno(m.start()),
                        'tag': name, 'detail': open_tag[:90]})
            continue
        # A2：容器内部藏了可聚焦后代
        inner = block[block.find('>') + 1:]
        for fm in re.finditer(FOCUSABLE, inner):
            out.append({'cls': 'A2-aria-hidden-hides-focusable', 'line': lineno(m.start()),
                        'tag': fm.group(0)[:30], 'detail': open_tag[:90]})
            break

    # ---- B：非交互元素挂 @click 却无 role/tabindex/键盘事件 ----
    #   细分为 B1 真缺陷（子树内无可聚焦替身 ⇒ 键盘完全无法触发）
    #        B2 冗余便利点击（子树内已有同动作的可聚焦元素）
    #        B3 背景幕/点击外部关闭（@click.self 或遮罩层 ⇒ 另有 Esc/关闭按钮）
    for m in re.finditer(r'<(div|span|li|p|td|i|em|strong)\b([^>]*)>', tpl):
        attrs = m.group(2)
        if '@click' not in attrs and 'v-on:click' not in attrs:
            continue
        if re.search(r'\brole\s*=', attrs) or re.search(r'\btabindex\s*=', attrs):
            continue
        if re.search(r'@keydown|@keyup|@keypress', attrs):
            continue
        flat = ' '.join(attrs.split())
        if '@click.self' in flat:
            cls = 'B3-backdrop-dismiss'
        else:
            block, _n = element_at(tpl, m.start())
            inner = block[block.find('>') + 1:]
            has_focus = bool(re.search(FOCUSABLE, inner))
            cls = 'B2-redundant-click' if has_focus else 'B1-keyboard-unreachable'
        out.append({'cls': cls, 'line': lineno(m.start()),
                    'tag': m.group(1), 'detail': flat[:90]})

    # ---- C：button/a 无可访问名 ----
    for m in re.finditer(r'<(button|a)\b([^>]*)>(.*?)</\1>', tpl, re.S):
        tag, attrs, inner = m.group(1), m.group(2), m.group(3)
        if re.search(r'aria-label\s*=|aria-labelledby\s*=|\btitle\s*=', attrs):
            continue
        if re.search(r'aria-hidden\s*=\s*"true"', attrs):
            continue
        if re.search(r'<slot\b', inner):          # 名字由调用方注入，静态不可知
            continue
        # 渲染文本：去标签但**保留** {{ }} 插值（插值在运行时就是可见文本）
        body = re.sub(r'<[^>]*>', ' ', inner)
        body = re.sub(r'\s+', ' ', body).strip()
        if body:
            continue
        out.append({'cls': 'C-no-accessible-name', 'line': lineno(m.start()),
                    'tag': tag, 'detail': ' '.join(attrs.split())[:90]})

    # ---- D：<img> 缺 alt ----
    for m in re.finditer(r'<img\b([^>]*)/?>', tpl):
        attrs = m.group(1)
        if re.search(r'\balt\s*=', attrs) or re.search(r'\baria-hidden\s*=\s*"true"', attrs):
            continue
        out.append({'cls': 'D-img-no-alt', 'line': lineno(m.start()),
                    'tag': 'img', 'detail': ' '.join(attrs.split())[:90]})

    # ---- E / U：表单控件可访问名 ----
    for m in re.finditer(r'<(input|select|textarea)\b([^>]*)>', tpl):
        attrs = m.group(2)
        if re.search(r'aria-label\s*=|aria-labelledby\s*=', attrs):
            continue
        if re.search(r'\btype\s*=\s*"(hidden|submit|button|reset)"', attrs):
            continue
        if re.search(r'\bid\s*=\s*"([^"]+)"', attrs):
            ident = re.search(r'\bid\s*=\s*"([^"]+)"', attrs).group(1)
            if re.search(r'<label[^>]*\bfor\s*=\s*"' + re.escape(ident) + r'"', tpl):
                continue
        back = tpl[max(0, m.start() - 400):m.start()]
        if re.search(r'<label\b[^>]*>(?:(?!</label>).)*$', back, re.S):
            continue
        cls = 'E-control-name-weak' if re.search(r'\b(placeholder|title)\s*=', attrs) else 'E-control-no-name'
        out.append({'cls': cls, 'line': lineno(m.start()),
                    'tag': m.group(1), 'detail': ' '.join(attrs.split())[:90]})

    return out

def main():
    files = []
    for root, _d, names in os.walk(SRC):
        for n in names:
            if n.endswith('.vue'):
                files.append(os.path.join(root, n))
    files.sort()

    res = []
    for p in files:
        rel = os.path.relpath(p, SRC).replace('\\', '/')
        try:
            defs = scan_file(p, rel)
        except Exception as e:
            print('ERR', rel, e)
            continue
        if defs:
            res.append({'file': rel, 'dirty': is_dirty(rel), 'defects': defs})

    by_cls = {}
    for r in res:
        for d in r['defects']:
            b = by_cls.setdefault(d['cls'], {'total': 0, 'clean': 0, 'files': 0})
            b['total'] += 1
            if not r['dirty']:
                b['clean'] += 1
                b['files'] += 1

    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump({'by_class': by_cls, 'files': res}, f, ensure_ascii=False, indent=1)

    print('=== 语义缺陷分类（clean=无并发占用，可立即修）===')
    for c, v in sorted(by_cls.items(), key=lambda kv: -kv[1]['total']):
        print(f"  {c:32s} 全部={v['total']:5d}  clean={v['clean']:5d} ({v['files']} 文件)")

    rank = {'A1-aria-hidden-on-focusable': 0, 'A2-aria-hidden-hides-focusable': 1,
            'B1-keyboard-unreachable': 2, 'C-no-accessible-name': 3, 'D-img-no-alt': 4}
    cand = []
    for r in res:
        if r['dirty']:
            continue
        for d in r['defects']:
            if d['cls'] in rank:
                cand.append((rank[d['cls']], r['file'], d))
    cand.sort(key=lambda x: (x[0], x[1], x[2]['line']))
    print(f'\n=== CLEAN 文件中硬缺陷候选（共 {len(cand)} 处）TOP 30 ===')
    for _k, f, d in cand[:30]:
        print(f"  [{d['cls'].split('-')[0]}] {f}:{d['line']}  <{d['tag']}>  {d['detail'][:64]}")
    print(f'\n完整数据 → {OUT}')

if __name__ == '__main__':
    main()
