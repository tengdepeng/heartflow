#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
按「行号 → aria-label 文案」映射表，为纯图标按钮补可访问名。

安全约束（硬性）：
  1. 只在指定的 (文件, 行号) 处操作；
  2. 该行必须形如 `<button ...>纯符号</button>`（单行、闭合在同一行）；
  3. 该行当前不含 aria-label / aria-labelledby；
  4. 插入位置在 `<button` 之后、第一个 `>` 之前（避免自闭合/多属性串行出错）；
  5. 改后逐行自检：aria-label 恰好出现 1 次、按钮标签结构完整。
  任一条不满足即跳过并报告。
"""
import os, re, json, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# (相对路径, 行号) -> aria-label
PLAN = json.load(open(sys.argv[1], encoding='utf-8'))

BUTTON_RE = re.compile(r'<button\b([^>]*?)(/?)>')
CONTENT_RE = re.compile(r'>([^<]*)<')
ARIA_RE = re.compile(r'\baria-label(?:ledby)?\s*=', re.I)
SYMBOL_RE = re.compile(r'^[\s\u2000-\u3000\ufe00-\ufe0f\U0001F000-\U0001FAFF\u2190-\u21FF\u2300-\u27BF✕✖✗×✘⊗\+\-−‹›‹›◀▶▲▼↑↓←→✓✔✔]*$')

changed = []
skipped = []

by_file = {}
for item in PLAN:
    by_file.setdefault(item['file'], []).append(item)

for rel, items in by_file.items():
    fp = os.path.normpath(os.path.join(ROOT, rel))
    # newline='' ⇒ 保留原有 CRLF/LF，不做行尾转换
    with open(fp, encoding='utf-8', newline='') as f:
        lines = f.readlines()
    for it in sorted(items, key=lambda x: -x['line']):  # 倒序插入，避免行号漂移
        ln = it['line']
        idx = ln - 1
        if idx < 0 or idx >= len(lines):
            skipped.append((rel, ln, '行号越界'))
            continue
        s = lines[idx]
        if ARIA_RE.search(s):
            skipped.append((rel, ln, '已有 aria-label'))
            continue
        bm = BUTTON_RE.search(s)
        if not bm:
            skipped.append((rel, ln, '该行无 button 标签'))
            continue
        # 内容 = 开标签之后到 </button> 之前
        rest = s[bm.end():]
        cm = re.match(r'\s*([^<]*?)\s*</button>', rest)
        if not cm:
            skipped.append((rel, ln, '按钮内容不在同一行'))
            continue
        content = cm.group(1)
        if content.strip() and not SYMBOL_RE.match(content):
            skipped.append((rel, ln, '内容非纯符号：%r' % content[:20]))
            continue
        attrs = bm.group(1)
        if attrs.rstrip().endswith('/'):
            skipped.append((rel, ln, '自闭合 button'))
            continue
        label = it['label']
        new_attrs = attrs.rstrip() + (' ' if attrs.strip() else '') + 'aria-label="%s"' % label
        lines[idx] = s[:bm.start()] + '<button' + new_attrs + '>' + s[bm.end():]
        # 自检
        chk = lines[idx]
        if chk.count('aria-label') != 1 or '<button' not in chk or '</button>' not in chk:
            skipped.append((rel, ln, '自检失败'))
            lines[idx] = s
            continue
        changed.append((rel, ln, label))
    with open(fp, 'w', encoding='utf-8', newline='') as f:
        f.writelines(lines)

print('CHANGED %d' % len(changed))
for c in changed:
    print('  OK  %s L%d  aria-label="%s"' % c)
print('SKIPPED %d' % len(skipped))
for s in skipped:
    print('  SKIP %s L%d  %s' % s)
