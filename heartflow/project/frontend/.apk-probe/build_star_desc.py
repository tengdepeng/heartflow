"""生成 src/modules/civilization/xingguan-star-desc.ts + 按宿分片（逐星中文释义，自动生成）。

来源：APK assets/Data_XxStar.csv（key_xx ↔ 星名+星官ID+宿名）+ assets/Data_XxStarDescription.csv（key_xx → dis）
关联键：已落地的逐星用「名|xg」，故先经 Data_XxStar 把 (name,xg) 映射到 key_xx，再取释义。

分片：按 mansion（二十八宿 / 三垣 / 近南极星区，共 32 组）拆为 shard-0..31.ts，
      主模块只含静态加载器与轻量索引，运行时按需 import，避免一次解析约 865 KB 全文。

⚠️ 转义纪律（沿用 xingguan-data.ts 的既有约定）：
   · desc 中的换行在 APK 里是**字面 \\n（反斜杠 n）**，源码里写成 `\\\\n`，运行时值为 `\n` 两字符
   · 模板字符串内须转义 反斜杠 / 反引号 / ${ ；分隔符 `|` 若出现在正文里替换为全角 `｜`
"""
import os, re
from collections import OrderedDict

OUT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(OUT)
CIV = os.path.join(ROOT, "src", "modules", "civilization")
STARS_TS = os.path.join(CIV, "xingguan-stars.ts")
TARGET = os.path.join(CIV, "xingguan-star-desc.ts")
SHARD_DIR = os.path.join(CIV, "xingguan-star-desc")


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
    stars.append((p[0], p[1], p[2]))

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


# 5) 按宿分组（首次出现顺序，稳定可复现）
groups = OrderedDict()
for name, xg, mansion in stars:
    groups.setdefault(mansion, []).append((name, xg))

os.makedirs(SHARD_DIR, exist_ok=True)
total_bytes = 0
loaders = []
mansion_list = []
for idx, (mansion, items) in enumerate(groups.items()):
    rows = []
    for name, xg in items:
        k = key_of.get((name, xg))
        d = desc_of.get(k, "") if k else ""
        rows.append(f"{name}|{xg}|{esc(d)}")
    body = "\n".join(rows)
    total_bytes += len(body.encode("utf-8"))
    shard = f'''// 自动生成 · {mansion}（{len(items)} 颗）· 勿手改
// 重新生成：.apk-probe/build_star_desc.py
export const DESC_SHARD = `{body}
`
'''
    with open(os.path.join(SHARD_DIR, f"shard-{idx}.ts"), "w", encoding="utf-8") as f:
        f.write(shard)
    loaders.append(f"  '{mansion}': () => import('./xingguan-star-desc/shard-{idx}'),")
    mansion_list.append(f"  '{mansion}',")

src = f'''// ============================================================
// 二十八宿逐星释义（自动生成 · 本地静态 · 零联网 · 按宿分片）
//
// 来源：APK assets/Data_XxStarDescription.csv（key_xx → 中文释义）
//       经 assets/Data_XxStar.csv 的 (星名, 星官ID, 宿名) 关联到 xingguan-stars.ts。
//
// ⚠️ 自动生成文件，勿手改；重新生成：.apk-probe/build_star_desc.py
// ⚠️ 主模块只含 {len(groups)} 个静态分片加载器 + 轻量索引；释义正文（约 {total_bytes // 1024} KB）
//    在 ./xingguan-star-desc/shard-N.ts，由 ensureDescLoaded(mansion) 按需动态 import。
// ⚠️ 仅作天文/传统文化知识呈现，不作任何评判（宪法：只呈现不评判）。
// ============================================================

/** 分片加载器：静态映射，保证打包器为每个宿生成独立 chunk */
const SHARD_LOADERS: Record<string, () => Promise<{{ DESC_SHARD: string }}>> = {{
{chr(10).join(loaders)}
}}

/** 全部宿 / 垣 / 星区名（稳定顺序） */
export const DESC_MANSIONS: readonly string[] = [
{chr(10).join(mansion_list)}
]

/** 分片数 */
export const DESC_SHARD_COUNT = {len(groups)}

/** 释义条目总数（= 已落地逐星数，与加载状态无关） */
export const STAR_DESC_COUNT = {len(stars)}

/** 已加载分片的释义索引：键为「星名|星官ID」 */
const DESC_INDEX = new Map<string, string>()
const LOADED = new Set<string>()
const INFLIGHT = new Map<string, Promise<void>>()

/** 某宿分片是否已加载（同步） */
export function isDescLoaded(mansion: string): boolean {{
  return LOADED.has(mansion)
}}

/**
 * 按需加载某宿释义（幂等；同一宿并发调用共享同一 Promise）。
 * 未加载时 starDescOf 返回空串——调用方应先确保该宿已加载。
 */
export async function ensureDescLoaded(mansion: string): Promise<void> {{
  if (LOADED.has(mansion)) return
  const pending = INFLIGHT.get(mansion)
  if (pending) return pending
  const loader = SHARD_LOADERS[mansion]
  if (!loader) return
  const task = loader().then(({{ DESC_SHARD: shard }}) => {{
    for (const line of shard.split('\\n')) {{
      if (!line) continue
      const i = line.indexOf('|')
      const j = line.indexOf('|', i + 1)
      if (j < 0) continue
      DESC_INDEX.set(line.slice(0, j), line.slice(j + 1))
    }}
    LOADED.add(mansion)
  }}).finally(() => INFLIGHT.delete(mansion))
  INFLIGHT.set(mansion, task)
  await task
}}

/** 一次性加载全部分片（离线索引 / 测试用） */
export async function ensureAllDescLoaded(): Promise<void> {{
  await Promise.all(DESC_MANSIONS.map((m) => ensureDescLoaded(m)))
}}

/** 取某颗星的中文释义；所属宿未加载时返回空串 */
export function starDescOf(key: string): string {{
  return DESC_INDEX.get(key) ?? ''
}}

/** 逐星身份键（与星图 starId 同口径：名|星官ID） */
export function starDescKey(name: string, xg: number): string {{
  return `${{name}}|${{xg}}`
}}
'''

with open(TARGET, "w", encoding="utf-8") as f:
    f.write(src)

print("逐星:", len(stars), "分片:", len(groups), "释义正文:", total_bytes // 1024, "KB")
print("生成:", TARGET, os.path.getsize(TARGET) // 1024, "KB")
print("分片目录:", SHARD_DIR)
