import json, os, re, subprocess
from collections import defaultdict

ROOT = 'E:/Heartflow/heartflow/project/frontend/'
SRC = ROOT + 'src/'
AUD = ROOT + 'audit/'

def load(p):
    try: return json.load(open(AUD + p))
    except Exception as e: return None

deep = load('_w2_b11_deep_before.json') or load('ui_probe_deep_v5.json')
light = load('_w2_b11_light_before.json')

# ---- 实时 DIRTY 集合（修正分隔符）----
out = subprocess.check_output(['git','-C','E:/Heartflow','status','--porcelain'], text=True)
dirty = set()
for line in out.splitlines():
    f = line[3:].strip()
    if f.startswith('heartflow/project/frontend/src/'):
        rel = f[len('heartflow/project/frontend/src/'):].replace('/', '\\')
        if rel.endswith('.vue'):
            dirty.add(rel)
print(f"[DIRTY] {len(dirty)} 个 .vue 文件为并发脏文件（排除）")

# ---- 全部 .vue ----
allvue = []
for dp, _, fns in os.walk(SRC):
    for fn in fns:
        if fn.endswith('.vue'):
            rel = os.path.relpath(os.path.join(dp, fn), SRC).replace('/', '\\')
            allvue.append(rel)
nonDirty = [f for f in allvue if f not in dirty]
print(f"[TOTAL] {len(allvue)} .vue; 非 dirty {len(nonDirty)}")

# ---- 聚合失败类名 ----
def agg(data):
    d = defaultdict(lambda: {'n':0,'ratios':[],'colors':set(),'bg':set(),'ops':[],'routes':set()})
    for route, arr in data.items():
        for r in arr:
            if not r.get('wcagFail'): continue
            v = d[r['cls']]
            v['n']+=1
            v['ratios'].append(r['ratio'])
            v['colors'].add(r['color'])
            v['bg'].add(r['bgColor'])
            v['ops'].append(r['opTotal'])
            v['routes'].add(route)
    return d

def find_defs(cls):
    """在非 dirty .vue 中查找定义该 class 的文件，返回 (file, line) 列表"""
    res = []
    rx = re.compile(r'\.' + re.escape(cls) + r'(?=[\s{:.>,~+(])')
    for f in nonDirty:
        try: txt = open(SRC + f, encoding='utf-8', errors='ignore').read()
        except: continue
        if rx.search(txt):
            # 找到包含 color: 的行（取定义附近）
            for ln in txt.splitlines():
                if rx.search(ln) and ('color' in ln or 'background' in ln or 'border' in ln):
                    res.append((f, ln.strip()[:160]))
                    break
            else:
                res.append((f, '(class defined, no color line in same line)'))
    return res

def report(data, label):
    d = agg(data)
    rows = sorted(d.items(), key=lambda kv:-kv[1]['n'])
    print(f"\n================= {label} ({len(d)} 失败类) =================")
    for k,v in rows[:60]:
        rs = sorted(set(round(x,2) for x in v['ratios']))
        defs = find_defs(k)
        if not defs: continue   # 只关心非 dirty 可改的
        print(f"{v['n']:4}  {k:28} ratio={rs} op={round(min(v['ops']),2)}-{round(max(v['ops']),2)} routes={sorted(v['routes'])}")
        print(f"        color={sorted(v['colors'])[:2]} bg={sorted(v['bg'])[:2]}")
        for f, ln in defs[:4]:
            print(f"          @ {f}  ::  {ln}")

report(deep, 'DEEP before (深底) — 非 dirty 候选')
report(light, 'LIGHT before (浅底) — 非 dirty 候选')
