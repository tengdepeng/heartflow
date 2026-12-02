/** 书架卡片视觉辅助：无封面时按标题派生确定性渐变 + 首字（与既有 ShelfGridPanel 同思路） */
export function coverStyle(title: string, spineColor: string): Record<string, string> {
  if (spineColor) {
    return { background: `linear-gradient(135deg, ${spineColor}, rgba(0,0,0,0.55))` }
  }
  let h = 0
  for (let i = 0; i < title.length; i++) h = (h * 31 + title.charCodeAt(i)) >>> 0
  const hue = h % 360
  return { background: `linear-gradient(135deg, hsl(${hue} 30% 36%), hsl(${(hue + 42) % 360} 28% 22%))` }
}

export function initials(title: string): string {
  const t = title.trim()
  if (!t) return '集'
  return t.slice(0, 2)
}
