// 数据视觉工坊 · 配置持久化闭环：保存/载入七维配置（刷新不丢，显式用户触发零强制）
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ kv: {} as Record<string, any> }))
vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, def: unknown) => (k in h.kv ? h.kv[k] : def),
    setKV: (k: string, v: unknown) => { h.kv[k] = v },
    getSessions: () => [], getNotes: () => [], getEmotions: () => [], getAnchors: () => [],
  },
}))

import { useVisualizationStudio, STUDIO_CONFIG_KEY } from '../studio-data'

beforeEach(() => { h.kv = {} })

describe('useVisualizationStudio 配置持久化', () => {
  it('保存后可读回同主题/描述/七维配置', () => {
    const s = useVisualizationStudio()
    s.selectSubject('emotions')
    s.nlDescription.value = '用光点表示情绪，颜色代表心情'
    s.applyNaturalLanguage(s.nlDescription.value)
    expect(s.saveConfig()).toBe(true)
    expect(h.kv[STUDIO_CONFIG_KEY]).toBeDefined()
    expect(h.kv[STUDIO_CONFIG_KEY].activeSubject).toBe('emotions')

    // 模拟刷新：全新实例
    const s2 = useVisualizationStudio()
    expect(s2.loadConfig()).toBe(true)
    expect(s2.activeSubject.value).toBe('emotions')
    expect(s2.nlDescription.value).toContain('情绪')
    expect(s2.engine.value.getConfig()).toEqual(h.kv[STUDIO_CONFIG_KEY].config)
  })

  it('无保存时载入返回 false，不改当前态', () => {
    const s = useVisualizationStudio()
    expect(s.loadConfig()).toBe(false)
    expect(s.activeSubject.value).toBe('sessions')
  })

  it('脏 KV fail-soft：坏 JSON/缺字段不抛错', () => {
    h.kv[STUDIO_CONFIG_KEY] = 'not-an-object'
    const s = useVisualizationStudio()
    expect(() => s.loadConfig()).not.toThrow()
    expect(s.loadConfig()).toBe(false)
  })

  it('七维配置序列化往返不丢字段', () => {
    const s = useVisualizationStudio()
    s.applyNaturalLanguage('用圆环排布')
    s.saveConfig()
    const cfg = h.kv[STUDIO_CONFIG_KEY].config
    const s2 = useVisualizationStudio()
    s2.loadConfig()
    expect(s2.engine.value.getConfig()).toEqual(cfg)
  })
})
