// 语音识别出口闸红线单测
// 宪法第 1 条（本地私有）：Web Speech API 会把音频送到云端。
// 本测试锁定「未获出口闸同意时 start() 必须 fail-closed 拒绝」，
// 防止未来有人把拦截面注释掉导致声音偷偷出网。
import { describe, it, expect, vi } from 'vitest'

// 模拟出口闸：默认未同意（fail-closed 基线）
vi.mock('../../engine/ai/external-gate', () => ({
  useExternalAIConsent: () => ({ value: false }),
}))

import { useVoiceInput } from '../voice-input'

describe('voice-input 出口闸红线', () => {
  it('未获出口闸同意时 start() 拒绝并置 gate-blocked 错误', () => {
    const voice = useVoiceInput()
    const ok = voice.start()
    expect(ok).toBe(false)
    expect(voice.status.value).toBe('error')
    const hasGate = voice.errors.value.some((e) => e.type === 'gate-blocked')
    expect(hasGate).toBe(true)
  })

  it('同意前 gateBlocked 为 true（麦克风按钮应进入拦截态）', () => {
    const voice = useVoiceInput()
    expect(voice.gateBlocked.value).toBe(true)
  })

  it('出口闸从默认同意回落到未同意时，再次 start 仍被拒绝', () => {
    const voice = useVoiceInput()
    const ok = voice.start()
    expect(ok).toBe(false)
    expect(voice.gateBlocked.value).toBe(true)
  })
})
