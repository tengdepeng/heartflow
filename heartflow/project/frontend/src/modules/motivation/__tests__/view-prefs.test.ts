// ============================================================
// 动机图谱 · 四视图呈现偏好测试（宪法第 2 条 · 超级自定义）
// 纯函数归位 + KV 读写往返；守「内容只读、界面可自定」边界。
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'

/** 模拟 engine/storage 的 KV 后端；每测试前清空。 */
const kvStore = vi.hoisted(() => new Map<string, unknown>())

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (key: string, defaultValue: unknown) => {
      if (!kvStore.has(key)) return defaultValue
      const value = kvStore.get(key)
      if (Array.isArray(defaultValue) && !Array.isArray(value)) return defaultValue
      return Array.isArray(value) ? value.slice() : value
    },
    setKV: (key: string, value: unknown) => {
      kvStore.set(key, value)
    },
  },
}))

import {
  DEFAULT_MOTIVATION_VIEW_PREFS,
  MOTIVATION_VIEW_IDS,
  VIEW_ACCENTS,
  loadMotivationViewPrefs,
  sanitizeMotivationViewPrefs,
  saveMotivationViewPrefs,
  visibleMotivationViews,
  type MotivationViewPrefsState,
} from '../view-prefs'

describe('sanitizeMotivationViewPrefs · 默认与脏数据回落', () => {
  it('null / 非对象 / 数组 → 默认四视图顺序全开', () => {
    for (const bad of [null, undefined, 42, 'x', [], ['value']]) {
      const p = sanitizeMotivationViewPrefs(bad)
      expect(p).toEqual(DEFAULT_MOTIVATION_VIEW_PREFS)
      expect(p.order).not.toBe(DEFAULT_MOTIVATION_VIEW_PREFS.order) // 不共享引用
    }
  })

  it('空对象 → 默认', () => {
    expect(sanitizeMotivationViewPrefs({})).toEqual(DEFAULT_MOTIVATION_VIEW_PREFS)
  })

  it('order 缺项补齐、重复去重、非法 id 剔除；集合恒为四视图', () => {
    const p = sanitizeMotivationViewPrefs({
      order: ['growth', 'growth', 'bogus', 'value'],
    })
    expect(p.order).toEqual(['growth', 'value', 'plan', 'conflict'])
    expect(new Set(p.order)).toEqual(new Set(MOTIVATION_VIEW_IDS))
  })

  it('defaultView 非法 → value；合法则保留', () => {
    expect(sanitizeMotivationViewPrefs({ defaultView: 'bogus' }).defaultView).toBe('value')
    expect(sanitizeMotivationViewPrefs({ defaultView: 'conflict' }).defaultView).toBe('conflict')
  })

  it('density / accent 白名单外回落默认；白名单内保留', () => {
    expect(sanitizeMotivationViewPrefs({ density: 'loose', accent: '#fff' })).toMatchObject({
      density: 'comfortable',
      accent: 'accent',
    })
    for (const a of VIEW_ACCENTS) {
      expect(sanitizeMotivationViewPrefs({ accent: a }).accent).toBe(a)
    }
    expect(sanitizeMotivationViewPrefs({ density: 'compact' }).density).toBe('compact')
  })
})

describe('sanitizeMotivationViewPrefs · 显隐兜底', () => {
  it('默认视图被隐藏 → 强制从 hidden 移除', () => {
    const p = sanitizeMotivationViewPrefs({
      defaultView: 'growth',
      hidden: ['growth', 'value'],
    })
    expect(p.hidden).not.toContain('growth')
    expect(p.hidden).toContain('value')
  })

  it('全部四视图都隐藏 → 强制保留默认视图，绝不留空页', () => {
    const p = sanitizeMotivationViewPrefs({
      defaultView: 'plan',
      hidden: [...MOTIVATION_VIEW_IDS],
    })
    // 隐藏除默认视图外的三个，plan 保持可见
    expect(p.hidden).toEqual(['value', 'growth', 'conflict'])
    expect(visibleMotivationViews(p)).toEqual(['plan'])
  })

  it('hidden 非法 id 剔除；visible 恒至少一个', () => {
    // 换个默认视图，避免 value 被默认视图保护而误判
    const p = sanitizeMotivationViewPrefs({ defaultView: 'growth', hidden: ['bogus', 'value', 'value'] })
    expect(p.hidden).toEqual(['value'])
    for (const hidden of [[...MOTIVATION_VIEW_IDS], ['value'], []]) {
      const q = sanitizeMotivationViewPrefs({ hidden })
      expect(visibleMotivationViews(q).length).toBeGreaterThanOrEqual(1)
    }
  })
})

describe('visibleMotivationViews · 顺序与显隐', () => {
  it('按 order 排序、剔除 hidden', () => {
    const p: MotivationViewPrefsState = {
      order: ['conflict', 'value', 'growth', 'plan'],
      hidden: ['growth'],
      defaultView: 'value',
      density: 'comfortable',
      accent: 'accent',
    }
    expect(visibleMotivationViews(p)).toEqual(['conflict', 'value', 'plan'])
  })

  it('默认偏好恒返回四视图全开', () => {
    expect(visibleMotivationViews(DEFAULT_MOTIVATION_VIEW_PREFS)).toEqual([...MOTIVATION_VIEW_IDS])
  })
})

describe('load / save · KV 读写往返', () => {
  beforeEach(() => kvStore.clear())

  it('无 KV → 默认偏好', () => {
    expect(loadMotivationViewPrefs()).toEqual(DEFAULT_MOTIVATION_VIEW_PREFS)
  })

  it('写入后读回一致（对象形状，非 JSON 字符串）', () => {
    const custom: MotivationViewPrefsState = {
      order: ['growth', 'conflict', 'value', 'plan'],
      hidden: ['plan'],
      defaultView: 'growth',
      density: 'compact',
      accent: 'mint',
    }
    saveMotivationViewPrefs(custom)
    expect(loadMotivationViewPrefs()).toEqual(custom)
    // 存的是对象而非 JSON 字符串——避免 getKV 吞字符串坑
    expect(typeof [...kvStore.values()][0]).toBe('object')
  })

  it('KV 被写脏（字符串/数组）→ 回落默认，不抛', () => {
    kvStore.set('hf:motivation:view-prefs', '{"order":"broken"}')
    expect(loadMotivationViewPrefs()).toEqual(DEFAULT_MOTIVATION_VIEW_PREFS)
    kvStore.set('hf:motivation:view-prefs', ['value'])
    expect(loadMotivationViewPrefs()).toEqual(DEFAULT_MOTIVATION_VIEW_PREFS)
  })

  it('save 先把脏形状归位再落库', () => {
    saveMotivationViewPrefs({
      order: ['growth', 'growth'],
      hidden: [...MOTIVATION_VIEW_IDS],
      defaultView: 'bogus',
      density: 'weird',
      accent: 'rgb(1,2,3)',
    } as unknown as MotivationViewPrefsState)
    const stored = loadMotivationViewPrefs()
    // growth 去重后保留在首位，其余按固定集顺序补齐
    expect(stored.order).toEqual(['growth', 'value', 'plan', 'conflict'])
    // defaultView=bogus→value 被保护，隐藏其余三个
    expect(stored.hidden).toEqual(['plan', 'growth', 'conflict'])
    expect(stored.defaultView).toBe('value')
    expect(stored.density).toBe('comfortable')
    expect(stored.accent).toBe('accent')
  })
})
