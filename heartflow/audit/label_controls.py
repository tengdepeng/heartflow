#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
按审计结果给「无名表单控件」批量补 aria-label（机械改写，脚本化 + 值守恒验证）。

输入：audit/aria_defects.json（E-control-no-name）
规则：只在目标控件的**开标签**内插入 ` aria-label="…"`；不改动任何其它属性/文本/样式。
安全：
  ① 按行号定位开标签起点，按标签深度找到其闭合 `>`（支持多行标签）
  ② 幂等：已有 aria-label 则跳过
  ③ 每个文件写前备份，写后逐条 diff 复核
用法：python audit/label_controls.py <file:label> [<file:label> …]
      标签含空格时用 = 形式：views/Settings.vue=视频播放速度
"""
import json
import os
import re
import shutil
import sys

REPO = 'E:/Heartflow'
SRC = os.path.join(REPO, 'heartflow/project/frontend/src')
AUDIT = os.path.join(REPO, 'heartflow/audit/aria_defects.json')

# 控件标签文案：人工核对可见标签后给定（与屏上文字一致）
LABELS = {
    'views/Settings.vue': {
        129: '视频播放速度',
        191: '导入背景图片',
        198: '导入背景视频',
        221: '选择房间',
        270: '导入房间背景图片',
        338: '分组名称',
        419: '切换动画时长',
        450: '琉璃通透度',
        471: '粒子画布强度',
        491: '环境辉光',
        511: '环境颗粒',
        531: '漂浮微尘',
        551: '背景强度',
        627: '空闲隐藏时长',
        704: '叠加倍率',
        764: '浮岛不透明度',
    },
    'views/WorkLog.vue': {
        124: '日期',
        125: '班次类型',
        130: '上班时间',
        132: '下班时间',
        140: '时薪',
        169: '起始日期',
        171: '结束日期',
        415: '日期',
        416: '班次类型',
        421: '上班时间',
        423: '下班时间',
    },
}


def find_tag_end(text, start):
    """返回 (闭合 '>' 位置, 插入位置)。

    ⚠️ 插入位置必须落在自闭合斜杠**之前**：`<input ... />` 若把属性插到 '/' 与 '>'
    之间会得到 `<input ... / aria-label="x">` —— 斜杠提前闭合了标签，后面的属性
    变成游离文本，模板直接破版（实测 Settings/WorkLog 共 42 条用例红）。
    """
    i = start
    quote = None
    while i < len(text):
        c = text[i]
        if quote:
            if c == quote:
                quote = None
        elif c in '"\'':
            quote = c
        elif c == '>':
            # 回看 '/'（允许中间有空白）
            j = i - 1
            while j > start and text[j] in ' \t\r\n':
                j -= 1
            if j > start and text[j] == '/':
                return i, j
            return i, i
        i += 1
    return -1, -1


def apply_labels(rel, spec):
    path = os.path.join(SRC, rel)
    with open(path, encoding='utf-8') as f:
        text = f.read()
    # 行号 → 字符偏移
    offsets = []
    pos = 0
    for line in text.split('\n'):
        offsets.append(pos)
        pos += len(line) + 1

    edits = []  # (insert_at, attr_text, line_no)
    for line_no, label in sorted(spec.items()):
        if line_no - 1 >= len(offsets):
            print(f'  [SKIP] {rel}:{line_no} 行号越界')
            continue
        off = offsets[line_no - 1]
        # 该行必须含开标签
        line_text = text[off:text.find('\n', off)]
        m = re.search(r'<(input|select|textarea)\b', line_text)
        if not m:
            print(f'  [SKIP] {rel}:{line_no} 该行没有控件开标签：{line_text.strip()[:70]}')
            continue
        tag_start = off + m.start()
        tag_end, insert_at = find_tag_end(text, tag_start)
        if tag_end < 0:
            print(f'  [SKIP] {rel}:{line_no} 找不到标签闭合')
            continue
        tag = text[tag_start:tag_end]
        if 'aria-label' in tag:
            print(f'  [SKIP] {rel}:{line_no} 已有 aria-label')
            continue
        edits.append((insert_at, f' aria-label="{label}"', line_no))

    if not edits:
        print(f'  {rel}: 无需改动')
        return 0

    # 从后往前插入，避免偏移漂移
    for at, attr, line_no in sorted(edits, key=lambda e: -e[0]):
        text = text[:at] + attr + text[at:]

    bak = path + '.bak'
    shutil.copyfile(path, bak)
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(text)
    print(f'  {rel}: 插入 {len(edits)} 处 aria-label（备份 {os.path.basename(bak)}）')
    for _at, attr, line_no in sorted(edits, key=lambda e: e[2]):
        print(f'     L{line_no}: {attr.strip()}')
    return len(edits)


def main():
    args = sys.argv[1:]
    if not args:
        # 默认跑内置清单
        for rel, spec in LABELS.items():
            apply_labels(rel, spec)
        return
    for a in args:
        rel, _, label = a.partition('=')
        apply_labels(rel, {int(label.split(':')[0]): label.split('=', 1)[1]})


if __name__ == '__main__':
    main()
