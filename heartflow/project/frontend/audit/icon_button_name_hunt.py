#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
可访问名缺失猎手（E 类遗留）：找「按钮/可点击元素只有 emoji 或图标字符、
没有可访问名」的控件 —— 读屏只能念出「按钮」，用户不知道它是干什么的。

判据（保守，宁可漏报不可误报）：
  1) 元素是 <button> 或带 role=button 的元素；
  2) 元素内没有任何可见文字（中文/字母/数字）与无障碍名来源：
     - 无 aria-label / aria-labelledby
     - 无 title
     - 无 <img alt> / <svg><title> 之类的替代文本
     - 无 slot 内容（<slot> 标签本身算有内容来源，不算缺失）
  3) 内容里只剩 emoji / 符号（✕ ✿ × ← → 等）⇒ 判为「图标按钮无名」

实时排除并发脏文件（只报 clean）。
"""
import os, re, json, subprocess, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def git_dirty():
    try:
        out = subprocess.run(['git', 'status', '--porcelain'], cwd=ROOT,
                             capture_output=True, text=True, check=True).stdout
    except Exception:
        return set()
    dirty = set()
    for line in out.splitlines():
        if len(line) < 4:
            continue
        p = line[3:].strip().strip('"')
        dirty.add(os.path.normpath(os.path.join(ROOT, p)))
    return dirty


DIRTY = git_dirty()

# 标签与属性
BTN_RE = re.compile(r'<button\b([^>]*)>(.*?)</button>', re.S | re.I)
SELF_CLOSING_BTN_RE = re.compile(r'<button\b([^>]*?)/>', re.I)
ARIA_RE = re.compile(r'\baria-label(?:ledby)?\s*=', re.I)
TITLE_RE = re.compile(r'\btitle\s*=', re.I)
IMG_ALT_RE = re.compile(r'<img\b[^>]*\balt\s*=\s*["\'][^"\']+["\']', re.I)
SLOT_RE = re.compile(r'<slot\b', re.I)
SVG_TITLE_RE = re.compile(r'<title\b', re.I)
TEXT_RE = re.compile(r'[A-Za-z0-9\u4e00-\u9fff]')
# 交互元素上的 title 若为动态绑定（:title / v-bind:title）也算有名字来源
DYNAMIC_TITLE_RE = re.compile(r'(?::title|v-bind:title)\s*=', re.I)
INTERP_RE = re.compile(r'\{\{.*?\}\}', re.S)


def strip_tags(s):
    s = re.sub(r'<[^>]+>', ' ', s)
    return s


def is_icon_only(text):
    """去掉所有非符号字符后是否为空（即只剩 emoji / 几何符号）"""
    t = strip_tags(text)
    # 去掉插值表达式 {{ }} 与注释
    t = re.sub(r'\{\{.*?\}\}', ' ', t, flags=re.S)
    t = re.sub(r'<!--.*?-->', ' ', t, flags=re.S)
    meaningful = ''
    for ch in t:
        if TEXT_RE.match(ch):
            meaningful += ch
        else:
            # 保留 emoji / 符号用于判断是否为「纯图标」，但记录它是否含中文
            pass
    # 有任何中文/字母数字 ⇒ 不是纯图标
    return not meaningful


def scan(path):
    try:
        src = open(path, encoding='utf-8').read()
    except Exception:
        return []
    m = re.search(r'<template>(.*?)</template>', src, re.S)
    if not m:
        return []
    tpl = m.group(1)
    lines = tpl.splitlines()
    hits = []

    def handle(tag, attrs, inner, start_line):
        # 内含插值表达式 ⇒ 运行时是可见文字 ⇒ 不算无名（重要：{{ label }} 不是空文本）
        if INTERP_RE.search(inner):
            return
        if not is_icon_only(inner):
            return
        if ARIA_RE.search(attrs):
            return
        if DYNAMIC_TITLE_RE.search(attrs):
            return
        if TITLE_RE.search(attrs):
            return
        if IMG_ALT_RE.search(inner) or SVG_TITLE_RE.search(inner):
            return
        if SLOT_RE.search(inner):
            return
        cls = ''
        cm = re.search(r'\bclass\s*=\s*["\']([^"\']*)["\']', attrs)
        if cm:
            cls = cm.group(1)
        text = re.sub(r'\s+', ' ', strip_tags(inner)).strip()
        hits.append({
            'file': os.path.relpath(path, ROOT),
            'line': start_line,
            'cls': cls,
            'icon': text[:20],
        })

    # 配对 button
    for m in BTN_RE.finditer(tpl):
        inner = m.group(2)
        # 找起始行
        idx = tpl[:m.start()].count('\n') + 1
        handle('button', m.group(1), inner, idx)
    # 自闭合 button
    for m in SELF_CLOSING_BTN_RE.finditer(tpl):
        idx = tpl[:m.start()].count('\n') + 1
        handle('button', m.group(1), '', idx)
    return hits


hits = []
for dp, _, fns in os.walk(os.path.join(ROOT, 'src')):
    for fn in fns:
        if not fn.endswith('.vue'):
            continue
        fp = os.path.normpath(os.path.join(dp, fn))
        if fp in DIRTY:
            continue
        hits.extend(scan(fp))

from collections import Counter
c = Counter(h['file'] for h in hits)
print(json.dumps({
    'clean_files': len(c),
    'total': len(hits),
    'by_file': c.most_common(),
    'items': hits,
}, ensure_ascii=False, indent=1))
