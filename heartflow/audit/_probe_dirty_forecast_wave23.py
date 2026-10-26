"""他人 dirty 文件回潮预警量化（第二十三波前置）：统计五域在 dirty 集中的机会规模。
只读不改。用于预警「待他人提交后需收敛的量」。"""
import re, subprocess, os

REPO = 'E:/Heartflow'
SRC = 'E:/Heartflow/heartflow/project/frontend/src'

dirty_raw = subprocess.run(['git', 'status', '--porcelain'], capture_output=True, text=True, cwd=REPO).stdout
dirty_files = set()
for l in dirty_raw.split('\n'):
    if len(l) > 3:
        p = l[3:].strip()
        if '->' in p:
            p = p.split('->')[-1].strip()
        ap = os.path.abspath(os.path.join(REPO, p))  # 相对 toplevel 解析，禁双前缀
        if ap.endswith(('.vue', '.css')):
            dirty_files.add(ap)

os.chdir(SRC)

print(f'他人 dirty 的 .vue/.css 文件：{len(dirty_files)}')

# 五域粗量化（不看值守恒，仅计「裸值出现」规模作预警）
pats = {
    '颜色-裸rgba': re.compile(r'rgba\('),
    '颜色-裸hex': re.compile(r'#[0-9a-fA-F]{3,8}\b'),
    '间距-裸px(非1px/0)': re.compile(r'(?:margin|padding|gap|top|right|bottom|left|inset)[^:;]*:\s*[^;}]*?\b(\d+(?:\.\d+)?)px\b'),
    '动效-裸ms/s': re.compile(r'(?:transition|animation)[^:;]*:[^;}]*(?<![\w.])(-?\d*\.?\d+)(ms|s)\b'),
    '缓动-裸关键字': re.compile(r'(?:transition|animation)[^:;]*:\s*[^;}]*(?<![a-zA-Z0-9_-])(ease-in-out|ease-in|ease-out|ease|linear)(?![a-zA-Z0-9_-])'),
    '字重-裸数字': re.compile(r'font-weight\s*:\s*(\d{3})\b'),
    '层级-裸zindex': re.compile(r'z-index\s*:\s*(\d+)'),
    '投影-裸box-shadow': re.compile(r'box-shadow\s*:\s*(?!none|var\()([^;}]+)'),
}
counts = {k: 0 for k in pats}
bg_surface_new = 0
for p in dirty_files:
    try:
        text = open(p, encoding='utf-8').read()
    except Exception:
        continue
    for k, pat in pats.items():
        counts[k] += len(pat.findall(text))
    bg_surface_new += len(re.findall(r'var\(--bg-surface\)', text))

for k, v in sorted(counts.items(), key=lambda x: -x[1]):
    print(f'  {k}: {v}')
print(f'  var(--bg-surface) 新增引用（重点预警）: {bg_surface_new}')
