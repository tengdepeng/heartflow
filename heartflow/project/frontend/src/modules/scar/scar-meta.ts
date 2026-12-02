// 工痕房元数据：类型/状态/叙事标签/锻打词库（纯数据，无副作用）
export type ScarType = 'impact' | 'cut' | 'burn' | 'wear'
export type ScarState = 'fresh' | 'healing' | 'scarred'

export const SCAR_TYPES: { type: ScarType; icon: string; color: string; label: string }[] = [
  { type: 'impact', icon: '🔨', color: '#c48a6a', label: '撞击' },
  { type: 'cut', icon: '🔪', color: '#d08080', label: '割裂' },
  { type: 'burn', icon: '🔥', color: '#e06040', label: '灼烧' },
  { type: 'wear', icon: '🧊', color: '#8a8a7a', label: '磨损' },
]
export const SCAR_STATES: { state: ScarState; label: string; days: number }[] = [
  { state: 'fresh', label: '新鲜', days: 0 },
  { state: 'healing', label: '愈合', days: 3 },
  { state: 'scarred', label: '疤痕', days: 7 },
]
export const TONE_LABELS: Record<string, string> = {
  triumphant: '胜利', reflective: '反思', melancholic: '忧郁',
  hopeful: '希望', stoic: '坚忍', compassionate: '共情',
}
export const ARC_TYPE_LABELS: Record<string, string> = {
  rising: '上升型', 'falling-then-rising': '先降后升',
  'hero-journey': '英雄之旅', transformation: '转化型', redemption: '救赎型',
}
export const SUGGESTION_TYPE_LABELS: Record<string, string> = {
  structure: '结构', emotion: '情感', detail: '细节',
  perspective: '视角', language: '语言',
}
export const BODY_PARTS = ['头', '颈', '肩', '臂', '手', '背', '腰', '腿', '足', '眼', '全身']

export const PART_DESCRIPTIONS: Record<string, string[]> = {
  '头': ['久坐伏案头痛', '连续加班头晕', '深夜代码头痛'],
  '颈': ['长时间低头颈痛', '屏幕前颈部僵硬', '凌晨颈椎酸痛'],
  '肩': ['高负荷肩周酸痛', '双肩扛重后酸痛', '久坐肩部僵硬'],
  '臂': ['持续敲击手臂酸', '搬重物臂肌拉伤', '重复动作臂痛'],
  '手': ['键盘敲击手指痛', '鼠标手复发', '长时间握笔手僵'],
  '背': ['久坐背部酸痛', '搬设备背部拉伤', '长时间伏案背痛'],
  '腰': ['久坐腰部酸痛', '搬重物腰肌拉伤', '连续加班腰疼'],
  '腿': ['长时间站立腿酸', '奔波后腿部酸痛', '通勤久站腿肿'],
  '足': ['长时间站立脚痛', '奔走一天足底痛', '久站后足跟疼'],
  '眼': ['连续熬夜眼干涩', '长时间盯屏眼酸', '深夜加班眼疲劳'],
  '全身': ['高强度加班全身酸痛', '连续熬夜全身疲惫', '赶项目全身乏力'],
}
export const SEVERITY_ADVERBS: Record<string, string[]> = {
  'impact': ['重击', '冲撞', '冲击'], 'cut': ['割伤', '划伤', '撕裂'],
  'burn': ['灼痛', '烧灼', '烫伤'], 'wear': ['磨损', '劳损', '耗损'],
}

export function getScarState(at: string): ScarState {
  const days = (Date.now() - new Date(at).getTime()) / (1000 * 60 * 60 * 24)
  if (days >= 7) return 'scarred'
  if (days >= 3) return 'healing'
  return 'fresh'
}
export function healProgress(at: string): number {
  const days = (Date.now() - new Date(at).getTime()) / (1000 * 60 * 60 * 24)
  if (days >= 7) return 100
  if (days <= 0) return 0
  return Math.round((days / 7) * 100)
}
export function getHealingStage(at: string): 'acute' | 'proliferation' | 'remodeling' | 'matured' {
  const days = (Date.now() - new Date(at).getTime()) / (1000 * 60 * 60 * 24)
  if (days < 3) return 'acute'
  if (days < 14) return 'proliferation'
  if (days < 90) return 'remodeling'
  return 'matured'
}
export function dotStyle(severity: number) {
  const colors = ['#c48a6a', '#d49a6a', '#e0a070', '#e8a060', '#f0a050']
  return { background: colors[severity - 1] || colors[0] }
}
export function fmt(iso: string) {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
