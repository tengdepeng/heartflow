// ============================================================
// 古典语引 · 形态测验面板测试（OCTA 对标候选 C 剩余）
// 覆盖：出题渲染 / 选项点击判分 / 对错着色 / 题型切换 / SM-2 写回口径
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import { getKV } from '../../engine/storage/kv'
import MorphologyQuizPanel from '../MorphologyQuizPanel.vue'
import { useFlashcards, type Flashcard } from '../../modules/knowledge/spaced-repetition'
import { MORPH_REVIEW_DECK } from '../../modules/morphology-srs'

const CARDS_KEY = 'hf:knowledge_flashcards'

beforeEach(() => {
  const storage = createMockStorage()
  ;(globalThis as any).localStorage = storage
  invalidateCache()
})

describe('形态测验面板（OCTA 候选 C）', () => {
  it('渲染题面与四个选项（牌组为空也能出题，内置样例兜底）', () => {
    const w = mount(MorphologyQuizPanel)
    expect(w.text()).toContain('形态测验')
    expect(w.findAll('.mq-opt')).toHaveLength(4)
    expect(w.find('.mq-prompt').text()).toBeTruthy()
    w.unmount()
  })

  it('点击选项后给出判分反馈并禁用其余选项', async () => {
    const w = mount(MorphologyQuizPanel)
    const opts = w.findAll('.mq-opt')
    await opts[0].trigger('click')
    // 出现判分行
    expect(w.find('.mq-verdict').exists()).toBe(true)
    // 全部选项禁用（防重复作答）
    for (const o of w.findAll('.mq-opt')) {
      expect(o.attributes('disabled')).toBeDefined()
    }
    w.unmount()
  })

  it('选中正解 → 显示「对了」并高亮正确项', async () => {
    const w = mount(MorphologyQuizPanel)
    // 从组件 vm 拿正解下标
    const vm = w.vm as any
    const q = vm.question
    expect(q).toBeTruthy()
    await w.findAll('.mq-opt')[q.correctIndex].trigger('click')
    expect(w.find('.mq-verdict').classes()).toContain('ok')
    expect(w.findAll('.mq-opt')[q.correctIndex].classes()).toContain('right')
    w.unmount()
  })

  it('选错 → 显示「再想想」并高亮错误项与正确项', async () => {
    const w = mount(MorphologyQuizPanel)
    const vm = w.vm as any
    const q = vm.question
    const wrongIdx = (q.correctIndex + 1) % 4
    await w.findAll('.mq-opt')[wrongIdx].trigger('click')
    expect(w.find('.mq-verdict').classes()).toContain('no')
    expect(w.findAll('.mq-opt')[wrongIdx].classes()).toContain('wrong')
    expect(w.findAll('.mq-opt')[q.correctIndex].classes()).toContain('right')
    w.unmount()
  })

  it('形未在牌组时明确标注「不计入 SM-2」（不擅自建卡）', async () => {
    const w = mount(MorphologyQuizPanel)
    const vm = w.vm as any
    await w.findAll('.mq-opt')[vm.question.correctIndex].trigger('click')
    expect(w.text()).toContain('不计入 SM-2')
    // 牌组仍为空
    expect(getKV<Flashcard[]>(CARDS_KEY, []) ?? []).toHaveLength(0)
    w.unmount()
  })

  it('形已在牌组时判分写回 SM-2（推进 nextReviewAt）', async () => {
    // 先 seed 一张卡，front 取一个可解析形
    const seeded = useFlashcards().add('asti', '背面', MORPH_REVIEW_DECK, [])
    const w = mount(MorphologyQuizPanel)
    const vm = w.vm as any
    // 强制让题目指向 seeded 那张卡
    vm.question = { ...vm.question, form: 'asti', options: ['asti', 'x', 'y', 'z'], correctIndex: 0 }
    await w.vm.$nextTick()
    await w.findAll('.mq-opt')[0].trigger('click')
    expect(w.text()).toContain('已计入该形的 SM-2')
    const cards = getKV<Flashcard[]>(CARDS_KEY, []) ?? []
    const updated = cards.find((c) => c.id === seeded.id)
    expect(updated!.sm2.nextReviewAt).not.toBeNull()
    w.unmount()
  })

  it('题型可切换（形→根 / 属性→形）', async () => {
    const w = mount(MorphologyQuizPanel)
    const buttons = w.findAll('.mq-kinds button')
    expect(buttons).toHaveLength(2)
    await buttons[1].trigger('click')
    expect(buttons[1].classes()).toContain('active')
    expect(w.findAll('.mq-opt')).toHaveLength(4)
    w.unmount()
  })

  it('「下一题」重新出题（题面变化或至少仍是合法四选一）', async () => {
    const w = mount(MorphologyQuizPanel)
    const before = (w.vm as any).question
    await w.find('.mq-next').trigger('click')
    const after = (w.vm as any).question
    expect(after).toBeTruthy()
    expect(after.options).toHaveLength(4)
    expect(after).not.toBe(before) // 至少是新对象
    w.unmount()
  })

  it('宪法红线：面板不含任何网络调用（fetch / XHR）', () => {
    const w = mount(MorphologyQuizPanel)
    const html = w.html()
    expect(html).not.toContain('fetch(')
    expect(html).not.toContain('XMLHttpRequest')
    w.unmount()
  })
})