# -*- coding: utf-8 -*-
"""
诊断：连线生成时 con 是怎么推断的？为什么会串座？

build_western_lines.py 的逻辑：
  con 取「第一条已解析边的 pa[2]（该星在项目星表里的 con 字段）」

风险：若某座的连线顶点中，前几颗星属于相邻座（如 Pup 的星被标成 Vel），
      con 就会被推断成邻座，导致该座记录被合并/丢弃。

本脚本输出每座：
  · ConstellationDatabase 给的权威 abbr
  · 按「第一条边」规则推断的 con
  · 按「所有已解析边的 con 众数」推断的 con
  · 两者是否与权威 abbr 一致
"""
import os
import re
import collections

APK = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(APK, ".."))
rt = lambda p: open(p, encoding="utf-8").read()

# ---- 项目逐星精位 ----
src = rt(os.path.join(ROOT, "src", "modules", "civilization", "xingguan-stars.ts"))
raw = re.search(r"XINGGUAN_STARS_RAW\s*=\s*`(.*?)`", src, re.S).group(1)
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
        float(ra)
        float(dec)
        int(xg)
    except Exception:
        continue
    if name and xg:
        star_by_nx[(name, xg)] = (float(ra), float(dec), con or "")

# ---- key_hyg -> (name, xg) ----
k2n = {}
for ln in rt(os.path.join(APK, "Data_XxStar.csv")).splitlines()[1:]:
    p = ln.split(",")
    if len(p) < 8:
        continue
    _a, _b, _c, _d, _e, kh, name, xg = [c.strip() for c in p[:8]]
    if kh:
        k2n[kh] = (name, xg)
pos = {kh: star_by_nx[nx] for kh, nx in k2n.items() if nx in star_by_nx}

# ---- abbr ----
abb = {}
for ln in rt(os.path.join(APK, "ConstellationDatabase.csv")).splitlines()[1:]:
    p = ln.split(",")
    if len(p) < 2:
        continue
    abb[p[0].strip()] = p[1].strip()

rows = []
for ln in rt(os.path.join(APK, "Data_Constellation_Line_hygdata.csv")).splitlines()[1:]:
    p = ln.split(",")
    if len(p) < 3:
        continue
    cid = p[0].strip()
    ids = [x for x in p[2].strip().split("#") if x]
    auth = abb.get(cid, "")
    cons = collections.Counter()
    first = None
    edges = res = 0
    for a, b in zip(ids, ids[1:]):
        if a == b:
            continue
        edges += 1
        pa = pos.get(a)
        pb = pos.get(b)
        if not (pa and pb):
            continue
        res += 1
        c = pa[2] or pb[2] or "(空)"
        cons[c] += 1
        if first is None:
            first = c
    mode = cons.most_common(1)[0][0] if cons else "(无边)"
    f_ok = "OK " if first == auth else "DIFF"
    m_ok = "OK " if mode == auth else "DIFF"
    rows.append((auth or f"?{cid}", cid, edges, res, first or "(无边)", f_ok, mode, m_ok, dict(cons)))

bad_first = [r for r in rows if r[5] == "DIFF"]
bad_mode = [r for r in rows if r[7] == "DIFF"]
print(f"总座数 {len(rows)}  首边推断与权威不一致 {len(bad_first)}  众数推断与权威不一致 {len(bad_mode)}")
print("\n%-5s %4s %5s %5s  %-6s %-5s %-6s %-5s" % ("auth", "id", "edges", "res", "first", "", "mode", ""))
for auth, cid, e, r, f, f_ok, m, m_ok, cons in rows:
    if f_ok == "DIFF" or m_ok == "DIFF":
        print("%-5s %4s %5d %5d  %-6s %-5s %-6s %-5s  %s" % (auth, cid, e, r, f, f_ok, m, m_ok, cons))

print("\n===== 完全无解析边的座 =====")
z = [r[0] for r in rows if r[3] == 0]
print(" ".join(sorted(z)) if z else "(无)")
