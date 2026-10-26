import json, subprocess, os, re

ROOT = 'E:/Heartflow/heartflow/project/frontend/'
SRC = ROOT + 'src/'

# 1) dirty 集合（git status porcelain，规范到 src/ 相对路径）
out = subprocess.run(['git', '-C', ROOT, 'status', '--porcelain'], capture_output=True, text=True).stdout
dirty = set()
for line in out.splitlines():
    f = line[3:].strip()
    if f.startswith('heartflow/project/frontend/src/'):
        dirty.add(f.replace('heartflow/project/frontend/src/', '').replace('\\', '/'))

# 2) before 失败 cls 计数
b = json.load(open(ROOT + 'audit/_w2_b10_light_before.json'))
d = json.load(open(ROOT + 'audit/ui_probe_deep_v5.json'))
cnt = {}
examples = {}
for data in (b, d):
    for route, arr in data.items():
        for r in arr:
            if not r.get('wcagFail'):
                continue
            c = r['cls']
            if c in ('span', 'div', 'p', 'a', 'button', 'label', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'td', 'th', 'small', 'em', 'strong'):
                continue
            cnt[c] = cnt.get(c, 0) + 1
            examples.setdefault(c, r)

classes = sorted(cnt, key=lambda c: -cnt[c])

# 3) nonDirty vue 文件
allvue = []
for dp, _, fns in os.walk(SRC):
    for fn in fns:
        if fn.endswith('.vue'):
            rel = os.path.relpath(os.path.join(dp, fn), SRC).replace('\\', '/')
            allvue.append(rel)
nonDirty = [f for f in allvue if f not in dirty]
print(f'total vue {len(allvue)}  dirty {len(dirty)}  nonDirty {len(nonDirty)}')

# 4) 在非 dirty 文件里 grep 失败 cls 定义
pat = '|'.join(re.escape(c) for c in classes)
rx = re.compile(r'\.(' + pat + r')(?=[\s{:.,>~+\(])')
hits = {}
for f in nonDirty:
    txt = open(SRC + f, encoding='utf-8', errors='ignore').read()
    found = set(rx.findall(txt))
    for c in found:
        hits.setdefault(c, []).append(f)

print('\n=== 安全候选（失败 cls 且定义于非 dirty 文件）===')
for c in classes:
    if c in hits:
        r = examples[c]
        print(f"{cnt[c]:4}  {c:30} color={r['color']} bg={r['bgColor']} op={r['opTotal']} ratio={r['ratio']}")
        print(f"        -> {hits[c]}")
