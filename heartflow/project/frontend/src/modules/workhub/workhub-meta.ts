// 工作中心 · 视图常量与标签映射（从 WorkHub.vue 抽出，纯数据/纯函数）

export interface WorkHubTab {
  key: string
  label: string
  icon: string
}

export const tabs: WorkHubTab[] = [
  { key: 'marks', label: '工痕', icon: '🦴' },
  { key: 'value', label: '劳酬', icon: '⚖️' },
  { key: 'works', label: '匠庐', icon: '🏆' },
  { key: 'network', label: '业脉', icon: '🔗' },
  { key: 'skills', label: '行囊', icon: '🎒' },
  { key: 'breaks', label: '息壤', icon: '☕' },
]

export const severityOptions = [
  { key: 'all', label: '全部' },
  { key: 'mild', label: '轻微' },
  { key: 'moderate', label: '中等' },
  { key: 'severe', label: '严重' },
]

export const severityLabels: Record<string, string> = {
  mild: '轻微',
  moderate: '中等',
  severe: '严重',
}

export const valueTypeOptions = [
  { key: 'all', label: '全部' },
  { key: 'gain', label: '获得' },
  { key: 'loss', label: '损失' },
]

export const roleIcons: Record<string, string> = {
  mentor: '🧑‍🏫',
  peer: '👥',
  boss: '👔',
  client: '🤝',
}
export function roleIcon(r: string): string { return roleIcons[r] || '👤' }

export const roleLabels: Record<string, string> = {
  mentor: '导师',
  peer: '同事',
  boss: '上级',
  client: '客户',
}
export function roleLabel(r: string): string { return roleLabels[r] || r }

export const levelLabels: Record<number, string> = {
  3: '熟练',
  2: '掌握',
  1: '学习中',
}

export const breakTypeLabels: Record<string, string> = {
  lunch: '午休',
  tea: '茶歇',
  slack: '摸鱼',
  vacation: '年假',
  other: '其他',
}
export function breakTypeLabel(t: string): string { return breakTypeLabels[t] || t }
