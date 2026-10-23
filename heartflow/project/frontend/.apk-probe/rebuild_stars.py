"""重生成 xingguan-stars.ts —— 修正 xg 语义（星官ID ≠ 宿号）与连线尾逗号。

上轮缺陷（真机探针暴露）：
  1. Data_XxStar.csv 的 `xg` 列 = 星官ID（1..313，= Data_Xingguan.csv 的 key_xg），
     上轮误当「二十八宿宿号 1-28」，导致 mansionName() 映射错位、详情显示 "1"、
     「最近宿265」越界。
  2. Xingguan_Line/*.csv 部分行有尾随逗号（"天苑一,天苑二,"），
     上轮 partition(',') 把 "天苑二," 当成端点 → 连线错连。

修正后字段：
  name|xg|mansion|ra|dec|mag|proper|bayer|con
  - xg      : 星官ID（1..313），对应 Data_Xingguan.csv 的 key_xg
  - mansion : 中文宿名（Data_Xingguan.csv 的 xx_星宿；空者=近南极星区）
"""
import csv, os, re, collections

APK = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(APK, "..", "src", "modules", "civilization"))
TS = os.path.join(OUT, "xingguan-stars.ts")

def csv_local(name):
    with open(os.path.join(APK, name), encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))

# ---- 1) 权威表：key_xg → (星官名, 宿名) ----
meta = {}
for r in csv_local("Data_Xingguan.csv"):
    kid = int(r["key_xg"])
    xg_name = (r["xg_星官介绍"] or "").strip()
    mansion = (r["xx_星宿"] or "").strip() or "近南极星区"
    meta[kid] = (xg_name, mansion)
print(f"权威表 key_xg: {len(meta)} 条 ({min(meta)}..{max(meta)})")

# 宿序（二十八宿 1-28 + 三垣 29-31），源自 Data_Xingxiu.csv（key_xx,xx）
xx_rows = csv_local("Data_Xingxiu.csv")
mansion_order = []
for r in xx_rows:
    k = (r.get("key_xx") or "").strip()
    nm = (r.get("xx") or "").strip()
    if k.isdigit() and nm:
        mansion_order.append((int(k), nm))
print(f"宿序表: {len(mansion_order)} 项 → {mansion_order[:3]} ... {mansion_order[-3:]}")

# ---- 2) 读回上轮已 join 好的逐星坐标（ra/dec/mag/proper/bayer/con）----
src = open(TS, encoding="utf-8").read()
raw = re.search(r"XINGGUAN_STARS_RAW = `([^`]*)`", src, re.S).group(1)
rows = [l.split("|") for l in raw.split("\n")[1:] if l.strip()]
print(f"上轮逐星行数: {len(rows)}")

stars = []
for name, xg, ra, dec, mag, proper, bayer, con in rows:
    kid = int(xg)
    if kid not in meta:
        print(f"  !! xg={kid} 不在权威表，跳过: {name}")
        continue
    xg_name, mansion = meta[kid]
    stars.append((name, kid, mansion, ra, dec, mag, proper, bayer, con))
print(f"映射后逐星: {len(stars)}")

# ---- 3) 连线：修正尾随逗号 + 斜杠同星异名 ----
# APK 语法两种坑：
#   a) 部分行尾随逗号（"天苑一,天苑二,"）→ 需过滤空字段
#   b) 斜杠表示「同星异名」（"云雨三/云雨增十" = 同一颗星的两个名），
#      渲染时任一候选名命中即用 → 端点存候选名列表
line_files = sorted(
    [f for f in os.listdir(APK) if re.fullmatch(r"Xingguan_Line__\d+\.csv", f)],
    key=lambda f: int(re.search(r"__(\d+)\.csv$", f).group(1)),
)
edges = []
for lf in line_files:
    kid = int(re.search(r"__(\d+)\.csv$", lf).group(1))
    if kid not in meta:
        continue
    gname = meta[kid][0]
    pairs = []
    with open(os.path.join(APK, lf), encoding="utf-8") as f:
        for row in f.read().splitlines():
            row = row.strip()
            if not row:
                continue
            parts = [p.strip() for p in row.split(",")]
            parts = [p for p in parts if p]          # 去掉尾随空字段
            if len(parts) < 2:
                continue
            # 端点候选名：斜杠分隔
            a = "/".join(x.strip() for x in parts[0].split("/") if x.strip())
            b = "/".join(x.strip() for x in parts[1].split("/") if x.strip())
            pairs.append(f"{a},{b}")
    if pairs:
        edges.append(f"{gname}|" + ";".join(pairs))
print(f"连线星官组: {len(edges)}  边总数: {sum(e.count(';') + 1 for e in edges)}")

# ---- 4) 写 TS ----
header = '''// ============================================================
// 二十八宿逐星数据（自动生成 · 本地静态 · 零联网）
//
// 来源：APK assets/Data_XxStar.csv（中文星名 + xg 星官ID + hip/hd/key_hyg）
//       与 assets/Data_hygdata_v37.csv（HYG 主表 ra/dec/mag/bayer/proper/con）
//       按 key_hyg / hip 关联得出逐星精位与西名；
//       宿名与星官名取自 assets/Data_Xingguan.csv（key_xg → xx_星宿）。
//       连线来自 assets/Xingguan_Line/<key_xg>.csv。
//
// 字段分隔符 "|"，行分隔 "\\n"：
//   name=中文星名(如 角宿一)；xg=星官ID(1..313)；mansion=中文宿名(如 角宿)
//   ra=赤经(十进小时,J2000)；dec=赤纬(度,J2000)；mag=视星等
//   proper=西文专名(如 Spica)；bayer=拜耳缩写(如 Alp)；con=星座缩写(如 Vir)
// ⚠️ 仅作天文知识呈现，不作任何评判（宪法：只呈现不评判）。
// ============================================================

export interface XingguanStar {
  /** 中文星名，如 角宿一 */
  name: string
  /** 星官 ID（1..313），对应 Data_Xingguan.csv 的 key_xg */
  xg: number
  /** 所属宿名（中文，如 角宿 / 紫微垣 / 近南极星区） */
  mansion: string
  /** 赤经（十进小时，J2000） */
  ra: number
  /** 赤纬（度，J2000） */
  dec: number
  /** 视星等 */
  mag: number
  /** 西文专名（可能为空） */
  proper: string
  /** 拜耳缩写（可能为空） */
  bayer: string
  /** 星座缩写（可能为空） */
  con: string
}

export interface StarLine { /** 星官名 */ group: string; /** [星A,星B] 连线对 */ edges: [string, string][] }

/**
 * 宿序表：index 0 留空，1..28 二十八宿，29..31 三垣。
 * 源自 APK assets/Data_Xingxiu.csv。
 */
export const XINGXIU_ORDER: readonly string[] = [
'''

# 宿序表写入（1..28 二十八宿，29..31 三垣）
order_map = dict(mansion_order)
lines_out = ["  '',  // 0 (留空)"]
for i in range(1, 32):
    nm = order_map.get(i, "")
    lines_out.append(f"  '{nm}',  // {i}")
header += "\n".join(lines_out) + "\n]\n\n"

header += '''/** 宿名 → 宿序号（二十八宿 1-28，三垣 29-31；未收录返回 0） */
export function mansionIndex(name: string): number {
  const i = XINGXIU_ORDER.indexOf(name)
  return i > 0 ? i : 0
}

/**
 * 西文名呈现：优先专名（如 Spica），否则「拜耳·星座」（如 Alp Vir），皆无返回空。
 * ⚠️ 仅作跨文化传播的天文命名，与西方占星无关（宪法：只呈现不评判）。
 */
export function westernName(s: Pick<XingguanStar, 'proper' | 'bayer' | 'con'>): string {
  if (s.proper && s.proper.trim()) return s.proper.trim()
  const b = s.bayer && s.bayer.trim()
  const c = s.con && s.con.trim()
  if (b && c) return `${b} ${c}`
  return ''
}

export const XINGGUAN_STARS_RAW = `'''

star_lines = []
for name, kid, mansion, ra, dec, mag, proper, bayer, con in stars:
    star_lines.append(f"{name}|{kid}|{mansion}|{ra}|{dec}|{mag}|{proper}|{bayer}|{con}")
# ⚠️ 不写表头行：解析器按固定列序取值，表头会被当成数据行（xg 解析成 NaN）
header += "\n".join(star_lines) + "`;\n\n"
header += '''export const STAR_LINES_RAW = `''' + "\n".join(edges) + '''`;

export function parseXingguanStars(): XingguanStar[] {
  return XINGGUAN_STARS_RAW.split("\\n").filter(Boolean).map((l) => {
    const [name, xg, mansion, ra, dec, mag, proper, bayer, con] = l.split("|")
    return {
      name,
      xg: Number(xg),
      mansion,
      ra: Number(ra),
      dec: Number(dec),
      mag: Number(mag),
      proper: proper || "",
      bayer: bayer || "",
      con: con || "",
    }
  }).filter((s) => Number.isFinite(s.xg) && Number.isFinite(s.ra) && Number.isFinite(s.dec))
}

export function parseStarLines(): StarLine[] {
  return STAR_LINES_RAW.split("\\n").filter(Boolean).map((l) => {
    const [group, rest] = l.split("|")
    const edges = (rest || "").split(";").filter(Boolean).map((p) => {
      const [a, b] = p.split(",")
      return [a, b] as [string, string]
    })
    return { group, edges }
  })
}

/**
 * 连线端点解析：APK 用「/」表示同星异名（如 云雨三/云雨增十 = 同一颗星），
 * 端点存的是候选名列表。渲染时任一候选名命中即取其坐标。
 */
export function lineEndpointCandidates(cell: string): string[] {
  return cell.split("/").map((s) => s.trim()).filter(Boolean)
}
'''

with open(TS, "w", encoding="utf-8") as f:
    f.write(header)
print(f"\n写出 {TS}")
print(f"  逐星 {len(stars)} 条 / 连线星官 {len(edges)} 个")
print(f"  文件大小 {os.path.getsize(TS)//1024} KB")

# ---- 6) 自检 ----
name_xg = collections.Counter((n, k) for n, k, *_ in stars)
print(f"  唯一键(name,xg)冲突: {sum(1 for v in name_xg.values() if v > 1)}")
star_names = set(n for n, *_ in stars)
miss = 0
unresolved = []
for e in edges:
    _, rest = e.split("|", 1)
    for p in rest.split(";"):
        a, b = p.split(",")
        for cell in (a, b):
            cands = [x.strip() for x in cell.split("/") if x.strip()]
            if not any(c in star_names for c in cands):
                miss += 1
                unresolved.append(cell)
print(f"  连线端点全部候选均不命中: {miss} 条")
if unresolved:
    print("   样例:", unresolved[:6])
