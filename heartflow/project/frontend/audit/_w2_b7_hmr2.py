f = 'src/components/HealthRemindersPanel.vue'
raw = open(f, 'rb').read()
crlf = b'\r\n' in raw
data = raw.decode('utf-8').replace('\r\n', '\n')
repls = [
    # toggle 基础态（深态浅卡 2.4）
    ('border-radius: var(--hf-r-pill); background: transparent; color: #b04a3a; cursor: pointer;',
     'border-radius: var(--hf-r-pill); background: transparent; color: #7a2818; cursor: pointer;'),
    # 同族次级信息（与 stat-label 同卡同色系）
    ('.hmr-item-msg { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: #4a5a6a; }',
     '.hmr-item-msg { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: #33455a; }'),
    ('.hmr-item-meta { display: flex; gap: var(--hf-s-md); flex-wrap: wrap; margin-top: var(--hf-s-xs); font-size: var(--hf-f-xs); color: #8a9a7a; }',
     '.hmr-item-meta { display: flex; gap: var(--hf-s-md); flex-wrap: wrap; margin-top: var(--hf-s-xs); font-size: var(--hf-f-xs); color: #3a4434; }'),
    ('.hmr-item-foot { display: flex; align-items: center; gap: var(--hf-s-md); margin-top: var(--hf-s-sm); font-size: var(--hf-f-xs); color: #8a9a7a; }',
     '.hmr-item-foot { display: flex; align-items: center; gap: var(--hf-s-md); margin-top: var(--hf-s-sm); font-size: var(--hf-f-xs); color: #3a4434; }'),
    ('.hmr-item-count b { color: #b08a2a; }',
     '.hmr-item-count b { color: #523b06; }'),
]
for old, new in repls:
    assert old in data, 'anchor not found: ' + old[:60]
    data = data.replace(old, new, 1)
# hmr-reset（button color #b08a2a）
import re
mr = re.search(r'\.hmr-reset \{[^}]*color: #b08a2a;', data)
if mr:
    data = data.replace(mr.group(0), mr.group(0).replace('#b08a2a', '#523b06'), 1)
    print('hmr-reset patched')
if crlf:
    data = data.replace('\n', '\r\n')
open(f, 'wb').write(data.encode('utf-8'))
print('done')
