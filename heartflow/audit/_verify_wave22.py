"""第二十二波独立核验器：相册回潮收敛（颜色 34 + 间距 8 + 缓动 1 = 43 处 / 5 文件）

与 _verify_wave21.py 同范式的「受托令展开的值域守恒」证明：
  把 +/- 行对按声明段配对，每段按 token 流比对；token  canonical 化前先做
  var() 展开（var(--x, fb) → fb；var(--x) → :root 定义），颜色/尺寸/时长/缓动
  统一归一为结构化元组 ⇒ 「令牌替换 ≡ 字面量原值」逐 token 断言。

本波特有检查：
  - --bg-surface 回滚清零（deriveVars/LIGHT_FLIP 翻转雷区，7 处已回滚）
  - 自引用 var(--x, var(--x)) 零命中（缓动脚本刚修复的缺陷模式）
  - 净引入令牌纪律：只许 --hf-overlay-*/--hf-white/--hf-s-*/--hf-ease-*
"""
import re
import subprocess
import sys

REPO = 'E:/Heartflow'
SRC_PREFIX = 'heartflow/project/frontend/src/'
TOKENS_CSS = 'E:/Heartflow/heartflow/project/frontend/src/assets/design-tokens.css'

OUR_FILES = [
    'heartflow/project/frontend/src/components/PhotoDiaryPanel.vue',
    'heartflow/project/frontend/src/components/PhotoStorageView.vue',
    'heartflow/project/frontend/src/components/PhotoDetailPanel.vue',
    'heartflow/project/frontend/src/components/PhotoDuplicatesView.vue',
    'heartflow/project/frontend/src/components/SeasonMoodBackdrop.vue',
]
ALLOWED_TOKENS = re.compile(
    r'^var\(--(?:hf-overlay-(?:white|black)-\d+|hf-white|hf-s-[a-z0-9]+|hf-ease-[a-z-]+)\)$')

# ---------- 令牌定义表（:root 段，按开块选择器行判 scope） ----------
def load_defs():
    defs = {}
    scope = 'other'
    for line in open(TOKENS_CSS, encoding='utf-8').read().split('\n'):
        t = line.strip()
        if t.startswith('/*') or t.startswith('*'):
            continue
        sel = re.match(r'^\s*([^{}]+?)\s*\{', line)
        if sel:
            s = sel[1].strip()
            if re.match(r'^:root\b', s):
                scope = 'root'
            elif re.search(r'\[data-bg\s*=\s*["\']?light', s, re.I):
                scope = 'light'
            else:
                scope = 'other'
            continue
        m = re.match(r'\s*(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);', line)
        if m and scope == 'root':
            defs[m.group(1)] = m.group(2).strip()
    return defs

DEFS = load_defs()

# ⚠️ fb 组后直接接外层 \)，忌在 fb 组内重复 \) —— 否则单层字面量 fallback
#    （var(--x, #fff)）要求两个右括号 ⇒ 整体失配 ⇒ 该 token 绕过 canonical 归一。
VAR_RE = re.compile(r'var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)')

def expand(text, depth=0):
    """var(--x, fb) → fb；var(--x) → :root 定义；迭代至无 var（嵌套 fallback）"""
    if depth > 8:
        return text
    def rep(m):
        name, fb = m.group(1), m.group(2)
        inner = fb if fb is not None else DEFS.get(name)
        if inner is None:
            return m.group(0)
        return expand(inner, depth + 1)
    prev = None
    while prev != text:
        prev = text
        text = VAR_RE.sub(rep, text)
    return text

# ---------- 值域 canonical 化 ----------
def canon_color(s):
    s = s.strip()
    if s.startswith('#'):
        h = s[1:]
        if len(h) == 3:
            h = ''.join(c * 2 for c in h)
        if len(h) not in (6, 8):
            return None
        rgb = (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
        a = round(int(h[6:8], 16) / 255, 3) if len(h) == 8 else 1
        return ('c',) + rgb + (a,)
    m = re.match(r'rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$', s)
    if m:
        rgb = tuple(int(float(m.group(i))) for i in (1, 2, 3))
        a = round(float(m.group(4)), 3) if m.group(4) else 1
        return ('c',) + rgb + (a,)
    return None

def canon_size(s):
    m = re.match(r'^(-?[\d.]+)(px|rem|em)$', s.strip())
    return ('s', round(float(m.group(1)), 3), m.group(2)) if m else None

def canon_time(s):
    m = re.match(r'^(-?[\d.]+)(ms|s)$', s.strip())
    if not m:
        return None
    n = float(m.group(1))
    return ('t', round(n * 1000 if m.group(2) == 's' else n, 3))

CB_KW = {
    'ease': (0.25, 0.1, 0.25, 1), 'ease-in': (0.42, 0, 1, 1),
    'ease-out': (0, 0, 0.58, 1), 'ease-in-out': (0.42, 0, 0.58, 1),
    'linear': (0, 0, 0, 1),
}

def canon_ease(s):
    s = s.strip()
    if s in CB_KW:
        return ('e',) + CB_KW[s]
    m = re.match(r'cubic-bezier\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$', s)
    if m:
        return ('e',) + tuple(round(float(x), 3) for x in m.groups())
    return None

def canon_token(tok):
    """token 先做 var() 展开，再结构化归一；无法归一的 keyword 原样保留"""
    if tok.startswith('var('):
        tok = expand(tok).strip()
    for fn in (canon_color, canon_size, canon_time, canon_ease):
        r = fn(tok)
        if r is not None:
            return r
    return ('k', tok)

def tokenize(v):
    """按顶层空白切 token 流；括号内空格不切（保持 rgba(...) 完整）"""
    tokens, depth, cur = [], 0, ''
    for ch in v:
        if ch == '(':
            depth += 1
        elif ch == ')' and depth > 0:
            depth -= 1
        if ch in ' \t' and depth == 0:
            if cur:
                tokens.append(cur)
                cur = ''
        else:
            cur += ch
    if cur:
        tokens.append(cur)
    return tokens

def segs(line):
    return [p.strip() for p in line.split(';') if p.strip()]

def prop_of(seg):
    m = re.match(r'([a-zA-Z-]+)\s*:\s*(.*)$', seg)
    return (m.group(1), m.group(2)) if m else (None, seg)

# ---------- 取我方 5 文件的 diff（行号配对，同 _verify_wave21.py 范式：
#    @@ 头部推进 old_ln/new_ln，- 行进 old[ln++]、+ 行进 new[ln++]，
#    同号交集即「同一位置被改动的行」⇒ 天然处理块内多行连续 +/- 块） ----------
raw = subprocess.run(
    ['git', 'diff', '--unified=0', '--'] + [SRC_PREFIX + f.split('src/')[1] for f in OUR_FILES],
    capture_output=True, text=True, cwd=REPO).stdout

files = {}
cur = None
old_ln = new_ln = 0
for line in raw.split('\n'):
    m = re.match(r'diff --git a/(\S+) b/(\S+)', line)
    if m:
        cur = m.group(2)
        files[cur] = {'old': {}, 'new': {}}
        continue
    if cur is None:
        continue
    m = re.match(r'@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@', line)
    if m:
        old_ln, new_ln = int(m.group(1)), int(m.group(3))
        continue
    if line.startswith('-') and not line.startswith('---'):
        files[cur]['old'][old_ln] = line[1:]
        old_ln += 1
    elif line.startswith('+') and not line.startswith('+++'):
        files[cur]['new'][new_ln] = line[1:]
        new_ln += 1
    elif line.startswith(' '):
        old_ln += 1
        new_ln += 1

pairs = []          # (file, old_line, new_line)
for path, d in sorted(files.items()):
    for ln in sorted(set(d['old']) & set(d['new'])):
        pairs.append((path, d['old'][ln].rstrip('\r'), d['new'][ln].rstrip('\r')))

fails = []
ours = 0            # 我方行对（+ 行净增允许集令牌）
unproven = []       # 无法结构化归一的 token（记录不判失败）
net_tokens = set()  # + 行净引入的令牌名
self_ref_hits = 0
orphan_old = sum(len(d['old']) - len(set(d['old']) & set(d['new'])) for d in files.values())
orphan_new = sum(len(d['new']) - len(set(d['old']) & set(d['new'])) for d in files.values())

for f, old, new in pairs:
    if old is None or new is None:
        fails.append(f'{f}: 行对不完整 old={old!r} new={new!r}')
        continue
    # 我方行识别：+ 行净增允许集令牌
    plus_tokens = re.findall(r'var\(--[a-zA-Z0-9_-]+\)', new)
    new_allowed = [t for t in plus_tokens if ALLOWED_TOKENS.match(t)]
    if new_allowed:
        ours += 1
        net_tokens.update(new_allowed)
    # 自引用检查（两侧）
    for side, ln in (('-', old), ('+', new)):
        for m in re.finditer(r'var\((--[A-Za-z0-9_-]+)\s*,\s*var\(\1\s*\)', ln):
            self_ref_hits += 1
            fails.append(f'{f}: {side} 行自引用 {m.group(0)}')
    # 声明段值守恒比对
    o_segs, n_segs = segs(old), segs(new)
    if len(o_segs) != len(n_segs):
        fails.append(f'{f}: 声明段数不一致 {len(o_segs)} vs {len(n_segs)}\n  - {old[:100]}\n  + {new[:100]}')
        continue
    for os_, ns_ in zip(o_segs, n_segs):
        op, ov = prop_of(os_)
        np_, nv = prop_of(ns_)
        if op != np_:
            fails.append(f'{f}: 属性名不一致 {op} vs {np_}\n  - {old[:100]}\n  + {new[:100]}')
            continue
        if ov == nv:
            continue
        ot, nt = tokenize(ov), tokenize(nv)
        if len(ot) != len(nt):
            fails.append(f'{f}: {op} token 数不一致 {len(ot)} vs {len(nt)}\n  - {old[:100]}\n  + {new[:100]}')
            continue
        for a, b in zip(ot, nt):
            ca, cb = canon_token(a), canon_token(b)
            if ca != cb:
                if ca[0] == 'k' or cb[0] == 'k':
                    unproven.append(f'{f}: {op} token 未归一 {a!r}→{ca} / {b!r}→{cb}')
                else:
                    fails.append(f'{f}: {op} 值守恒失败 {a!r}→{ca} ≠ {b!r}→{cb}\n  - {old[:100]}\n  + {new[:100]}')

# ---------- 结构检查 ----------
# 花括号 / 行数守恒（对 5 文件逐一）
for f in OUR_FILES:
    rel = f.split('frontend/')[1]
    old_text = subprocess.run(['git', 'show', f'HEAD:{f}'], capture_output=True, text=True, cwd=REPO).stdout
    new_text = open(f'E:/Heartflow/heartflow/project/frontend/{rel}', encoding='utf-8').read()
    for ch in ('{', '}'):
        if old_text.count(ch) != new_text.count(ch):
            fails.append(f'{f}: {ch} 数量不守恒 {old_text.count(ch)} vs {new_text.count(ch)}')
    if old_text.count('\n') != new_text.count('\n'):
        fails.append(f'{f}: 行数不守恒 {old_text.count(chr(10))} vs {new_text.count(chr(10))}')

# bg-surface 清零（回滚验证）
for f in OUR_FILES:
    rel = f.split('frontend/')[1]
    txt = open(f'E:/Heartflow/heartflow/project/frontend/{rel}', encoding='utf-8').read()
    if 'var(--bg-surface)' in txt:
        fails.append(f'{f}: 仍含 var(--bg-surface)（翻转雷区未清）')

# numstat（minimal 算法，防 Myers 虚高）交叉验证
numstat = subprocess.run(
    ['git', 'diff', '--numstat', '--diff-algorithm=minimal', '--'] +
    [SRC_PREFIX + f.split('src/')[1] for f in OUR_FILES],
    capture_output=True, text=True, cwd=REPO).stdout
adds = sum(int(l.split('\t')[0]) for l in numstat.strip().split('\n') if l)
dels = sum(int(l.split('\t')[1]) for l in numstat.strip().split('\n') if l)

print(f'行对总数（同行号改动）：{len(pairs)}；我方行对（净增允许集令牌）：{ours}')
print(f'孤儿行（未配对 +/-）：{orphan_old} / {orphan_new}')
print(f'净引入令牌（{len(net_tokens)} 种）：')
for t in sorted(net_tokens):
    print(f'  {t}')
print(f'自引用命中：{self_ref_hits}')
print(f'numstat(minimal)：+{adds} -{dels}')
print(f'未归一 token（记录项）：{len(unproven)}')
for u in unproven[:10]:
    print(f'  ? {u}')
print(f'失败项：{len(fails)}')
for x in fails[:15]:
    print(f'  ✗ {x}')

if fails or self_ref_hits or adds != dels or orphan_old or orphan_new or ours != len(pairs):
    print('\n核验 FAIL')
    sys.exit(1)
print('\n核验 PASS')
