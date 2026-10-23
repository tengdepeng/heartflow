# -*- coding: utf-8 -*-
"""分析 HYG 描述 / 逐星神话 / HYG 神话 对已落地 3151 颗星的覆盖率"""
import csv, io, os, re, sys

sys.stdout.reconfigure(encoding='utf-8')
os.chdir(os.path.dirname(os.path.abspath(__file__)))


def read_csv(p):
    with open(p, encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


xx = read_csv('Data_XxStar.csv')
# ⚠️ Data_HygStarDescription.csv **无表头**，首行即数据（首列 key_hyg）
with open('Data_HygStarDescription.csv', encoding='utf-8-sig', newline='') as f:
    hyg_desc = [{'key_hyg': r[0].strip(), 'text': r[1] if len(r) > 1 else ''}
                for r in csv.reader(f) if r and r[0].strip()]
xx_myth = read_csv('Data_XxStarMyth.csv')
hyg_myth = read_csv('Data_HygStarMyth.csv')

print('XxStar', len(xx), 'HygDesc', len(hyg_desc), 'XxMyth', len(xx_myth), 'HygMyth', len(hyg_myth))

# 已落地逐星：读 xingguan-stars.ts 的原始串
ts = open('../src/modules/civilization/xingguan-stars.ts', encoding='utf-8').read()
_s = ts.index('export const XINGGUAN_STARS_RAW = `') + len('export const XINGGUAN_STARS_RAW = `')
_e = ts.index('`', _s)
raw = ts[_s:_e]
landed = []
for line in raw.split('\n'):
    line = line.strip()
    if not line:
        continue
    parts = line.split('|')
    if len(parts) >= 2:
        landed.append((parts[0].strip(), parts[1].strip()))
print('已落地逐星', len(landed))

# 反查 (name, xg) -> row
idx = {}
for r in xx:
    idx[(r['name'].strip(), r['xg'].strip())] = r

hit_no_key = 0
has_hyg = 0
hyg_desc_hit = 0
hyg_myth_hit = 0
xx_myth_hit = 0
for name, xg in landed:
    r = idx.get((name, xg))
    if r is None:
        hit_no_key += 1
        continue
    if r['key_hyg'].strip():
        has_hyg += 1
        if r['key_hyg'].strip() in {d['key_hyg'].strip() for d in hyg_desc}:
            hyg_desc_hit += 1
        if r['key_hyg'].strip() in {d['key_hyg'].strip() for d in hyg_myth}:
            hyg_myth_hit += 1
    if r['key_xx'].strip() in {d['key_xx'].strip() for d in xx_myth}:
        xx_myth_hit += 1

print('无 key 关联', hit_no_key)
print('有 key_hyg', has_hyg)
print('HYG 描述命中', hyg_desc_hit)
print('HYG 神话命中', hyg_myth_hit)
print('逐星神话命中', xx_myth_hit)

# 反过来看：589 条 HYG 描述里有多少能落到已落地星上
landed_keys = set()
for name, xg in landed:
    r = idx.get((name, xg))
    if r and r['key_hyg'].strip():
        landed_keys.add(r['key_hyg'].strip())
dset = {d['key_hyg'].strip() for d in hyg_desc}
print('HYG 描述总数', len(dset), '其中能落到已落地星', len(landed_keys & dset))

# 样例
for k in list(sorted(landed_keys & dset))[:2]:
    for d in hyg_desc:
        if d['key_hyg'].strip() == k:
            print('样例', k, d[list(d.keys())[1]][:80])
            break
