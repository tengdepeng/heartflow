f = 'src/components/AdvisorOverviewPanel.vue'
raw = open(f, 'rb').read()
crlf = b'\r\n' in raw
data = raw.decode('utf-8').replace('\r\n', '\n')

# .aop 是恒浅米卡（rgba(255,250,242,0.82) + 半透明 radial），双态实测皆浅
# （深底 bg 211,207,201 / 浅底 253,249,241）。原深棕字对比不足（2.1~3.3/3.95），
# 收敛为加深版（恒浅卡固定深字，双态通用，以更严苛的深态为设计基准）。
repls = [
    ('.aop-sub { margin: 0; font-size: var(--hf-f-xs); color: #8b7a63; }',
     '/* W2 第七批：.aop 恒浅米卡（白 82% + radial 微染，双态实测皆浅），原深棕字\n   深态 2.67 / 浅态 3.95，收敛为加深版（深态 ≥4.9 / 浅态 ≥7，双态通用）。 */\n.aop-sub { margin: 0; font-size: var(--hf-f-xs); color: #5c4a30; }'),
    ('.aop-block-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); letter-spacing: 2px; color: #a0804f; text-transform: uppercase; }',
     '.aop-block-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); letter-spacing: 2px; color: #6b4f22; text-transform: uppercase; }'),
    ('.aop-stat-label { font-size: var(--hf-f-xs); color: #9c8b75; }',
     '.aop-stat-label { font-size: var(--hf-f-xs); color: #5f5038; }'),
    ('.aop-tier-name { color: #7a6c55; }',
     '.aop-tier-name { color: #54462e; }'),
    ('.aop-scene-name { color: #7a6c55; }',
     '.aop-scene-name { color: #54462e; }'),
    ('.aop-scene-num { text-align: right; color: #9c8b75; }',
     '.aop-scene-num { text-align: right; color: #5f5038; }'),
    ('.aop-empty { margin: var(--hf-s-md) 0 0; font-size: var(--hf-f-sm); color: #9c8b75; }',
     '.aop-empty { margin: var(--hf-s-md) 0 0; font-size: var(--hf-f-sm); color: #5f5038; }'),
]
for old, new in repls:
    assert old in data, 'anchor not found: ' + old[:60]
    data = data.replace(old, new, 1)
if crlf:
    data = data.replace('\n', '\r\n')
open(f, 'wb').write(data.encode('utf-8'))
print(f, '7 colors deepened, crlf =', crlf)
