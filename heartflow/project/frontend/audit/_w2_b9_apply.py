# -*- coding: utf-8 -*-
"""W2 第九批：冻结色（深底档浅色，浅底主题不跟随）→ ink 通道迁移。
范式：深底值 = 原值（逐字节守恒）；浅底值 = 保色相深版（由通道提供）。
按 (file, line) 精确替换，仅覆盖探针 v5 实测失败的选择器。
"""
import io, sys, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APPLY = '--apply' in sys.argv

INK = 'rgb(var(--hf-ink-%s-rgb))'

# (relpath, lineno_1based, old_substring, new_value)
EDITS = [
    # ---- PhotoDiaryPanel ----
    ('src/components/PhotoDiaryPanel.vue', 1665, '#8a97ad', INK % 'azure-138-151-173'),   # .pd-panel-sub
    ('src/components/PhotoDiaryPanel.vue', 1671, '#8a97ad', INK % 'azure-138-151-173'),   # .pd-block-label
    ('src/components/PhotoDiaryPanel.vue', 1696, '#dce4f0', INK % 'azure-220-228-240'),   # .pd-stat-num
    ('src/components/PhotoDiaryPanel.vue', 1701, '#8a97ad', INK % 'azure-138-151-173'),   # .pd-stat-label
    ('src/components/PhotoDiaryPanel.vue', 1945, '#7a879c', INK % 'azure-122-135-156'),   # .pd-hint
    # ---- LettersPanel ----
    ('src/components/LettersPanel.vue', 135, '#dce4f0', INK % 'azure-220-228-240'),       # .lt-panel-title
    ('src/components/LettersPanel.vue', 139, '#8a97ad', INK % 'azure-138-151-173'),       # .lt-panel-sub
    ('src/components/LettersPanel.vue', 145, '#8a97ad', INK % 'azure-138-151-173'),       # .lt-block-label
    ('src/components/LettersPanel.vue', 164, '#dce4f0', INK % 'azure-220-228-240'),       # .lt-stat-num
    ('src/components/LettersPanel.vue', 169, '#8a97ad', INK % 'azure-138-151-173'),       # .lt-stat-label
    ('src/components/LettersPanel.vue', 280, '#7a879c', INK % 'azure-122-135-156'),       # .lt-hint
    # ---- BagOrganizePanel ----
    ('src/components/bag/BagOrganizePanel.vue', 221, 'var(--text, #e8ece4)', INK % 'warm-232-236-228'),   # .bop-stat-num
    ('src/components/bag/BagOrganizePanel.vue', 263, '#c46a5a', INK % 'warm-196-106-90'),                 # .bop-btn.danger
    ('src/components/bag/BagOrganizePanel.vue', 296, 'var(--text, #e8ece4)', INK % 'warm-232-236-228'),   # .bop-rule-name
    ('src/components/bag/BagOrganizePanel.vue', 336, '#8a9a7a', INK % 'moss-138-154-122'),                 # .bop-suggest.low .bop-suggest-sev
    # ---- OutputStats / Snapshots ----
    ('src/components/OutputStatsPanel.vue', 166, '#c9d6b8', INK % 'moss-201-214-184'),
    ('src/components/OutputSnapshotsPanel.vue', 150, '#c9d6b8', INK % 'moss-201-214-184'),
    # ---- AnniversaryHealthPanel ----
    ('src/components/AnniversaryHealthPanel.vue', 258, '#d8ccb8', INK % 'warm-216-204-184'),
    # ---- ObservationPlanPanel ----
    ('src/components/ObservationPlanPanel.vue', 185, 'color: #8a9a7a;', 'color: %s;' % (INK % 'moss-138-154-122')),
    ('src/components/ObservationPlanPanel.vue', 153, 'color: rgba(var(--accent-rgb), 0.45);', 'color: var(--accent-text);'),
    # ---- VersionHistoryPanel ----
    ('src/components/VersionHistoryPanel.vue', 323, '#8a9a7a', INK % 'moss-138-154-122'),
]

# design-tokens.css：新增 6 个通道（深底段 + 浅底段）
NEW_DEEP = [
    ('--hf-ink-azure-220-228-240-rgb', '220, 228, 240'),
    ('--hf-ink-azure-138-151-173-rgb', '138, 151, 173'),
    ('--hf-ink-azure-122-135-156-rgb', '122, 135, 156'),
    ('--hf-ink-moss-201-214-184-rgb', '201, 214, 184'),
    ('--hf-ink-warm-216-204-184-rgb', '216, 204, 184'),
    ('--hf-ink-warm-232-236-228-rgb', '232, 236, 228'),
]
NEW_LIGHT = [
    ('--hf-ink-azure-220-228-240-rgb', '27, 36, 54'),
    ('--hf-ink-azure-138-151-173-rgb', '31, 39, 52'),
    ('--hf-ink-azure-122-135-156-rgb', '74, 84, 100'),
    ('--hf-ink-moss-201-214-184-rgb', '63, 74, 48'),
    ('--hf-ink-warm-216-204-184-rgb', '90, 79, 63'),
    ('--hf-ink-warm-232-236-228-rgb', '47, 51, 44'),
]
ANCHOR_DEEP = '  --hf-ink-azure-226-232-240-rgb: 226, 232, 240;'
ANCHOR_LIGHT = '  --hf-ink-azure-226-232-240-rgb: 41, 50, 61;'

# VersionHistoryPanel: vhp-stat 容器恒深（浅底实测 bg=rgb(154,155,151)），
# 既有通道浅底值 51,55,47 在该底上仅 4.35 ⇒ 单独覆写更深墨
VHP_LIGHT_OVERRIDE = '\n[data-bg="light"] .vhp-stat-num { color: rgb(34, 38, 30); }\n'


def read_lines(rel):
    p = os.path.join(ROOT, rel)
    with io.open(p, 'r', encoding='utf-8', newline='') as f:
        return f.read().split('\n')


def write_text(rel, text):
    p = os.path.join(ROOT, rel)
    with io.open(p, 'w', encoding='utf-8', newline='') as f:
        f.write(text)


fail = 0
cache = {}
for rel, ln, old, new in EDITS:
    if rel not in cache:
        cache[rel] = read_lines(rel)
    lines = cache[rel]
    idx = ln - 1
    if idx >= len(lines) or old not in lines[idx]:
        print('MISS  %s:%d  old=%r  actual=%r' % (rel, ln, old, lines[idx] if idx < len(lines) else '<EOF>'))
        fail += 1
        continue
    if lines[idx].count(old) != 1:
        print('AMBIG %s:%d  old=%r count=%d' % (rel, ln, old, lines[idx].count(old)))
        fail += 1
        continue
    print('HIT   %s:%d  %s -> %s' % (rel, ln, old, new))

print('\n--- design-tokens.css anchors ---')
tok = 'src/assets/design-tokens.css'
cache[tok] = read_lines(tok)
tl = cache[tok]
for anc, name in ((ANCHOR_DEEP, 'deep'), (ANCHOR_LIGHT, 'light')):
    n = sum(1 for l in tl if l == anc)
    print('anchor %s: %d hit(s)' % (name, n))
    if n != 1:
        fail += 1

if fail:
    print('\nABORT: %d problem(s)' % fail)
    sys.exit(1)

if not APPLY:
    print('\n[DRY-RUN] 全部命中，加 --apply 落盘')
    sys.exit(0)

# ---- 应用组件编辑 ----
for rel, ln, old, new in EDITS:
    lines = cache[rel]
    lines[ln - 1] = lines[ln - 1].replace(old, new)
for rel, lines in cache.items():
    if rel == tok:
        continue
    write_text(rel, '\n'.join(lines))

# ---- design-tokens.css 通道插入 ----
tl = cache[tok]
out = []
for line in tl:
    out.append(line)
    if line == ANCHOR_DEEP:
        for k, v in NEW_DEEP:
            out.append('  %s: %s;' % (k, v))
    elif line == ANCHOR_LIGHT:
        for k, v in NEW_LIGHT:
            out.append('  %s: %s;' % (k, v))
write_text(tok, '\n'.join(out))

# ---- VersionHistoryPanel 浅底覆写（插在 .vhp-stat-num 规则块之后） ----
rel = 'src/components/VersionHistoryPanel.vue'
lines = read_lines(rel)
# 定位：先找含 '.vhp-stat-num {' 的行，再向下找其闭合的 '}'
start = next(i for i, l in enumerate(lines) if l.strip() == '.vhp-stat-num {')
end = next(i for i in range(start, len(lines)) if lines[i].strip() == '}')
assert lines[end - 1].strip().startswith('color: rgb(var(--hf-ink-moss-138-154-122-rgb))'), lines[end - 1]
lines.insert(end + 1, VHP_LIGHT_OVERRIDE.strip('\n'))
write_text(rel, '\n'.join(lines))
print('vhp light override inserted after line %d' % (end + 1))

print('\nAPPLIED: %d component edits + 12 token lines + 1 light override' % len(EDITS))
