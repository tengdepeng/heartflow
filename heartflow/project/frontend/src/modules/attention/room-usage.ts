// ============================================================
// 应用空间 · 常用入口排行（数字健康弱近似）
// ------------------------------------------------------------
// 对标文档明确：系统级「按 App 排行」无权限、不做；只用「应用内导航次数」
// 做弱近似并在 UI 明示本地估算。本模块只做纯计算，不读存储、不依赖其他模块，
// 输入由调用方从 useAppSpaceManager().hotEntries 传入，避免 bridge 环路。
// ============================================================

/** 排行输入（与 AppSpaceEntry 结构兼容的窄接口） */
export interface RoomUsageInput {
  id?: string
  name?: string
  route?: string
  useCount?: number
}

export interface RoomUsageRow {
  id: string
  name: string
  route: string
  count: number
  /** 占全部有效入口访问次数的百分比（四舍五入） */
  percent: number
}

export interface RoomUsageRanking {
  rows: RoomUsageRow[]
  /** 全部有效入口的累计访问次数（不是仅 Top N 之和） */
  total: number
  hasData: boolean
}

/**
 * 从入口使用次数生成稳定排行（纯函数）。
 * fail-soft：非数组 / 负数 / NaN / 空名称 / 重复 id 全部安全跳过。
 * 同次数按输入顺序稳定排序，保证相同输入恒得相同输出。
 */
export function buildRoomUsageRanking(
  entries: RoomUsageInput[] | null | undefined,
  limit = 5,
): RoomUsageRanking {
  if (!Array.isArray(entries) || limit <= 0) {
    return { rows: [], total: 0, hasData: false }
  }

  const seen = new Set<string>()
  const valid: Array<RoomUsageRow & { order: number }> = []

  entries.forEach((entry, order) => {
    if (!entry || typeof entry !== 'object') return
    const count = Number(entry.useCount)
    if (!Number.isFinite(count) || count <= 0) return
    const name = typeof entry.name === 'string' ? entry.name.trim() : ''
    if (!name) return
    const id = typeof entry.id === 'string' && entry.id.trim() ? entry.id : name
    if (seen.has(id)) return
    seen.add(id)
    valid.push({
      id,
      name,
      route: typeof entry.route === 'string' ? entry.route : '',
      count: Math.floor(count),
      percent: 0,
      order,
    })
  })

  valid.sort((a, b) => (b.count - a.count) || (a.order - b.order))

  const total = valid.reduce((sum, row) => sum + row.count, 0)
  const rows = valid.slice(0, Math.floor(limit)).map(row => ({
    id: row.id,
    name: row.name,
    route: row.route,
    count: row.count,
    percent: total > 0 ? Math.round((row.count / total) * 100) : 0,
  }))

  return { rows, total, hasData: rows.length > 0 }
}
