# -*- coding: utf-8 -*-
"""W2 第八批：color: var(--warning) → 暖金 ink 通道（浅底不翻转系统性模式）。

判据：浅底探针实测 color=rgb(240,192,64) 且 wcagFail 的 34 条（op=1，非 disabled）。
排除：op<1 的 6 条（均为 :disabled，WCAG 1.4.3 inactive 豁免）、并发 DIRTY 文件
      （StargazingSpotsPanel / InfluenceAnalysisPanel / SeasonalBridgePanel /
       ConstitutionBridgePanel）。

值守恒：ink 通道深底值 = #f0c040 与 var(--warning) 逐字节相同 ⇒ 深底零变化；
        仅浅底翻为保色相深版（本次定为 #5a4209，全项余量 ≥5.68）。
"""
import io, os, sys

ROOT = r'E:/Heartflow/heartflow/project/frontend/src'
INK = 'rgb(var(--hf-ink-warm-240-192-64-rgb))'


def make_note(indent, nl):
    """按所在行缩进生成两行批注；nl 跟随文件行尾（CRLF/LF）。"""
    l1 = indent + '/* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）'
    l2 = indent + '   ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */'
    return l1 + nl + l2 + nl

# (rel_path, line_no, old_sub, new_sub)  line_no 为 1-based，含 old_sub 的行
TARGETS = [
    ('assets/design-tokens.css', 900,
     '--hf-ink-warm-240-192-64-rgb: 132, 105, 31;',
     '--hf-ink-warm-240-192-64-rgb: 90, 66, 9;'),
    ('components/EmotionTrendsPanel.vue', 218,
     '.etp-trend--stable { color: var(--warning); }',
     '.etp-trend--stable { color: %s; }' % INK),
    ('components/HappyBoxPanel.vue', 132,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/VisitorFootprintsPanel.vue', 196,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/FlowerHybridPanel.vue', 210,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/FlowerHybridPanel.vue', 233,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/FlowerHybridPanel.vue', 318,
     'color: rgba(240, 192, 64, 0.7);', 'color: %s;' % INK),
    ('components/FlowerHybridPanel.vue', 333,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/FlowerHybridPanel.vue', 337,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/DiaryAutoMeta.vue', 99,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/ObservationPlanPanel.vue', 160,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/WorklogExportPanel.vue', 339,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/BagEvolutionPanel.vue', 326,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/ABTestPanel.vue', 395,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/ABTestPanel.vue', 417,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/ABTestPanel.vue', 448,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/AnchorJournalPanel.vue', 319,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/JournalContextPanel.vue', 203,
     'color: var(--warning);', 'color: %s;' % INK),
    ('components/ZeitgeistPanel.vue', 196,
     'color: var(--warning);', 'color: %s;' % INK),
]


def main():
    apply = '--apply' in sys.argv
    # 分组：按文件聚合，便于「每个文件只在第一处插批注」
    files = {}
    for rel, ln, old, new in TARGETS:
        files.setdefault(rel, []).append((ln, old, new))

    errors = []
    for rel, items in files.items():
        path = os.path.join(ROOT, rel)
        with io.open(path, 'r', encoding='utf-8', newline='') as f:
            lines = f.readlines()
        nl = '\r\n' if lines and lines[0].endswith('\r\n') else '\n'
        noted = False
        for ln, old, new in items:
            idx = ln - 1
            if idx >= len(lines) or old not in lines[idx]:
                errors.append('%s:%d 未命中 old=%r 实际=%r'
                              % (rel, ln, old, lines[idx].rstrip() if idx < len(lines) else '<EOF>'))
                continue
            if lines[idx].count(old) != 1:
                errors.append('%s:%d old 出现 %d 次（非唯一）' % (rel, ln, lines[idx].count(old)))
                continue
            lines[idx] = lines[idx].replace(old, new)
            # 该行可能带缩进，批注按其缩进插入
            if not noted and rel.endswith('.vue'):
                indent = ' ' * (len(lines[idx]) - len(lines[idx].lstrip()))
                lines[idx] = make_note(indent, nl) + lines[idx]
                noted = True
        if not errors or all(e.split(':')[0] != rel for e in errors):
            if apply:
                with io.open(path, 'w', encoding='utf-8', newline='') as f:
                    f.writelines(lines)
                print('[ok] %s (%d 处)' % (rel, len(items)))
            else:
                print('[dry] %s (%d 处)' % (rel, len(items)))
    if errors:
        print('\n=== 校验失败 ===')
        for e in errors:
            print(' ', e)
        sys.exit(1)
    print('\n目标总数: %d，文件数: %d' % (len(TARGETS), len(files)))


main()
