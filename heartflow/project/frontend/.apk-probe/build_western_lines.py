# -*- coding: utf-8 -*-
"""
生成 modules/civilization/western-constellation-lines.ts

数据源：
  · 本地 .apk-probe/Data_Constellation_Line_hygdata.csv
      （88 西方星座，每座一列有序 HIP/HYG-id 序列；`line` 列是连线顶点扁平序列，
       相邻两 id 为一条边；a==b 的相邻对是「抬笔/移动」标记，跳过不画线）
  · 本地 .apk-probe/Data_XxStar.csv（col6=key_hyg，col7=name，col8=xg）
  · src/modules/civilization/xingguan-stars.ts 的 XINGGUAN_STARS_RAW
      （name|xg|mansion|ra(小时)|dec(度)|mag|proper|bayer|con）

桥接：line 的 id == HYG id == Data_XxStar.key_hyg；经 (name,xg) 关联到
xingguan-stars 的 (ra,dec,con)。699 个连线 id 中 650 个本地命中，其余
49 个暗星由 HYG v37 完整主表兜底（见 2.2 段，坐标体系已交叉验证一致）。
本地星表优先，保证与中文星官对齐；兜底只影响原本被跳过的 62 条边。
"""
import os, re

APK = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(APK, "..", "src", "modules", "civilization", "western-constellation-lines.ts"))


def read_text(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


# ---- 1) 解析 xingguan-stars.ts 的 XINGGUAN_STARS_RAW ----
src = read_text(os.path.join(APK, "..", "src", "modules", "civilization", "xingguan-stars.ts"))
m = re.search(r"XINGGUAN_STARS_RAW\s*=\s*`(.*?)`", src, re.S)
assert m, "XINGGUAN_STARS_RAW not found"
raw = m.group(1)
# (name, xg) -> {ra, dec, con}
star_by_nx = {}
for ln in raw.split("\n"):
    ln = ln.strip()
    if not ln:
        continue
    p = ln.split("|")
    if len(p) < 9:
        continue
    name, xg, mansion, ra, dec, mag, proper, bayer, con = p[:9]
    try:
        ra_f = float(ra)
        dec_f = float(dec)
        xg_i = int(xg)
    except Exception:
        continue
    if not (name and xg):
        continue
    star_by_nx[(name, xg)] = (ra, dec, con or "")

# ---- 2) Data_XxStar.csv: key_hyg -> (name, xg) ----
xx = read_text(os.path.join(APK, "Data_XxStar.csv")).splitlines()
keyhvg_to_nx = {}
for ln in xx[1:]:
    p = ln.split(",")
    if len(p) < 8:
        continue
    key_xx, hip, hd, hr, nebula, key_hyg, name, xg = [c.strip() for c in p[:8]]
    if not key_hyg:
        continue
    keyhvg_to_nx[key_hyg] = (name, xg)

# key_hyg -> (ra, dec, con)
id_to_pos = {}
miss_id = 0
for key_hyg, (name, xg) in keyhvg_to_nx.items():
    rec = star_by_nx.get((name, xg))
    if not rec:
        miss_id += 1
        continue
    id_to_pos[key_hyg] = rec

# ---- 2.2) 暗星兜底：完整 HYG v37 主表（49 个连线顶点） ----
#
# Data_XxStar 只收录 3151 颗有中文名的亮星，连线表另有 49 个暗星顶点无法经
# (name,xg) 桥接到本地逐星精位，旧版直接跳过相关边（9 座星座因此完全无线）。
# 这 49 个 id 在完整 HYG v37 主表（119626 星，astronexus/HYG-Database，
# hyg/v3/hyg_v37.csv.gz）中 49/49 命中；3042 个共有星 ra/dec 交叉验证
# p50 差异 4e-6 小时 / 3.5e-5 度 ⇒ 坐标体系一致，可安全兜底。
# 下表仅提取所需 (ra小时, dec度, con)，生成期只读，不引入运行时大表依赖。
# 证据：audit/_hyg_v37_verify.json、audit/_dryrun_hyg_fill.json（gitignored）。
HYG_V37_FALLBACK = {
    '122': (0.026616, -77.065724, 'Oct'),
    '4567': (0.976766, -29.357449, 'Scl'),
    '8818': (1.894102, -46.302669, 'Phe'),
    '12193': (2.623425, -52.543086, 'Hor'),
    '12451': (2.677666, -54.549911, 'Hor'),
    '12620': (2.709265, -50.800294, 'Hor'),
    '13850': (2.979939, -64.071284, 'Hor'),
    '14206': (3.060239, -59.737775, 'Hor'),
    '18550': (3.979095, -61.400185, 'Ret'),
    '18725': (4.021697, -61.078822, 'Ret'),
    '19871': (4.274738, -59.302156, 'Ret'),
    '21008': (4.513916, -44.953749, 'Cae'),
    '21717': (4.676039, -41.863752, 'Cae'),
    '21808': (4.700965, -37.144297, 'Cae'),
    '22818': (4.919765, -74.936852, 'Men'),
    '23412': (5.045279, -71.3143, 'Men'),
    '23540': (5.07344, -35.482978, 'Cae'),
    '25853': (5.531318, -76.340964, 'Men'),
    '27461': (5.830451, -56.166663, 'Pic'),
    '27821': (5.901658, -63.089627, 'Dor'),
    '28912': (6.115976, -21.812299, 'Lep'),
    '29198': (6.170632, -74.753045, 'Men'),
    '34389': (7.145788, -70.498932, 'Vol'),
    '39681': (8.132173, -68.617062, 'Vol'),
    '42981': (8.777773, 28.765059, 'Cnc'),
    '46382': (9.487423, -35.951335, 'Ant'),
    '51027': (10.45253, -31.067779, 'Ant'),
    '52549': (10.774889, -64.263242, 'Car'),
    '53347': (10.945289, -37.137765, 'Ant'),
    '56311': (11.579355, -54.264091, 'Cen'),
    '59746': (12.292917, -67.960736, 'Mus'),
    '74595': (15.291917, -58.801208, 'Cir'),
    '75094': (15.389625, -59.320787, 'Cir'),
    '76317': (15.634232, -42.567348, 'Lup'),
    '78400': (16.053579, -49.229695, 'Nor'),
    '79270': (16.224648, -54.630467, 'Nor'),
    '79759': (16.330687, -50.155508, 'Nor'),
    '80339': (16.453067, -47.554786, 'Nor'),
    '82477': (16.909731, -42.361313, 'Sco'),
    '90288': (18.480505, -49.070588, 'Tel'),
    '90315': (18.486626, -14.565813, 'Sct'),
    '90605': (18.539257, -39.704001, 'CrA'),
    '91589': (18.729706, -38.323441, 'CrA'),
    '92524': (18.911976, -15.603036, 'Sct'),
    '92661': (18.938044, -42.710676, 'CrA'),
    '112050': (22.767692, -81.381615, 'Oct'),
    '114740': (23.313733, -32.532027, 'Scl'),
    '117085': (23.815427, -28.130268, 'Scl'),
    '117900': (23.988525, 6.863321, 'Psc'),
}
for _hid, _pos in HYG_V37_FALLBACK.items():
    if _hid not in id_to_pos:
        id_to_pos[_hid] = _pos

# ---- 2.5) ConstellationDatabase.csv: 星座 id -> IAU 缩写（权威口径） ----
#
# ⚠️ 历史缺陷：旧版用「第一条已解析边的顶点 con 字段」推断座名，会把跨座的
#    连线串到邻座名下 —— 实测船尾座 Pup 的首条边落在船帆座 Vel 的星上，
#    巨蛇座 Ser 的首条边落在蛇夫座 Oph 的星上，导致这两座被吞并、
#    lines 表里出现两条 Oph / 两条 Vel，档案面板因此少 2 座。
#    现改为：座名一律取本表的权威缩写，顶点 con 仅作兜底。
abbr_by_id = {}
for ln in read_text(os.path.join(APK, "ConstellationDatabase.csv")).splitlines()[1:]:
    p = ln.split(",")
    if len(p) < 2:
        continue
    cid, abbr = p[0].strip(), p[1].strip()
    if cid and abbr:
        abbr_by_id[cid] = abbr

# ---- 3) 西方星座连线 ----
line_csv = read_text(os.path.join(APK, "Data_Constellation_Line_hygdata.csv")).splitlines()
consts = []  # {con, segs}
total_edges = 0
resolved_edges = 0
self_pairs = 0
missing_edges = 0
resolved_verts = set()
missing_verts = set()
for ln in line_csv[1:]:
    if not ln.strip():
        continue
    parts = ln.split(",")
    if len(parts) < 3:
        continue
    key, stars, line_seq = parts[0].strip(), parts[1].strip(), parts[2].strip()
    ids = [s for s in line_seq.split("#") if s]
    if len(ids) < 2:
        continue
    segs = []
    con = abbr_by_id.get(key, "")  # 权威缩写（见 2.5 段说明）
    inferred = ""  # 顶点 con 兜底
    for i in range(len(ids) - 1):
        a, b = ids[i], ids[i + 1]
        total_edges += 1
        if a == b:
            self_pairs += 1
            continue  # 抬笔/移动标记
        pa = id_to_pos.get(a)
        pb = id_to_pos.get(b)
        if not pa or not pb:
            missing_edges += 1
            if a not in id_to_pos:
                missing_verts.add(a)
            if b not in id_to_pos:
                missing_verts.add(b)
            continue
        resolved_edges += 1
        resolved_verts.add(a)
        resolved_verts.add(b)
        if not inferred and pa[2]:
            inferred = pa[2]
        if not inferred and pb[2]:
            inferred = pb[2]
        segs.append([[pa[0], pa[1]], [pb[0], pb[1]]])
    if segs:
        consts.append((con or inferred, segs))

# ---- 4) 写 TS 模块 ----
def fmt(v):
    # 保留 4 位小数，去掉末尾多余的 0，输出为合法 number literal
    s = "%.4f" % float(v)
    return s.rstrip("0").rstrip(".") if "." in s else s

lines = []
lines.append("// ============================================================")
lines.append("// 西方星座连线（自动生成 · 本地静态 · 零联网 · 纯天文呈现）")
lines.append("//")
lines.append("// 来源：APK assets/Data_Constellation_Line_hygdata.csv（88 西方星座，")
lines.append("//       每座一列有序 HYG-id 序列；`line` 列为连线顶点扁平序列，")
lines.append("//       相邻两 id 为一条边，a==b 的相邻对是「抬笔/移动」标记已跳过）。")
lines.append("//       顶点坐标经 Data_XxStar.key_hyg 桥接到本项目的 3151 逐星精位")
lines.append("//       （同一 HYG 主表，坐标体系一致，与中文星官完美对齐）。")
lines.append("//")
lines.append("// ⚠️ 仅作**天文图形**呈现（星座轮廓），与西方占星无关；")
lines.append("//   项目立场见 StarChart 注释「纯天文命名，与西方占星无涉」。")
lines.append("// ⚠️ 自动生成文件，勿手改；重新生成：.apk-probe/build_western_lines.py")
lines.append("// ============================================================")
lines.append("")
lines.append("/** 一个西方星座的连线（con=IAU 缩写；segs=已解析的 [ra(小时),dec(度)] 边） */")
lines.append("export interface IWesternConstLine {")
lines.append("  /** IAU 星座缩写，如 \"Vir\"；空串表示未能从顶点推断 */")
lines.append("  con: string")
lines.append("  /** 已解析连线：每条边为一对 [ra, dec]（ra 小时 / dec 度） */")
lines.append("  segs: Array<[[number, number], [number, number]]>")
lines.append("}")
lines.append("")
lines.append("export const WESTERN_CONST_LINES: IWesternConstLine[] = [")
for con, segs in consts:
    seg_strs = []
    for seg in segs:
        a, b = seg
        seg_strs.append("[[%s,%s],[%s,%s]]" % (fmt(a[0]), fmt(a[1]), fmt(b[0]), fmt(b[1])))
    lines.append("  { con: %s, segs: [%s] }," % (repr(con), ",".join(seg_strs)))
lines.append("]")
lines.append("")
lines.append("/** 自检统计（用于断言与展示） */")
lines.append("export const WESTERN_CONST_LINE_STATS = {")
lines.append("  /** APK 西方星座总数 */")
lines.append("  constellations: %d," % (len(line_csv) - 1))
lines.append("  /** 至少有一条已解析连线的星座数 */")
lines.append("  withLines: %d," % len(consts))
lines.append("  /** 已解析边（两端都有本地坐标） */")
lines.append("  resolvedSegs: %d," % resolved_edges)
lines.append("  /** 抬笔/移动标记（a==b，已跳过） */")
lines.append("  skippedSelfPairs: %d," % self_pairs)
lines.append("  /** 因某端无本地坐标而跳过的边 */")
lines.append("  missingSegs: %d," % missing_edges)
lines.append("  /** 已解析坐标的连线顶点数（本地星表 + HYG v37 兜底） */")
lines.append("  resolvedVerts: %d," % len(resolved_verts))
lines.append("  /** 补全后仍无坐标的连线顶点数（应为 0；HYG v37 已全覆盖） */")
lines.append("  missingVerts: %d," % len(missing_verts))
lines.append("} as const")
lines.append("")

with open(OUT, "w", encoding="utf-8") as f:
    f.write("\n".join(lines))

print("written:", OUT)
print("constellations(total)=%d  withLines=%d" % (len(line_csv) - 1, len(consts)))
print("resolvedSegs=%d  skippedSelfPairs=%d  missingSegs=%d" % (resolved_edges, self_pairs, missing_edges))
print("resolvedVerts=%d  missingVerts=%d" % (len(resolved_verts), len(missing_verts)))
print("id_to_pos size=%d  (key_hyg->pos 命中)" % len(id_to_pos))
print("miss_id(在xx但不在stars)=%d" % miss_id)
