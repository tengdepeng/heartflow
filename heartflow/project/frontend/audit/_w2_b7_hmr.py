f = 'src/components/HealthRemindersPanel.vue'
raw = open(f, 'rb').read()
crlf = b'\r\n' in raw
data = raw.decode('utf-8').replace('\r\n', '\n')

# .hmr-stat / .hmr-item 用 --hf-overlay-white-12（实为 70% 白，命名有误导）⇒ 恒浅卡，
# 双态实测皆浅（深底 bg 182,182,183 / 浅底 252,251,250）。原深色系字为浅卡上的
# 「中明度」设计，对比不足。收敛为加深版（以更严苛的深态为设计基准）。
repls = [
    ('.hmr-stat-num { display: block; font-size: var(--hf-f-xl); font-weight: var(--hf-fw-bold); color: #b08a2a; }',
     '/* W2 第七批：--hf-overlay-white-12 实为 rgba(255,255,255,0.7) ⇒ 恒浅卡（深态实测\n   bg 182 / 浅态 252）。原中明度色系对比不足（stat-num 1.58 / stat-label 1.48 /\n   item-type 1.61 / toggle 2.06，浅态亦 2.92~4.06），收敛为加深版，双态均 ≥4.5\n   （stat-num 为大字 20px，按 3:1 档 ≥3.7）。 */\n.hmr-stat-num { display: block; font-size: var(--hf-f-xl); font-weight: var(--hf-fw-bold); color: #6b4f0c; }'),
    ('.hmr-stat-label { font-size: var(--hf-f-xs); color: #8a9a7a; }',
     '.hmr-stat-label { font-size: var(--hf-f-xs); color: #3a4434; }'),
    ('.hmr-item-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: #1a1a2e; }',
     '.hmr-item-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: #1a1a2e; }'),
    ('.hmr-item-type {\n  font-size: var(--hf-f-xs); color: #b08a2a; background: rgba(240, 192, 64, 0.12);',
     '.hmr-item-type {\n  font-size: var(--hf-f-xs); color: #523b06; background: rgba(240, 192, 64, 0.12);'),
]
for old, new in repls:
    assert old in data, 'anchor not found: ' + old[:60]
    data = data.replace(old, new, 1)

# toggle / off / sub
import re
m = re.search(r'\.hmr-toggle \{[^}]*color: #([0-9a-fA-F]{6});', data)
print('toggle color found:', m.group(1) if m else None)
data = data.replace('color: #2e8b6a;', 'color: #124a30;', 1)
data = data.replace('.hmr-item.off { opacity: 0.55; }',
                    '/* W2 第七批：off 态 0.55 会同时稀释卡底与标题（实测标题 1.93），提至 0.85。 */\n.hmr-item.off { opacity: 0.85; }', 1)
# hmr-sub：定位后替换（保留上下文）
msub = re.search(r'(\.hmr-sub \{[^}]*?)color: #7a8a9a;', data)
if msub:
    data = data.replace(msub.group(0), msub.group(1) + 'color: #36485c;', 1)
    print('hmr-sub patched')
else:
    print('hmr-sub anchor not found (check manually)')
if crlf:
    data = data.replace('\n', '\r\n')
open(f, 'wb').write(data.encode('utf-8'))
print(f, 'done, crlf =', crlf)
