import re, subprocess, collections

TOP = 'E:/Heartflow'
CSS = 'E:/Heartflow/heartflow/project/frontend/src/assets/design-tokens.css'

def git(*args):
    return subprocess.run(['git'] + list(args), cwd=TOP, capture_output=True, text=True).stdout

# ---- 解析 design-tokens.css :root，令牌 → 规范 rgba/hex 值 ----
def canon_rgba(inner):
    p = [float(x.strip()) for x in inner.split(',')]
    a = p[3] if len(p) > 3 else 1.0
    return 'rgba(%g,%g,%g,%g)' % (p[0], p[1], p[2], a)

def canon_hex(h):
    h = h.lower()
    if len(h) == 4:
        return '#' + h[1]*2 + h[2]*2 + h[3]*2
    return h

TOKEN_VAL = {}
scope = 'root'
for line in open(CSS, encoding='utf-8'):
    t = line.strip()
    if t.startswith('/*') or t.startswith('*'):
        continue
    sel = re.match(r'^\s*([^{}]+?)\s*\{', line)
    if sel:
        s = sel.group(1).strip()
        if re.search(r'data-bg\s*=\s*["\']?light', s, re.I):
            scope = 'light'
        elif re.match(r'^:root\b', s):
            scope = 'root'
        else:
            scope = 'other'
        continue
    m = re.search(r'(--[A-Za-z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*;', line)
    if not m:
        continue
    if scope == 'light':
        continue  # 只收深底段，与脚本一致
    name, val = m.group(1), m.group(2)
    if val.startswith('#'):
        TOKEN_VAL[name] = canon_hex(val)
    else:
        inner = val[val.index('(')+1:val.rindex(')')]
        TOKEN_VAL[name] = canon_rgba(inner)

# ---- 解析 diff，逐 hunk 比对 ----
RGBA_ANY = re.compile(r'rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*(?:,\s*([0-9.]+)\s*)?\)', re.I)
VAR = re.compile(r'var\((--[A-Za-z0-9_-]+)\)')

def strip_color(s):
    """括号感知地剥离 rgba(...) 与 var(--token)，用于纯度比对"""
    out = []
    i = 0
    while i < len(s):
        if s[i:i+5].lower() == 'rgba(' or s[i:i+4].lower() == 'rgb(':
            depth = 0
            j = i
            while j < len(s):
                if s[j] == '(':
                    depth += 1
                elif s[j] == ')':
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            out.append('\x00')
            i = j + 1
        elif s[i:i+4] == 'var(':
            depth = 0
            j = i
            while j < len(s):
                if s[j] == '(':
                    depth += 1
                elif s[j] == ')':
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            out.append('\x00')
            i = j + 1
        else:
            out.append(s[i])
            i += 1
    return ''.join(out)

myfiles = [l.strip() for l in open('audit/_wave14_my_files.txt', encoding='utf-8') if l.strip()]
checked = 0
conserved = 0
bad = []
for rel in myfiles:
    d = git('diff', '-U0', '--', rel)
    minus, plus = [], []
    for ln in d.splitlines():
        if ln.startswith('---') or ln.startswith('+++') or ln.startswith('@@'):
            continue
        if ln.startswith('-'):
            minus.append(ln[1:])
        elif ln.startswith('+'):
            plus.append(ln[1:])
    if not minus and not plus:
        continue
    if len(minus) != len(plus):
        bad.append((rel, '增删行数不等 %d/%d' % (len(minus), len(plus)), '', ''))
    n = min(len(minus), len(plus))
    for i in range(n):
        a, b = minus[i], plus[i]
        checked += 1
        # 纯度：剥离颜色后两行文本应完全一致
        if strip_color(a) != strip_color(b):
            bad.append((rel, '纯度不符', a, b))
            continue
        # 值守恒：被移除的 rgba 多重集 == 被新增的 var(--token) 值多重集
        def canon_m(m):
            r, g, bl = m.group(1), m.group(2), m.group(3)
            al = m.group(4) if m.group(4) else '1'
            return canon_rgba('%s,%s,%s,%s' % (r, g, bl, al))
        a_rg = [canon_m(m) for m in RGBA_ANY.finditer(a)]
        b_rg = [canon_m(m) for m in RGBA_ANY.finditer(b)]
        # 移除的 rgba（a 有 b 无，多重集差）
        removed = a_rg[:]
        for v in b_rg:
            if v in removed:
                removed.remove(v)
        a_vars = [m.group(1) for m in VAR.finditer(a)]
        b_vars = [m.group(1) for m in VAR.finditer(b)]
        added = b_vars[:]
        for v in a_vars:
            if v in added:
                added.remove(v)
        if not added and not removed:
            conserved += 1  # 该行颜色在两侧都存在（纯纯度变更已核验）
            continue
        # added 的令牌值多重集
        added_vals = []
        undef = []
        for t in added:
            if t in TOKEN_VAL:
                added_vals.append(TOKEN_VAL[t])
            else:
                undef.append(t)
        if undef:
            bad.append((rel, '令牌无定义 %s' % ','.join(undef), a, b))
            continue
        if sorted(added_vals) == sorted(removed):
            conserved += 1
        else:
            bad.append((rel, '值不守恒 移除=%s 新增=%s' % (removed, added_vals), a, b))

print('发生替换的行：%d ；其中值守恒：%d' % (checked, conserved))
if bad:
    print('❌ 异常 %d 处：' % len(bad))
    for rel, why, a, b in bad[:20]:
        print('   [%s] %s' % (rel, why))
        print('     -', a)
        print('     +', b)
else:
    print('✅ 全部通过（值守恒 + 纯度）')
