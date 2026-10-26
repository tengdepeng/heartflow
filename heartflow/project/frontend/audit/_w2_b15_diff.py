import json, collections

AUD = 'E:/Heartflow/heartflow/project/frontend/audit'
MY = {'ntp-sub', 'ntp-tab', 'ntp-chip', 'ntp-card-name', 'ntp-card-desc', 'ntp-card-meta',
      'bap-block-title', 'bap-radar-label', 'bap-radar-val', 'bap-snap-btn', 'bap-empty',
      'bap-pred-label', 'bap-pred-val'}

def fc(p):
    d = json.load(open(p, encoding='utf-8'))
    c = collections.Counter()
    for r, items in d.items():
        for it in items:
            if it.get('wcagFail'):
                c[(r, it.get('cls'))] += 1
    return c

db = fc(f'{AUD}/_w2_b14_deep_after.json')
da = fc(f'{AUD}/ui_probe_deep_v5.json')
lb = fc(f'{AUD}/_w2_b14_light_after.json')
la = fc(f'{AUD}/_w2_b15_light_after.json')

def agg(c, cls):
    return sum(n for (r, c2), n in c.items() if c2 == cls)

print('===== 深底定向核对（我方 13 cls）=====')
tot_b = tot_a = 0
for cl in sorted(MY):
    b, a = agg(db, cl), agg(da, cl)
    tot_b += b; tot_a += a
    st = 'OK 归零' if b > 0 and a == 0 else ('保持0' if b == 0 and a == 0 else '⚠异常')
    print(f'  {cl:18} before={b:3} after={a:3} -> {st}')
print(f'  深底我方合计 before={tot_b} after={tot_a}  Δ={tot_a-tot_b}')

print('\n===== 浅底定向核对（我方 13 cls）=====')
tot_b = tot_a = 0
for cl in sorted(MY):
    b, a = agg(lb, cl), agg(la, cl)
    tot_b += b; tot_a += a
    st = 'OK 归零' if b > 0 and a == 0 else ('保持0（零退化）' if b == 0 and a == 0 else ('✅改善' if a < b else '⚠退化'))
    print(f'  {cl:18} before={b:3} after={a:3} -> {st}')
print(f'  浅底我方合计 before={tot_b} after={tot_a}  Δ={tot_a-tot_b}')

def scan(b, a, tag):
    keys = set(b) | set(a)
    reg = [(k, b.get(k, 0), a.get(k, 0)) for k in sorted(keys) if a.get(k, 0) > b.get(k, 0)]
    imp = [(k, b.get(k, 0), a.get(k, 0)) for k in sorted(keys) if a.get(k, 0) < b.get(k, 0)]
    print(f'\n{tag} 全局：改善 {len(imp)} 项(-{sum(x[1]-x[2] for x in imp)})，退化 {len(reg)} 项(+{sum(x[2]-x[1] for x in reg)})')
    for k, bb, aa in reg:
        print(f'  ⚠ {k[0]}|{k[1]:22} {bb}->{aa} (+{aa-bb})')
    print(f'{tag} 总失败: before={sum(b.values())} after={sum(a.values())}  Δ={sum(a.values())-sum(b.values())}')

scan(db, da, '深底')
scan(lb, la, '浅底')
