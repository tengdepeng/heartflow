import json
B = json.load(open('_w2_b10_light_before_bak.json'))
A = json.load(open('_w2_b10_light_after.json'))
CLS = ['atl-kpi-label', 'cvp-sub', 'csp-sub', 'sr-stat-label']

def cnt(data):
    d = {}
    for route, arr in data.items():
        for r in arr:
            if r['cls'] in CLS and r.get('wcagFail'):
                d[(route, r['cls'])] = d.get((route, r['cls']), 0) + 1
    return d

cb, ca = cnt(B), cnt(A)
print('浅底 我方4选择器 失败: before', sum(cb.values()), ' -> after', sum(ca.values()))
print('after 残留:', [k for k in ca if ca[k] > 0] or '无')
