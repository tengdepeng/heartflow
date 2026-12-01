// Career.vue 视图静态定义 — 从巨型视图逐字抽出，供模板与逻辑簇共享
import type { CareerContact as Contact, NodeTypeId, ProjectStatus } from './career'

export interface NodeTypeDef {
  id: NodeTypeId
  name: string
  icon: string
  color: string
  shape: 'circle' | 'diamond' | 'triangle' | 'square' | 'pentagon' | 'hexagon' | 'star'
}

export const NODE_TYPE_DEFS: NodeTypeDef[] = [
  { id: 'mentor', name: '导师', icon: '🎓', color: '#e8c060', shape: 'diamond' },
  { id: 'colleague', name: '同事', icon: '👥', color: '#8ab87a', shape: 'circle' },
  { id: 'superior', name: '上级', icon: '⬆', color: '#d08080', shape: 'triangle' },
  { id: 'subordinate', name: '下属', icon: '⬇', color: '#80a0d0', shape: 'triangle' },
  { id: 'client', name: '客户', icon: '🤝', color: '#c0a060', shape: 'square' },
  { id: 'partner', name: '合作', icon: '🔗', color: '#6aba7a', shape: 'pentagon' },
  { id: 'peer', name: '同行', icon: '🌐', color: '#8a9ab8', shape: 'hexagon' },
  { id: 'friend', name: '朋友', icon: '💫', color: '#d0a0c0', shape: 'star' },
  { id: 'vendor', name: '供应商', icon: '📦', color: '#a08a7a', shape: 'square' },
  { id: 'investor', name: '投资人', icon: '💰', color: '#c0c060', shape: 'diamond' },
  { id: 'alumni', name: '校友', icon: '🏫', color: '#80b0a0', shape: 'hexagon' },
]

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  active: '进行中',
  completed: '已完成',
  paused: '暂停',
  planning: '规划中',
}

export const STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: 'active', label: '进行中' },
  { value: 'completed', label: '已完成' },
  { value: 'paused', label: '暂停' },
  { value: 'planning', label: '规划中' },
]

export const TIER_DEFS = [
  { id: 'core' as const, name: '核心圈', icon: '⭐', color: '#e8c060', description: '紧密合作的伙伴与导师' },
  { id: 'active' as const, name: '活跃圈', icon: '🔗', color: '#8ab87a', description: '近期有项目交集的同业' },
  { id: 'extended' as const, name: '扩展圈', icon: '🌐', color: '#8a9ab8', description: '行业交流与偶尔合作' },
  { id: 'edge' as const, name: '边缘圈', icon: '📡', color: '#8a8a7a', description: '一面之缘或早期联系' },
]

export const PROJECT_ICONS = ['🏗', '🧩', '📊', '🎤', '🔀', '🎨', '🚀', '📱', '🖥', '⚙', '📋', '🔬']
export const PROJECT_COLORS = ['#8a9a7a', '#7a9a8a', '#8ab87a', '#a0a8b8', '#9a8a7a', '#c4a060', '#7a8a9a', '#b8a07a', '#8aa0b8', '#a08a7a']

export const CONNECTION_TYPES = [
  { type: 'strong', color: '#e8c060', width: 2, label: '强连接' },
  { type: 'medium', color: '#c0a060', width: 1.5, label: '中连接' },
  { type: 'weak', color: '#8a7a6a', width: 1, label: '弱连接' },
  { type: 'collaboration', color: '#6aba7a', width: 1.5, dash: [5, 3], label: '协作' },
  { type: 'referral', color: '#60a0c8', width: 1.5, dash: [3, 3], label: '引荐' },
  { type: 'mentorship', color: '#d080a0', width: 1.5, dash: [8, 4], label: '师徒' },
]

export interface NetworkNode {
  x: number
  y: number
  radius: number
  color: string
  name: string
  role: string
  tier: string
  nodeType: NodeTypeId
  shape: NodeTypeDef['shape']
}

export interface TierDisplay {
  id: string
  name: string
  icon: string
  color: string
  description: string
  contacts: Contact[]
  avgAffinity: number
  avgAffinityText: string
}
