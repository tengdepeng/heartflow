import os

ROOT = 'E:/Heartflow/heartflow/project/frontend/src/components'
NTP = os.path.join(ROOT, 'NoteTemplatePanel.vue')
BAP = os.path.join(ROOT, 'BagAnalyticsPanel.vue')

def patch(path, reps):
    s = open(path, encoding='utf-8').read()
    for i, (o, n) in enumerate(reps):
        c = s.count(o)
        if c != 1:
            raise SystemExit(f'[{os.path.basename(path)}] repl#{i} matched {c} times (expected 1):\n  {o!r}')
        s = s.replace(o, n)
    open(path, 'w', encoding='utf-8').write(s)
    print(f'patched {os.path.basename(path)}: {len(reps)} places')

# NoteTemplatePanel —— 6 个深底 fail cls（fallback 改不透明 --accent-text）
ntp = [
    ('  color: var(--w2-ntp-sub-fg, rgba(var(--accent-text-rgb), 0.35))',
     '  color: var(--w2-ntp-sub-fg, var(--accent-text))'),
    ('  color: var(--w2-ntp-tab-fg, rgba(var(--accent-text-rgb), 0.55))',
     '  color: var(--w2-ntp-tab-fg, var(--accent-text))'),
    ('  color: var(--w2-ntp-chip-fg, rgba(var(--accent-text-rgb), 0.55))',
     '  color: var(--w2-ntp-chip-fg, var(--accent-text))'),
    ('  color: var(--w2-ntp-card-desc-fg, rgba(var(--accent-text-rgb), 0.45))',
     '  color: var(--w2-ntp-card-desc-fg, var(--accent-text))'),
    ('  color: var(--w2-ntp-card-meta-fg, rgba(var(--accent-text-rgb), 0.35))',
     '  color: var(--w2-ntp-card-meta-fg, var(--accent-text))'),
    ('.ntp-card-name {\n  font-size: var(--hf-f-xs);\n  color: rgba(var(--accent-text-rgb), 0.8);\n}',
     '.ntp-card-name {\n  font-size: var(--hf-f-xs);\n  color: var(--accent-text);\n}'),
]

# BagAnalyticsPanel —— 5 个深底 fail cls（含 radar/pred 父行）
bap = [
    ('  color: var(--w2-bap-block-title-fg, rgba(var(--accent-text-rgb), 0.45))',
     '  color: var(--w2-bap-block-title-fg, var(--accent-text))'),
    ('  color: var(--w2-bap-snap-btn-fg, rgba(var(--accent-text-rgb), 0.6))',
     '  color: var(--w2-bap-snap-btn-fg, var(--accent-text))'),
    ('.bap-radar-row {\n  display: flex;\n  align-items: center;\n  gap: var(--hf-s-sm);\n  font-size: var(--hf-f-xs);\n  color: rgba(var(--accent-text-rgb), 0.55);\n}',
     '.bap-radar-row {\n  display: flex;\n  align-items: center;\n  gap: var(--hf-s-sm);\n  font-size: var(--hf-f-xs);\n  color: var(--accent-text);\n}'),
    ('.bap-pred-row {\n  display: flex;\n  align-items: center;\n  gap: var(--hf-s-sm);\n  font-size: var(--hf-f-xs);\n  color: rgba(var(--accent-text-rgb), 0.55);\n}',
     '.bap-pred-row {\n  display: flex;\n  align-items: center;\n  gap: var(--hf-s-sm);\n  font-size: var(--hf-f-xs);\n  color: var(--accent-text);\n}'),
    ('  color: var(--w2-bap-empty-fg, rgba(var(--accent-text-rgb), 0.35))',
     '  color: var(--w2-bap-empty-fg, var(--accent-text))'),
]

patch(NTP, ntp)
patch(BAP, bap)
print('done')
