import json
from collections import defaultdict

AUD = 'E:/Heartflow/heartflow/project/frontend/audit/'

def load(p):
    try: return json.load(open(AUD + p))
    except Exception as e:
        print("MISS", p, e); return None

deep_b = load('_w2_b11_deep_before.json')
deep_a = load('ui_probe_deep_v5.json')
light_b = load('_w2_b11_light_before.json')
light_a = load('_w2_b11_light_after.json')

TARGET = ['agp-chip-num', 'otd-kicker', 'shp-sub']

def count_by_route(data, cls):
    d = defaultdict(int)
    if data is None: return d
    for route, arr in data.items():
        for r in arr:
            if r.get('wcagFail') and r['cls'] == cls:
                d[route] += 1
    return d

for cls in TARGET:
    db = count_by_route(deep_b, cls)
    da = count_by_route(deep_a, cls)
    lb = count_by_route(light_b, cls)
    la = count_by_route(light_a, cls)
    print(f"\n### {cls}")
    print(f"  深底 before={dict(db)} after={dict(da)}  Δ={sum(db.values())-sum(da.values())}")
    print(f"  浅底 before={dict(lb)} after={dict(la)}  Δ={sum(lb.values())-sum(la.values())}")
    if sum(da.values()) == 0 and sum(db.values()) > 0:
        print(f"  ✅ 深底 {cls} 完全消除")
    if sum(la.values()) > 0:
        print(f"  ⚠️ 浅底 {cls} 仍有 {sum(la.values())} 条失败")
