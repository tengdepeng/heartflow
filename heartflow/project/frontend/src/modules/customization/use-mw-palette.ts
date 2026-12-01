// 材质工坊 · 隐喻/调色板编辑簇
// 隐喻选择 + 调色板草稿/应用/重置；切换隐喻时重置草稿（两行为同簇闭合，避免跨簇引用）。
import { computed, ref } from 'vue'
import { getAllMetaphors, getMetaphor } from '../visualization/metaphors'
import type { MetaphorType } from '../visualization/types'

export const PALETTE_KEY_LABELS: Record<string, string> = {
  primary: '主色',
  secondary: '辅色',
  accent: '强调色',
  muted: '柔和色',
  bg: '背景色',
  surface: '表面色',
  border: '边框色',
  positive: '正向色',
  negative: '负向色',
  neutral: '中性色',
}

interface PaletteEntry { key: string; value: string }

export function useMwPalette(configRef: any, configBridge: any) {
  const metaphors = getAllMetaphors()

  const activeMetaphorType = computed<MetaphorType>(() => {
    return (configRef.visualization.activeMetaphor as MetaphorType) || 'light'
  })
  const currentMetaphor = computed(() => getMetaphor(activeMetaphorType.value))

  const paletteEntries = computed<PaletteEntry[]>(() => {
    if (!currentMetaphor.value) return []
    const palette = currentMetaphor.value.palette
    return Object.entries(palette)
      .filter(([key]) => key !== 'gradient')
      .map(([key, value]) => ({ key, value: typeof value === 'string' ? value : '' }))
  })

  const paletteDraft = ref<Record<string, string>>({})
  const hasPaletteChanges = computed(() => Object.keys(paletteDraft.value).length > 0)

  function handlePaletteChange(key: string, value: string) {
    if (!value) return
    paletteDraft.value[key] = value
  }
  function handleResetPalette() { paletteDraft.value = {} }
  function handleApplyPalette() {
    if (!hasPaletteChanges.value) return
    const currentCustom = configRef.visualization.customPalette
    const customPalette: Record<string, string> = currentCustom ? JSON.parse(currentCustom) : {}
    for (const [key, val] of Object.entries(paletteDraft.value)) customPalette[key] = val
    configBridge.updateVisualization({ customPalette: JSON.stringify(customPalette) })
    paletteDraft.value = {}
  }

  function handleSelectMetaphor(type: MetaphorType) {
    configBridge.updateVisualization({ activeMetaphor: type })
    // 切换隐喻时重置自定义调色板
    paletteDraft.value = {}
  }

  return {
    metaphors, activeMetaphorType, currentMetaphor, PALETTE_KEY_LABELS,
    paletteEntries, paletteDraft, hasPaletteChanges,
    handlePaletteChange, handleResetPalette, handleApplyPalette, handleSelectMetaphor,
  }
}
