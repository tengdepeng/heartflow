import os, re, subprocess, collections

SRC = 'E:/Heartflow/heartflow/project/frontend/src'
TOP = 'E:/Heartflow'

# git status（他人并发：untracked + modified）
raw = subprocess.run(['git','status','--porcelain'], cwd=TOP, capture_output=True, text=True).stdout
untracked, modified = set(), set()
for line in raw.splitlines():
    if len(line) < 4: continue
    code = line[:2]; p = line[3:].strip()
    if code == '??': untracked.add(p)
    elif code.strip() != '': modified.add(p)

def others(frel):
    repo = 'heartflow/project/frontend/src/' + frel
    return repo in untracked or repo in modified

WHITE_A = {0.02:1,0.04:2,0.05:3,0.06:4,0.07:5,0.08:6,0.1:7,0.12:8,0.14:9,0.4:10,0.55:11,0.7:12}
BLACK_A = {0.06:1,0.08:2,0.12:3,0.15:4,0.16:5,0.18:6,0.2:7,0.25:8,0.3:9,0.35:10,0.4:11,0.5:12,0.6:13}

RGBA = re.compile(r'rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*(?:,\s*([0-9.]+)\s*)?\)', re.I)
SHADOW = re.compile(r'\bbox-shadow\s*:|drop-shadow\s*\(')

# 分类计数
cat = collections.Counter()           # 主要类别
alpha_white = collections.Counter()   # 白叠加的 α 分布（不在刻度）
alpha_black = collections.Counter()   # 黑叠加的 α 分布（不在刻度）
in_scale_not_shadow_mine = []         # 可安全转、非他人文件
samples = collections.defaultdict(list)

def near(v, dct):
    try: return dct.get(round(float(v),4))
    except: return None

for root,_,files in os.walk(SRC):
    for fn in files:
        if not fn.endswith(('.vue','.css')): continue
        fp = os.path.join(root,fn)
        frel = os.path.relpath(fp, SRC).replace('\\','/')
        if frel == 'assets/design-tokens.css': continue
        try: lines = open(fp, encoding='utf-8').read().split('\n')
        except: continue
        for ln in lines:
            for m in RGBA.finditer(ln):
                r,g,b = m.group(1),m.group(2),m.group(3)
                a = m.group(4) if m.group(4) is not None else '1'
                try:
                    ri,gi,bi = int(round(float(r))),int(round(float(g))),int(round(float(b)))
                    af = round(float(a),4)
                except: continue
                if (ri,gi,bi) == (255,255,255):
                    base='white'
                elif (ri,gi,bi) == (0,0,0):
                    base='black'
                else:
                    continue
                in_shadow = bool(SHADOW.search(ln))
                mine = not others(frel)
                tok = near(af, WHITE_A if base=='white' else BLACK_A)
                if tok is not None:
                    # α 在刻度内
                    if in_shadow:
                        cat['in_scale__shadow_keep'] += 1
                    elif not mine:
                        cat['in_scale__others_file'] += 1
                    else:
                        cat['in_scale__convertible'] += 1
                        in_scale_not_shadow_mine.append((frel, base, af, tok, ln.strip()[:120]))
                else:
                    # α 不在刻度内
                    if base=='white': alpha_white[af]+=1
                    else: alpha_black[af]+=1
                    if in_shadow: cat['off_scale__shadow'] += 1
                    elif not mine: cat['off_scale__others'] += 1
                    else: cat['off_scale__mine'] += 1

print('=== 主分类（白/黑叠加 1323 处）===')
for k,v in cat.most_common():
    print('  %-28s %4d' % (k,v))
print('  ---- 合计 %d ----' % sum(cat.values()))
print()
print('=== 可安全转（α在刻度 & 非投影 & 非他人文件）：%d 处 ===' % len(in_scale_not_shadow_mine))
for s in in_scale_not_shadow_mine[:8]:
    print('   ', s[0], '|', s[1], 'α=',s[2],'→ token', s[3], '|', s[4])
print()
print('=== 白叠加 α 不在刻度的分布（top 15）===')
for a,c in alpha_white.most_common(15):
    print('   white α=%.4f : %d' % (a,c))
print('=== 黑叠加 α 不在刻度的分布（top 15）===')
for a,c in alpha_black.most_common(15):
    print('   black α=%.4f : %d' % (a,c))
print()
print('=== 白叠加 α 不在刻度 总计 %d 处，黑 %d 处 ===' % (sum(alpha_white.values()), sum(alpha_black.values())))
