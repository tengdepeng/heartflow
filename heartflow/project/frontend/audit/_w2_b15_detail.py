import json, subprocess, os, collections, re

ROOT = 'E:/Heartflow/heartflow/project/frontend'
SRC = os.path.join(ROOT, 'src')
DEEP = os.path.join(ROOT, 'audit', 'ui_probe_deep_v5.json')
LIGHT = os.path.join(ROOT, 'audit', '_w2_b14_light_after.json')
CACHE = os.path.join(ROOT, 'audit', '_w2_b15_owner.json')

deep = json.load(open(DEEP, encoding='utf-8'))
light = json.load(open(LIGHT, encoding='utf-8'))

ANON = {'span', 'div', 'p', 'a', 'button', 'label', 'small', 'em', 'strong',
        'li', 'td', 'th', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol',
        'section', 'article', 'header', 'footer', 'nav', 'main', 'i', 'b'}

if os.path.exists(CACHE):
    owner = json.load(open(CACHE))
else:
    owner = {}

def grep_owner(cls):
    if cls in owner:
        return owner[cls]
    if not cls or cls in ANON:
        owner[cls] = None
        return None
    pat = r'\.' + re.escape(cls) + r'([^a-zA-Z0-9_-]|$)'
    r = subprocess.run(['grep', '-rlE', pat, SRC, '--include=*.vue'],
                       capture_output=True, text=True)
    files = [os.path.abspath(x) for x in r.stdout.splitlines() if x]
    res = files[0] if len(files) == 1 else None
    owner[cls] = res
    return res

# 收集所有失败 cls
allcls = set()
for d in (deep, light):
    for r, items in d.items():
        for it in items:
            if it.get('wcagFail'):
                allcls.add(it.get('cls') or '')
for cl in allcls:
    grep_owner(cl)
json.dump(owner, open(CACHE, 'w'))
print('owner 映射已缓存，条目', len(owner))

TARGETS = {
    'src/components/LifeEpochPanel.vue',
    'src/components/NoteTemplatePanel.vue',
    'src/components/BagAnalyticsPanel.vue',
    'src/components/ReadingDashboardPanel.vue',
    'src/components/CivilizationPanel.vue',
}
tset = set(os.path.abspath(os.path.join(ROOT, f)) for f in TARGETS)

# 收集目标文件失败项
rec = collections.defaultdict(lambda: {'deep': [], 'light': []})
for tag, d in (('deep', deep), ('light', light)):
    for r, items in d.items():
        for it in items:
            if not it.get('wcagFail'):
                continue
            cl = it.get('cls') or ''
            o = grep_owner(cl)
            if o in tset:
                rec[o][tag].append((r, cl, it.get('ratio'), it.get('need'),
                                    it.get('color'), it.get('opSelf'), it.get('opTotal'),
                                    it.get('bgColor'), it.get('fontSize'),
                                    repr(it.get('text'))[:30]))

for f in TARGETS:
    af = os.path.abspath(os.path.join(ROOT, f))
    print('\n' + '=' * 70)
    print('###', f, ' deep_fail=%d light_fail=%d' % (len(rec[af]['deep']), len(rec[af]['light'])))
    # 按 cls 聚合并去重样本
    seen = set()
    for r, cl, ratio, need, color, ops, opt, bg, fs, text in rec[af]['deep']:
        key = (cl, round(ratio or 0, 2), color, ops, bg)
        if key in seen:
            continue
        seen.add(key)
        print(f'  DEEP {cl:22} ratio={ratio} need={need} color={color} op={ops}/{opt} bg={bg} fs={fs} {text}')
    seen = set()
    for r, cl, ratio, need, color, ops, opt, bg, fs, text in rec[af]['light']:
        key = (cl, round(ratio or 0, 2), color, ops, bg)
        if key in seen:
            continue
        seen.add(key)
        print(f'  LITE {cl:22} ratio={ratio} need={need} color={color} op={ops}/{opt} bg={bg} fs={fs} {text}')
