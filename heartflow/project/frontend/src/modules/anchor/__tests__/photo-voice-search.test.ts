// C5：语音搜索默认关、转写归一、出口闸四态 fail-closed、模块层零联网
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import {
  DEFAULT_PHOTO_VOICE_SEARCH,
  PHOTO_VOICE_SEARCH_KEY,
  loadPhotoVoiceSearch,
  normalizePhotoVoiceSearch,
  setPhotoVoiceSearchEnabled,
  transcriptToQuery,
  voiceSearchGate,
} from '../photo-voice-search'

beforeEach(() => clearAll())

describe('photo-voice-search 默认关与归一化', () => {
  it('默认关且零写入', () => {
    expect(loadPhotoVoiceSearch()).toEqual(DEFAULT_PHOTO_VOICE_SEARCH)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })

  it('fail-soft：enabled 仅严格 true', () => {
    expect(normalizePhotoVoiceSearch({ enabled: 1 })).toEqual(DEFAULT_PHOTO_VOICE_SEARCH)
    expect(normalizePhotoVoiceSearch({ enabled: 'true' })).toEqual(DEFAULT_PHOTO_VOICE_SEARCH)
    expect(normalizePhotoVoiceSearch({ enabled: true })).toEqual({ version: 1, enabled: true })
  })

  it('setter 写独立 KV', async () => {
    expect(setPhotoVoiceSearchEnabled(true)).toEqual({ version: 1, enabled: true })
    await flushStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') as string || '{}')
    expect(raw.kvStore?.[PHOTO_VOICE_SEARCH_KEY]).toEqual({ version: 1, enabled: true })
  })
})

describe('transcriptToQuery', () => {
  it('去口头词、合并空白、确定性、结果可为空', () => {
    expect(transcriptToQuery('  嗯  那个  帮我找   海边  的照片  ')).toBe('海边 的照片')
    expect(transcriptToQuery('搜索 搜索 春天 花朵')).toBe('春天 花朵')
    expect(transcriptToQuery('那个 嗯 啊')).toBe('')
    expect(transcriptToQuery('')).toBe('')
    expect(transcriptToQuery('  海边   日落 ')).toBe('海边 日落')
  })
})

describe('voiceSearchGate 四态（宪法 fail-closed）', () => {
  it('关闭 → off', () => {
    expect(voiceSearchGate({ enabled: false, consented: true, supported: true }))
      .toEqual({ allowed: false, reason: 'off' })
  })

  it('已开但未同意出口闸 → no-consent（即使浏览器不支持也优先拦截）', () => {
    expect(voiceSearchGate({ enabled: true, consented: false, supported: true }))
      .toEqual({ allowed: false, reason: 'no-consent' })
    expect(voiceSearchGate({ enabled: true, consented: false, supported: false }))
      .toEqual({ allowed: false, reason: 'no-consent' })
  })

  it('同意但浏览器不支持 → unsupported', () => {
    expect(voiceSearchGate({ enabled: true, consented: true, supported: false }))
      .toEqual({ allowed: false, reason: 'unsupported' })
  })

  it('全满足 → ok', () => {
    expect(voiceSearchGate({ enabled: true, consented: true, supported: true }))
      .toEqual({ allowed: true, reason: 'ok' })
  })
})

it('模块层零联网：归一与门控均不触发 fetch', () => {
  const spy = typeof globalThis.fetch === 'function' ? vi.spyOn(globalThis, 'fetch') : null
  transcriptToQuery('帮我找海边')
  voiceSearchGate({ enabled: true, consented: false, supported: true })
  expect(spy?.mock.calls.length ?? 0).toBe(0)
  spy?.mockRestore()
})
