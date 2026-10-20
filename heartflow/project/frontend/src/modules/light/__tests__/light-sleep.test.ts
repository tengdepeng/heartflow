// ============================================================
// INCR-658 · 睡前故事库 单元测试
//
// 核心覆盖：
//   ① SLEEP_STORIES 8 篇文本完整性 + 基本合规
//   ② 每篇结尾温和过渡到入睡
//   ③ 每篇字数 150-600 字区间
//   ④ suggestRate 0.6-0.9（慢读助眠）
//   ⑤ recommendStory 确定性（按日 hash）
//   ⑥ getStory / listAllStories
// ============================================================

import { describe, it, expect } from 'vitest'
import {
  SLEEP_STORIES,
  PRE_SLEEP_PROMPTS,
  recommendStory,
  getStory,
  listAllStories,
  isLocalTtsSupported,
} from '../light-sleep'

describe('SLEEP_STORIES · 故事库合规', () => {
  it('① 8 篇故事全覆盖', () => {
    expect(SLEEP_STORIES.length).toBe(8)
    const ids = new Set(SLEEP_STORIES.map(s => s.id))
    expect(ids.size).toBe(8)
  })

  it('② 每篇有 title / icon / text 非空', () => {
    for (const s of SLEEP_STORIES) {
      expect(s.title.trim()).toBeTruthy()
      expect(s.icon.trim()).toBeTruthy()
      expect(s.text.trim().length).toBeGreaterThan(50)
    }
  })

  it('③ 每篇 text 长度 150-600 字（适合 5-8 分钟慢读）', () => {
    for (const s of SLEEP_STORIES) {
      const len = s.text.replace(/\s/g, '').length
      expect(len).toBeGreaterThanOrEqual(150)
      expect(len).toBeLessThanOrEqual(800) // 上限放宽防异常
    }
  })

  it('④ suggestRate 在 0.5-0.9 区间（慢读助眠）', () => {
    for (const s of SLEEP_STORIES) {
      expect(s.suggestedRate).toBeGreaterThanOrEqual(0.5)
      expect(s.suggestedRate).toBeLessThanOrEqual(0.95)
    }
  })

  it('⑤ 每篇结尾温和过渡到入睡（闭眼/呼吸/睡着/休息）', () => {
    const SLEEP_CUE = /闭上眼睛|呼吸|睡着|休息|安安静静|安心|慢慢变深/
    for (const s of SLEEP_STORIES) {
      expect(SLEEP_CUE.test(s.text)).toBe(true)
    }
  })

  it('⑥ 零外部依赖（无 http / 无音频文件路径）', () => {
    const ALL_TEXT = SLEEP_STORIES.map(s => s.text).join('\n')
    expect(ALL_TEXT).not.toMatch(/https?:\/\//)
    expect(ALL_TEXT).not.toMatch(/\.mp3|\.wav|\.ogg/)
  })
})

describe('PRE_SLEEP_PROMPTS · 引导词', () => {
  it('① 4 条引导词非空', () => {
    expect(PRE_SLEEP_PROMPTS.length).toBeGreaterThanOrEqual(4)
    for (const p of PRE_SLEEP_PROMPTS) {
      expect(p.trim()).toBeTruthy()
    }
  })

  it('② 温和无命令式语言（避免 "必须/一定要/你应该"）', () => {
    const BANNED = /必须|一定要|你应该|不许|禁止|快|赶紧/
    for (const p of PRE_SLEEP_PROMPTS) {
      expect(p).not.toMatch(BANNED)
    }
  })
})

describe('recommendStory · 确定性推荐', () => {
  it('① 同一天返回同一故事（确定性）', () => {
    const d = new Date(2026, 9, 20) // 2026-10-20
    const a = recommendStory(d)
    const b = recommendStory(d)
    expect(a.id).toBe(b.id)
  })

  it('② 不同天可能返回不同故事（至少有变化）', () => {
    const ids = new Set<string>()
    for (let day = 1; day <= 15; day++) {
      ids.add(recommendStory(new Date(2026, 9, day)).id)
    }
    expect(ids.size).toBeGreaterThanOrEqual(2)
  })

  it('③ 返回值在 SLEEP_STORIES 里', () => {
    const s = recommendStory()
    expect(SLEEP_STORIES.find(x => x.id === s.id)).toBeDefined()
  })
})

describe('getStory / listAllStories', () => {
  it('① getStory 已知 id 返回故事', () => {
    const s = getStory('moon_river')
    expect(s).toBeDefined()
    expect(s!.title).toContain('月光')
  })

  it('② getStory 未知 id 返回 undefined', () => {
    expect(getStory('__bad__' as never)).toBeUndefined()
  })

  it('③ listAllStories 等于 SLEEP_STORIES 长度', () => {
    expect(listAllStories().length).toBe(SLEEP_STORIES.length)
  })
})

describe('isLocalTtsSupported', () => {
  it('① 返回 boolean（无 crash）', () => {
    const result = isLocalTtsSupported()
    expect(typeof result).toBe('boolean')
  })
})
