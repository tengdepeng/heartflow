"""投影域机会量化（第二十三波巡检用）：同值可映射 + legacy --shadow 消费统计。
排除他人 dirty 文件（实时 git status 推导）。"""
import re, subprocess, os, sys

REPO = 'E:/Heartflow'
SRC = 'E:/Heartflow/heartflow/project/frontend/src'
os.chdir(SRC)

# --hf-shadow-* 的 :root 段值（浅底段重定义已由令牌机制处理，此处只比对 :root 当前值）
TOKENS = {
    'xs': '0 2px 8px rgba(0, 0, 0, 0.12)',
    'sm': '0 4px 16px rgba(0, 0, 0, 0.3)',
    'md': '0 6px 24px rgba(0, 0, 0, 0.2)',
    'lg': '0 8px 32px rgba(0, 0, 0, 0.3)',
    'xl': '0 12px 48px rgba(0, 0, 0, 0.5)',
    '2xl': '0 20px 60px rgba(0, 0, 0, 0.5)',
    'drawer': '-4px 0 28px rgba(0, 0, 0, 0.38)',
}
VAL2TOK = {v: '--hf-shadow-' + k for k, v in TOKENS.items()}

def norm(s):
    s = s.strip().rstrip(';')
    s = re.sub(r'\s+', ' ', s)
    s = s.replace('rgba(0,0,0,', 'rgba(0, 0, 0, ')
    return s

dirty_raw = subprocess.run(['git', 'status', '--porcelain'], capture_output=True, text=True, cwd=REPO).stdout
dirty_files = set()
for l in dirty_raw.split('\n'):
    if len(l) > 3:
        p = l[3:].strip()
        if '->' in p:
            p = p.split('->')[-1].strip()
        dirty_files.add(os.path.abspath(p))

hits = {}
legacy = []
total_files = 0
near = {}   # 档外近邻（记录用）
for root, dirs, files in os.walk('.'):
    dirs[:] = [d for d in dirs if d not in ('node_modules', 'dist', '__tests__')]
    for fn in files:
        if not fn.endswith(('.vue', '.css')):
            continue
        p = os.path.abspath(os.path.join(root, fn))
        if p in dirty_files:
            continue
        total_files += 1
        try:
            text = open(p, encoding='utf-8').read()
        except Exception:
            continue
        for m in re.finditer(r'box-shadow\s*:\s*([^;}]+)', text):
            ln = text[:m.start()].count('\n') + 1
            v = norm(m.group(1))
            if v in VAL2TOK:
                hits.setdefault(VAL2TOK[v], []).append(f'{p}:{ln}')
            elif v.startswith('var(--shadow'):
                legacy.append(f'{p}:{ln}  {v}')
            elif v != 'none' and not v.startswith('var(') and 'rgba(0, 0, 0' in v:
                near.setdefault(v, []).append(f'{p}:{ln}')

print(f'扫描 {total_files} 文件（dirty 已实时排除）')
print(f'legacy --shadow 消费：{len(legacy)} 处')
for x in legacy[:8]:
    print(f'   {x}')
print(f'同值可映射：{sum(len(v) for v in hits.values())} 处')
for k, v in sorted(hits.items(), key=lambda x: -len(x[1])):
    print(f'   {k} ×{len(v)}')
    for h in v[:3]:
        print(f'      {h}')
print(f'黑色系裸投影档外近邻（不可机械映射，记录）：{sum(len(v) for v in near.values())} 处 / {len(near)} 种')
for k, v in sorted(near.items(), key=lambda x: -len(x[1]))[:8]:
    print(f'   {k} ×{len(v)}')
