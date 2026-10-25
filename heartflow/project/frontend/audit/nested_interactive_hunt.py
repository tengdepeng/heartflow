#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
嵌套可交互元素猎手（B1 类严重项）：找出原生 <button> 或 <a> 相互嵌套的文件。

嵌套可交互元素是非法 HTML（button>button / a>a / button>a / a>button），
会导致点击区域错位、AT 朗读混乱、键盘焦点陷阱。
只报 clean 文件（他人并发在途的排除，禁触碰）。
"""
import os
import re
import subprocess
import json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')

TAG_RE = re.compile(r'<(/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*?)(/?)>')
INTERACTIVE = {'button', 'a'}
COMMENT_RE = re.compile(r'<!--.*?-->', re.S)


def git_dirty():
    try:
        top = subprocess.run(['git', 'rev-parse', '--show-toplevel'], cwd=ROOT,
                             capture_output=True, text=True, check=True).stdout.strip()
        out = subprocess.run(['git', 'status', '--porcelain'], cwd=top,
                             capture_output=True, text=True, check=True).stdout
    except Exception:
        return set()
    dirty = set()
    for line in out.splitlines():
        if len(line) < 4:
            continue
        p = line[3:].strip().strip('"')
        dirty.add(os.path.normpath(os.path.join(top, p)))
    return dirty


def hunt(fp):
    try:
        with open(fp, 'r', encoding='utf-8') as f:
            txt = f.read()
    except Exception:
        return []
    tmpl = txt
    m = re.search(r'<template>', txt)
    if m:
        end = txt.find('</template>', m.end())
        tmpl = txt[m.end():end if end != -1 else len(txt)]
    tmpl = COMMENT_RE.sub('', tmpl)
    # 逐行记录行号
    lines = tmpl.split('\n')
    # 用原始索引定位行号
    defects = []
    stack = []  # list of (tag, line)
    idx = 0
    for mo in TAG_RE.finditer(tmpl):
        before = tmpl[:mo.start()]
        line_no = before.count('\n') + 1
        closing, tag, _attrs, selfclose = mo.group(1), mo.group(2).lower(), mo.group(3), mo.group(4)
        if tag in ('template', 'script', 'style', '!doctype'):
            continue
        if closing:
            # pop matching
            for i in range(len(stack) - 1, -1, -1):
                if stack[i][0] == tag:
                    del stack[i:]
                    break
            continue
        if selfclose:
            continue
        if tag in INTERACTIVE:
            for st, sl in stack:
                if st in INTERACTIVE:
                    defects.append({'outer': sl, 'inner': line_no, 'outer_tag': st, 'inner_tag': tag})
                    break
        stack.append((tag, line_no))
    return defects


def main():
    dirty = git_dirty()
    results = []
    for dirpath, _dirs, files in os.walk(SRC):
        for fn in files:
            if not fn.endswith('.vue'):
                continue
            fp = os.path.normpath(os.path.join(dirpath, fn))
            if fp in dirty:
                continue
            d = hunt(fp)
            if d:
                results.append({'file': os.path.relpath(fp, ROOT).replace('\\', '/'), 'defects': d})
    results.sort(key=lambda r: r['file'])
    print(json.dumps(results, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
