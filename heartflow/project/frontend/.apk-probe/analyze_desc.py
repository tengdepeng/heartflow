"""分析：①逐星描述覆盖率 ②Data_XxStarXiugai 能否补齐 74 颗无坐标星。"""
import csv, os, re, io

OUT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(OUT)
STARS_TS = os.path.join(ROOT, "src", "modules", "civilization", "xingguan-stars.ts")


def read_csv_lines(path):
    with open(path, encoding="utf-8") as f:
        return f.read().split("\n")


# 1) 已落地的逐星（name|xg|...）
ts = open(STARS_TS, encoding="utf-8").read()
_start = ts.index("export const XINGGUAN_STARS_RAW = `") + len("export const XINGGUAN_STARS_RAW = `")
_end = ts.index("`", _start)
raw = ts[_start:_end]
rows = [l for l in raw.split("\n") if l.strip()]
stars = []
for l in rows:
    p = l.split("|")
    stars.append((p[0], p[1]))  # name, xg
print("已落地逐星:", len(stars))

# 2) key_xx -> (name, xg)
xx = {}
for i, l in enumerate(read_csv_lines(os.path.join(OUT, "Data_XxStar.csv"))):
    if not l.strip() or i == 0:
        continue
    p = l.split(",")
    if len(p) < 8:
        continue
    key_xx = p[0].strip()
    name, xg = p[6].strip(), p[7].strip()
    xx[(name, xg)] = key_xx
print("Data_XxStar 配对:", len(xx))

# 3) key_xx -> desc
desc = {}
for i, l in enumerate(read_csv_lines(os.path.join(OUT, "Data_XxStarDescription.csv"))):
    if not l.strip() or i == 0:
        continue
    k, _, rest = l.partition(",")
    desc[k.strip()] = rest.strip()
print("描述条目:", len(desc))

hit = sum(1 for n, x in stars if (n, x) in xx and xx[(n, x)] in desc)
nokey = [s for s in stars if s not in xx]
nodesc = [s for s in stars if s in xx and xx[s] not in desc]
print("可接描述:", hit, "/ 无 key_xx:", len(nokey), "/ 有 key 无 desc:", len(nodesc))
print("样例无 key:", nokey[:5])
print("样例无 desc:", nodesc[:5])

# 4) 无坐标星：Data_XxStar 里 key_hyg 与 hip 皆空者
nocoord = []
for i, l in enumerate(read_csv_lines(os.path.join(OUT, "Data_XxStar.csv"))):
    if not l.strip() or i == 0:
        continue
    p = l.split(",")
    if len(p) < 8:
        continue
    hip, key_hyg = p[1].strip(), p[5].strip()
    if not hip and not key_hyg:
        nocoord.append((p[0].strip(), p[6].strip(), p[7].strip(), p[4].strip()))
print("无坐标(hip&key_hyg 皆空):", len(nocoord))

xgai = {}
for i, l in enumerate(read_csv_lines(os.path.join(OUT, "Data_XxStarXiugai.csv"))):
    if not l.strip() or i == 0:
        continue
    p = l.split(",")
    if len(p) < 8:
        continue
    xgai[p[0].strip()] = p  # key_xx -> row
print("Xiugai 条目:", len(xgai))
fixable = [r for r in nocoord if r[0] in xgai and (xgai[r[0]][5].strip() or xgai[r[0]][1].strip())]
print("可由 Xiugai 补齐:", len(fixable))
print("样例:", fixable[:5])
