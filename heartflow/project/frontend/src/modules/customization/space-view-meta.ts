// 空间定制 · 视图常量与标签映射（从 SpaceCustomizer.vue 抽出，纯数据/纯函数）

export const ALL_ROOMS = [
  { key: 'home', label: '家' },
  { key: 'garden', label: '花园' },
  { key: 'study', label: '书房' },
  { key: 'craft', label: '工坊' },
  { key: 'relation', label: '关系' },
  { key: 'archive', label: '档案' },
  { key: 'emotion', label: '情绪' },
  { key: 'touchpoints', label: '触点' },
  { key: 'career', label: '职业' },
  { key: 'knowledge', label: '知识' },
]

export const ALL_FEATURES = [
  { key: 'timer', label: '计时器' },
  { key: 'anchor', label: '锚点' },
  { key: 'carrier', label: '载体' },
  { key: 'astrolabe', label: '星盘' },
  { key: 'gesture', label: '手势' },
  { key: 'goal', label: '目标' },
  { key: 'output', label: '输出' },
  { key: 'seasonal', label: '季节' },
  { key: 'bag', label: '行囊' },
  { key: 'plugin', label: '插件' },
  { key: 'advisor', label: '顾问' },
  { key: 'automation', label: '自动化' },
  { key: 'visualization', label: '可视化' },
  { key: 'sync', label: '同步' },
]

export const ALL_SCENES = [
  { key: 'default', label: '默认', icon: '&#127757;' },
  { key: 'focus', label: '专注', icon: '&#127919;' },
  { key: 'relax', label: '放松', icon: '&#127796;' },
  { key: 'night', label: '夜间', icon: '&#127769;' },
  { key: 'creative', label: '创意', icon: '&#127912;' },
  { key: 'study', label: '学习', icon: '&#128218;' },
  { key: 'social', label: '社交', icon: '&#128101;' },
  { key: 'heal', label: '疗愈', icon: '&#10084;' },
]

// Numeric HTML entities stored in JS strings are escaped by {{ }} interpolation
// and render literally (e.g. "&#10084;"). Decode to real code points first.
export function decodeNumericEntities(s: string): string {
  return s.replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
}

export function presetIcon(icon: string): string {
  const map: Record<string, string> = {
    Building2: '&#127963;',
    Minimize2: '&#9883;',
    Leaf: '&#127807;',
    Palette: '&#127912;',
    BookOpen: '&#128218;',
    Users: '&#128101;',
    Compass: '&#129517;',
    Heart: '&#10084;',
  }
  return decodeNumericEntities(map[icon] ?? '&#9672;')
}

export function dimLabel(dim: string): string {
  const map: Record<string, string> = {
    structure: '空间结构', features: '功能特性', interaction: '交互方式',
    style: '视觉风格', data: '数据管理', permission: '权限配置', scene: '场景预设',
  }
  return map[dim] ?? dim
}

export function gestureLabel(v: string): string {
  const map: Record<string, string> = { minimal: '最少', essential: '核心', full: '完整' }
  return map[v] ?? v
}

export function themeLabel(v: string): string {
  return v === 'dark' ? '暗色' : '亮色'
}

export function syncLabel(v: string): string {
  return v === 'full' ? '全量同步' : '本地存储'
}

export function sceneLabel(v: string): string {
  const map: Record<string, string> = {
    default: '默认', focus: '专注', relax: '放松', night: '夜间',
    creative: '创意', study: '学习', social: '社交', heal: '疗愈',
  }
  return map[v] ?? v
}
