"""生成两个补充数据模块（自动生成，勿手改）。

 ① src/modules/civilization/xingguan-star-hyg.ts
    逐星的「西方天文视角」：西文描述（APK Data_HygStarDescription，589 条）
    + 西文传说（APK Data_HygStarMyth，16 条）。按 key_hyg 关联。
    体积较大 ⇒ **懒加载**（动态 import）。

 ② src/modules/civilization/xingguan-myth.ts
    逐星传说（APK Data_XxStarMyth，10 条）+ 星官传说（APK Data_XingguanMyth，15 条）。
    体积极小 ⇒ 静态引入即可。

关联路径：已落地逐星键「星名|星官ID」
  → Data_XxStar.csv 的 (name, xg) → key_xx / key_hyg
  → key_hyg → HYG 描述/传说；key_xx → 逐星传说

⚠️ 转义纪律（沿用 build_star_desc.py）：
   · APK 正文换行是**字面 \\n（反斜杠 n）**，源码写成 `\\\\n`
   · 模板字符串内转义 反斜杠 / 反引号 / ${ ；正文 `|` → 全角 `｜`
"""
import csv
import os

OUT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(OUT)
CIV = os.path.join(ROOT, "src", "modules", "civilization")
STARS_TS = os.path.join(CIV, "xingguan-stars.ts")
XG_TS = os.path.join(CIV, "xingguan-data.ts")


def rows_of(path, has_header):
    with open(path, encoding="utf-8-sig", newline="") as f:
        r = list(csv.reader(f))
    return r[1:] if has_header and r else r


# ---------- 1) 已落地逐星键（星名|星官ID） ----------
ts = open(STARS_TS, encoding="utf-8").read()
_s = ts.index("export const XINGGUAN_STARS_RAW = `") + len("export const XINGGUAN_STARS_RAW = `")
_e = ts.index("`", _s)
stars = []
for l in ts[_s:_e].split("\n"):
    if not l.strip():
        continue
    p = l.split("|")
    stars.append((p[0], p[1]))

# ---------- 2) (name,xg) -> key_xx / key_hyg ----------
key_xx_of, key_hyg_of = {}, {}
for r in rows_of(os.path.join(OUT, "Data_XxStar.csv"), True):
    if len(r) < 8:
        continue
    key_xx_of[(r[6].strip(), r[7].strip())] = r[0].strip()
    # 表头：key_xx,hip,hd,hr,nebula,key_hyg,name,xg ⇒ key_hyg 是索引 5
    key_hyg_of[(r[6].strip(), r[7].strip())] = r[5].strip() if len(r) > 5 else ""

# ---------- 3) 取各表 ----------
# HYG 描述：无表头，首列 key_hyg，其余为正文（正文可能含逗号，故 join）
hyg_desc = {}
with open(os.path.join(OUT, "Data_HygStarDescription.csv"), encoding="utf-8-sig", newline="") as f:
    for r in csv.reader(f):
        if r and r[0].strip().isdigit():
            hyg_desc[r[0].strip()] = ",".join(r[1:]).strip()

hyg_myth = {r[0].strip(): (r[1] if len(r) > 1 else "") for r in rows_of(os.path.join(OUT, "Data_HygStarMyth.csv"), True)}
xx_myth = {r[0].strip(): (r[1] if len(r) > 1 else "") for r in rows_of(os.path.join(OUT, "Data_XxStarMyth.csv"), True)}
xg_myth_key = {r[0].strip(): (r[1] if len(r) > 1 else "") for r in rows_of(os.path.join(OUT, "Data_XingguanMyth.csv"), True)}
xg_name_of = {r[0].strip(): r[1].strip() for r in rows_of(os.path.join(OUT, "Data_Xingguan.csv"), True) if len(r) > 1}


def esc(s: str) -> str:
    s = s.replace("\\", "\\\\")
    s = s.replace("`", "\\`")
    s = s.replace("${", "\\${")
    s = s.replace("|", "｜")
    return s


# ---------- 4) 逐星西文表 ----------
rows, n_desc, n_myth, pipe_hit = [], 0, 0, 0
for name, xg in stars:
    k = key_hyg_of.get((name, xg), "")
    d = hyg_desc.get(k, "") if k else ""
    m = hyg_myth.get(k, "") if k else ""
    if d:
        n_desc += 1
    if m:
        n_myth += 1
    if "|" in d or "|" in m:
        pipe_hit += 1
    rows.append(f"{name}|{xg}|{esc(d)}|{esc(m)}")

body = "\n".join(rows)
src_hyg = f'''// ============================================================
// 二十八宿逐星 · 西方天文视角（自动生成 · 本地静态 · 零联网）
//
// 来源：APK assets/Data_HygStarDescription.csv（key_hyg → 西文描述，589 条）
//       APK assets/Data_HygStarMyth.csv（key_hyg → 西文传说，16 条）
//       经 assets/Data_XxStar.csv 的 (星名, 星官ID) → key_hyg 关联到已落地逐星。
//
// ⚠️ 自动生成文件，勿手改；重新生成：.apk-probe/build_star_more.py
// ⚠️ 体积较大（约 {len(body.encode('utf-8')) // 1024} KB UTF-8），请**动态 import** 懒加载，勿静态引入主包。
//
// 行格式："星名|星官ID|西文描述|西文传说"（后两列可为空串）。
// 覆盖：{n_desc} / {len(stars)} 颗星有西文描述，{n_myth} 颗有西文传说。
// ⚠️ 仅作天文知识呈现（现代星座体系的科普转述），不作任何评判（宪法：只呈现不评判）。
// ============================================================

/** 逐星西文原始表：每行 "星名|星官ID|西文描述|西文传说" */
export const XINGGUAN_STAR_HYG_RAW = `{body}
`

/**
 * 西文索引：键 "星名|星官ID" → [描述, 传说]。
 * ⚠️ 描述/传说内不得出现 `|`（生成时已替换为全角 `｜`），故按 `|` 切分安全。
 */
const HYG_INDEX: Map<string, [string, string]> = new Map(
  XINGGUAN_STAR_HYG_RAW.split('\\n')
    .filter(Boolean)
    .map((l) => {{
      const p = l.split('|')
      return [p[0] + '|' + p[1], [p[2] ?? '', p[3] ?? '']] as [string, [string, string]]
    }}),
)

/** 取某颗星的西文描述（无则空串） */
export function hygDescOf(key: string): string {{
  return HYG_INDEX.get(key)?.[0] ?? ''
}}

/** 取某颗星的西文传说（无则空串） */
export function hygMythOf(key: string): string {{
  return HYG_INDEX.get(key)?.[1] ?? ''
}}

/** 有西文描述的星数（用于自检与展示） */
export const STAR_HYG_DESC_COUNT = [...HYG_INDEX.values()].filter((v) => v[0]).length

/** 有西文传说的星数 */
export const STAR_HYG_MYTH_COUNT = [...HYG_INDEX.values()].filter((v) => v[1]).length
'''

# ---------- 5) 传说小表（逐星 10 + 星官 15） ----------
mrows, m_miss = [], 0
for name, xg in stars:
    k = key_xx_of.get((name, xg), "")
    t = xx_myth.get(k, "") if k else ""
    if not t:
        continue
    mrows.append(f"{name}|{xg}|{esc(t)}")

xg_rows, xg_miss = [], 0
for k, t in sorted(xg_myth_key.items(), key=lambda kv: int(kv[0])):
    nm = xg_name_of.get(k, "")
    if not nm or not t.strip():
        xg_miss += 1
        continue
    xg_rows.append(f"{nm}|{esc(t)}")

mbody = "\n".join(mrows)
xgbody = "\n".join(xg_rows)
src_myth = f'''// ============================================================
// 二十八宿 · 传说（自动生成 · 本地静态 · 零联网）
//
// 来源：APK assets/Data_XxStarMyth.csv（key_xx → 逐星传说，10 条）
//       APK assets/Data_XingguanMyth.csv（key_xg → 星官传说，15 条）
//
// ⚠️ 自动生成文件，勿手改；重新生成：.apk-probe/build_star_more.py
// 体积极小（约 {(len(mbody.encode('utf-8')) + len(xgbody.encode('utf-8'))) // 1024} KB），可静态引入。
//
// ⚠️ 传说属**民间叙事**（各家说法或有出入），仅作文化呈现，不作任何评判。
// ============================================================

/** 逐星传说原始表：每行 "星名|星官ID|传说" */
export const XINGGUAN_STAR_MYTH_RAW = `{mbody}
`

/** 星官传说原始表：每行 "星官名|传说" */
export const XINGGUAN_MYTH_RAW = `{xgbody}
`

const STAR_MYTH_INDEX: Map<string, string> = new Map(
  XINGGUAN_STAR_MYTH_RAW.split('\\n')
    .filter(Boolean)
    .map((l) => {{
      const i = l.indexOf('|')
      const j = l.indexOf('|', i + 1)
      return [l.slice(0, j), l.slice(j + 1)] as [string, string]
    }}),
)

const XG_MYTH_INDEX: Map<string, string> = new Map(
  XINGGUAN_MYTH_RAW.split('\\n')
    .filter(Boolean)
    .map((l) => {{
      const i = l.indexOf('|')
      return [l.slice(0, i), l.slice(i + 1)] as [string, string]
    }}),
)

/** 取某颗星的传说（无则空串）。key 用 "星名|星官ID"。 */
export function starMythOf(key: string): string {{
  return STAR_MYTH_INDEX.get(key) ?? ''
}}

/** 取某星官的传说（无则空串） */
export function xingguanMythOf(name: string): string {{
  return XG_MYTH_INDEX.get(name) ?? ''
}}

/** 有传说的星数 / 星官数（用于自检与展示） */
export const STAR_MYTH_COUNT = STAR_MYTH_INDEX.size
export const XINGGUAN_MYTH_COUNT = XG_MYTH_INDEX.size
'''

with open(os.path.join(CIV, "xingguan-star-hyg.ts"), "w", encoding="utf-8") as f:
    f.write(src_hyg)
with open(os.path.join(CIV, "xingguan-myth.ts"), "w", encoding="utf-8") as f:
    f.write(src_myth)

print("逐星:", len(stars))
print("西文描述命中:", n_desc, "西文传说命中:", n_myth, "|污染:", pipe_hit)
print("逐星传说:", len(mrows), "（源 10 条）星官传说:", len(xg_rows), "源条数:", len(xg_myth_key), "未落地:", xg_miss)
for p, n in (("xingguan-star-hyg.ts", src_hyg), ("xingguan-myth.ts", src_myth)):
    fp = os.path.join(CIV, p)
    print("生成:", p, os.path.getsize(fp) // 1024, "KB")
