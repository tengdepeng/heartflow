// ============================================================
// 市场搜索：多关键词 AND + 字段权重相关性排序
// ------------------------------------------------------------
// 供应用市场 / 房间模板 / 模板市场 / 组件市场 / 插件市场共用。
// 设计约束：
//   1) 无关键词（trim 后为空）→ 原样返回，不排序 ⇒ 零行为变化
//   2) 多关键词按空白/逗号/顿号切分，全部命中才算匹配（AND）
//   3) 命中字段按 weight 加权：名称 > 作者 > 标签 > 描述 > id/分类
//   4) 排序稳定：同分保持原顺序（ES2019 起 Array.sort 保证稳定）
// 纯函数、零依赖、零网络、零存储 —— 不触碰宪法边界。
// ============================================================

/** 单个可搜索字段：权重 + 取值器 */
export interface MarketSearchField<T> {
  /** 命中该字段时计入的分数（越大越靠前） */
  weight: number
  /** 取字段文本；字符串数组表示多值（如 tags） */
  get: (item: T) => string | string[] | undefined | null
}

/** 切分关键词：空白 / 中英文逗号 / 顿号；忽略大小写 */
export function splitMarketQuery(query: string): string[] {
  return query.trim().toLowerCase().split(/[\s,，、]+/).filter(Boolean)
}

/**
 * 市场条目的通用搜索。
 *
 * @param items 原始条目（不会被修改）
 * @param query 用户输入的关键词
 * @param fields 可搜索字段及其权重
 * @returns 匹配条目；有关键词时按相关性降序（同分保原序），无关键词时按原序返回
 */
export function searchMarket<T>(
  items: readonly T[],
  query: string,
  fields: readonly MarketSearchField<T>[],
): T[] {
  const tokens = splitMarketQuery(query)
  if (tokens.length === 0) return [...items]

  // 预抽取每个条目的字段文本（小写化一次，避免每 token 重复转换）
  const prepared = items.map(item => ({
    item,
    fields: fields.map(f => {
      const raw = f.get(item)
      const values = Array.isArray(raw) ? raw : [raw]
      return {
        weight: f.weight,
        texts: values.filter((v): v is string => typeof v === 'string').map(v => v.toLowerCase()),
      }
    }),
  }))

  const scored: { item: T; score: number }[] = []
  for (const entry of prepared) {
    let score = 0
    let allHit = true
    for (const token of tokens) {
      let best = 0
      for (const field of entry.fields) {
        if (field.texts.some(text => text.includes(token))) {
          best = Math.max(best, field.weight)
        }
      }
      if (best === 0) {
        allHit = false
        break
      }
      score += best
    }
    if (allHit) scored.push({ item: entry.item, score })
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.map(s => s.item)
}
