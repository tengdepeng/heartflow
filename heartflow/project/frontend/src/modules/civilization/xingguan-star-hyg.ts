// ============================================================
// 二十八宿逐星 · 西方天文视角（自动生成 · 本地静态 · 零联网 · 按宿分片）
//
// 来源：APK assets/Data_HygStarDescription.csv（key_hyg → 西文描述，589 条）
//       APK assets/Data_HygStarMyth.csv（key_hyg → 西文传说，16 条）
//       经 assets/Data_XxStar.csv 的 (星名, 星官ID, 宿名) → key_hyg 关联到已落地逐星。
//
// ⚠️ 自动生成文件，勿手改；重新生成：.apk-probe/build_star_more.py
// ⚠️ 主模块只含 32 个静态分片加载器 + 轻量索引；西文正文（约 287 KB）
//    在 ./xingguan-star-hyg/shard-N.ts，由 ensureHygLoaded(mansion) 按需动态 import。
//
// 行格式："星名|星官ID|西文描述|西文传说"（后两列可为空串）。
// 覆盖：601 / 3151 颗星有西文描述，16 颗有西文传说。
// ⚠️ 仅作天文知识呈现（现代星座体系的科普转述），不作任何评判（宪法：只呈现不评判）。
// ============================================================

/** 分片加载器：静态映射，保证打包器为每个宿生成独立 chunk */
const SHARD_LOADERS: Record<string, () => Promise<{ HYG_SHARD: string }>> = {
  '角宿': () => import('./xingguan-star-hyg/shard-0'),
  '亢宿': () => import('./xingguan-star-hyg/shard-1'),
  '氐宿': () => import('./xingguan-star-hyg/shard-2'),
  '房宿': () => import('./xingguan-star-hyg/shard-3'),
  '心宿': () => import('./xingguan-star-hyg/shard-4'),
  '尾宿': () => import('./xingguan-star-hyg/shard-5'),
  '箕宿': () => import('./xingguan-star-hyg/shard-6'),
  '斗宿': () => import('./xingguan-star-hyg/shard-7'),
  '牛宿': () => import('./xingguan-star-hyg/shard-8'),
  '女宿': () => import('./xingguan-star-hyg/shard-9'),
  '虚宿': () => import('./xingguan-star-hyg/shard-10'),
  '危宿': () => import('./xingguan-star-hyg/shard-11'),
  '室宿': () => import('./xingguan-star-hyg/shard-12'),
  '壁宿': () => import('./xingguan-star-hyg/shard-13'),
  '奎宿': () => import('./xingguan-star-hyg/shard-14'),
  '娄宿': () => import('./xingguan-star-hyg/shard-15'),
  '胃宿': () => import('./xingguan-star-hyg/shard-16'),
  '昴宿': () => import('./xingguan-star-hyg/shard-17'),
  '毕宿': () => import('./xingguan-star-hyg/shard-18'),
  '觜宿': () => import('./xingguan-star-hyg/shard-19'),
  '参宿': () => import('./xingguan-star-hyg/shard-20'),
  '井宿': () => import('./xingguan-star-hyg/shard-21'),
  '鬼宿': () => import('./xingguan-star-hyg/shard-22'),
  '柳宿': () => import('./xingguan-star-hyg/shard-23'),
  '星宿': () => import('./xingguan-star-hyg/shard-24'),
  '张宿': () => import('./xingguan-star-hyg/shard-25'),
  '翼宿': () => import('./xingguan-star-hyg/shard-26'),
  '轸宿': () => import('./xingguan-star-hyg/shard-27'),
  '紫微垣': () => import('./xingguan-star-hyg/shard-28'),
  '太微垣': () => import('./xingguan-star-hyg/shard-29'),
  '天市垣': () => import('./xingguan-star-hyg/shard-30'),
  '近南极星区': () => import('./xingguan-star-hyg/shard-31'),
}

/** 全部宿 / 垣 / 星区名（稳定顺序） */
export const HYG_MANSIONS: readonly string[] = [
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
export const HYG_SHARD_COUNT = 32
/** 有西文描述的星数（生成时常量，与加载状态无关） */
export const STAR_HYG_DESC_COUNT = 601
/** 有西文传说的星数 */
export const STAR_HYG_MYTH_COUNT = 16

/** 西文索引：键「星名|星官ID」→ [描述, 传说] */
const HYG_INDEX: Map<string, [string, string]> = new Map()
const LOADED = new Set<string>()
const INFLIGHT = new Map<string, Promise<void>>()

/** 某宿分片是否已加载（同步） */
export function isHygLoaded(mansion: string): boolean {
  return LOADED.has(mansion)
}

/** 按需加载某宿西文视角（幂等；同宿并发共享 Promise） */
export async function ensureHygLoaded(mansion: string): Promise<void> {
  if (LOADED.has(mansion)) return
  const pending = INFLIGHT.get(mansion)
  if (pending) return pending
  const loader = SHARD_LOADERS[mansion]
  if (!loader) return
  const task = loader().then(({ HYG_SHARD: shard }) => {
    for (const line of shard.split('\n')) {
      if (!line) continue
      const p = line.split('|')
      HYG_INDEX.set(p[0] + '|' + p[1], [p[2] ?? '', p[3] ?? ''])
    }
    LOADED.add(mansion)
  }).finally(() => INFLIGHT.delete(mansion))
  INFLIGHT.set(mansion, task)
  await task
}

/** 一次性加载全部分片（离线索引 / 测试用） */
export async function ensureAllHygLoaded(): Promise<void> {
  await Promise.all(HYG_MANSIONS.map((m) => ensureHygLoaded(m)))
}

/** 取某颗星的西文描述；所属宿未加载时返回空串 */
export function hygDescOf(key: string): string {
  return HYG_INDEX.get(key)?.[0] ?? ''
}

/** 取某颗星的西文传说；所属宿未加载时返回空串 */
export function hygMythOf(key: string): string {
  return HYG_INDEX.get(key)?.[1] ?? ''
}
