// 主陪伴幕僚载体：实时反映「幕僚设置」里的几何形态与自定义视觉
import { computed } from 'vue'
import { carrierIsImage } from '../../types/advisor'
import type { AdvisorCarrierGeometry, AdvisorProfile } from '../../types/advisor'

export interface ICompanionCarrierDeps {
  advisors: () => AdvisorProfile[]
}

export const COMPANION_ID = 'preset-jingwo'
export const DISPLAY_NAME = '幕僚'

export function useCompanionCarrier(deps: ICompanionCarrierDeps) {
  const companion = computed<AdvisorProfile | undefined>(() =>
    deps.advisors().find((a) => a.id === COMPANION_ID),
  )
  const carrierImage = computed<string | null>(() => {
    const c = companion.value
    if (c && c.carrier && carrierIsImage(c.carrier)) return c.carrier.imageData ?? null
    return null
  })
  const form = computed<AdvisorCarrierGeometry>(() => {
    const c = companion.value
    if (!c || !c.carrier || c.carrier.kind === 'user-image') return 'orb'
    return (c.carrier.geometry as AdvisorCarrierGeometry) || 'orb'
  })

  // 宪法第二条超级自定义：透明度/辉光/缩放/色调，珠子实时反映
  const carrierVisual = computed(() => {
    const c = companion.value?.carrier
    const tint = c?.tint
    return {
      glass: typeof c?.glass === 'number' ? c.glass : 1,
      glow: typeof c?.glow === 'number' ? c.glow : 0.6,
      size: typeof c?.size === 'number' ? c.size : 1,
      tint: tint ?? '',
      tintOn: !!tint,
    }
  })
  const orbStyle = computed<Record<string, string>>(() => {
    const v = carrierVisual.value
    return {
      '--orb-glass': String(v.glass),
      '--orb-glow': String(v.glow),
      '--orb-size': String(v.size),
      '--orb-tint': v.tintOn ? v.tint : 'transparent',
      '--orb-tint-opacity': v.tintOn ? '0.55' : '0',
    }
  })
  const displayName = DISPLAY_NAME

  return { companion, carrierImage, form, carrierVisual, orbStyle, displayName }
}
