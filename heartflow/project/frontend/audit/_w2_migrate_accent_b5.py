#!/usr/bin/env python3
# W2 第五批：补上 b3/b4 遗漏的「带 CSS fallback」强调色前景形式。
# b3/b4 的替换是精确串 'var(--accent)' / 'var(--accent-rgb)'，匹配不到
# 'var(--accent, #d4a574)' 这类带 fallback 的写法 —— 全站 147 个干净文件前景行
# 因此漏网（bop-btn rgba(144,88,240,0.8) 4.29:1 即此根因：运行时 accent 是
# 用户存档紫 #9058f0，fallback 形式没走 accent-text 通道）。
# 本批在前景属性行上补两种 fallback 形式：
#   var(--accent, <fb>)      -> var(--accent-text, <fb>)      （保留原 fallback 值）
#   var(--accent-rgb, <fb>)  -> var(--accent-text-rgb, <fb>)
# 精确形式一并保留（对已迁移行是幂等 no-op）。
# 别名定义（--cv-gold / --tlr-accent / --amber-accent 等）不在本脚本范围，
# 行首不匹配前景属性正则，事後单独按 text-sibling 模式手工处理。
# 纪律同 b4：实时 git status 跳过并发脏文件、字节读写逐行保 CRLF、幂等、
# 仅确有替换才写回。输出变更文件清单到 _w2_b5_files.txt。
import os, re, subprocess

ROOT = 'E:/Heartflow/heartflow/project/frontend/src'
TOP = 'E:/Heartflow'

# 前景属性：值里的 var(--accent...) 一律是「作为前景可见色」。
TARGET_RE = re.compile(r'^\s*(color|-webkit-text-fill-color|fill|stroke|caret-color)\s*:')

def is_dirty(relpath):
    out = subprocess.run(['git', 'status', '--porcelain', '--', relpath],
                         cwd=TOP, capture_output=True, text=True).stdout.strip()
    return bool(out)

def migrate(text):
    lines = text.split('\n')
    out = []
    changed = False
    for line in lines:
        cr = line.endswith('\r')
        content = line[:-1] if cr else line
        if TARGET_RE.match(content) and 'var(--accent' in content:
            # 先 rgb 再普通（两者作为子串互不包含，顺序其实无关，保守起见先长后短）
            nc = content.replace('var(--accent-rgb, ', 'var(--accent-text-rgb, ') \
                       .replace('var(--accent-rgb)', 'var(--accent-text-rgb)') \
                       .replace('var(--accent, ', 'var(--accent-text, ') \
                       .replace('var(--accent)', 'var(--accent-text)')
            if nc != content:
                changed = True
                content = nc
        out.append(content + ('\r' if cr else ''))
    return '\n'.join(out), changed

files = []
for dp, _, fns in os.walk(ROOT):
    for fn in fns:
        if fn.endswith('.vue'):
            files.append(os.path.join(dp, fn))

total = 0
total_lines = 0
changed_files = []
for fp in files:
    rel = os.path.relpath(fp, TOP).replace('\\', '/')
    if is_dirty(rel):
        continue
    with open(fp, 'rb') as f:
        raw = f.read()
    text = raw.decode('utf-8')
    new, changed = migrate(text)
    if changed:
        # 统计本文件实际替换行数（仅前景行）
        n = 0
        for a, b in zip(text.split('\n'), new.split('\n')):
            if a != b:
                n += 1
        total_lines += n
        with open(fp, 'wb') as f:
            f.write(new.encode('utf-8'))
        changed_files.append(rel)
        total += 1

with open(os.path.join(TOP, 'heartflow/project/frontend/audit/_w2_b5_files.txt'), 'w', encoding='utf-8') as f:
    f.write('\n'.join(changed_files) + ('\n' if changed_files else ''))

print(f'第五批已迁移 {total} 个干净文件（{total_lines} 行）：')
for r in changed_files:
    print(' ', r)
