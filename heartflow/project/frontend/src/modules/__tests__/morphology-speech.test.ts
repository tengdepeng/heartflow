import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  isClassicalTtsSupported,
  speakClassical,
  CLASSICAL_TTS_LANG,
} from '../morphology-speech'

class MockUtterance {
  text = ''
  lang = ''
  rate = 1
  pitch = 1
  voice: unknown = null
  onboundary: unknown = null
  onend: unknown = null
  onerror: unknown = null
  constructor(text: string) {
    this.text = text
  }
}

const synth = {
  speak: vi.fn(),
  cancel: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  getVoices: () => [],
}

describe('isClassicalTtsSupported / speakClassical — 不支持环境', () => {
  beforeEach(() => {
    // 防御：清除任何残留 mock，确保默认 happy-dom 无 speechSynthesis
    delete (globalThis as Record<string, unknown>).speechSynthesis
    delete (globalThis as Record<string, unknown>).SpeechSynthesisUtterance
  })

  it('无 speechSynthesis 时返回 false', () => {
    expect(isClassicalTtsSupported()).toBe(false)
    expect(speakClassical('ἐστι', 'greek')).toBe(false)
  })
})

describe('speakClassical — 支持环境（mock speechSynthesis）', () => {
  beforeEach(() => {
    ;(globalThis as Record<string, unknown>).SpeechSynthesisUtterance = MockUtterance
    ;(globalThis as Record<string, unknown>).speechSynthesis = synth
  })
  afterEach(() => {
    delete (globalThis as Record<string, unknown>).SpeechSynthesisUtterance
    delete (globalThis as Record<string, unknown>).speechSynthesis
    vi.clearAllMocks()
  })

  it('支持时返回 true，并按语言设对 lang 调用 speak', () => {
    expect(isClassicalTtsSupported()).toBe(true)
    const ok = speakClassical('ἐστι', 'greek')
    expect(ok).toBe(true)
    expect(synth.cancel).toHaveBeenCalledTimes(1)
    expect(synth.speak).toHaveBeenCalledTimes(1)
    const utter = synth.speak.mock.calls[0][0] as MockUtterance
    expect(utter.text).toBe('ἐστι')
    expect(utter.lang).toBe(CLASSICAL_TTS_LANG.greek)
  })

  it('未指定语言时回落 la', () => {
    speakClassical('form')
    const utter = synth.speak.mock.calls[0][0] as MockUtterance
    expect(utter.lang).toBe('la')
  })

  it('空文本返回 false', () => {
    expect(speakClassical('')).toBe(false)
  })
})
