import { TOKEN_DEFS } from './schema'

/** 设计令牌一键预设：圆角 / 入场节奏 / 动效速度（纯数据） */
export interface PresetOption {
  id: string
  label: string
  hint: string
  recommended?: boolean
  values: Record<string, number>
}
export interface SpeedPresetOption {
  id: 'calm' | 'standard' | 'brisk'
  label: string
  hint: string
  recommended?: boolean
}

function defaultsOf(varNames: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const name of varNames) {
    const def = TOKEN_DEFS.find((d) => d.varName === name)
    if (def) out[name] = def.default
  }
  return out
}
const RADIUS_VARS = [
  '--hf-r-hair', '--hf-r-xs', '--hf-r-sm', '--hf-r-md',
  '--hf-r-lg', '--hf-r-badge', '--hf-r-device', '--hf-r-pill',
]
const ENTER_VARS = ['--hf-enter-distance', '--hf-enter-stagger', '--hf-enter-duration']

export const radiusPresets: PresetOption[] = [
  {
    id: 'square', label: '方角', hint: '利落硬朗',
    values: {
      '--hf-r-hair': 0, '--hf-r-xs': 0, '--hf-r-sm': 2, '--hf-r-md': 4,
      '--hf-r-lg': 6, '--hf-r-badge': 8, '--hf-r-device': 12, '--hf-r-pill': 999,
    },
  },
  { id: 'micro', label: '微圆', hint: '推荐刻度', recommended: true, values: defaultsOf(RADIUS_VARS) },
  {
    id: 'round', label: '大圆', hint: '柔和圆润',
    values: {
      '--hf-r-hair': 4, '--hf-r-xs': 6, '--hf-r-sm': 10, '--hf-r-md': 14,
      '--hf-r-lg': 20, '--hf-r-badge': 24, '--hf-r-device': 36, '--hf-r-pill': 999,
    },
  },
]
export const enterPresets: PresetOption[] = [
  {
    id: 'restrained', label: '克制', hint: '轻微位移 · 快速落位',
    values: { '--hf-enter-distance': 8, '--hf-enter-stagger': 35, '--hf-enter-duration': 320 },
  },
  { id: 'standard', label: '标准', hint: '推荐刻度', recommended: true, values: defaultsOf(ENTER_VARS) },
  {
    id: 'relaxed', label: '舒展', hint: '大幅位移 · 舒缓落位',
    values: { '--hf-enter-distance': 24, '--hf-enter-stagger': 90, '--hf-enter-duration': 700 },
  },
]
export const speedPresets: SpeedPresetOption[] = [
  { id: 'calm', label: '从容', hint: '放慢 20%' },
  { id: 'standard', label: '标准', hint: '推荐速度', recommended: true },
  { id: 'brisk', label: '轻快', hint: '加快 25%' },
]
