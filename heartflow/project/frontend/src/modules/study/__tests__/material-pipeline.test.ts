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
  buildListeningQuiz,
  digestMaterial,
  generatePractice,
  getDigest,
  pipelineStage,
  practiceStats,
  resetStudyPipeline,
  reviewTerm,
  addGlossaryTerm,
  updateGlossaryTerm,
  removeGlossaryTerm,
  getQuizzes,
  reviewQuiz,
  quizStats,
  resetStudyQuizzes,
} from '../material-pipeline'

beforeEach(() => {
  const storage = createMockStorage()
  ;(globalThis as any).localStorage = storage
  invalidateCache()
  resetStudySubjects()
  resetStudyPipeline()
  resetStudyQuizzes()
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

describe('学习流水线 · 听音辨义（Oral Exam 本地等价）', () => {
  /** 造一份含 ≥3 术语的资料，返回 id（术语均来自「X 是 Y」句式） */
  function makeQuizMaterial(): string {
    return makeTextMaterial(
      [
        '光合作用是植物利用光制造有机物。',
        '呼吸作用是细胞分解有机物释放能量。',
        '蒸腾作用是水分从叶片散失的过程。',
      ].join('\n'),
    )
  }

  it('每题 answerIndex 指向正确 def', () => {
    const id = makeQuizMaterial()
    digestMaterial(id)
    const qs = buildListeningQuiz(id)!
    expect(qs.length).toBe(3)
    for (const q of qs) {
      // answerIndex 指向的候选文本必须等于该术语的定义（term 是朗读词，不进候选）
      const d = getDigest(id)!.terms.find((t) => t.term === q.term)
      expect(d).toBeDefined()
      expect(q.options[q.answerIndex]).toBe(d!.def)
    }
  })

  it('干扰项全部来自其他术语的定义，且候选不重复', () => {
    const id = makeQuizMaterial()
    digestMaterial(id)
    const others: string[] = []
    const qs = buildListeningQuiz(id, 4)!
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i]
      const correct = q.options[q.answerIndex]
      const distractors = q.options.filter((o) => o !== correct)
      // 每题除正确项外最多 3 个干扰项（optionCount-1）
      expect(distractors.length).toBeLessThanOrEqual(3)
      // 全部候选去重
      expect(new Set(q.options).size).toBe(q.options.length)
      // 干扰项来源：必须能在「其他术语的 def」中找到
      const otherDefs = getDigest(id)!.terms
        .filter((t) => t.term !== q.term)
        .map((t) => t.def)
      for (const d of distractors) {
        expect(otherDefs).toContain(d)
        others.push(d)
      }
    }
  })

  it('术语数 < 2 时返回 null（UI 应禁用入口）', () => {
    const id = makeTextMaterial(['**酶** 生物催化剂。'].join('\n'))
    digestMaterial(id)
    expect(getDigest(id)!.terms.length).toBe(1)
    expect(buildListeningQuiz(id)).toBeNull()
  })

  it('未理解（无 digest）直接构建返回 null', () => {
    const id = makeQuizMaterial() // 故意不 digest
    expect(buildListeningQuiz(id)).toBeNull()
  })

  it('判分正确后回写 SM-2，practiceStats.reviewed 增加', () => {
    const id = makeQuizMaterial()
    digestMaterial(id)
    generatePractice(id, '测试')
    const term = getDigest(id)!.terms[0].term
    const before = practiceStats(id)
    const ok = reviewTerm(id, term, true)
    expect(ok).toBe(true)
    const after = practiceStats(id)
    expect(after.reviewed).toBe(before.reviewed + 1)
    expect(after.total).toBe(before.total)
  })

  it('判分错误写 SM-2（quality=1）但不计入 reviewed（repetitions 归零）', () => {
    const id = makeQuizMaterial()
    digestMaterial(id)
    generatePractice(id, '测试')
    const term = getDigest(id)!.terms[1].term
    const before = practiceStats(id)
    // reviewTerm 错答路径用 quality=1 → 写入 SM-2 调度
    expect(reviewTerm(id, term, false)).toBe(true)
    // quality<3 时 SM-2 把 repetitions 归零，reviewed（repetitions>0 计数）不增
    expect(practiceStats(id).reviewed).toBe(before.reviewed)
  })

  it('未生成练习（无正向卡）时 reviewTerm 返回 false', () => {
    const id = makeQuizMaterial()
    digestMaterial(id) // 仅理解，不 generatePractice
    expect(reviewTerm(id, getDigest(id)!.terms[0].term, true)).toBe(false)
  })
})

describe('学习流水线 · Glossary 编辑驱动卡（保留 SM-2）', () => {
  /** 造含指定术语数的资料并生成练习 */
  function setup(id: string) {
    digestMaterial(id)
    generatePractice(id, '测试')
  }

  it('addGlossaryTerm 新增术语 → 立即多一对正/反向卡', () => {
    const id = makeTextMaterial(['**力** 质量乘加速度。'].join('\n'))
    setup(id)
    const before = useFlashcards().load().filter((c) => c.tags.includes(`mat:${id}`)).length
    expect(addGlossaryTerm(id, '压强', '力除以面积')).toBe(true)
    const after = useFlashcards().load().filter((c) => c.tags.includes(`mat:${id}`))
    expect(after.length).toBe(before + 2)
    expect(after.some((c) => c.front === '压强' && c.back === '力除以面积')).toBe(true)
    expect(after.some((c) => c.back === '压强')).toBe(true)
  })

  it('重名 / 空值 / 超长术语被拒，不产生脏数据', () => {
    const id = makeTextMaterial(['**力** 质量乘加速度。'].join('\n'))
    setup(id)
    expect(addGlossaryTerm(id, '', 'x')).toBe(false)
    expect(addGlossaryTerm(id, '力', '重复')).toBe(false) // 与已有术语重名
    expect(addGlossaryTerm(id, 'a'.repeat(21), 'x')).toBe(false) // 超 20 字
    expect(getDigest(id)!.terms.length).toBe(1)
  })

  it('改释义 → 卡 back 同步且 SM-2 进度保留', () => {
    const id = makeTextMaterial(['**力** 质量乘加速度。'].join('\n'))
    setup(id)
    const card = useFlashcards().load().find((c) => c.tags.includes(`mat:${id}`) && c.front === '力')!
    useFlashcards().review(card.id, 5) // 制造复习进度
    const reviewedBefore = practiceStats(id).reviewed
    expect(reviewedBefore).toBe(1)
    expect(updateGlossaryTerm(id, '力', '力', '质量乘加速度（修订）')).toBe(true)
    const cards = useFlashcards().load().filter((c) => c.tags.includes(`mat:${id}`))
    const fwd = cards.find((c) => c.front === '力')!
    expect(fwd.back).toBe('质量乘加速度（修订）')
    expect(fwd.sm2.repetitions).toBeGreaterThan(0)
    expect(practiceStats(id).reviewed).toBe(reviewedBefore)
  })

  it('重命名术语 → 卡 front/back 同步且 SM-2 进度保留（不丢复习）', () => {
    const id = makeTextMaterial(['**力** 质量乘加速度。'].join('\n'))
    setup(id)
    const card = useFlashcards().load().find((c) => c.tags.includes(`mat:${id}`) && c.front === '力')!
    useFlashcards().review(card.id, 5)
    expect(practiceStats(id).reviewed).toBe(1)
    expect(updateGlossaryTerm(id, '力', '作用力', '质量乘加速度（改）')).toBe(true)
    const cards = useFlashcards().load().filter((c) => c.tags.includes(`mat:${id}`))
    const fwd = cards.find((c) => c.front === '作用力')
    expect(fwd).toBeDefined()
    expect(fwd!.back).toBe('质量乘加速度（改）')
    expect(fwd!.sm2.repetitions).toBeGreaterThan(0) // 进度保留
    expect(cards.find((c) => c.back === '作用力')).toBeDefined() // 反向卡 back 同步
    expect(practiceStats(id).reviewed).toBe(1)
    expect(cards.some((c) => c.front === '力' || c.back === '力')).toBe(false)
  })

  it('removeGlossaryTerm 删术语 → 其正/反向卡移除，要点卡保留，其余保留', () => {
    const id = makeTextMaterial(['**力** 质量乘加速度。', '**功** 力乘位移。'].join('\n'))
    setup(id)
    const d = getDigest(id)!
    const before = useFlashcards().load().filter((c) => c.tags.includes(`mat:${id}`)).length
    // 卡 = 术语正/反向(×2) + 要点卡；该内容关键词回退抽 2 要点
    expect(before).toBe(d.terms.length * 2 + d.points.length)
    expect(removeGlossaryTerm(id, '力')).toBe(true)
    const cards = useFlashcards().load().filter((c) => c.tags.includes(`mat:${id}`))
    expect(cards.length).toBe(before - 2) // 仅移除「力」的正/反向卡
    expect(cards.some((c) => c.front === '力' || c.back === '力')).toBe(false)
    expect(cards.some((c) => c.front === '功')).toBe(true)
  })

  it('删术语不整份回退 pipelineStage（其余术语仍在复习）', () => {
    const id = makeTextMaterial(['**力** 质量乘加速度。', '**功** 力乘位移。'].join('\n'))
    setup(id)
    expect(pipelineStage(id)).toBe('reviewing')
    removeGlossaryTerm(id, '力')
    expect(pipelineStage(id)).toBe('reviewing') // 「功」仍在
  })

  it('未生成练习时编辑术语只改 digest，不产生卡', () => {
    const id = makeTextMaterial(['**力** 质量乘加速度。'].join('\n'))
    digestMaterial(id) // 仅理解
    expect(addGlossaryTerm(id, '压强', '力除以面积')).toBe(true)
    expect(getDigest(id)!.terms.some((t) => t.term === '压强')).toBe(true)
    expect(useFlashcards().load().filter((c) => c.tags.includes(`mat:${id}`)).length).toBe(0)
  })
})

describe('学习流水线 · 选择题落库（OCTA 真缺口：题库持久化 + SM-2 调度）', () => {
  /** 造含 N 个术语的资料并生成练习，返回 id */
  function setup(terms: string[]): string {
    const id = makeTextMaterial(terms.map((t) => `**${t}** ${t}的释义内容。`).join('\n'))
    digestMaterial(id)
    generatePractice(id, '测试')
    return id
  }

  it('生成练习时选择题同步落库（每术语一题，4 选 1）', () => {
    const id = setup(['力', '功', '能'])
    const qs = getQuizzes(id)
    expect(qs.length).toBe(3)
    for (const q of qs) {
      expect(q.options.length).toBeGreaterThanOrEqual(2)
      expect(q.options[q.answerIndex]).toBeDefined()
      expect(q.tags).toContain(`mat:${id}`)
      expect(q.sm2.repetitions).toBe(0)
    }
  })

  it('正确项确为该术语的释义（判别力：answerIndex 不指错）', () => {
    const id = setup(['力', '功', '能'])
    const d = getDigest(id)!
    const defByTerm = Object.fromEntries(d.terms.map((t) => [t.term, t.def]))
    for (const q of getQuizzes(id)) {
      expect(q.options[q.answerIndex]).toBe(defByTerm[q.term])
    }
  })

  it('干扰项来自其他术语的释义（不掺正确答案重复）', () => {
    const id = setup(['力', '功', '能'])
    for (const q of getQuizzes(id)) {
      const correct = q.options[q.answerIndex]
      const others = q.options.filter((o) => o !== correct)
      // 全部候选去重
      expect(new Set(q.options).size).toBe(q.options.length)
      // 干扰项都是别的术语的释义
      const otherDefs = getDigest(id)!.terms.filter((t) => t.term !== q.term).map((t) => t.def)
      for (const o of others) expect(otherDefs).toContain(o)
    }
  })

  it('术语 < 2 无法构造干扰项 ⇒ 不生成选择题', () => {
    const id = makeTextMaterial('**酶** 生物催化剂。')
    digestMaterial(id)
    generatePractice(id, 'x')
    expect(getQuizzes(id).length).toBe(0)
  })

  it('重复生成练习不翻倍（幂等）', () => {
    const id = setup(['力', '功', '能'])
    const first = getQuizzes(id).length
    generatePractice(id, 'x')
    generatePractice(id, 'x')
    expect(getQuizzes(id).length).toBe(first)
  })

  it('判分写 SM-2 调度：答对 reviewed+1、答错不计 reviewed', () => {
    const id = setup(['力', '功', '能'])
    const qs = getQuizzes(id)
    const before = quizStats(id)
    expect(reviewQuiz(qs[0].id, true)).toBe(true)
    const after = quizStats(id)
    expect(after.reviewed).toBe(before.reviewed + 1)
    expect(after.total).toBe(before.total)
    // 答错：quality=1 ⇒ repetitions 归零 ⇒ reviewed 不增
    expect(reviewQuiz(qs[1].id, false)).toBe(true)
    expect(quizStats(id).reviewed).toBe(after.reviewed)
  })

  it('复习后调度真的推进（间隔 > 0、下次复习时间后移）', () => {
    const id = setup(['力', '功', '能'])
    const q = getQuizzes(id)[0]
    expect(q.sm2.interval).toBe(0)
    reviewQuiz(q.id, true)
    const after = getQuizzes(id).find((x) => x.id === q.id)!
    expect(after.sm2.repetitions).toBe(1)
    expect(after.sm2.interval).toBeGreaterThan(0)
    expect(after.sm2.nextReviewAt).not.toBeNull()
  })

  it('判分不存在的题目返回 false', () => {
    expect(reviewQuiz('sq_nonexistent', true)).toBe(false)
  })

  it('改术语释义 ⇒ 选择题选项同步重建且保留 sm2 进度', () => {
    const id = setup(['力', '功', '能'])
    const q = getQuizzes(id).find((x) => x.term === '力')!
    reviewQuiz(q.id, true) // 制造复习进度
    const reviewedBefore = quizStats(id).reviewed

    updateGlossaryTerm(id, '力', '力', '力是质量乘加速度（修订）')

    const after = getQuizzes(id).find((x) => x.term === '力')!
    expect(after.options[after.answerIndex]).toBe('力是质量乘加速度（修订）')
    expect(after.sm2.repetitions).toBe(1) // 进度保留
    expect(quizStats(id).reviewed).toBe(reviewedBefore)
  })

  it('删术语 ⇒ 对应选择题一并移除', () => {
    const id = setup(['力', '功', '能'])
    const before = getQuizzes(id).length
    expect(before).toBe(3)
    removeGlossaryTerm(id, '力')
    const qs = getQuizzes(id)
    expect(qs.length).toBe(before - 1)
    expect(qs.some((q) => q.term === '力')).toBe(false)
    expect(qs.some((q) => q.term === '功')).toBe(true)
  })

  it('加术语 ⇒ 新术语补一道选择题', () => {
    const id = setup(['力', '功', '能'])
    const before = getQuizzes(id).length
    addGlossaryTerm(id, '压强', '力除以面积')
    const qs = getQuizzes(id)
    expect(qs.length).toBe(before + 1)
    const added = qs.find((q) => q.term === '压强')!
    expect(added.options[added.answerIndex]).toBe('力除以面积')
  })

  it('resetStudyQuizzes 清空题库', () => {
    const id = setup(['力', '功', '能'])
    expect(getQuizzes(id).length).toBe(3)
    resetStudyQuizzes()
    expect(getQuizzes(id).length).toBe(0)
  })
})
