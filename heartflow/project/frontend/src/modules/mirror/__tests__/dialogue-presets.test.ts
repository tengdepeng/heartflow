// ============================================================
// P2-8 · 本地「不同自我」对话风格预设（默认无预设 / 不改历史 / 零联网）
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import {
  DEFAULT_DIALOGUE_PRESETS,
  activePresetId,
  applyActiveDialoguePresetTone,
  applyPresetTone,
  normalizePresets,
  useDialoguePresets,
} from '../dialogue-presets'

beforeEach(() => {
  clearAll()
  activePresetId.value = null
})

describe('对话风格预设引擎', () => {
  it('默认无预设，语气原样返回；内置预设对应维度权重', () => {
    expect(activePresetId.value).toBeNull()
    expect(applyActiveDialoguePresetTone('今天完成了三件事')).toBe('今天完成了三件事')
    expect(DEFAULT_DIALOGUE_PRESETS.map(p => p.name)).toEqual(['倾听', '陈列', '理性'])
    expect(DEFAULT_DIALOGUE_PRESETS[0].weights.reflectiveness).toBeGreaterThan(0.8)
  })

  it('切换预设只改变新回复语气，幂等不叠加，不改历史文本', () => {
    const presets = useDialoguePresets()
    presets.setActive('listen')
    expect(applyActiveDialoguePresetTone('今天有点累')).toBe('我听着呢，今天有点累 想多说说吗？')
    const history = '昨天的内容'
    expect(applyActiveDialoguePresetTone(history)).not.toBe(history)
    // 幂等：带前缀文本不重复包裹
    const styled = applyActiveDialoguePresetTone('我听着呢，今天有点累 想多说说吗？')
    expect(styled).toBe('我听着呢，今天有点累 想多说说吗？')
    presets.setActive('default')
    expect(applyActiveDialoguePresetTone('今天有点累')).toBe('今天有点累')
  })

  it('用户可增删改本地自定义预设，非法数据 fail-soft 归一化', () => {
    expect(normalizePresets([{ id: 'x', name: '' }, null, { id: 'ok', name: '温和', weights: { analytical: 2 } }]))
      .toEqual([{ id: 'ok', name: '温和', weights: { analytical: 1 }, prefix: '', suffix: '' }])
    const presets = useDialoguePresets()
    const p = presets.addPreset({ name: '温和', prefix: '慢慢来，', weights: { analytical: 0.6 } })!
    expect(p).not.toBeNull()
    presets.setActive(p.id)
    expect(useDialoguePresets().activePreset()?.name).toBe('温和')
    expect(applyActiveDialoguePresetTone('先把步骤列清楚')).toBe('慢慢来，先把步骤列清楚')
    presets.removePreset(p.id)
    expect(activePresetId.value).toBeNull()
    expect(useDialoguePresets().presets.value).toHaveLength(0)
    expect(applyPresetTone('原文', null)).toBe('原文')
  })
})
