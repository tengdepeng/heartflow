import re, json, os

APK = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.abspath(os.path.join(APK, "..", "src", "modules", "civilization", "xingguan-data.ts"))

def csv_rows(path):
    with open(os.path.join(APK, path), encoding="utf-8") as f:
        lines = f.read().splitlines()
    # 简单 CSV：本批文件无内嵌换行引号(已确认 dis 用 \n 字面)，直接按行
    return [l for l in lines if l.strip()]

# 1) 星官 313 vs 新鲜 Data_Xingguan.csv
xg = csv_rows("Data_Xingguan.csv")
print("Data_Xingguan.csv 行数(含表头):", len(xg))
apk_pairs = []
for l in xg[1:]:
    parts = l.split(",")
    if len(parts) < 3: continue
    name = parts[1].strip()
    mansion = parts[2].strip()
    apk_pairs.append((name, mansion))
print("APK 星官配对:", len(apk_pairs), "唯一名:", len(set(p[0] for p in apk_pairs)))

# 从 xingguan-data.ts 解析 {name, mansion}
ts = open(SRC, encoding="utf-8").read()
entries = re.findall(r"name:\s*'([^']*)'\s*,\s*mansion:\s*'([^']*)'", ts)
print("xingguan-data.ts 解析条目:", len(entries), "唯一名:", len(set(e[0] for e in entries)))

apk_set = set(apk_pairs)
our_set = set(entries)
missing_in_ours = apk_set - our_set          # APK 有但模块无
extra_in_ours = our_set - apk_set            # 模块有但 APK 无
print("模块相对 APK 缺失:", len(missing_in_ours))
print("模块相对 APK 多出:", len(extra_in_ours))
for m in list(missing_in_ours)[:10]: print("   缺:", m)
for e in list(extra_in_ours)[:10]: print("   多:", e)

# 新鲜 vs 旧 fixture
fix = csv_rows("apk-Data_Xingguan.csv") if os.path.exists(os.path.join(APK,"apk-Data_Xingguan.csv")) else None
if fix:
    print("fixture 行数:", len(fix), "与新鲜一致:", fix == xg)

# 2) 节气覆盖
st = csv_rows("Data_SolarTerm.csv")
print("\nData_SolarTerm.csv 行数(含表头):", len(st))
terms = [l.split(",")[1].strip() for l in st[1:] if l.strip()]
print("节气名:", terms)
# 我们 solar-term 数据里的节气名
std = open(os.path.abspath(os.path.join(APK,"..","src","modules","almanac","solar-term-data.ts")), encoding="utf-8").read()
our_terms = re.findall(r"name:\s*'([^']*)'", std)
our_term_names = [t for t in our_terms if t in terms or t in ("立春","雨水","惊蛰","春分","清明","谷雨","立夏","小满","芒种","夏至","小暑","大暑","立秋","处暑","白露","秋分","寒露","霜降","立冬","小雪","大雪","冬至","小寒","大寒")]
print("我们 solar-term-data 命中节气数:", len(set(our_term_names)), "/ 24")

# 3) 二十八宿逐星
xx = csv_rows("Data_XxStar.csv")
print("\nData_XxStar.csv 逐星行数:", len(xx)-1)
mans = {}
for l in xx[1:]:
    parts = l.split(",")
    if len(parts) < 8: continue
    key_xx = parts[0].strip()
    mans[key_xx] = mans.get(key_xx,0)+1
print("宿编号分布(前10):", dict(list(sorted(mans.items(), key=lambda x:int(x[0]))[:10])))
print("涉及宿数:", len(mans))

# 4) 神话
my = csv_rows("Data_XingguanMyth.csv")
print("\nData_XingguanMyth.csv 神话条数:", len(my)-1)
for l in my[1:4]:
    print("   ", l[:60])

# 5) 希腊字母
gl = csv_rows("Data_GreekLetter.csv")
print("\nData_GreekLetter.csv 字母条数:", len(gl)-1)
