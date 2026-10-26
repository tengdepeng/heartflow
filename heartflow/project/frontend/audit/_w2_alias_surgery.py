#!/usr/bin/env python3
# W2 第五批（续）：文件本地别名的 text-sibling 手术。
# 这些别名（--cv-gold / --tlr-accent / --amber-accent / --cog-accent / --mw-accent）
# 把 var(--accent) 套了一层间接，b3/b4/b5 的行内替换都碰不到。
# 模式：保留原别名（边框/背景/辉光继续用 --accent），新增 *-text 姊妹别名指向
# --accent-text，只把 color/fill/stroke 用法切到姊妹别名。
# 混合行（border-color 与 color 同行）用负回顾 (?<![-\w]) 保护，
# 避免把 border-color: var(--X) 误切成 text 版。
# 字节读写、逐行保 CRLF；仅打印变更统计。
import os, re

JOBS = [
    # (文件, 原别名, text 姊妹别名, 姊妹别名的 fallback 或 None)
    ('src/components/CivilizationPanel.vue', 'cv-gold', 'cv-gold-text', '#d4a574'),
    ('src/components/TimelineRadarPanel.vue', 'tlr-accent', 'tlr-accent-text', '#d4a574'),
    ('src/views/UnfinishedGarden.vue', 'amber-accent', 'amber-accent-text', None),
    ('src/views/CognitionHall.vue', 'cog-accent', 'cog-accent-text', None),
    ('src/views/MaterialWorkshop.vue', 'mw-accent', 'mw-accent-text', None),
]

SRC = 'E:/Heartflow/heartflow/project/frontend/'
FG = ('color', '-webkit-text-fill-color', 'fill', 'stroke', 'caret-color')

for rel, alias, talias, fb in JOBS:
    fp = SRC + rel
    raw = open(fp, 'rb').read()
    text = raw.decode('utf-8')
    lines = text.split('\n')

    def_re = re.compile(r'^(\s*)--' + re.escape(alias) + r':\s*var\(--accent(?:,\s*[^)]+)?\);\s*$')
    # 前景属性用法（含可选 fallback），负回顾防 border-color / -webkit-text-fill-color 误伤
    use_re = re.compile(r'(?<![-\w])(' + '|'.join(FG) + r'):\s*var\(--' + re.escape(alias) + r'(,\s*[^)]+)?\)')

    out = []
    inserted = False
    counter = [0]
    for line in lines:
        cr = line.endswith('\r')
        content = line[:-1] if cr else line
        m = def_re.match(content)
        if m and not inserted:
            indent = m.group(1)
            fb_str = f', {fb}' if fb else ''
            out.append(content + ('\r' if cr else ''))
            out.append(f'{indent}--{talias}: var(--accent-text{fb_str});' + ('\r' if cr else ''))
            inserted = True
            continue
        # 用法替换（保留原 fallback）
        def _sub(mm):
            counter[0] += 1
            return f'{mm.group(1)}: var(--{talias}{mm.group(2) or ""})'
        nc = use_re.sub(_sub, content)
        out.append(nc + ('\r' if cr else ''))
    n_use = counter[0]

    new = '\n'.join(out)
    if new != text:
        open(fp, 'wb').write(new.encode('utf-8'))
    print(f'{rel}: def_inserted={inserted} text_usages_switched={n_use}')
