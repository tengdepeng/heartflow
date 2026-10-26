import json
from collections import defaultdict

ROOT = 'E:/Heartflow/heartflow/project/frontend/audit/'

def load(p):
    try:
        return json.load(open(ROOT + p))
    except Exception as e:
        return None

deep = load('ui_probe_deep_v5.json')          # 第十批 before（深底）
light = load('_w2_b10_light_before.json')     # 第十批 before（浅底）

def agg(data, label):
    if data is None:
        print(f"=== {label} === 文件缺失"); return
    d = defaultdict(lambda: {'n':0,'ratios':[],'colors':set(),'bg':set(),'ops':[],'fs':set(),'routes':set()})
    for route, arr in data.items():
        for r in arr:
            if not r.get('wcagFail'): continue
            k = r['cls']
            v = d[k]
            v['n']+=1
            v['ratios'].append(r['ratio'])
            v['colors'].add(r['color'])
            v['bg'].add(r['bgColor'])
            v['ops'].append(r['opTotal'])
            v['fs'].add(r['fontSize'])
            v['routes'].add(route)
    rows = sorted(d.items(), key=lambda kv:-kv[1]['n'])
    print(f"\n=== {label} === 失败类名 {len(d)} 个")
    for k,v in rows[:70]:
        rs = sorted(set(round(x,2) for x in v['ratios']))
        print(f"{v['n']:4}  {k:30} ratio={rs} op={round(min(v['ops']),2)}-{round(max(v['ops']),2)} fs={sorted(v['fs'])}")
        print(f"        color={sorted(v['colors'])[:3]}")
        print(f"        bg={sorted(v['bg'])[:3]}  routes={sorted(v['routes'])}")

agg(deep, 'DEEP before (深底)')
agg(light, 'LIGHT before (浅底)')

# 关键模式命中检查
print("\n\n=== 关键颜色/模式命中 ===")
def scan(data, label, pred):
    if data is None: return
    hits = []
    for route, arr in data.items():
        for r in arr:
            if not r.get('wcagFail'): continue
            if pred(r): hits.append((route, r))
    print(f"-- {label}: {len(hits)} 条 --")
    for route, r in hits[:25]:
        print(f"  [{route}] {r['cls']:26} ratio={r['ratio']} op={r['opTotal']} color={r['color']} bg={r['bgColor']} t={r['text']!r}")

scan(deep, "深底 color 含 32, 20, 123 (恒深靛蓝)", lambda r:'32, 20, 123' in r['color'] or '32,20,123' in r['color'])
scan(light, "浅底 color 含 32, 20, 123", lambda r:'32, 20, 123' in r['color'] or '32,20,123' in r['color'])
scan(light, "浅底 color 含 124, 108, 240 (accent半透明)", lambda r:'124, 108, 240' in r['color'])
scan(light, "浅底 color 含 124,108,240", lambda r:'124,108,240' in r['color'])
scan(light, "浅底 bgColor 含冻结容器色 (lt/vhp/ost)", lambda r:'stat' in r['cls'])
