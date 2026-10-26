// TTS 抽象层 · 接缝与默认行为契约
// 在 jsdom 环境下 window.speechSynthesis 通常未实现，用来验证「不支持环境」的降级路径与注册中心。
import { describe, it, expect } from 'vitest'
import { WebSpeechTtsProvider } from './web-speech-provider'
import {
  getTtsProviders,
  registerTtsProvider,
  isTtsSupported,
  speakText,
  getActiveTtsProvider,
} from './index'
import type { TtsProvider } from './tts-provider'

describe('TTS 抽象层', () => {
  it('默认仅注册 Web Speech 一个 provider', () => {
    const ids = getTtsProviders().map((p) => p.id)
    expect(ids).toContain('web-speech')
    expect(getActiveTtsProvider().id).toBe('web-speech')
  })

  it('Web Speech 在 jsdom（无 speechSynthesis）下标记不支持', () => {
    const p = new WebSpeechTtsProvider()
    expect(p.isSupported()).toBe(false)
    expect(p.speak('你好')).toBe(false)
  })

  it('speakText 在环境不支持时安全返回 false（不抛错）', () => {
    expect(isTtsSupported()).toBe(false)
    expect(speakText('测试文本')).toBe(false)
  })

  it('registerTtsProvider 可注册可选 provider（如未来 Breeze TTS 2 本地模型）且不重复注册', () => {
    const fake: TtsProvider = {
      id: 'fake-local',
      label: 'Fake Local',
      isSupported: () => true,
      speak: () => true,
      cancel: () => {},
    }
    const before = getTtsProviders().length
    registerTtsProvider(fake)
    expect(getTtsProviders().length).toBe(before + 1)
    registerTtsProvider(fake) // 重复注册应被忽略
    expect(getTtsProviders().length).toBe(before + 1)
  })
})
