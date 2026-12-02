import type { DomainKey, LinkType } from './index'

/** 跨域关联图展示元数据：领域配色/标签/路由 + 连线图例 + 聚类配色（纯数据） */
export const DOMAIN_ORDER: DomainKey[] = [
  'session', 'crystal', 'note', 'anchor', 'relation', 'goal',
  'emotion', 'ledger', 'carrier', 'advisor',
]
export const DOMAIN_COLORS: Record<DomainKey, string> = {
  session: '#8a9a7a', crystal: '#6b9fc4', note: '#a07c8c', anchor: '#d9a05b',
  relation: '#b07cc4', goal: '#5ab8a0', emotion: '#d98c7a', ledger: '#7c8aa0',
  carrier: '#c4a05b', advisor: '#9a7cc4',
}
export const DOMAIN_LABELS: Record<DomainKey, string> = {
  session: '专注', crystal: '结晶', note: '笔记', anchor: '心锚',
  relation: '关系', goal: '目标', emotion: '情绪', ledger: '账本',
  carrier: '载体', advisor: '幕僚',
}
export const DOMAIN_ROUTE: Record<DomainKey, string> = {
  session: '/worklog', crystal: '/crystal', note: '/study', anchor: '/anchor',
  relation: '/relations', goal: '/goals', emotion: '/garden', ledger: '/reward',
  carrier: '/carrier-editor', advisor: '/advisors',
}
export const LINK_LEGEND: { type: LinkType; label: string; color: string }[] = [
  { type: 'shared-tag', label: '共享标签', color: '#6b9fc4' },
  { type: 'temporal-proximity', label: '时间邻近', color: '#d9a05b' },
  { type: 'causal-order', label: '因果顺序', color: '#5ab8a0' },
]
const LINK_COLORS: Record<string, string> = Object.fromEntries(LINK_LEGEND.map(l => [l.type, l.color]))
const LINK_LABELS: Record<string, string> = Object.fromEntries(LINK_LEGEND.map(l => [l.type, l.label]))
const CLUSTER_PALETTE = ['#6b9fc4', '#d9a05b', '#5ab8a0', '#b07cc4', '#d98c7a', '#a07c8c', '#7c8aa0', '#9a7cc4', '#8a9a7a', '#c4a05b']

export function domainColor(d: string): string { return (DOMAIN_COLORS as Record<string, string>)[d] ?? '#999' }
export function domainLabel(d: string): string { return (DOMAIN_LABELS as Record<string, string>)[d] ?? d }
export function linkColor(t: string): string { return LINK_COLORS[t] ?? '#888' }
export function linkLabel(t: string): string { return LINK_LABELS[t] ?? t }
export function clusterColor(idx: number): string {
  if (idx < 0) return '#999'
  return CLUSTER_PALETTE[idx % CLUSTER_PALETTE.length]
}
