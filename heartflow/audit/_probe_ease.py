import re, os, collections
root = r'E:/Heartflow/heartflow/project/frontend/src'
exts = ('.vue', '.css')
pat_cb = re.compile(r'cubic-bezier\(([^)]*)\)')
# 关键字优先最长匹配（ease-in-out 在前，避免被拆成 ease-in）
pat_ease = re.compile(r'(?<![a-z-])(ease-in-out|ease-in|ease-out|ease|linear)(?![a-z-])')
cb = collections.Counter()
ease = collections.Counter()
files = 0
for dp, _, fs in os.walk(root):
    for f in fs:
        if not f.endswith(exts):
            continue
        p = os.path.join(dp, f)
        try:
            t = open(p, encoding='utf-8', errors='replace').read()
        except Exception:
            continue
        files += 1
        for m in pat_cb.findall(t):
            cb[m.strip()] += 1
        for m in pat_ease.findall(t):
            ease[m] += 1
print("FILES scanned (.vue/.css):", files)
print("=== cubic-bezier params (top 40) ===")
for k, v in cb.most_common(40):
    print(f"{v:4d}  cubic-bezier({k})")
print("=== ease keywords ===")
for k, v in ease.most_common():
    print(f"{v:4d}  {k}")
print("=== totals ===")
print("cubic-bezier unique params:", len(cb), " total:", sum(cb.values()))
print("ease keyword total:", sum(ease.values()))
