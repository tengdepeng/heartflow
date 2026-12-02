import type { AdvisorRole, AdvisorPersonality } from '../../types'

// 幕僚阁展示元数据：角色/性格/色系/好感度等级配色（纯数据）
export const ROLE_OPTIONS: { value: AdvisorRole; label: string }[] = [
  { value: 'guardian', label: '陪伴型' },
  { value: 'scholar', label: '研究型' },
  { value: 'craftsman', label: '工作型' },
  { value: 'hermit', label: '生活型' },
]
export const PERSONALITY_OPTIONS: { value: AdvisorPersonality; label: string }[] = [
  { value: 'steady', label: '沉稳' },
  { value: 'lively', label: '活泼' },
  { value: 'rigorous', label: '严谨' },
  { value: 'intuitive', label: '直觉' },
  { value: 'caring', label: '关怀' },
]
export const COLORS = ['#f0c040', '#a07c8c', '#8a9a7a', '#d98c7a', '#6b9fc4', '#5ab8a0']
export const AFFINITY_BG = [
  'rgba(120,120,120,0.2)', 'rgba(160,160,160,0.2)', 'rgba(140,120,200,0.2)',
  'rgba(120,100,220,0.25)', 'rgba(200,160,80,0.25)', 'rgba(220,180,60,0.3)',
]
export const AFFINITY_TEXT = [
  'rgba(255,255,255,0.78)', 'rgba(255,255,255,0.84)', 'rgba(255,255,255,0.9)',
  'rgba(200,180,255,0.85)', 'rgba(255,220,120,0.9)', 'rgba(255,200,80,1)',
]
export const STRATEGY_NAME: Record<string, string> = {
  single: '单一', parallel: '并行', serial: '串行',
}
