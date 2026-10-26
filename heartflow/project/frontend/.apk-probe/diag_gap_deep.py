#!/usr/bin/env python3
"""深度排查：9 座西方连线缺失顶点在本地数据源的可解析性。
目标座：Ant/Cae/Cir/Hor/Men/Nor/Pic/Pup/Scl/Ser/Tel（其中 Pup/Ser 已修复，仅剩 9 座）。
逐座统计：连线 CSV 顶点 id 总数、在 Data_XxStar.key_hyg 命中数、经 xg 在 xingguan-stars 命中数。
结论判据：若某座顶点 100% 无法在本地解析 → 真死锁，须等 MCP/外网。
"""
import os, re, collections

APK = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(APK, '..'))
rt = lambda p: open(p, encoding='utf-8').read()

# 1) 项目星表 xingguan-stars.ts
raw = re.search(r'XINGGUAN_STARS_RAW\s*=\s*`(.*?)`', rt(os.path.join(ROOT, 'src', 'modules', 'civilization', 'xingguan-stars.ts')), re.S).group(1)
star_by_xg = {}
con_stars = collections.Counter()
for ln in raw.split('\n'):
    ln = ln.strip()
    if not ln:
        continue
    p = ln.split('|')
    if len(p) < 9:
        continue
    name, xg, mansion, ra, dec, mag, proper, bayer, con = p[:9]
    try:
        float(ra); float(dec); int(xg)
    except ValueError:
        continue
    if not name or not xg:
        continue
    star_by_xg[(name, xg)] = (float(ra), float(dec), con.strip())
    con_stars[con.strip()] += 1

# 2) HYG 桥接 Data_XxStar.csv : kh(列5) -> (name,xg)
kh_to_xg = {}
for ln in rt(os.path.join(APK, 'Data_XxStar.csv')).splitlines()[1:]:
    p = ln.split(',')
    if len(p) < 8:
        continue
    kh = p[5].strip()
    name = p[6].strip()
    xg = p[7].strip()
    if kh:
        kh_to_xg[kh] = (name, xg)

# 3) ConstellationDatabase.csv : id -> abbr
cid_to_abbr = {}
for ln in rt(os.path.join(APK, 'ConstellationDatabase.csv')).splitlines()[1:]:
    p = ln.split(',')
    if len(p) < 2:
        continue
    cid_to_abbr[p[0].strip()] = p[1].strip()

# 4) 连线 CSV : cid -> 顶点 id 序列
lines = collections.defaultdict(list)
for ln in rt(os.path.join(APK, 'Data_Constellation_Line_hygdata.csv')).splitlines()[1:]:
    p = ln.split(',')
    if len(p) < 3:
        continue
    cid = p[0].strip()
    ids = [x for x in p[2].strip().split('#') if x]
    lines[cid].append(ids)

target = ['Ant', 'Cae', 'Cir', 'Hor', 'Men', 'Nor', 'Pic', 'Pup', 'Scl', 'Ser', 'Tel']
print(f"{'座':4} {'星表坐标':>8} {'连线边':>6} {'顶点总':>6} {'kh命中':>6} {'xg命中':>6} {'可解析%':>7}  结论")
print('-' * 70)
for t in target:
    # 该座在星表的星数
    nstars = con_stars.get(t, 0)
    # 该座的连线边
    edges = []
    for cid, segs in lines.items():
        if cid_to_abbr.get(cid) == t:
            for seg in segs:
                edges.append(seg)
    all_ids = []
    for seg in edges:
        all_ids.extend(seg)
    # 去重顶点
    verts = list(dict.fromkeys(all_ids))
    kh_hit = sum(1 for v in verts if v in kh_to_xg)
    xg_hit = 0
    for v in verts:
        if v in kh_to_xg:
            name, xg = kh_to_xg[v]
            if (name, xg) in star_by_xg:
                xg_hit += 1
    total = len(verts)
    pct = (xg_hit / total * 100) if total else 0
    verdict = '死锁(须MCP)' if xg_hit == 0 else ('可补' if xg_hit == total else '部分')
    print(f"{t:4} {nstars:8} {len(edges):6} {total:6} {kh_hit:6} {xg_hit:6} {pct:6.0f}%  {verdict}")

# 5) 额外：xingguan-stars 是否含这些座的星但 Data_XxStar 漏桥接
print('\n===== 星表有星但桥接缺失的座（潜在可补线索）=====')
for t in target:
    nstars = con_stars.get(t, 0)
    # 该座在连线 CSV 的顶点 id 是否可能直接是 xg 形式？
    print(f"  {t}: 项目星表 {nstars} 颗")
