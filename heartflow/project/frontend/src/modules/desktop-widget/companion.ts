// ============================================================
// 桌面幕僚悬浮球 · 形象投射（纯函数，无副作用）
//
// 与 components/companion/use-companion-carrier.ts 同口径：只读 preset-jingwo
// 顶层 carrier（不解析生命阶段），保证桌面球与 App 内镜我球是「同一个」形象。
// 输出写入 widget_data.json.companion，原生悬浮球据此渲染同形态。
// 缺省 carrier → form='orb'（原生仍可回落旧「流」字球），零行为变化。
// ============================================================

import { carrierIsImage } from '../../types/advisor'
import type { AdvisorCarrier, AdvisorProfile } from '../../types/advisor'
import type { SystemWidgetSnapshot } from './index'

/** 幕僚载体 id（单一真源，与 use-companion-carrier 的 COMPANION_ID 一致） */
export const FLOAT_COMPANION_ID = 'preset-jingwo'

/** 合法气质（与 CompanionTemperament 同源；原生按此表套动效参数） */
const MOODS = ['gentle', 'clingy', 'lively', 'cool', 'snarky', 'sleepy'] as const

/** 从 advisor 列表取主陪伴幕僚的 carrier（缺省 undefined） */
export function companionCarrierOf(profiles: AdvisorProfile[] | undefined): AdvisorCarrier | undefined {
  if (!Array.isArray(profiles)) return undefined
  return profiles.find((a) => a?.id === FLOAT_COMPANION_ID)?.carrier
}

/** 从主陪伴幕僚的 care.temperament 取气质（缺省 undefined → 原生按 gentle 处理） */
export function companionMoodOf(profiles: AdvisorProfile[] | undefined): string | undefined {
  if (!Array.isArray(profiles)) return undefined
  const mood = profiles.find((a) => a?.id === FLOAT_COMPANION_ID)?.care?.temperament
  return mood && (MOODS as readonly string[]).includes(mood) ? mood : undefined
}

/**
 * 是否投射为林晓满立绘：安卓悬浮球默认形态。
 * 用户自定义导入图 / 明确选了其他几何 / 改过玉珠配色，都优先于默认立绘。
 */
function isDefaultJingwoCarrier(carrier: AdvisorCarrier | undefined): boolean {
  if (!carrier || carrierIsImage(carrier)) return false
  return (carrier.geometry ?? 'orb') === 'orb'
    && carrier.formLabel === '玉珠'
    && carrier.tint === undefined
    && carrier.glow === undefined
    && carrier.size === undefined
    && carrier.glass === undefined
}

/** 把 carrier 投射为悬浮球可消费的轻量形态描述 */
export function projectCompanionForFloat(
  carrier: AdvisorCarrier | undefined,
  usePortrait = true,
  mood?: string,
): SystemWidgetSnapshot['companion'] {
  const moodField = mood && (MOODS as readonly string[]).includes(mood) ? { mood } : {}
  if (!carrier) return { form: usePortrait ? 'portrait' : 'orb', ...moodField }

  const form: NonNullable<SystemWidgetSnapshot['companion']>['form'] = usePortrait && isDefaultJingwoCarrier(carrier)
    ? 'portrait'
    : carrierIsImage(carrier) ? 'image' : (carrier.geometry ?? 'orb')

  return {
    form,
    ...(form === 'image' && carrier.imageData ? { imageData: carrier.imageData } : {}),
    ...(typeof carrier.tint === 'string' && carrier.tint ? { tint: carrier.tint } : {}),
    ...(typeof carrier.glow === 'number' ? { glow: carrier.glow } : {}),
    ...(typeof carrier.size === 'number' ? { size: carrier.size } : {}),
    ...(typeof carrier.glass === 'number' ? { glass: carrier.glass } : {}),
    ...moodField,
  }
}

/** 大字符串轻量指纹：长度 + 首尾/中段采样，避免每 tick 比较整个 dataURL 又能识别同长度换图 */
function imageFingerprint(data: string): string {
  if (!data) return '0'
  const n = data.length
  return `${n}:${data.charCodeAt(0)}:${data.charCodeAt(n >> 1)}:${data.charCodeAt(n - 1)}`
}

/** 形态签名（watch 用；避免 imageData 大字符串每 tick 比较开销） */
export function companionSignature(carrier: AdvisorCarrier | undefined, usePortrait = true, mood?: string): string {
  // mood 缺省时保持旧格式（兼容既有断言与旧包体）；显式传入才追加，触发气质热更新。
  const moodPart = mood ? `|${mood}` : ''
  if (!carrier) return `${usePortrait ? 'portrait' : 'orb'}${moodPart}`
  const form = usePortrait && isDefaultJingwoCarrier(carrier)
    ? 'portrait'
    : carrierIsImage(carrier)
      ? `image:${imageFingerprint(carrier.imageData ?? '')}`
      : (carrier.geometry ?? 'orb')
  return [form, carrier.tint ?? '', carrier.glow ?? '', carrier.size ?? '', carrier.glass ?? ''].join('|') + moodPart
}
