"""诊断：xg(星官ID) → 宿名/星官名 映射可行性 + 逐星名唯一性 + 连线引用可解析性"""
import csv, os, re, collections

APK = os.path.dirname(os.path.abspath(__file__))
TS = os.path.abspath(os.path.join(APK, "..", "src", "modules", "civilization", "xingguan-stars.ts"))

def csv_local(name):
    with open(os.path.join(APK, name), encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))

# 1) 权威表：key_xg → (星官名, 宿名)
xg_rows = csv_local("Data_Xingguan.csv")
meta = {}
for r in xg_rows:
    kid = int(r["key_xg"])
    name = (r["xg_星官介绍"] or "").strip()
    mansion = (r["xx_星宿"] or "").strip() or "近南极星区"
    meta[kid] = (name, mansion)
print(f"权威表 key_xg 条数: {len(meta)}  范围 {min(meta)}..{max(meta)}")
print("  宿名 distinct:", len(set(m for _, m in meta.values())))

# 2) 读回上轮生成的 TS 逐星数据
src = open(TS, encoding="utf-8").read()
m = re.search(r"export const XINGGUAN_STARS_RAW = `([^`]*)`", src, re.S)
raw = m.group(1)
star_lines = [l for l in raw.split("\n") if l.strip()]
print(f"TS 逐星行数(含表头): {len(star_lines)}  表头={star_lines[0]!r}")
star_lines = star_lines[1:]
print(f"TS 逐星数据行数: {len(star_lines)}")

# 解析
stars = []
for l in star_lines:
    name, xg, ra, dec, mag, proper, bayer, con = l.split("|")
    stars.append(dict(name=name, xg=int(xg), ra=ra, dec=dec, mag=mag,
                      proper=proper, bayer=bayer, con=con))

# xg 值域
xgs = [s["xg"] for s in stars]
print(f"xg 值域: {min(xgs)}..{max(xgs)}  distinct={len(set(xgs))}")
bad = sorted({x for x in xgs if x not in meta})
print(f"xg 落在权威表外的: {len(bad)} 个 {bad[:10]}")

# 3) 星名唯一性（逐星）
dup = [k for k, v in collections.Counter(s["name"] for s in stars).items() if v > 1]
print(f"重名逐星: {len(dup)} 个 {dup[:12]}")

# 4) 连线引用可解析性
m2 = re.search(r"export const STAR_LINES_RAW = `([^`]*)`", src, re.S)
lines_raw = [l for l in m2.group(1).split("\n") if l.strip()]
name_set = set(s["name"] for s in stars)
total_edges = 0
missing = collections.Counter()
for l in lines_raw:
    group, rest = l.split("|", 1)
    for p in rest.split(";"):
        if not p: continue
        a, b = p.split(",")
        total_edges += 1
        for e in (a, b):
            if e not in name_set:
                missing[e] += 1
print(f"连线星官组: {len(lines_raw)}  边总数: {total_edges}  引用不存在星名: {sum(missing.values())} 次 / {len(missing)} 个唯一")
print("  缺失样例:", list(missing.items())[:8])

# 5) 与本仓 xingguan-data.ts 的 313 星官顺序一致性
xd = open(os.path.abspath(os.path.join(APK, "..", "src", "modules", "civilization", "xingguan-data.ts")), encoding="utf-8").read()
mnames = re.findall(r'name:\s*"([^"]+)"', xd)
print(f"\nxingguan-data.ts 星官数: {len(mnames)}")
aligned = sum(1 for i, n in enumerate(mnames) if i + 1 in meta and meta[i + 1][0] == n)
print(f"与权威表按位置对齐: {aligned}/{min(len(mnames), len(meta))}")
if aligned < len(mnames):
    for i, n in enumerate(mnames):
        if i + 1 in meta and meta[i + 1][0] != n:
            print(f"  首个不一致: 位置{i+1} 本仓='{n}' 权威='{meta[i+1][0]}'")
            break

# 6) 宿名 → 是否落在 28 宿 + 3 垣
mansion_names = sorted(set(m for _, m in meta.values()))
print(f"\n宿名清单({len(mansion_names)}): {mansion_names}")
