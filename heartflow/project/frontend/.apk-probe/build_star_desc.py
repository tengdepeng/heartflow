"""生成 src/modules/civilization/xingguan-star-desc.ts（逐星中文释义，自动生成）。

来源：APK assets/Data_XxStar.csv（key_xx ↔ 星名+星官ID）+ assets/Data_XxStarDescription.csv（key_xx → dis）
关联键：已落地的逐星用「名|xg」，故先经 Data_XxStar 把 (name,xg) 映射到 key_xx，再取释义。

⚠️ 转义纪律（沿用 xingguan-data.ts 的既有约定）：
   · desc 中的换行在 APK 里是**字面 \\n（反斜杠 n）**，源码里写成 `\\\\n`，运行时值为 `\n` 两字符
   · 模板字符串内须转义 反斜杠 / 反引号 / ${ ；分隔符 `|` 若出现在正文里替换为全角 `｜`
"""
import os, re

OUT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(OUT)
STARS_TS = os.path.join(ROOT, "src", "modules", "civilization", "xingguan-stars.ts")
TARGET = os.path.join(ROOT, "src", "modules", "civilization", "xingguan-star-desc.ts")


def lines(path):
    with open(path, encoding="utf-8") as f:
        return f.read().split("\n")


# 1) 已落地逐星（name|xg|mansion|...）
ts = open(STARS_TS, encoding="utf-8").read()
_s = ts.index("export const XINGGUAN_STARS_RAW = `") + len("export const XINGGUAN_STARS_RAW = `")
_e = ts.index("`", _s)
stars = []
for l in ts[_s:_e].split("\n"):
    if not l.strip():
        continue
    p = l.split("|")
    stars.append((p[0], p[1]))

# 2) (name,xg) -> key_xx
key_of = {}
for i, l in enumerate(lines(os.path.join(OUT, "Data_XxStar.csv"))):
    if not l.strip() or i == 0:
        continue
    p = l.split(",")
    if len(p) < 8:
        continue
    key_of[(p[6].strip(), p[7].strip())] = p[0].strip()

# 3) key_xx -> dis（APK 用字面 \n 表示换行，行本身不含真换行；防御性处理续行）
desc_of = {}
cont_key = None
for i, l in enumerate(lines(os.path.join(OUT, "Data_XxStarDescription.csv"))):
    if not l.strip() or i == 0:
        continue
    if re.match(r"^\d+,", l):
        k, _, rest = l.partition(",")
        cont_key = k.strip()
        desc_of[cont_key] = rest.strip()
    elif cont_key:
        desc_of[cont_key] += "\n" + l.strip()

# 4) 转义
def esc(s: str) -> str:
    s = s.replace("\\", "\\\\")      # 反斜杠（含字面 \n 的两个字符）
    s = s.replace("`", "\\`")
    s = s.replace("${", "\\${")
    s = s.replace("|", "｜")          # 保护行分隔符
    return s

rows, miss, pipe_hit = [], 0, 0
for name, xg in stars:
    k = key_of.get((name, xg))
    d = desc_of.get(k, "") if k else ""
    if not d:
        miss += 1
    if "|" in d:
        pipe_hit += 1
    rows.append(f"{name}|{xg}|{esc(d)}")

body = "\n".join(rows)
src = f'''// ============================================================
// 二十八宿逐星释义（自动生成 · 本地静态 · 零联网）
//
// 来源：APK assets/Data_XxStarDescription.csv（key_xx → 中文释义）
//       经 assets/Data_XxStar.csv 的 (星名, 星官ID) → key_xx 关联到
//       已落地的逐星表 xingguan-stars.ts。
//
// ⚠️ 自动生成文件，勿手改；重新生成：.apk-probe/build_star_desc.py
// ⚠️ 体积较大（约 {len(body.encode('utf-8')) // 1024} KB UTF-8），请**动态 import** 懒加载，勿静态引入主包。
//
// 行格式："星名|星官ID|释义"，释义内换行为字面 \\\\n（运行时按 \\\\n 切段渲染）。
// ⚠️ 仅作天文/传统文化知识呈现，不作任何评判（宪法：只呈现不评判）。
// ============================================================

/** 逐星释义原始表：每行 "星名|星官ID|释义" */
export const XINGGUAN_STAR_DESC_RAW = `{body}
`

/** 释义索引：键为 "星名|星官ID"（与星图的 starId 一致） */
const DESC_INDEX: Map<string, string> = new Map(
  XINGGUAN_STAR_DESC_RAW.split('\\n')
    .filter(Boolean)
    .map((l) => {{
      const i = l.indexOf('|')
      const j = l.indexOf('|', i + 1)
      return [l.slice(0, j), l.slice(j + 1)] as [string, string]
    }}),
)

/** 取某颗星的中文释义（无则空串）。key 用 "星名|星官ID"。 */
export function starDescOf(key: string): string {{
  return DESC_INDEX.get(key) ?? ''
}}

/** 逐星身份键（与星图 starId 保持同一口径：名|星官ID） */
export function starDescKey(name: string, xg: number): string {{
  return `${{name}}|${{xg}}`
}}

/** 释义条目数（= 已落地逐星数，用于自检与展示） */
export const STAR_DESC_COUNT = DESC_INDEX.size
'''

with open(TARGET, "w", encoding="utf-8") as f:
    f.write(src)

print("逐星:", len(stars), "落释义:", len(rows) - miss, "缺:", miss, "|污染:", pipe_hit)
print("生成:", TARGET, os.path.getsize(TARGET) // 1024, "KB")
print("释义段数自检：", sum(r.count("\\\\n") + 1 for r in rows), "段")
