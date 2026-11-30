// ============================================================
// 二十八宿逐星释义（自动生成 · 本地静态 · 零联网 · 按宿分片）
//
// 来源：APK assets/Data_XxStarDescription.csv（key_xx → 中文释义）
//       经 assets/Data_XxStar.csv 的 (星名, 星官ID, 宿名) 关联到 xingguan-stars.ts。
//
// ⚠️ 自动生成文件，勿手改；重新生成：.apk-probe/build_star_desc.py
// ⚠️ 主模块只含 32 个静态分片加载器 + 轻量索引；释义正文（约 865 KB）
//    在 ./xingguan-star-desc/shard-N.ts，由 ensureDescLoaded(mansion) 按需动态 import。
// ⚠️ 仅作天文/传统文化知识呈现，不作任何评判（宪法：只呈现不评判）。
// ============================================================

/** 分片加载器：静态映射，保证打包器为每个宿生成独立 chunk */
const SHARD_LOADERS: Record<string, () => Promise<{ DESC_SHARD: string }>> = {
  '角宿': () => import('./xingguan-star-desc/shard-0'),
  '亢宿': () => import('./xingguan-star-desc/shard-1'),
  '氐宿': () => import('./xingguan-star-desc/shard-2'),
  '房宿': () => import('./xingguan-star-desc/shard-3'),
  '心宿': () => import('./xingguan-star-desc/shard-4'),
  '尾宿': () => import('./xingguan-star-desc/shard-5'),
  '箕宿': () => import('./xingguan-star-desc/shard-6'),
  '斗宿': () => import('./xingguan-star-desc/shard-7'),
  '牛宿': () => import('./xingguan-star-desc/shard-8'),
  '女宿': () => import('./xingguan-star-desc/shard-9'),
  '虚宿': () => import('./xingguan-star-desc/shard-10'),
  '危宿': () => import('./xingguan-star-desc/shard-11'),
  '室宿': () => import('./xingguan-star-desc/shard-12'),
  '壁宿': () => import('./xingguan-star-desc/shard-13'),
  '奎宿': () => import('./xingguan-star-desc/shard-14'),
  '娄宿': () => import('./xingguan-star-desc/shard-15'),
  '胃宿': () => import('./xingguan-star-desc/shard-16'),
  '昴宿': () => import('./xingguan-star-desc/shard-17'),
  '毕宿': () => import('./xingguan-star-desc/shard-18'),
  '觜宿': () => import('./xingguan-star-desc/shard-19'),
  '参宿': () => import('./xingguan-star-desc/shard-20'),
  '井宿': () => import('./xingguan-star-desc/shard-21'),
  '鬼宿': () => import('./xingguan-star-desc/shard-22'),
  '柳宿': () => import('./xingguan-star-desc/shard-23'),
  '星宿': () => import('./xingguan-star-desc/shard-24'),
  '张宿': () => import('./xingguan-star-desc/shard-25'),
  '翼宿': () => import('./xingguan-star-desc/shard-26'),
  '轸宿': () => import('./xingguan-star-desc/shard-27'),
  '紫微垣': () => import('./xingguan-star-desc/shard-28'),
  '太微垣': () => import('./xingguan-star-desc/shard-29'),
  '天市垣': () => import('./xingguan-star-desc/shard-30'),
  '近南极星区': () => import('./xingguan-star-desc/shard-31'),
}

/** 全部宿 / 垣 / 星区名（稳定顺序） */
export const DESC_MANSIONS: readonly string[] = [
  '角宿',
  '亢宿',
  '氐宿',
  '房宿',
  '心宿',
  '尾宿',
  '箕宿',
  '斗宿',
  '牛宿',
  '女宿',
  '虚宿',
  '危宿',
  '室宿',
  '壁宿',
  '奎宿',
  '娄宿',
  '胃宿',
  '昴宿',
  '毕宿',
  '觜宿',
  '参宿',
  '井宿',
  '鬼宿',
  '柳宿',
  '星宿',
  '张宿',
  '翼宿',
  '轸宿',
  '紫微垣',
  '太微垣',
  '天市垣',
  '近南极星区',
]

/** 分片数 */
export const DESC_SHARD_COUNT = 32

/** 释义条目总数（= 已落地逐星数，与加载状态无关） */
export const STAR_DESC_COUNT = 3151

/** 已加载分片的释义索引：键为「星名|星官ID」 */
const DESC_INDEX = new Map<string, string>()
const LOADED = new Set<string>()
const INFLIGHT = new Map<string, Promise<void>>()

/** 某宿分片是否已加载（同步） */
export function isDescLoaded(mansion: string): boolean {
  return LOADED.has(mansion)
}

/**
 * 按需加载某宿释义（幂等；同一宿并发调用共享同一 Promise）。
 * 未加载时 starDescOf 返回空串——调用方应先确保该宿已加载。
 */
export async function ensureDescLoaded(mansion: string): Promise<void> {
  if (LOADED.has(mansion)) return
  const pending = INFLIGHT.get(mansion)
  if (pending) return pending
  const loader = SHARD_LOADERS[mansion]
  if (!loader) return
  const task = loader().then(({ DESC_SHARD: shard }) => {
    for (const line of shard.split('\n')) {
      if (!line) continue
      const i = line.indexOf('|')
      const j = line.indexOf('|', i + 1)
      if (j < 0) continue
      DESC_INDEX.set(line.slice(0, j), line.slice(j + 1))
    }
    LOADED.add(mansion)
  }).finally(() => INFLIGHT.delete(mansion))
  INFLIGHT.set(mansion, task)
  await task
}

/** 一次性加载全部分片（离线索引 / 测试用） */
export async function ensureAllDescLoaded(): Promise<void> {
  await Promise.all(DESC_MANSIONS.map((m) => ensureDescLoaded(m)))
}

/** 取某颗星的中文释义；所属宿未加载时返回空串 */
export function starDescOf(key: string): string {
  return DESC_INDEX.get(key) ?? ''
}

/** 逐星身份键（与星图 starId 同口径：名|星官ID） */
export function starDescKey(name: string, xg: number): string {
  return `${name}|${xg}`
}
