import json, collections, os, re, subprocess

AUD = 'E:/Heartflow/heartflow/project/frontend/audit/'
SRC = 'E:/Heartflow/heartflow/project/frontend/src/'

def load(p):
    try:
        return json.load(open(AUD + p, encoding='utf-8'))
    except Exception as e:
        print(f"!! cannot load {p}: {e}")
        return None

# 建立 类名 -> 定义文件 的权威映射（grep 全 src）
def build_class_map():
    m = collections.defaultdict(set)
    pat = re.compile(r'\.([a-zA-Z][\w-]*)')
    for root, dirs, files in os.walk(SRC):
        dirs[:] = [d for d in dirs if d != 'node_modules']
        for f in files:
            if not f.endswith(('.vue', '.css')):
                continue
            p = os.path.join(root, f)
            try:
                txt = open(p, encoding='utf-8', errors='ignore').read()
            except Exception:
                continue
            # 只取 CSS 规则里的类名（.xxx { 或 .xxx,）
            for mm in re.finditer(r'(^|[\s,>+~])\.([a-zA-Z][\w-]*)\s*[,{]', txt):
                m[mm.group(2)].add(os.path.relpath(p, SRC).replace('\\', '/'))
    return m

CM = build_class_map()

def owner(cls):
    if not cls or cls in ('span', 'div', 'p', 'a', 'button', 'label', 'small', 'em', 'strong', 'li', 'td', 'th', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
        return None
    files = CM.get(cls)
    if not files:
        return ('NONE', [])
    if len(files) > 1:
        return ('AMBIG', sorted(files))
    return (sorted(files)[0], [])

for data, tag in [(load('ui_probe_deep_v5.json'), 'DEEP'), (load('_w2_b14_light_before.json'), 'LIGHT')]:
    print('=' * 78)
    print('###', tag)
    groups = collections.Counter()
    for route, items in (data or {}).items():
        for it in items:
            if not it.get('wcagFail'):
                continue
            o = owner(it.get('cls'))
            if o is None:
                f = 'GENERIC'
            elif isinstance(o[0], str):
                f = o[0]
            else:
                f = f'{o[0]}{o[1]}'
            key = (route, it.get('cls'), f)
            groups[key] += 1
    # 只打印 seasonal 路由，按文件聚合
    for (route, cls, f), n in sorted(groups.items(), key=lambda x: -x[1]):
        if route != 'seasonal':
            continue
        if 'AMBIG' in f or 'NONE' in f:
            continue
        print(f'   {f:42} {cls:22} x{n}')
    print('  -- seasonal 中无法唯一定义文件的类（需人工判定）--')
    for (route, cls, f), n in sorted(groups.items(), key=lambda x: -x[1]):
        if route == 'seasonal' and ('AMBIG' in f or 'NONE' in f):
            print(f'      {f:44} {cls:22} x{n}')
