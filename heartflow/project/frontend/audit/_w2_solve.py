# -*- coding: utf-8 -*-
"""W2 求解器：给定 (前景色, 背景色, 门槛)，反解达标所需的最小 opacity。

W2 的修复动作绝大多数是「把过度压低的 opacity 提到达标下限」，
手算 gamma 易错，故统一由本脚本二分求解并输出建议表。

用法:
  python audit/_w2_solve.py            # 对基线中出现的所有 (cls,color,bg) 组合求解
  python audit/_w2_solve.py --top 20
输出: audit/_w2_solve.json
"""
import json, os, re, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def srgb(c):
    f = lambda x: (x / 255) / 12.92 if x / 255 <= 0.03928 else (((x / 255) + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])


def ratio(fg, bg):
    a, b = srgb(fg), srgb(bg)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def over(fg, bg, a):
    return tuple(fg[i] * a + bg[i] * (1 - a) for i in range(3))


def parse(s):
    m = re.findall(r'[\d.]+', str(s))
    if len(m) < 3:
        return None
    v = [float(x) for x in m[:3]]
    a = float(m[3]) if len(m) > 3 else 1.0
    return tuple(v), a


def solve(fg_rgb, bg_rgb, need, cur=0.0, step=0.01, margin=0.06):
    """从 cur 向上找最小 opacity（两位精度）使合成后 ratio >= need + 余量。

    余量用于避开边界抖动（浮点与浏览器实现的微小差异会让 4.50 在复测时掉到 4.49）。
    即使完全不透明也不达标则返回 None —— 那种情况必须换前景色，提 opacity 无用。
    """
    a = cur
    while a <= 1.0 + 1e-9:
        if ratio(over(fg_rgb, bg_rgb, a), bg_rgb) >= need + margin:
            return round(a, 2)
        a += step
    return None


def main():
    data = json.load(open(os.path.join(ROOT, 'audit', '_w2_base_v3.json'), encoding='utf-8'))
    wf = [x for k, v in data.items() if k != 'career-sim' for x in v if x['wcagFail']]

    # 按 (cls, color, bgColor, need) 聚合 —— 同一组合只需解一次
    groups = collections.OrderedDict()
    for x in wf:
        key = (x['cls'], x['color'], x['bgColor'], x['need'])
        g = groups.setdefault(key, {'n': 0, 'opTotals': collections.Counter(), 'ratios': []})
        g['n'] += 1
        g['opTotals'][x['opTotal']] += 1
        g['ratios'].append(x['ratio'])

    out = []
    for (cls, color, bg, need), g in groups.items():
        fg = parse(color)
        bgc = parse(bg)
        if not fg or not bgc:
            continue
        fg_rgb, _ = fg
        bg_rgb, _ = bgc
        cur_op = g['opTotals'].most_common(1)[0][0]
        # 祖先累乘的 opacity（opTotal）减去自身声明值后无法静态拆分，
        # 故统一按「元素自身 opacity 目标 = 解 / 祖先系数」换算，此处给出整体 opTotal 目标。
        need_op = solve(fg_rgb, bg_rgb, need, cur=cur_op)
        out.append({
            'cls': cls, 'n': g['n'], 'color': color, 'bg': bg, 'need': need,
            'curRatio': min(g['ratios']), 'curOpTotal': cur_op,
            'needOpTotal': need_op,
            'fixableByOpacity': need_op is not None,
        })

    out.sort(key=lambda d: -d['n'])
    json.dump(out, open(os.path.join(ROOT, 'audit', '_w2_solve.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=2)

    top = int(os.environ.get('TOP', '18'))
    print(f'组合数 {len(out)}   违规 {len(wf)}')
    print(f'\n{"n":>5} {"cls":<28} {"curOp":>6} {"needOp":>7} {"cur→目标":>12}  {"fg":<22}{"bg":<18}need')
    for d in out[:top]:
        no = d['needOpTotal']
        arrow = f"{d['curRatio']:.2f}→{d['need']}" if no is None else f"{d['curRatio']:.2f}→{d['need']}"
        print(f"{d['n']:>5} .{d['cls']:<27} {d['curOpTotal']:>6} "
              f"{('-' if no is None else f'{no:.2f}'):>7} {arrow:>12}  "
              f"{d['color']:<22}{d['bg']:<18}{d['need']}")
    n_fix = sum(d['n'] for d in out if d['fixableByOpacity'])
    print(f'\n可仅靠提 opacity 达标: {n_fix}/{len(wf)}   需换前景色: {len(wf) - n_fix}')
    print('→ audit/_w2_solve.json')


if __name__ == '__main__':
    main()
