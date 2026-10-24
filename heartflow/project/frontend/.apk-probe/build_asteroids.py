#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
由 Data_Asteroid.csv 全量生成小行星轨道根数数组，注入 asteroid-data.ts 的锚点。

列映射（0 基，无表头，已用 Ceres/Pallas/Juno/Vesta 真实根数交叉验证）：
  0  id            小行星编号
  1  cn            中文名
  2  en            英文名
  3  H             绝对星等（保留）
  4  (忽略)        反照率/直径等副参数
  5  L             平黄经 (deg)
  6  w             近点角距 ω (deg)
  7  om            升交点黄经 Ω (deg)
  8  i             轨道倾角 (deg)
  9  e             离心率
  10 n             平均每日运动 (deg/day)
  11 a             半长轴 (AU)
  12 epoch         历元儒略日

用法（在 frontend 根目录执行）：
  python .apk-probe/build_asteroids.py
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
FRONTEND = os.path.dirname(HERE)
SRC = os.path.join(HERE, 'Data_Asteroid.csv')
OUT = os.path.join(FRONTEND, 'src', 'modules', 'civilization', 'asteroid-data.ts')
ANCHOR = '/*__ASTEROID_DATA__*/'


def main() -> int:
    if not os.path.exists(SRC):
        print(f'ERROR: 找不到 {SRC}', file=sys.stderr)
        return 1

    rows = []
    skipped = 0
    with open(SRC, 'r', encoding='utf-8') as f:
        for lineno, raw in enumerate(f, start=1):
            line = raw.rstrip('\n')
            if not line.strip():
                continue
            c = line.split(',')
            if len(c) < 13:
                print(f'WARN: 第 {lineno} 行列数不足 ({len(c)})，跳过', file=sys.stderr)
                skipped += 1
                continue
            try:
                id_ = int(c[0])
                cn = c[1].strip()
                en = c[2].strip()
                H = c[3].strip()
                L = c[5].strip()
                w = c[6].strip()
                om = c[7].strip()
                i = c[8].strip()
                e = c[9].strip()
                n = c[10].strip()
                a = c[11].strip()
                epoch = c[12].strip()
            except (ValueError, IndexError) as ex:
                print(f'WARN: 第 {lineno} 行解析失败 ({ex})，跳过', file=sys.stderr)
                skipped += 1
                continue
            # 字符串字段用单引号包裹；英文名可能含撇号（如 Xi'an），需转义为 \'
            # 以免提前闭合 TS 字符串字面量。
            cn_esc = cn.replace("'", "\\'")
            en_esc = en.replace("'", "\\'")
            # 直接透传原始数值字符串，避免重格式化丢精度。
            rows.append(
                "  { id: %d, cn: '%s', en: '%s', H: %s, a: %s, e: %s, i: %s, "
                "om: %s, w: %s, L: %s, n: %s, epoch: %s },"
                % (id_, cn_esc, en_esc, H, a, e, i, om, w, L, n, epoch)
            )

    if not rows:
        print('ERROR: 未解析到任何小行星行', file=sys.stderr)
        return 1

    block = '\n'.join(rows)
    with open(OUT, 'r', encoding='utf-8') as f:
        txt = f.read()

    # 幂等：替换 `export const ASTEROIDS: IAsteroidOrbit[] = [ ... ]` 数组内部，
    # 无论当前是锚点占位还是旧数据都能重生成（不依赖锚点是否存在）。
    pattern = re.compile(r"(export const ASTEROIDS: IAsteroidOrbit\[\] = \[)(.*?)(\n\])", re.S)
    if not pattern.search(txt):
        print(f'ERROR: {OUT} 中未找到 ASTEROIDS 数组定义', file=sys.stderr)
        return 1

    txt = pattern.sub(lambda m: m.group(1) + "\n" + block + m.group(3), txt)
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(txt)

    print(f'OK: 写入 {len(rows)} 颗小行星（跳过 {skipped} 行）到 {OUT}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
