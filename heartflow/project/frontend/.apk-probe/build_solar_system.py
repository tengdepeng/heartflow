"""生成 src/modules/sky/solar-system.ts（太阳系天体档案，自动生成）。

来源：APK assets/Data_SolarSystem.csv（10 条：太阳 / 八大行星 / 月球 / 冥王星）
字段：key,idcn,en,descript,szxx,defDis,maxDis,minDis,uiOffset,dis
  · descript —— 中文科普正文（APK 用字面 \\n 分段）
  · szxx     —— 物理参数串，形如「半径&695500公里&相对半径&109×地球&…」，按 `&` 两两成对

⚠️ 本文件**不含任何占星/运势内容**：APK 的西方星座表 Data_Constellation_Content 里
有一列 `Astrology`（星座运势），按项目「纯天文命名，与西方占星无涉」的立场**不落地**。

⚠️ 转义纪律（沿用既有约定）：反斜杠 / 反引号 / ${ 转义，正文 `|` → 全角 `｜`。
"""
import csv
import os

OUT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(OUT)
TARGET = os.path.join(ROOT, "src", "modules", "sky", "solar-system.ts")

with open(os.path.join(OUT, "Data_SolarSystem.csv"), encoding="utf-8-sig", newline="") as f:
    rows = list(csv.DictReader(f))


def esc(s: str) -> str:
    s = s.replace("\\", "\\\\")
    s = s.replace("`", "\\`")
    s = s.replace("${", "\\${")
    s = s.replace("|", "｜")
    return s


def pairs(sz: str, limit: int = 6):
    """「名&值&名&值…」→ [[名, 值], …]（取前 limit 对，滤掉空）"""
    p = [x.strip() for x in sz.split("&") if x.strip()]
    out = []
    for i in range(0, len(p) - 1, 2):
        out.append([p[i], p[i + 1]])
        if len(out) >= limit:
            break
    return out


entries = []
for r in rows:
    if not (r.get("idcn") or "").strip():
        continue
    name = r["idcn"].strip()
    desc = (r.get("descript") or "").strip()
    facts = pairs(r.get("szxx") or "")
    entries.append(
        {
            "key": r["key"].strip(),
            "name": name,
            "en": (r.get("en") or "").strip(),
            "desc": esc(desc),
            "facts": [[esc(a), esc(b)] for a, b in facts],
            "dis": (r.get("dis") or "").strip(),
        }
    )

lines = []
for e in entries:
    fstr = "‖".join(f"{a}::{b}" for a, b in e["facts"])  # ‖ 分隔项，:: 分隔名与值
    lines.append(f"{e['name']}|{e['en']}|{e['key']}|{e['dis']}|{fstr}|{e['desc']}")

body = "\n".join(lines)

src = f'''// ============================================================
// 太阳系天体档案（自动生成 · 本地静态 · 零联网）
//
// 来源：APK assets/Data_SolarSystem.csv（10 条：太阳 / 八大行星 / 月球 / 冥王星）
// 字段：中文名 | 英文名 | key | 视距档 | 物理参数 | 科普正文
//
// ⚠️ 自动生成文件，勿手改；重新生成：.apk-probe/build_solar_system.py
// 行内分隔符：「|」分字段、「‖」分参数项、「::」分参数名与值（均避开了正文符号）。
//
// ⚠️ 只含**天文学科普**（半径/体积/距离等物理参数与天体介绍），
//    **不含任何占星或运势内容** —— 项目立场：纯天文命名，与西方占星无涉。
//    据此，APK 的 Data_Constellation_Content.csv 中 `Astrology` 列**一律不落地**。
// ============================================================

/** 一个太阳系天体 */
export interface SolarSystemBody {{
  /** 中文名（如「木星」） */
  name: string
  /** 英文名（如「Jupiter」） */
  en: string
  /** APK 主键（如 SolarSystem_5） */
  key: string
  /** 视距档（APK 的展示用距离值） */
  dis: string
  /** 物理参数（半径 / 相对半径 / 体积…两两成对） */
  facts: Array<[string, string]>
  /** 科普正文（APK 用字面 \\\\n 分段，渲染前需按 '\\\\n' 切开） */
  desc: string
}}

const BODY_INDEX: Map<string, SolarSystemBody> = new Map(
  `{body}
`
    .split('\\n')
    .filter(Boolean)
    .map((l) => {{
      const p = l.split('|')
      const facts = (p[4] || '')
        .split('‖')
        .filter(Boolean)
        .map((x) => {{
          const i = x.indexOf('::')
          return (i < 0 ? [x, ''] : [x.slice(0, i), x.slice(i + 2)]) as [string, string]
        }})
      const b: SolarSystemBody = {{
        name: p[0] ?? '',
        en: p[1] ?? '',
        key: p[2] ?? '',
        dis: p[3] ?? '',
        facts,
        desc: p[5] ?? '',
      }}
      return [b.name, b] as [string, SolarSystemBody]
    }}),
)

/** 全部太阳系天体（10 条） */
export const SOLAR_SYSTEM: readonly SolarSystemBody[] = [...BODY_INDEX.values()]

/** 按中文名取天体档案（无则 null） */
export function solarSystemOf(name: string): SolarSystemBody | null {{
  return BODY_INDEX.get(name) ?? null
}}

/** 科普正文按字面 \\\\n 切段（APK 的换行是两字符，非真换行） */
export function solarSystemDescLines(b: SolarSystemBody): string[] {{
  return b.desc ? b.desc.split('\\\\n').filter(Boolean) : []
}}

/** 天体条数（用于自检） */
export const SOLAR_SYSTEM_COUNT = BODY_INDEX.size
'''

with open(TARGET, "w", encoding="utf-8") as f:
    f.write(src)

print("条数:", len(entries), "覆盖:", [e["name"] for e in entries])
print("参数项样例:", entries[0]["facts"][:3])
print("生成:", TARGET, os.path.getsize(TARGET) // 1024, "KB")
