import json

B = json.load(open('_w2_b10_deep_before.json'))
A = json.load(open('ui_probe_deep_v5.json'))
CLS = ['atl-kpi-label', 'cvp-sub', 'csp-sub', 'sr-stat-label']

def cnt(data):
    d = {}
    for route, arr in data.items():
        for r in arr:
            if r['cls'] in CLS and r.get('wcagFail'):
                d[(route, r['cls'])] = d.get((route, r['cls']), 0) + 1
    return d

cb, ca = cnt(B), cnt(A)
allk = sorted(set(cb) | set(ca))
totb = tota = 0
print("route            | cls                before after")
for k in allk:
    b, a = cb.get(k, 0), ca.get(k, 0)
    totb += b; tota += a
    if b or a:
        print(f"{k[0]:16} | {k[1]:18} {b:4}   {a:4}")
print(f"\n我方 4 选择器 深底失败: {totb} -> {tota}")

# 全局上升检查（除我方 cls 外的其他 cls 是否在我方文件相关 route 新增）
# 这里只报告我方 cls 在 after 的残留
print("\nAFTER 残留(仍失败):", [k for k in allk if ca.get(k, 0) > 0] or "无")
