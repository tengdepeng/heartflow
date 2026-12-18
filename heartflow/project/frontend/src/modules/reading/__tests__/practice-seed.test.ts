import { describe, expect, it } from 'vitest'
import {
  PRACTICE_TOPICS, matchesTopic, buildPracticeSeed, buildProgressivePlan,
  composeAdvisorNudge, type IPracticeBook, type IPracticeVideo,
} from '../practice-seed'

const bagua = PRACTICE_TOPICS[0]

function book(title: string, tags: string[] = []): IPracticeBook {
  return { id: `b-${title}`, title, tags, quotes: [] }
}
function video(title: string, when = '2026-12-15T20:00:00', type = 'video'): IPracticeVideo {
  return { id: `v-${title}`, title, content_type: type, created_at: when }
}

describe('matchesTopic 主题匹配', () => {
  it('中文与英文关键词大小写不敏感、子串命中', () => {
    expect(matchesTopic(bagua, '八段锦图解')).toBe(true)
    expect(matchesTopic(bagua, 'BADUANJIN guide')).toBe(true)
    expect(matchesTopic(bagua, '站桩入门')).toBe(true)
    expect(matchesTopic(bagua, '如何做番茄钟')).toBe(false)
  })
})

describe('buildPracticeSeed 书+视频聚合', () => {
  it('空输入返回 null（零行为变化）', () => {
    expect(buildPracticeSeed([], [])).toBeNull()
  })

  it('未命中主题不硬凑', () => {
    expect(buildPracticeSeed([book('三体')], [video('NASA 发射')])).toBeNull()
  })

  it('八段锦书 + 站桩视频 → 命中同一主题，视频按时间倒序', () => {
    const seed = buildPracticeSeed(
      [book('八段锦养生', ['养生'])],
      [video('站桩旧视频', '2026-12-10T20:00:00'), video('站桩新视频', '2026-12-15T20:00:00')],
    )!
    expect(seed.topicId).toBe('baduanjin')
    expect(seed.topicLabel).toContain('八段锦')
    expect(seed.books.map(b => b.title)).toEqual(['八段锦养生'])
    expect(seed.videos.map(v => v.title)).toEqual(['站桩新视频', '站桩旧视频'])
    expect(seed.videos[0].when).toBe('2026-12-15')
  })

  it('非视频类型书签不参与聚合', () => {
    const seed = buildPracticeSeed([], [video('站桩文章', '2026-12-15', 'article')])
    expect(seed).toBeNull()
  })

  it('tags 也能命中主题', () => {
    const seed = buildPracticeSeed([book('健身图谱', ['八段锦'])], [])
    expect(seed?.topicId).toBe('baduanjin')
  })

  it('并列命中时按词典顺序确定性归一，不随机', () => {
    const a = buildPracticeSeed([book('八段锦与拉伸')], [])
    const b = buildPracticeSeed([book('八段锦与拉伸')], [])
    expect(a?.topicId).toBe(b?.topicId)
  })

  it('安全提示带来源标注，具体口径进 deferred（DEFER，不臆造）', () => {
    const seed = buildPracticeSeed([book('八段锦')], [video('站桩')])!
    expect(seed.safety.length).toBeGreaterThan(0)
    expect(seed.safety[0].source).toContain('通用')
    expect(seed.safety.every(s => s.source)).toBe(true)
    expect(seed.deferred.some(d => d.text.includes('未逐条核实'))).toBe(true)
    expect(seed.deferred.some(d => d.text.includes('不代医嘱'))).toBe(true)
  })

  it('DEFER 项带权威来源与可点击链接，不为空', () => {
    const seed = buildPracticeSeed([book('八段锦')], [video('站桩')])!
    expect(seed.deferred).toHaveLength(2)
    expect(seed.deferred.every(d => d.source.trim().length > 0)).toBe(true)
    expect(seed.deferred.some(d => d.url?.includes('people.cn'))).toBe(true)
    expect(seed.deferred.some(d => d.url?.includes('sport.gov.cn'))).toBe(true)
    expect(seed.deferred[0].source).toContain('人民日报/人民网')
  })

  it('拉伸与呼吸主题各自带权威来源和链接，不串用八段锦来源', () => {
    const cases = [
      { title: '拉伸入门', domains: ['sport.gov.cn'] },
      { title: '呼吸练习', domains: ['sport.gov.cn', 'nhc.gov.cn'] },
    ]
    for (const c of cases) {
      const seed = buildPracticeSeed([book(c.title)], [])!
      expect(seed.deferred).toHaveLength(2)
      expect(seed.deferred.every(d => d.source.trim().length > 0)).toBe(true)
      for (const domain of c.domains) {
        expect(seed.deferred.some(d => d.url?.includes(domain))).toBe(true)
      }
      expect(seed.deferred.every(d => !d.source.includes('八段锦'))).toBe(true)
    }
  })
})

describe('buildProgressivePlan 渐进计划', () => {
  it('空种子返回空数组', () => {
    expect(buildProgressivePlan(null as never)).toEqual([])
  })

  it('产出三阶段渐进节奏，不含具体医疗时长', () => {
    const seed = buildPracticeSeed([book('八段锦')], [])!
    const plan = buildProgressivePlan(seed)
    expect(plan).toHaveLength(3)
    expect(plan.map(p => p.label)).toEqual(['起步', '适应', '日常'])
    expect(plan.every(p => p.durationHint.length > 0 && p.cadence.length > 0)).toBe(true)
    expect(JSON.stringify(plan)).not.toMatch(/\d+\s*分钟/)
  })
})

describe('composeAdvisorNudge 幕僚即时对话', () => {
  it('空种子不产出对话', () => {
    expect(composeAdvisorNudge(null)).toBe('')
  })

  it('带最近视频锚点 + 通用提示声明 + 不核实声明 + 陪伴收尾', () => {
    const seed = buildPracticeSeed(
      [book('八段锦')],
      [video('站桩收藏', '2026-12-15T20:00:00')],
    )!
    const text = composeAdvisorNudge(seed)
    expect(text).toContain('站桩收藏')
    expect(text).toContain('通用安全提示')
    expect(text).toContain('不是针对你的医嘱')
    expect(text).toContain('没逐条核实')
    expect(text).toContain('陪你把通用节奏排成')
    expect(text).not.toContain('按你现在的身体情况')
    // 不冒充权威、不评价用户
    expect(text).not.toContain('团体标准')
    expect(text).not.toContain('人民网')
    expect(text).not.toContain('你真棒')
  })

  it('无视频时退回到书的锚点', () => {
    const seed = buildPracticeSeed([book('八段锦')], [])!
    expect(composeAdvisorNudge(seed)).toContain('八段锦')
  })
})
