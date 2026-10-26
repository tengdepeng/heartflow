#!/usr/bin/env python3
"""9 座部分可解析顶点的边连通性诊断。
对每座：统计折线数、顶点可解析数/总数、可画边(两端都在本地可解析)数/总边。
目的：判断部分可解析座能否在本地画出『部分星座轮廓』，而非全死锁。"""
import os, re, collections

APK = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(APK, '..'))
rt = lambda p: open(p, encoding='utf-8').read()

raw = re.search(r'XINGGUAN_STARS_RAW\s*=\s*`(.*?)`', rt(os.path.join(ROOT, 'src', 'modules', 'civilization', 'xingguan-stars.ts')), re.S).group(1)
star_by_xg = {}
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

kh_to_xg = {}
for ln in rt(os.path.join(APK, 'Data_XxStar.csv')).splitlines()[1:]:
    p = ln.split(',')
    if len(p) < 8:
        continue
    kh = p[5].strip(); name = p[6].strip(); xg = p[7].strip()
    if kh:
        kh_to_xg[kh] = (name, xg)

cid_to_abbr = {}
for ln in rt(os.path.join(APK, 'ConstellationDatabase.csv')).splitlines()[1:]:
    p = ln.split(',')
    if len(p) >= 2:
        cid_to_abbr[p[0].strip()] = p[1].strip()

lines = collections.defaultdict(list)
for ln in rt(os.path.join(APK, 'Data_Constellation_Line_hygdata.csv')).splitlines()[1:]:
    p = ln.split(',')
    if len(p) < 3:
        continue
    cid = p[0].strip()
    ids = [x for x in p[2].strip().split('#') if x]
    lines[cid].append(ids)

def resolvable(vid):
    if vid in kh_to_xg:
        name, xg = kh_to_xg[vid]
        return (name, xg) in star_by_xg
    return False

target = ['Ant', 'Cae', 'Cir', 'Hor', 'Men', 'Nor', 'Pic', 'Pup', 'Scl', 'Ser', 'Tel']
print(f"{'座':4} {'折线':>4} {'顶点解/总':>9} {'可画边/总边':>12}  结论")
print('-' * 60)
for t in target:
    polys = [seg for cid, segs in lines.items() if cid_to_abbr.get(cid) == t for seg in segs]
    total_verts = list(dict.fromkeys([v for seg in polys for v in seg]))
    res_verts = [v for v in total_verts if resolvable(v)]
    total_edges = 0; draw_edges = 0
    for seg in polys:
        for a, b in zip(seg, seg[1:]):
            total_edges += 1
            if resolvable(a) and resolvable(b):
                draw_edges += 1
    nverts = len(total_verts)
    rverts = len(res_verts)
    verdict = '全死锁' if draw_edges == 0 else ('部分可画' if draw_edges < total_edges else '全可画')
    print(f"{t:4} {len(polys):4} {rverts:3}/{nverts:<3} {draw_edges:4}/{total_edges:<4}  {verdict}")
