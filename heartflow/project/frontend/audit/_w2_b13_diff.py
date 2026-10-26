import json, os
from collections import defaultdict

AUD = 'E:/Heartflow/heartflow/project/frontend/audit/'

def load(p):
    try: return json.load(open(AUD + p))
    except Exception as e:
        print(f"!! cannot load {p}: {e}"); return None

deep_b = load('_w2_b13_deep_before.json')
deep_a = load('ui_probe_deep_v5.json')          # after deep (overwritten by probe)
light_b = load('_w2_b13_light_before.json')
light_a = load('_w2_b13_light_after.json')

def failcount(data):
    d = defaultdict(int)
    if not data: return d
    for route, arr in data.items():
        for r in arr:
            if r.get('wcagFail'):
                d[f"{route}|{r['cls']}"] += 1
    return d

db = failcount(deep_b); da = failcount(deep_a)
lb = failcount(light_b); la = failcount(light_a)

targets = [('anchor','atl-empty'), ('time-corridor','otd-chip')]

print("================= 深底 DEEP 定向核对（我方 2 选择器） =================")
for rt, cls in targets:
    k = f"{rt}|{cls}"
    print(f"  {k:30} before={db.get(k,0)}  after={da.get(k,0)}  -> {'OK 归零' if db.get(k,0)>0 and da.get(k,0)==0 else ('保持0' if db.get(k,0)==0 and da.get(k,0)==0 else '⚠ 异常')}")

print("\n================= 浅底 LIGHT 定向核对（我方 2 选择器，应 0->0 无退化） =================")
for rt, cls in targets:
    k = f"{rt}|{cls}"
    print(f"  {k:30} before={lb.get(k,0)}  after={la.get(k,0)}  -> {'零退化' if lb.get(k,0)==0 and la.get(k,0)==0 else '⚠ 浅底变化'}")

print("\n================= 深底全局退化扫描（after 比 before 失败增加的 key） =================")
keys = set(db) | set(da)
regress = [(k, db.get(k,0), da.get(k,0)) for k in sorted(keys) if da.get(k,0) > db.get(k,0)]
if regress:
    for k,b,a in regress:
        print(f"  ⚠ {k:40} {b} -> {a}  (+{a-b})")
else:
    print("  (无退化)")

print("\n================= 浅底全局退化扫描 =================")
keys = set(lb) | set(la)
regress_l = [(k, lb.get(k,0), la.get(k,0)) for k in sorted(keys) if la.get(k,0) > lb.get(k,0)]
if regress_l:
    for k,b,a in regress_l:
        print(f"  ⚠ {k:40} {b} -> {a}  (+{a-b})")
else:
    print("  (无退化)")

print(f"\n深底总失败: before={sum(db.values())} after={sum(da.values())}")
print(f"浅底总失败: before={sum(lb.values())} after={sum(la.values())}")
