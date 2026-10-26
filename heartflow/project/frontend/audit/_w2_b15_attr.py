import json, subprocess, os, collections, re

ROOT = 'E:/Heartflow/heartflow/project/frontend'
SRC = os.path.join(ROOT, 'src')
PROBE = os.path.join(ROOT, 'audit', 'ui_probe_deep_v5.json')

# dirty 集合（绝对路径）
out = subprocess.run(['git', '-C', 'E:/Heartflow', 'status', '--porcelain'],
                     capture_output=True, text=True).stdout
dirty = set()
for line in out.splitlines():
    parts = line.split()
    if not parts:
        continue
    f = parts[-1]
    if f.endswith('.vue'):
        dirty.add(os.path.abspath(os.path.join('E:/Heartflow', f)))

# 加载探针
d = json.load(open(PROBE, encoding='utf-8'))
fails = collections.Counter()
for r, items in d.items():
    for it in items:
        if it.get('wcagFail'):
            fails[(r, it.get('cls') or '')] += 1

ANON = {'span', 'div', 'p', 'a', 'button', 'label', 'small', 'em', 'strong',
        'li', 'td', 'th', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol',
        'section', 'article', 'header', 'footer', 'nav', 'main', 'i', 'b'}

def grep_owner(cls):
    if not cls or cls in ANON:
        return None
    pat = r'\.' + re.escape(cls) + r'([^a-zA-Z0-9_-]|$)'
    r = subprocess.run(['grep', '-rlE', pat, SRC, '--include=*.vue'],
                       capture_output=True, text=True)
    files = [os.path.abspath(x) for x in r.stdout.splitlines() if x]
    if len(files) == 1:
        return files[0]
    return None  # NONE 或 AMBIG

owner_fail = collections.Counter()
owner_cls = collections.defaultdict(list)
anon_skip = collections.Counter()
amb_skip = collections.Counter()
for (r, cl), n in fails.items():
    o = grep_owner(cl)
    if o is None:
        if cl in ANON:
            anon_skip[(r, cl)] += n
        else:
            amb_skip[(r, cl)] += n
        continue
    if o in dirty:
        continue
    owner_fail[o] += n
    owner_cls[o].append((r, cl, n))

print('=== CLEAN 文件深底失败聚合（按文件，top 40）===')
for f, n in owner_fail.most_common(40):
    rel = os.path.relpath(f, ROOT)
    clsids = sorted(set((rr, cc) for rr, cc, _ in owner_cls[f]))
    print(f'  {n:4}  {rel}   ({len(clsids)} cls)')
print()
print('=== 匿名 cls 跳过（span 等，需 scope 辅助，本批不处理）top 12 ===')
for (r, cl), n in anon_skip.most_common(12):
    print(f'   {r}|{cl} = {n}')
print()
print('=== AMBIG（多定义）跳过 top 15 ===')
for (r, cl), n in amb_skip.most_common(15):
    print(f'   {r}|{cl} = {n}')
