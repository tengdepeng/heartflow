// ============================================================
// 思绪书房 · 学习材料流水线闭环 引擎单测（OCTA 真缺口主干）
// ⚠️ 存储隔离：beforeEach 必须 invalidateCache + resetStudySubjects + resetStudyPipeline——
//    subjects/materials 与 digests 均为模块级 ref，首次 import 即初始化，
//    替换 localStorage 不会重新初始化，必须显式清零否则跨用例累积污染。
// 判别力：定义句式抽取、无文本返回 null、生成练习写卡且幂等、阶段推进、reset 清零。
// ============================================================

import { describe, it, expect, beforeEach } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'
import { useFlashcards } from '../../knowledge/spaced-repetition'
import { addMaterial, resetStudySubjects } from '../subjects'
import {
  digestMaterial,
  generatePractice,
  getDigest,
  pipelineStage,
  practiceStats,
  resetStudyPipeline,
} from '../material-pipeline'

beforeEach(() => {
  const storage = createMockStorage()
  ;(globalThis as any).localStorage = storage
  invalidateCache()
  resetStudySubjects()
  resetStudyPipeline()
})

/** 造一份带正文的文本资料，返回 material id */
function makeTextMaterial(content: string): string {
  const m = addMaterial({ name: 'sample.md', content, subjectId: null })
  return m.id
}

describe('学习流水线 · 理解抽取（纯本地规则 + ai-assist 词频）', () => {
  it('定义句式被抽成术语表（冒号 / 加粗 / X是Y 三种形态）', () => {
    const id = makeTextMaterial(
      [
        '光合作用：植物利用光把二氧化碳和水变成有机物。',
        '**线粒体** 细胞的能量工厂。',
        '酶是生物催化剂。',
      ].join('\n'),
    )
    const d = digestMaterial(id)
    expect(d).not.toBeNull()
    const terms = d!.terms
    const byTerm = Object.fromEntries(terms.map((t) => [t.term, t.def]))
    expect(byTerm['光合作用']).toContain('有机物')
    expect(byTerm['线粒体']).toContain('能量工厂')
    expect(byTerm['酶']).toContain('生物催化剂')
    expect(terms.length).toBeGreaterThanOrEqual(3)
  })

  it('标题与列表项被抽成要点', () => {
    const id = makeTextMaterial(
      ['# 核心概念', '- 要点甲：关于结构', '- 要点乙：关于功能', '正文叙述一段。'].join('\n'),
    )
    const d = digestMaterial(id)!
    expect(d.points).toContain('核心概念')
    expect(d.points.some((p) => p.includes('要点甲'))).toBe(true)
    expect(d.points.some((p) => p.includes('要点乙'))).toBe(true)
  })

  it('二进制/无正文资料抽取返回 null（UI 应提示无可抽内容）', () => {
    const m = addMaterial({ name: 'scan.pdf', size: 1234, content: undefined, subjectId: null })
    expect(m.content).toBeUndefined()
    expect(digestMaterial(m.id)).toBeNull()
  })

  it('resetStudyPipeline 清掉已抽取结果', () => {
    const id = makeTextMaterial('**概念** 定义。')
    digestMaterial(id)
    expect(getDigest(id)).toBeDefined()
    resetStudyPipeline()
    expect(getDigest(id)).toBeUndefined()
  })
})

describe('学习流水线 · 生成练习（写进 SM-2 牌组，幂等）', () => {
  it('理解后生成练习把术语与要点写成卡，tag 绑定 materialId', () => {
    const id = makeTextMaterial(
      ['**熵** 系统无序度的度量。', '**焓** 体系的总热能。', '# 热力学', '- 注意方向性'].join('\n'),
    )
    digestMaterial(id)
    const res = generatePractice(id, '测试牌组')
    expect(res).not.toBeNull()
    const cards = useFlashcards().load().filter((c) => c.tags.includes(`mat:${id}`))
    // 每张术语双向卡 + 每个要点一张
    expect(cards.length).toBe(res!.cards.length)
    expect(cards.length).toBeGreaterThan(0)
    expect(cards.every((c) => c.deck === '测试牌组')).toBe(true)
  })

  it('重复生成练习不翻倍（先清旧卡再写）', () => {
    const id = makeTextMaterial(['**力** 质量乘加速度。', '**功** 力乘位移。'].join('\n'))
    const d = digestMaterial(id)!
    const first = generatePractice(id, 'x')!.cards.length
    const second = generatePractice(id, 'x')!.cards.length
    expect(second).toBe(first)
    expect(first).toBe(d.terms.length * 2 + d.points.length)
  })

  it('未理解直接生成练习返回 null（按钮在 UI 被禁用，双保险）', () => {
    const id = makeTextMaterial('**A** b。')
    // 故意不 digest
    expect(generatePractice(id)).toBeNull()
  })
})

describe('学习流水线 · 阶段推进（派生状态机）', () => {
  it('imported → digested → reviewing 随动作推进', () => {
    const id = makeTextMaterial(['**速度** 位移对时间的导数。'].join('\n'))
    expect(pipelineStage(id)).toBe('imported')
    digestMaterial(id)
    expect(pipelineStage(id)).toBe('digested')
    generatePractice(id, '思绪书房')
    expect(pipelineStage(id)).toBe('reviewing')
  })

  it('复习一张卡后 practiceStats.reviewed 增加', () => {
    const id = makeTextMaterial(['**压强** 力除以面积。'].join('\n'))
    digestMaterial(id)
    generatePractice(id, 'x')
    const before = practiceStats(id)
    const card = useFlashcards().load().find((c) => c.tags.includes(`mat:${id}`))!
    useFlashcards().review(card.id, 4)
    const after = practiceStats(id)
    expect(after.reviewed).toBe(before.reviewed + 1)
    expect(after.total).toBe(before.total)
  })
})
