#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成 src/modules/civilization/western-constellation-content.ts

数据源（本地 APK 解包产物，零联网）：
  1. .apk-probe/ConstellationDatabase.csv
     表头：id,key_hyg,RA,Dec,RejectionMesh,size,cn,en
     - id   : 1..88（与内容表 key 一一对应）
     - key_hyg: IAU 三字母缩写（Ari / Tau / ... / Vir）
     - cn   : 中文名（白羊座）
     - en   : 英文名（Aries）
  2. .apk-probe/Data_Constellation_Content.csv
     表头：key,info,myth,Astrology
     - key  : 1..88
     - info : 星座简介（面积 / 位置 / 排行，纯天文）
     - myth : 星座神话（希腊罗马神话，中文叙事）

join 键：ConstellationDatabase.id == Data_Constellation_Content.key

⚠️ 数据伦理：Astrology 列（生日 / 运势 / 占星）**一律不导入**。
   本功能只呈现天文与神话叙事，与西方占星无涉。脚本末尾有断言把关。

用法（仓库根 frontend/ 下执行，幂等可重复运行）：
    python .apk-probe/build_western_content.py
"""
from __future__ import annotations

import csv
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_CSV = ROOT / ".apk-probe" / "ConstellationDatabase.csv"
CONTENT_CSV = ROOT / ".apk-probe" / "Data_Constellation_Content.csv"
OUT_TS = ROOT / "src" / "modules" / "civilization" / "western-constellation-content.ts"

# 只允许出现在输出里的字段（Astrology 不在其中）
ALLOWED_FIELDS = ("key", "abbr", "cn", "en", "info", "myth")
# 占星特征词：一旦在输出正文里出现即中止（防 Astrology 列泄漏）
ASTRO_MARKERS = ("Astrology", "出生日期", "运势", "星座运势", "幸运", "守护星", "幸运色", "幸运数字")

# 源表占位符：APK 对「没有内容」的单元格填的是字面量 'empty' 而非真空值
# （实测 key=55 狐狸座 Vul 的 myth 列就是 'empty'）。直接入库会让 UI 把
# 「empty」五个字母当正文显示给用户 ⇒ 归一化为真空串，由 UI 侧优雅降级。
PLACEHOLDERS = frozenset({"empty", "null", "none", "n/a", "-", "--", "无"})


def normalize(raw: str) -> tuple[str, bool]:
    """占位符 → 空串；返回 (归一化后的值, 是否为占位符被清零)。"""
    v = raw.strip()
    return ("", True) if v.lower() in PLACEHOLDERS else (v, False)


def read_csv(path: Path) -> list[dict[str, str]]:
    """用 csv.DictReader 解析（字段内含逗号/引号，必须走 csv 模块）。"""
    with path.open("r", encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


def esc(s: str) -> str:
    """转义为 TS 单引号字符串字面量内容。"""
    return (
        s.replace("\\", "\\\\")
        .replace("'", "\\'")
        .replace("\r", "\\r")
        .replace("\n", "\\n")
    )


def main() -> int:
    db_rows = read_csv(DB_CSV)
    content_rows = read_csv(CONTENT_CSV)

    # 显式断言：Astrology 列存在但被排除
    assert "Astrology" in (content_rows[0] if content_rows else {}), (
        "Data_Constellation_Content.csv 缺少 Astrology 列（表头已变？请复核）"
    )

    by_id: dict[str, dict[str, str]] = {r["id"]: r for r in db_rows}
    items: list[dict[str, object]] = []
    missing: list[str] = []
    emptied: list[str] = []

    for c in content_rows:
        key = c["key"]
        db = by_id.get(key)
        if db is None:
            missing.append(key)
            continue
        info, info_ph = normalize(c["info"])
        myth, myth_ph = normalize(c["myth"])
        if info_ph or myth_ph:
            fields = "/".join(f for f, p in (("info", info_ph), ("myth", myth_ph)) if p)
            emptied.append(f"key={key} {db['key_hyg']} {db['cn']} 的 {fields} 为占位符 → ''")
        items.append(
            {
                "key": int(key),
                "abbr": db["key_hyg"].strip(),
                "cn": db["cn"].strip(),
                "en": db["en"].strip(),
                "info": info,
                "myth": myth,
            }
        )

    assert not missing, f"内容表有 key 在星座表中找不到：{missing}"
    assert len(items) == 88, f"期望 88 条，实际 {len(items)} 条"
    assert len({i["key"] for i in items}) == 88, "key 不唯一"

    items.sort(key=lambda i: int(i["key"]))

    lines: list[str] = []
    for it in items:
        lines.append("  {")
        lines.append(f"    key: {it['key']},")
        lines.append(f"    abbr: '{esc(str(it['abbr']))}',")
        lines.append(f"    cn: '{esc(str(it['cn']))}',")
        lines.append(f"    en: '{esc(str(it['en']))}',")
        lines.append(f"    info: '{esc(str(it['info']))}',")
        lines.append(f"    myth: '{esc(str(it['myth']))}',")
        lines.append("  },")
    array_body = "\n".join(lines)

    with_info = sum(1 for i in items if str(i["info"]))
    with_myth = sum(1 for i in items if str(i["myth"]))
    abbrs = len({str(i["abbr"]) for i in items})

    # ---- 数据伦理断言：输出正文不得含 Astrology 字段或占星特征词 ----
    for field in ALLOWED_FIELDS:
        assert field != "Astrology"
    for marker in ASTRO_MARKERS:
        assert marker not in array_body, f"输出正文出现占星特征词：{marker}"
    assert "Astrology" not in array_body, "输出正文出现 Astrology（零泄漏断言失败）"

    # ---- 占位符断言：任何字段都不得残留 'empty' 一类字面量 ----
    for it in items:
        for field in ("cn", "en", "info", "myth"):
            assert str(it[field]).lower() not in PLACEHOLDERS, (
                f"key={it['key']} 的 {field} 仍是占位符：{it[field]!r}"
            )

    header = """// ============================================================
// 西方星座档案（本地静态数据 · 零联网）
//
// 数据来源（APK 解包产物，本地文件，构建期一次性固化进本模块）：
//   · .apk-probe/ConstellationDatabase.csv（表头 id,key_hyg,RA,Dec,...,cn,en）
//       —— 取 id（→key）、key_hyg（→abbr，IAU 三字母缩写）、cn、en
//   · .apk-probe/Data_Constellation_Content.csv（表头 key,info,myth,Astrology）
//       —— 取 info（简介）、myth（神话）
// join 键：ConstellationDatabase.id == Data_Constellation_Content.key（88/88 全匹配）
//
// 生成脚本（幂等，可重复运行）：
//   python .apk-probe/build_western_content.py
//
// ⚠️ 数据伦理：源表第四列 Astrology（生辰 / 每日运程 / 占星术）**已剔除，零导入**。
//    本模块只呈现天文事实（面积 / 位置 / 排行）与希腊罗马神话叙事，
//    与西方占星无涉。
//
// 占位符归一化：APK 对「没有内容」的单元格填的是字面量 'empty' 而非真空值
//   （实测 key=55 狐狸座 Vul 的 myth 列）⇒ 已归一化为 ''，
//   由 UI 侧优雅降级（不渲染空段，给「本座暂无神话记载」兜底文案）。
// ============================================================

/** 单条西方星座档案 */
export interface IWesternConstContent {
  /** 1..88，与 ConstellationDatabase.id / Data_Constellation_Content.key 对应 */
  key: number
  /** IAU 三字母缩写，如 'Vir' */
  abbr: string
  /** 中文名，如 '处女座' */
  cn: string
  /** 英文名，如 'Virgo' */
  en: string
  /** 简介（纯天文：面积 / 位置 / 排行） */
  info: string
  /** 神话（希腊罗马神话叙事） */
  myth: string
}

/** 全部 88 条西方星座档案，按 key 1..88 升序 */
export const WESTERN_CONST_CONTENT: IWesternConstContent[] = [
__ARRAY__
]

/** 档案统计（用于自检与测试断言） */
export const WESTERN_CONST_CONTENT_STATS = {
  constellations: __TOTAL__,
  withInfo: __WITH_INFO__,
  withMyth: __WITH_MYTH__,
  abbrs: __ABBR__,
} as const

/**
 * 按 IAU 三字母缩写查档案（大小写不敏感，自动 trim）。
 * 查不到返回 undefined —— 调用方应优雅降级（例如连线表里有缩写但档案缺失）。
 */
export function westernConstByAbbr(abbr: string): IWesternConstContent | undefined {
  const k = abbr.trim().toLowerCase()
  return WESTERN_CONST_CONTENT.find((c) => c.abbr.toLowerCase() === k)
}
"""

    out = (
        header.replace("__ARRAY__", array_body)
        .replace("__TOTAL__", str(len(items)))
        .replace("__WITH_INFO__", str(with_info))
        .replace("__WITH_MYTH__", str(with_myth))
        .replace("__ABBR__", str(abbrs))
    )

    OUT_TS.parent.mkdir(parents=True, exist_ok=True)

    # 幂等：已存在则只替换数组内部 + 统计数字，保留文件其余部分
    # 幂等：把「文件头注释」也纳入替换范围，避免注释更新后旧文件永远保留旧头
    header_block = out.split("/** 单条西方星座档案 */")[0]

    if OUT_TS.exists():
        old = OUT_TS.read_text(encoding="utf-8")
        new = re.sub(
            r"^[\s\S]*?(?=/\*\* 单条西方星座档案 \*/)",
            lambda _m: header_block,
            old,
            count=1,
        )
        new = re.sub(
            r"(export const WESTERN_CONST_CONTENT: IWesternConstContent\[\] = \[\n).*?(\n\]\n)",
            lambda m: m.group(1) + array_body + m.group(2),
            old,
            count=1,
            flags=re.S,
        )
        new = re.sub(
            r"(constellations: )\d+(,\n  withInfo: )\d+(,\n  withMyth: )\d+(,\n  abbrs: )\d+",
            lambda m: (
                f"{m.group(1)}{len(items)}{m.group(2)}{with_info}"
                f"{m.group(3)}{with_myth}{m.group(4)}{abbrs}"
            ),
            new,
            count=1,
        )
        if new == old:
            new = out  # 结构不匹配（首次/格式变更）→ 整份重写
    else:
        new = out

    OUT_TS.write_text(new, encoding="utf-8")

    print(f"OK  {OUT_TS.relative_to(ROOT)}")
    print(f"    constellations={len(items)} withInfo={with_info} withMyth={with_myth} abbrs={abbrs}")
    if emptied:
        print(f"    占位符归一化 {len(emptied)} 处（UI 侧优雅降级，不渲染空段）：")
        for line in emptied:
            print(f"      · {line}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
