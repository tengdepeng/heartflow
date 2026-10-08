// ============================================================
// INCR-567：呈现式工作节律引擎（更漏）
// 数据来源：规格「人生调度APP 架构B V2 · 112 模型全集」
//   #13 任务熵（全局池）      H = −Σ pᵢ · log pᵢ
//   #19 任务切换损耗（脑力精力池） Switch = α · log(switches)
// 宪法约束：只呈现不评判。熵=分布铺开度（非"好坏"），切换损耗=切换频度（非"效率评分"）。
// 引擎对数据来源无感知，只消费归一化后的 WorkRecord[]，纯函数、零网络、零副作用。
// ============================================================

import { WORK_CATEGORY_META, type WorkCategory, type WorkRecord } from './clepsydra'

/** 分类固定顺序（与 WORK_CATEGORY_META / computeSummary 的 order 一致） */
const CATEGORY_ORDER: WorkCategory[] = ['project', 'daily', 'study', 'create', 'custom']

/** 分类全集大小（熵归一化的分母 log2(5)） */
const CATEGORY_COUNT = CATEGORY_ORDER.length

/** 单个分类的时间切片 */
export interface CategorySlice {
  category: WorkCategory
  label: string
  /** 该分类累计秒数 */
  seconds: number
  /** 时间占比 0..1 */
  share: number
}

/** #13 任务熵结果 */
export interface TaskEntropyResult {
  /** 参与计算的记录数（已过滤无效） */
  recordCount: number
  /** 累计秒数 */
  totalSeconds: number
  /** 有投入的分类数 */
  categoriesUsed: number
  /** 香农熵（bit，log2） */
  entropy: number
  /** 当前分类数下的最大熵 log2(categoriesUsed)，无数据时为 0 */
  maxEntropy: number
  /** 归一铺开度 0..1（熵 / log2(5)），只呈现不评判 */
  normalized: number
  /** 投入最多的分类（并列取固定顺序首个），无数据时为 null */
  dominant: CategorySlice | null
  /** 全部分类切片（固定顺序，含零份额类，便于 UI 直接铺条） */
  distribution: CategorySlice[]
}

/** #19 任务切换损耗结果 */
export interface TaskSwitchResult {
  /** 参与计算的记录数（已过滤无效） */
  recordCount: number
  /** 相邻记录跨分类的切换次数 */
  switches: number
  /** 连续同类段数（switches + 1） */
  segments: number
  /** 切换率 0..1 = switches / (n − 1)，n < 2 时为 0 */
  switchRate: number
  /** 最长连续同类段（记录条数） */
  longestRun: number
  /** 平均连续同类段长度 */
  avgRun: number
  /** 切换损耗指数 = log2(1 + switches)（α=1；+1 平滑避免 switches=0 时 log 发散） */
  switchCost: number
}

/** 工作节律聚合结果 */
export interface WorkRhythmResult {
  entropy: TaskEntropyResult
  switch: TaskSwitchResult
}

/**
 * 过滤出可用于节律计算的记录：
 * - 记录本体与 startedAt 存在
 * - durationSeconds 为有限数且 > 0（剔除进行中/零长/脏数据）
 * - category 属于五大工作分类
 */
function validRecords(list: WorkRecord[]): WorkRecord[] {
  if (!Array.isArray(list)) return []
  return list.filter(
    (r) =>
      !!r &&
      typeof r.startedAt === 'string' &&
      Number.isFinite(r.durationSeconds) &&
      r.durationSeconds > 0 &&
      CATEGORY_ORDER.includes(r.category),
  )
}

/** 按开始时间升序（切换序列必须按真实时间顺序） */
function chronological(list: WorkRecord[]): WorkRecord[] {
  return list.slice().sort((a, b) => a.startedAt.localeCompare(b.startedAt))
}

// ----------------------------------------------------------------------------
// #13 任务熵
// ----------------------------------------------------------------------------

/**
 * #13 任务熵：按「时间占比」在工作分类上的分布计算香农熵。
 * 只呈现分布铺开度（熵越高=投入越分散，越低=越集中），不评判哪种分布更好。
 * 空输入 / 全零时长 → 熵 0，dominant 为 null。
 */
export function taskEntropy(records: WorkRecord[]): TaskEntropyResult {
  const list = validRecords(records)
  const byCategory = new Map<WorkCategory, number>()
  let totalSeconds = 0

  for (const r of list) {
    const prev = byCategory.get(r.category) ?? 0
    byCategory.set(r.category, prev + r.durationSeconds)
    totalSeconds += r.durationSeconds
  }

  const distribution: CategorySlice[] = CATEGORY_ORDER.map((category) => {
    const seconds = byCategory.get(category) ?? 0
    return {
      category,
      label: WORK_CATEGORY_META[category]?.label ?? category,
      seconds,
      share: totalSeconds > 0 ? seconds / totalSeconds : 0,
    }
  })

  // 香农熵 H = −Σ pᵢ · log₂ pᵢ（pᵢ = 0 的项贡献 0，跳过避免 log(0)）
  let entropy = 0
  for (const slice of distribution) {
    if (slice.share > 0) entropy -= slice.share * Math.log2(slice.share)
  }

  const categoriesUsed = distribution.filter((s) => s.seconds > 0).length
  const maxEntropy = categoriesUsed > 0 ? Math.log2(categoriesUsed) : 0

  let dominant: CategorySlice | null = null
  for (const slice of distribution) {
    if (slice.seconds <= 0) continue
    if (!dominant || slice.seconds > dominant.seconds) dominant = slice
  }

  const round2 = (n: number) => Math.round(n * 100) / 100

  return {
    recordCount: list.length,
    totalSeconds,
    categoriesUsed,
    entropy: round2(entropy),
    maxEntropy: round2(maxEntropy),
    normalized: round2(entropy / Math.log2(CATEGORY_COUNT)),
    dominant,
    distribution,
  }
}

// ----------------------------------------------------------------------------
// #19 任务切换损耗
// ----------------------------------------------------------------------------

/**
 * #19 任务切换损耗：按时间顺序统计相邻记录「跨工作分类」的切换。
 * Switch = α · log₂(switches)，取 α = 1，并对 0 次切换做 +1 平滑（log₂(1) = 0）。
 * 只呈现切换频度与连续段形态，不评判"专注与否"，更不折算成效率分。
 */
export function taskSwitchCost(records: WorkRecord[]): TaskSwitchResult {
  const list = chronological(validRecords(records))
  const n = list.length

  if (n === 0) {
    return { recordCount: 0, switches: 0, segments: 0, switchRate: 0, longestRun: 0, avgRun: 0, switchCost: 0 }
  }

  let switches = 0
  let currentRun = 1
  let longestRun = 1

  for (let i = 1; i < n; i++) {
    if (list[i].category !== list[i - 1].category) {
      switches++
      currentRun = 1
    } else {
      currentRun++
      if (currentRun > longestRun) longestRun = currentRun
    }
  }

  // 单条记录时 longestRun 初值 1 即正确；段首段尾已在循环中覆盖
  const segments = switches + 1
  const switchRate = n > 1 ? switches / (n - 1) : 0
  const round2 = (v: number) => Math.round(v * 100) / 100

  return {
    recordCount: n,
    switches,
    segments,
    switchRate: round2(switchRate),
    longestRun,
    avgRun: round2(n / segments),
    switchCost: round2(Math.log2(1 + switches)),
  }
}

// ----------------------------------------------------------------------------
// 聚合入口
// ----------------------------------------------------------------------------

/** 工作节律单一聚合入口（#13 + #19），视图直接消费 */
export function workRhythmPerception(records: WorkRecord[]): WorkRhythmResult {
  return {
    entropy: taskEntropy(records),
    switch: taskSwitchCost(records),
  }
}
