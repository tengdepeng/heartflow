// ============================================================
// HTML 输出安全工具
//
// 背景：项目里有多处「拼一小段 HTML 再交给 v-html」的场景
// （markdown 渲染、搜索命中高亮）。这些片段的素材全部来自用户内容
// （笔记正文、用户自定义房间名 customName 等），所以：
//   1. 任何拼进 HTML 的文本都必须先转义；
//   2. 转义必须覆盖引号 —— 片段常被拼进 `attr="..."` 里。
// 集中在这里，避免各组件各写一份（曾经就是因为两处 highlightMatch
// 都漏了转义，才让自定义房间名变成可执行的注入点）。
// ============================================================

/**
 * HTML 转义（覆盖 `& < > " '`）。
 * ⚠️ 引号必须转：输出常被拼进属性值，只转 `& < >` 时一个 `"` 就能闭合属性
 * 并注入 `onerror` / `onclick` 等事件处理器。
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * 搜索命中高亮：返回可直接交给 `v-html` 的安全 HTML。
 * 只在命中片段外包 `<mark>`，其余文本一律转义。
 *
 * ⚠️ 定位必须基于**原文**做（转义后 `&`→`&amp;` 会改变长度与下标，
 * 先转义再 indexOf 会错位）。
 */
export function highlightMatchHtml(text: string, query: string): string {
  const q = query.trim()
  if (!q) return escapeHtml(text)
  const idx = text.toLowerCase().indexOf(q.toLowerCase())
  if (idx === -1) return escapeHtml(text)
  return (
    escapeHtml(text.slice(0, idx)) +
    '<mark>' +
    escapeHtml(text.slice(idx, idx + q.length)) +
    '</mark>' +
    escapeHtml(text.slice(idx + q.length))
  )
}
