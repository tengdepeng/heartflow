/**
 * INCR-662 · light-audio-custom 引擎测试
 * 纯函数 + 防御降级测试
 * IndexedDB 异步函数在 jsdom 里无环境 → 只测纯函数
 */
import { describe, it, expect } from 'vitest'
import {
  CUSTOM_AUDIO_MAX_BYTES,
  formatFileSize,
  isIndexedDBAvailable,
  validateCustomAudio,
} from '../light-audio-custom'

describe('light-audio-custom · INCR-662', () => {
  describe('常量', () => {
    it('① 上限 50MB', () => {
      expect(CUSTOM_AUDIO_MAX_BYTES).toBe(50 * 1024 * 1024)
    })
  })

  describe('validateCustomAudio', () => {
    // File mock（最小结构）
    function makeFile(size: number, type = 'audio/mpeg', name = 'test.mp3'): File {
      return { size, type, name } as unknown as File
    }

    it('② 合法文件 → ok', () => {
      const r = validateCustomAudio(makeFile(1024 * 1024, 'audio/mp3'))
      expect(r.ok).toBe(true)
    })
    it('③ 50MB 边界 → ok', () => {
      const r = validateCustomAudio(makeFile(CUSTOM_AUDIO_MAX_BYTES))
      expect(r.ok).toBe(true)
    })
    it('④ 超 50MB → fail + reason', () => {
      const r = validateCustomAudio(makeFile(CUSTOM_AUDIO_MAX_BYTES + 1))
      expect(r.ok).toBe(false)
      expect(r.reason).toContain('过大')
    })
    it('⑤ 空文件 → fail', () => {
      const r = validateCustomAudio(makeFile(0))
      expect(r.ok).toBe(false)
      expect(r.reason).toContain('为空')
    })
    it('⑥ 非音频 MIME → fail', () => {
      const r = validateCustomAudio(makeFile(1000, 'image/png'))
      expect(r.ok).toBe(false)
      expect(r.reason).toContain('非音频')
    })
    it('⑦ 类型为空（某些浏览器上传会出现）→ ok（宽松）', () => {
      const r = validateCustomAudio(makeFile(1000, ''))
      expect(r.ok).toBe(true)
    })
  })

  describe('formatFileSize', () => {
    it('⑧ < 1KB → B', () => { expect(formatFileSize(512)).toBe('512 B') })
    it('⑨ < 1MB → KB', () => { expect(formatFileSize(1024)).toBe('1.0 KB') })
    it('⑩ >= 1MB → MB', () => { expect(formatFileSize(1024 * 1024 * 2.5)).toBe('2.5 MB') })
  })

  describe('环境探测', () => {
    it('⑪ isIndexedDBAvailable 在 jsdom 里有/无 → 返回 boolean', () => {
      const r = isIndexedDBAvailable()
      expect(typeof r).toBe('boolean')
    })
  })
})
