# -*- coding: utf-8 -*-
"""
诊断：西方星座连线为什么丢了 11 座？

桥接链（build_western_lines.py 现行）：
  line 的 HYG id  ==  Data_XxStar.key_hyg  ->  (name, xg)  ->  xingguan-stars.ts 的 (ra, dec, con)

本脚本输出：
  1) 88 座各自的「line 顶点数 / 命中数 / 未命中 id 列表」
  2) 完全无边的座（= UI 上不可见的座）
  3) 全部未命中 id 的汇总（去重）
"""
import os
import re

APK = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(APK, ".."))


def read_text(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def csv_rows(name):
    return read_text(os.path.join(APK, name)).splitlines()


# ---- 1) 项目逐星精位：(name, xg) -> (ra, dec, con) ----
src = read_text(os.path.join(ROOT, "src", "modules", "civilization", "xingguan-stars.ts"))
m = re.search(r"XINGGUAN_STARS_RAW\s*=\s*`(.*?)`", src, re.S)
assert m, "XINGGUAN_STARS_RAW not found"
star_by_nx = {}
for ln in m.group(1).split("\n"):
    ln = ln.strip()
    if not ln:
        continue
    p = ln.split("|")
    if len(p) < 9:
        continue
    name, xg, mansion, ra, dec, mag, proper, bayer, con = p[:9]
    try:
        float(ra)
        float(dec)
        int(xg)
    except Exception:
        continue
    if not (name and xg):
        continue
    star_by_nx[(name, xg)] = (ra, dec, con or "")
print(f"[1] 项目逐星精位条目: {len(star_by_nx)}")

# ---- 2) Data_XxStar.csv: key_hyg -> (name, xg) ----
keyhyg_to_nx = {}
hip_to_nx = {}
hd_to_nx = {}
hr_to_nx = {}
for ln in csv_rows("Data_XxStar.csv")[1:]:
    p = ln.split(",")
    if len(p) < 8:
        continue
    key_xx, hip, hd, hr, nebula, key_hyg, name, xg = [c.strip() for c in p[:8]]
    if key_hyg:
        keyhyg_to_nx[key_hyg] = (name, xg)
    for tbl, v in ((hip_to_nx, hip), (hd_to_nx, hd), (hr_to_nx, hr)):
        if v and v != "0":
            tbl.setdefault(v, (name, xg))
print(f"[2] Data_XxStar: key_hyg {len(keyhyg_to_nx)} / hip {len(hip_to_nx)} / hd {len(hd_to_nx)} / hr {len(hr_to_nx)}")

# key_hyg -> (ra, dec, con)
id_to_pos = {}
miss_keyhyg_in_stars = 0
for key_hyg, (name, xg) in keyhyg_to_nx.items():
    rec = star_by_nx.get((name, xg))
    if not rec:
        miss_keyhyg_in_stars += 1
        continue
    id_to_pos[key_hyg] = rec
print(f"[3] 可解析 id: {len(id_to_pos)}（Data_XxStar 有 key_hyg 但项目星表无此星的: {miss_keyhyg_in_stars}）")

# ---- 3) 星座 id -> abbr ----
abbr_by_id = {}
for ln in csv_rows("ConstellationDatabase.csv")[1:]:
    p = ln.split(",")
    if len(p) < 2:
        continue
    cid, abbr = p[0].strip(), p[1].strip()
    if cid and abbr:
        abbr_by_id[cid] = abbr
print(f"[4] ConstellationDatabase 座数: {len(abbr_by_id)}")

# ---- 4) 逐座统计 ----
rows = []
all_missing = []
for ln in csv_rows("Data_Constellation_Line_hygdata.csv")[1:]:
    ln = ln.strip()
    if not ln:
        continue
    p = ln.split(",")
    if len(p) < 3:
        continue
    cid, stars, line = p[0].strip(), p[1].strip(), p[2].strip()
    abbr = abbr_by_id.get(cid, "")
    ids = [x for x in line.split("#") if x]
    hit = [i for i in ids if i in id_to_pos]
    miss = [i for i in ids if i not in id_to_pos]
    all_missing.extend(miss)
    # 边 = 相邻对（跳过 a==b 的抬笔标记）
    edges = 0
    resolved = 0
    for a, b in zip(ids, ids[1:]):
        if a == b:
            continue
        edges += 1
        if a in id_to_pos and b in id_to_pos:
            resolved += 1
    rows.append((abbr or f"?{cid}", len(set(ids)), len(set(hit)), len(set(miss)), edges, resolved))

rows.sort(key=lambda r: (r[5] > 0, -r[5], r[0]))
print("\n%-6s %6s %6s %6s %6s %8s" % ("abbr", "uniq", "hit", "miss", "edges", "resolved"))
for abbr, u, h, m, e, r in rows:
    flag = "" if r else "   <== 无边·不可见"
    print("%-6s %6d %6d %6d %6d %8d%s" % (abbr, u, h, m, e, r, flag))

zero = [r[0] for r in rows if r[5] == 0]
print(f"\n[5] 完全无边的座 ({len(zero)}): {' '.join(sorted(zero))}")
uniq_miss = sorted(set(all_missing), key=int)
print(f"[6] 未命中 id 去重 ({len(uniq_miss)}): {' '.join(uniq_miss)}")
