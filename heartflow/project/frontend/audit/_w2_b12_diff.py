import json
AUD = 'E:/Heartflow/heartflow/project/frontend/audit/'

def load(p):
    return json.load(open(AUD + p))

def index(data):
    """route|cls -> list of records"""
    idx = {}
    for route, arr in data.items():
        for r in arr:
            key = f"{route}|{r['cls']}"
            idx.setdefault(key, []).append(r)
    return idx

before_d = index(load('_w2_b12_deep_before.json'))
after_d = index(load('ui_probe_deep_v5.json'))  # deep after overwrites this
before_l = index(load('_w2_b12_light_before.json'))
after_l = index(load('_w2_b12_light_after.json'))

TARGETS = ['time-corridor|otd-title', 'time-corridor|otd-date', 'anchor|atl-sub']

print("===== DEEP 定向核对（我方 3 选择器）=====")
for t in TARGETS:
    b = before_d.get(t, [])
    a = after_d.get(t, [])
    bfail = sum(1 for x in b if x.get('wcagFail'))
    afail = sum(1 for x in a if x.get('wcagFail'))
    print(f"  {t:32} before_fail={bfail} after_fail={afail}  delta={afail-bfail}")

print("\n===== LIGHT 定向核对（我方 3 选择器，应 0 退化）=====")
for t in TARGETS:
    b = before_l.get(t, [])
    a = after_l.get(t, [])
    bfail = sum(1 for x in b if x.get('wcagFail'))
    afail = sum(1 for x in a if x.get('wcagFail'))
    print(f"  {t:32} before_fail={bfail} after_fail={afail}  delta={afail-bfail}")

# 全局 route|cls 退化扫描（仅看 deep，新增失败）
print("\n===== DEEP 全局 route|cls 退化扫描（after 新增失败 > 0 的）=====")
allkeys = set(before_d) | set(after_d)
regress = []
for k in allkeys:
    bfail = sum(1 for x in before_d.get(k, []) if x.get('wcagFail'))
    afail = sum(1 for x in after_d.get(k, []) if x.get('wcagFail'))
    if afail > bfail:
        regress.append((k, bfail, afail))
regress.sort(key=lambda x: -(x[2]-x[1]))
print(f"  退化项（after>before）: {len(regress)}")
for k, b, a in regress[:25]:
    print(f"    {k:40} {b} -> {a}  (+{a-b})")

# 全局 route|cls 改善（我方 + 并发）
print("\n===== DEEP 全局 route|cls 改善扫描（after 减少失败 > 0 的，top）=====")
improved = []
for k in allkeys:
    bfail = sum(1 for x in before_d.get(k, []) if x.get('wcagFail'))
    afail = sum(1 for x in after_d.get(k, []) if x.get('wcagFail'))
    if afail < bfail:
        improved.append((k, bfail, afail))
improved.sort(key=lambda x: (x[1]-x[2]), reverse=True)
print(f"  改善项: {len(improved)}")
for k, b, a in improved[:25]:
    print(f"    {k:40} {b} -> {a}  ({a-b})")
