// ============================================================
// 扣子多 Bot 本地等价 · 本地「不同自我」对话风格预设（默认无预设）
// ------------------------------------------------------------
// 用户可增删改本地预设（对应 personality-model.ts 的维度权重），会话级切换；
// 只作用于新生成回复的语气呈现，不改历史记录、不接云端 Bot、不做分支人格、
// 不评判用户、零联网。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'
import type { StyleDimension } from './personality-model'

export const DIALOGUE_PRESETS_KEY = 'hf:mirror:dialogue_presets'
export const DIALOGUE_PRESET_MAX = 12

export type TStyleWeights = Partial<Record<StyleDimension, number>>

export interface IDialogueStylePreset {
  id: string
  name: string
  /** 语气维度权重（0–1），对应 personality-model.ts 的 StyleDimension */
  weights: TStyleWeights
  /** 新回复前缀（可选，最多 12 字） */
  prefix: string
  /** 新回复后缀（可选，最多 16 字） */
  suffix: string
}

const DIMENSIONS: readonly StyleDimension[] = [
  'conciseness', 'formality', 'emotionality', 'directness',
  'reflectiveness', 'creativity', 'analytical', 'social_warmth',
]

export const DEFAULT_DIALOGUE_PRESETS: readonly IDialogueStylePreset[] = [
  {
    id: 'listen',
    name: '倾听',
    weights: { emotionality: 0.85, reflectiveness: 0.9, directness: 0.25, social_warmth: 0.9 },
    prefix: '我听着呢，',
    suffix: ' 想多说说吗？',
  },
  {
    id: 'display',
    name: '陈列',
    weights: { conciseness: 0.9, formality: 0.65, emotionality: 0.2 },
    prefix: '已陈列：',
    suffix: '',
  },
  {
    id: 'rational',
    name: '理性',
    weights: { analytical: 0.95, directness: 0.85, emotionality: 0.15 },
    prefix: '要点如下：',
    suffix: '',
  },
]

/** 会话级当前预设（内存态，默认 null = 默认语气；切换不改历史） */
export const activePresetId = ref<string | null>(null)

function clamp01(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5
}

export function normalizePreset(raw: unknown): IDialogueStylePreset | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Partial<IDialogueStylePreset>
  if (typeof p.id !== 'string' || !p.id || typeof p.name !== 'string' || !p.name.trim()) return null
  const weights: TStyleWeights = {}
  if (p.weights && typeof p.weights === 'object') {
    for (const d of DIMENSIONS) {
      if (d in p.weights) weights[d] = clamp01((p.weights as TStyleWeights)[d])
    }
  }
  return {
    id: p.id.slice(0, 32),
    name: p.name.trim().slice(0, 16),
    weights,
    prefix: typeof p.prefix === 'string' ? p.prefix.trim().slice(0, 12) : '',
    suffix: typeof p.suffix === 'string' ? p.suffix.trim().slice(0, 16) : '',
  }
}

export function normalizePresets(raw: unknown): IDialogueStylePreset[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: IDialogueStylePreset[] = []
  for (const item of raw) {
    if (out.length >= DIALOGUE_PRESET_MAX) break
    const p = normalizePreset(item)
    if (!p || seen.has(p.id)) continue
    seen.add(p.id)
    out.push(p)
  }
  return out
}

/** 对**新生成**回复施加语气呈现，幂等（重复调用不叠加前后缀） */
export function applyPresetTone(text: string, preset: IDialogueStylePreset | null): string {
  const s = String(text ?? '')
  if (!preset || !s) return s
  const out = `${preset.prefix}${s}${preset.suffix}`
  // 前缀已存在则不重复包裹
  if (preset.prefix && out.startsWith(preset.prefix) && s.startsWith(preset.prefix)) return s
  return out
}

export function useDialoguePresets() {
  const presets = ref<IDialogueStylePreset[]>(
    normalizePresets(storage.getKV<unknown>(DIALOGUE_PRESETS_KEY, null)),
  )
  const activeId = activePresetId

  function persist(): void {
    presets.value = normalizePresets(presets.value)
    storage.setKV(DIALOGUE_PRESETS_KEY, presets.value)
  }

  const activePreset = () => presets.value.find(p => p.id === activeId.value) ?? null

  function setActive(id: string | null): void {
    const valid = id && (presets.value.some(p => p.id === id) || DEFAULT_DIALOGUE_PRESETS.some(p => p.id === id))
    activeId.value = valid ? id : null
  }

  function addPreset(input: { name: string; prefix?: string; suffix?: string; weights?: TStyleWeights }): IDialogueStylePreset | null {
    const name = String(input?.name ?? '').trim().slice(0, 16)
    if (!name || presets.value.length >= DIALOGUE_PRESET_MAX) return null
    const id = `custom_${Date.now().toString(36)}_${presets.value.length}`
    const p = normalizePreset({ id, name, prefix: input.prefix ?? '', suffix: input.suffix ?? '', weights: input.weights ?? {} })
    if (!p) return null
    presets.value = [...presets.value, p]
    persist()
    return p
  }

  function removePreset(id: string): void {
    presets.value = presets.value.filter(p => p.id !== id)
    if (activeId.value === id) activeId.value = null
    persist()
  }

  function styleText(text: string): string {
    return applyPresetTone(text, activePreset())
  }

  function load(): void {
    presets.value = normalizePresets(storage.getKV<unknown>(DIALOGUE_PRESETS_KEY, null))
  }

  return { presets, activeId, activePreset, setActive, addPreset, removePreset, styleText, load }
}

/** 供 useMirrorDialogue.pushMirror 调用：零活跃预设时原样返回，零行为变化 */
export function applyActiveDialoguePresetTone(text: string): string {
  const id = activePresetId.value
  if (!id) return text
  const all = normalizePresets(storage.getKV<unknown>(DIALOGUE_PRESETS_KEY, null))
  const preset = all.find(p => p.id === id) ?? DEFAULT_DIALOGUE_PRESETS.find(p => p.id === id) ?? null
  return applyPresetTone(text, preset)
}
