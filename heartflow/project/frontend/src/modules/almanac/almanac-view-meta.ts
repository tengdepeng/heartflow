// 黄历月历 · 视图常量与展示 helper（从 AlmanacCalendar.vue 抽出，纯数据/纯函数）
import type { TCalendarPalette } from './use-seasonal-accent'

export const tradPalettes: Array<{ id: TCalendarPalette; name: string; swatch: string }> = [
  // 跟随大主题（默认）：色卡用全局强调色，切风格包即时联动
  { id: 'theme', name: '跟随大主题', swatch: 'var(--accent)' },
  { id: 'vermilion', name: '朱砂墨韵', swatch: '#c5402e' },
  { id: 'jade', name: '青绿山水', swatch: '#6e9c8e' },
  { id: 'gold', name: '金碧辉煌', swatch: '#b07a3c' },
  { id: 'moon', name: '月白清风', swatch: '#5c84a0' },
  // 随节气：色卡与名称随当前节气实时变化（如「霜降·秋」）
  { id: 'season', name: '', swatch: '' },
  // 跟随房间：清空日历专属键 ⇒ 回到与房间同色（可撤销前面的独立选择）
  { id: 'inherit', name: '跟随房间', swatch: '' },
]

/** 七曜在「日月火水木金土」中的序位（1 起，便于展示） */
export function luminaryIndexOf(l: string): number {
  return ['日', '月', '火', '水', '木', '金', '土'].indexOf(l) + 1
}

/** 日支所属的三合组（用于展示口诀推演过程） */
export function koujueGroupOf(branch: string): string {
  const map: Record<string, string> = {
    寅: '寅午戌', 午: '寅午戌', 戌: '寅午戌',
    巳: '巳酉丑', 酉: '巳酉丑', 丑: '巳酉丑',
    申: '申子辰', 子: '申子辰', 辰: '申子辰',
    亥: '亥卯未', 卯: '亥卯未', 未: '亥卯未',
  }
  return map[branch] ?? '—'
}
