import json, collections, os

AUD = 'E:/Heartflow/heartflow/project/frontend/audit/'

def load(p):
    try:
        return json.load(open(AUD + p, encoding='utf-8'))
    except Exception as e:
        print(f"!! cannot load {p}: {e}")
        return None

deep = load('ui_probe_deep_v5.json')
light = load('_w2_b14_light_before.json')
dsc = load('ui_probe_deep_v5_scope.json') or {}
lsc = load('_w2_b14_light_before_scope.json') or {}

def attr(route, item, scope_map):
    sm = scope_map.get(route) or {}
    f = sm.get(item.get('scope'))
    if not f:
        return None
    return os.path.basename(f)

TARGETS = ['AlmanacGlossaryPanel.vue', 'SolarTermPanel.vue']

for data, scope_map, tag in [(deep, dsc, 'DEEP'), (light, lsc, 'LIGHT')]:
    print('=' * 70)
    print('###', tag)
    byfile = collections.Counter()
    detail = collections.defaultdict(list)
    for route, items in (data or {}).items():
        for it in items:
            if not it.get('wcagFail'):
                continue
            fn = attr(route, it, scope_map)
            if not fn:
                continue
            byfile[fn] += 1
            detail[fn].append((route, it.get('cls'), it.get('ratio'), it.get('need'),
                               it.get('color'), it.get('opSelf'), it.get('bgColor'), it.get('fontSize')))
    for t in TARGETS:
        n = byfile.get(t, 0)
        print(f'\n--- {t}: {n} failures ---')
        agg = collections.Counter((r[0], r[1]) for r in detail[t])
        for (route, cls), c in sorted(agg.items()):
            sample = next(r for r in detail[t] if r[0] == route and r[1] == cls)
            print(f'   {route}|{cls:16} x{c:<3} ratio={sample[2]} need={sample[3]} '
                  f'color={sample[4]} op={sample[5]} bg={sample[6]} fs={sample[7]}')
    print('\n--- 本批目标文件之外的 top10（勿动）---')
    for fn, c in byfile.most_common(12):
        if fn not in TARGETS:
            print(f'   {fn}: {c}')
