# -*- coding: utf-8 -*-
"""撤销我（第九批-A）误插入的浅底块（精确版）。

背景：并发执行体已在同一批文件上做「硬编码色 → 翻转令牌」的守恒改写（深底值守恒）。
我随后追加的 [data-bg="light"] 段有两个问题：
  ① 选择器漏了前导点（`[data-bg="light"] lt-panel-title` 是类型选择器，永不命中）；
  ② 与并发执行体的改写语义重复。
故只精确移除我自己插入的那一段，绝不触碰并发执行体的改动。

识别：我的段落头是「W2 第九批-A：浅底主题对比度收编」
      并发执行体的是「W2 第九批-A：浅底主题**下的**对比度收编」
移除范围：段头 → 该段内最后一条 [data-bg="light"] 行的行尾（含行尾符），再吃掉前导空行。
"""
import io
import os
import sys

BASE = r'E:/Heartflow/heartflow/project/frontend/src'
MY_MARK = '/* W2 第九批-A：浅底主题对比度收编（深底渲染逐字节不变）。'

FILES = [
    'components/bag/BagOrganizePanel.vue',
    'components/PhotoDiaryPanel.vue',
    'components/LettersPanel.vue',
]


def detect_eol(raw: bytes) -> str:
    crlf = raw.count(b'\r\n')
    lf = raw.count(b'\n') - crlf
    return '\r\n' if crlf > 0 and lf == 0 else '\n'


def main() -> int:
    for rel in FILES:
        path = os.path.join(BASE, rel)
        with io.open(path, 'rb') as f:
            raw = f.read()
        text = raw.decode('utf-8')
        eol = detect_eol(raw)
        pos = text.rfind(MY_MARK)
        if pos < 0:
            print('SKIP（未找到我的段落）: %s' % rel)
            continue
        end = text.find('</style>', pos)
        if end < 0:
            print('!! 找不到 </style>：%s' % rel)
            continue
        seg = text[pos:end]
        # 段内最后一条 [data-bg="light"] 行的结束位置
        last = -1
        cursor = 0
        while True:
            i = seg.find('[data-bg="light"]', cursor)
            if i < 0:
                break
            j = seg.find(eol, i)
            if j < 0:
                j = len(seg)
            last = j + len(eol)
            cursor = j + len(eol)
        if last < 0:
            print('!! 段内无 [data-bg="light"] 行，中止：%s' % rel)
            continue
        # 安全校验：被移除内容不得包含 `}` 单独成行（说明越界吃到了别人的规则）
        if '\n}' in seg[:last] or '\r\n}' in seg[:last]:
            print('!! 移除段疑似越界，中止：%s' % rel)
            continue
        removed = text[pos:pos + last]
        nlines = len([l for l in removed.split(eol) if l.strip()])
        head = text[:pos]
        if head.endswith(eol + eol):
            head = head[: -len(eol)]
        new = head + text[pos + last:]
        with io.open(path, 'wb') as f:
            f.write(new.encode('utf-8'))
        print('OK 已移除我的段落（%d 行）：%s' % (nlines, rel))
    return 0


if __name__ == '__main__':
    sys.exit(main())
