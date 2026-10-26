import re, subprocess, sys
from collections import Counter

REPO = 'E:/Heartflow'
SRC_PREFIX = 'heartflow/project/frontend/src/'

TIERS = {'xs':100,'sm':150,'md':200,'lg':250,'xl':300,'2xl':400,'3xl':600}
TOKEN_EXPR_RE = re.compile(
    r'calc\(\s*var\(--hf-motion-([a-z0-9]+)\)\s*([+-])\s*(\d+)ms\s*\)'
    r'|var\(--hf-motion-([a-z0-9]+)\)'
    r'|var\(--hf-duration-([a-z0-9]+)(?:,\s*(\d+)ms)?\s*\)')
DUR_RE = re.compile(r'(?<![\w.])(-?\d*\.?\d+)(ms|s)\b')
MOTION_TOKEN_RE = re.compile(r'var\(--hf-motion-[a-z0-9]+\)')

def to_ms(num, unit):
    n = float(num)
    return round(n * 1000) if unit == 's' else round(n)

def canonical(text):
    def tok(m):
        if m.group(1) is not None:
            base = TIERS[m.group(1)]
            d = int(m.group(3))
            return '@%d@' % (base - d if m.group(2) == '-' else base + d)
        if m.group(4) is not None:
            return '@%d@' % TIERS[m.group(4)]
        if m.group(5) is not None:
            return '@%d@' % (int(m.group(6)) if m.group(6) is not None else TIERS[m.group(5)])
        return m.group(0)
    out = TOKEN_EXPR_RE.sub(tok, text)
    out = DUR_RE.sub(lambda m: '@%d@' % to_ms(m.group(1), m.group(2)), out)
    return out

def motion_segments(line):
    """把行按 ; 切成声明段，返回动效声明段的 canonical 列表"""
    segs = []
    for part in line.split(';'):
        if re.search(r'(?:^|[;{\s])(?:-webkit-)?(?:transition|animation)(?:-duration|-delay)?\s*:', part):
            segs.append(canonical(part))
    return segs

# ---- 取 diff（unified=0）----
raw = subprocess.run(['git', 'diff', '--unified=0', '--', SRC_PREFIX],
                     capture_output=True, text=True, cwd=REPO).stdout

files = {}
cur = None
old_ln = new_ln = 0
for line in raw.split('\n'):
    if line.startswith('diff --git'):
        m = re.match(r'diff --git a/(\S+) b/(\S+)', line)
        cur = m.group(2)
        files[cur] = {'old': {}, 'new': {}}
        continue
    if cur is None:
        continue
    m = re.match(r'@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@', line)
    if m:
        old_ln = int(m.group(1)); new_ln = int(m.group(3))
        continue
    if line.startswith('-') and not line.startswith('---'):
        files[cur]['old'][old_ln] = line[1:]
        old_ln += 1
    elif line.startswith('+') and not line.startswith('+++'):
        files[cur]['new'][new_ln] = line[1:]
        new_ln += 1
    elif line.startswith(' '):
        old_ln += 1; new_ln += 1

my_lines = 0
conserved = 0
failures = []
my_files = set()
net_tokens = Counter()
for path, d in sorted(files.items()):
    if not path.startswith(SRC_PREFIX):
        continue
    olds, news = d['old'], d['new']
    for ln in sorted(set(olds) & set(news)):
        o, n = olds[ln].rstrip('\r'), news[ln].rstrip('\r')
        net_motion = len(MOTION_TOKEN_RE.findall(n)) - len(MOTION_TOKEN_RE.findall(o))
        if net_motion <= 0:
            continue  # 非我方行（他人纯颜色改动等）
        my_lines += 1
        my_files.add(path)
        # 我方行：动效声明段必须值守恒（段数对齐后逐段 canonical 比对）
        so, sn = motion_segments(o), motion_segments(n)
        ok = len(so) == len(sn) and all(a == b for a, b in zip(so, sn))
        if ok:
            conserved += 1
        else:
            failures.append((path, ln, o, n, so, sn))
        for t in MOTION_TOKEN_RE.findall(n):
            net_tokens[t] += 1
        for t in MOTION_TOKEN_RE.findall(o):
            net_tokens[t] -= 1

print('我方改动行: %d（动效段守恒 %d）' % (my_lines, conserved))
print('我方文件数: %d' % len(my_files))
if failures:
    print('!! 值守恒失败 %d 行:' % len(failures))
    for path, ln, o, n, so, sn in failures[:20]:
        print('  %s:%d' % (path, ln))
        print('    - %s' % o.strip()[:140])
        print('    + %s' % n.strip()[:140])
        for a, b in zip(so, sn):
            if a != b:
                print('    段差异: %r' % a[:100])
                print('           %r' % b[:100])

bad = {k: v for k, v in net_tokens.items() if v > 0 and not k.startswith('var(--hf-motion-')}
print('净引入动效令牌引用总数: %d' % sum(v for v in net_tokens.values() if v > 0))
print('净引入非动效令牌: %s' % (bad or '无'))

brace_fail = []
line_fail = []
mixed_eol = []
for path in sorted(my_files):
    old = subprocess.run(['git', 'show', 'HEAD:' + path], capture_output=True, cwd=REPO).stdout.decode('utf8', 'replace')
    with open(REPO + '/' + path, 'rb') as fh:
        new = fh.read().decode('utf8', 'replace')
    if old.count('{') != new.count('{') or old.count('}') != new.count('}'):
        brace_fail.append(path)
    if old.count('\n') != new.count('\n'):
        line_fail.append(path)
    # 行尾形态一致性：文件内不得混用 CRLF/LF（脚本只按 \n 切分，\r 原样保留；
    # 若改写破坏了行尾，必出现混合形态）。统一 CRLF 或统一 LF 均合法。
    n_lf = new.count('\n')
    n_crlf = new.count('\r\n')
    if n_crlf != 0 and n_crlf != n_lf:
        mixed_eol.append((path, n_crlf, n_lf))
print('花括号不配对文件: %s' % (brace_fail or '无'))
print('行数变化文件: %s' % (line_fail or '无'))
print('行尾混合形态文件: %s' % (mixed_eol or '无'))

# numstat 佐证：我方 70 文件的增行总数应等于我方改动行数（每行一增一删）。
# ⚠️ 用 --diff-algorithm=minimal：默认 Myers 会把夹在改动间的未改行（如 `}`）
#    也纳入 -/+ 对 ⇒ numstat 虚高（Scar/EntranceHall/StudyRoom 各 +1，实测 patience/minimal 均为准）。
raw2 = subprocess.run(['git', 'diff', '--diff-algorithm=minimal', '--numstat', '--'] + sorted(my_files),
                      capture_output=True, text=True, cwd=REPO).stdout
add_sum = 0
del_sum = 0
for line in raw2.split('\n'):
    parts = line.split('\t')
    if len(parts) >= 2 and parts[0].isdigit():
        add_sum += int(parts[0]); del_sum += int(parts[1])
print('numstat 增/删行总数: %d / %d（期望 %d / %d）' % (add_sum, del_sum, my_lines, my_lines))

ok = (not failures and not bad and not brace_fail and not line_fail and not mixed_eol
      and add_sum == my_lines and del_sum == my_lines)
print('结论: %s' % ('PASS' if ok else 'FAIL'))
sys.exit(0 if ok else 1)
