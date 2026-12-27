// ============================================================
// 经略阁 · 闪卡多模式练习（选择题 / 默写 / 配对 / 听写）
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

let flushPanelStorage: () => Promise<void> = async () => {}
const CARDS_KEY = 'hf:knowledge_flashcards'

function card(overrides: Record<string, any> = {}) {
  return {
    id: `fc_${Math.random().toString(36).slice(2, 8)}`,
    front: '问题',
    back: '答案',
    deck: '默认',
    tags: [],
    createdAt: '2026-08-20T08:00:00.000Z',
    sm2: {
      repetitions: 0,
      easiness: 2.5,
      interval: 0,
      lastReviewedAt: null,
      nextReviewAt: '2026-08-20T08:00:00.000Z',
    },
    ...overrides,
  }
}

const FOUR_CARDS = [
  card({ id: 'c1', front: 'SM-2', back: '间隔重复调度' }),
  card({ id: 'c2', front: 'FSRS', back: '自由间隔重复调度' }),
  card({ id: 'c3', front: 'LEITNER', back: '盒式复习法' }),
  card({ id: 'c4', front: 'ANKI', back: '记忆卡片软件' }),
]

async function mountPanel(kv: Record<string, any>) {
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore: kv,
    sessions: [],
    crystals: [],
  }))
  ;(globalThis as any).localStorage = storageMock
  invalidateCache()
  const core = await import('../../engine/storage/core')
  core.invalidateCache()
  const mod = await import('../FlashcardsPanel.vue')
  flushPanelStorage = core.flushStorage
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

async function readKv() {
  await flushPanelStorage()
  return JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage')).kvStore
}

function findMode(wrapper: any, label: string) {
  return wrapper.findAll('.fc-mode-chip').find((b: any) => b.text() === label)
}

describe('FlashcardsPanel 多模式练习', () => {
  it('渲染 6 个模式 chips，默认翻转卡', async () => {
    const wrapper = await mountPanel({ [CARDS_KEY]: FOUR_CARDS })
    const chips = wrapper.findAll('.fc-mode-chip')
    expect(chips.map((c: any) => c.text())).toEqual(['翻转卡', '选择题', '默写', '听写', '配对', '测验卷'])
    expect(chips[0].classes()).toContain('active')
  })

  it('选择题：答对推进 SM-2（repetitions 1）并进入下一题', async () => {
    const wrapper = await mountPanel({ [CARDS_KEY]: FOUR_CARDS })
    await findMode(wrapper, '选择题').trigger('click')
    await wrapper.find('.fc-start-btn').trigger('click')
    await wrapper.vm.$nextTick()

    const prompt = wrapper.find('.fc-question-prompt').text()
    const target = FOUR_CARDS.find(c => c.front === prompt)!
    const btn = wrapper.findAll('.fc-choice-btn').find((b: any) => b.text() === target.back)!
    expect(btn).toBeTruthy()
    await btn.trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.fc-answer-feedback').text()).toContain('答对了')
    const kv = await readKv()
    expect(kv[CARDS_KEY].find((c: any) => c.id === target.id).sm2.repetitions).toBe(1)
  })

  it('选择题：答错显示正确答案且走 again（repetitions 保持 0）', async () => {
    const wrapper = await mountPanel({ [CARDS_KEY]: FOUR_CARDS })
    await findMode(wrapper, '选择题').trigger('click')
    await wrapper.find('.fc-start-btn').trigger('click')
    await wrapper.vm.$nextTick()

    const prompt = wrapper.find('.fc-question-prompt').text()
    const target = FOUR_CARDS.find(c => c.front === prompt)!
    const wrong = wrapper.findAll('.fc-choice-btn').find((b: any) => b.text() !== target.back)!
    await wrong.trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.fc-answer-feedback').text()).toContain('正确答案')
    const kv = await readKv()
    expect(kv[CARDS_KEY].find((c: any) => c.id === target.id).sm2.repetitions).toBe(0)
  })

  it('默写：答错显示正确答案，答对（带空格）判正确', async () => {
    const wrapper = await mountPanel({ [CARDS_KEY]: [card({ id: 's1', front: 'SM-2', back: '间隔重复调度' })] })
    await findMode(wrapper, '默写').trigger('click')
    await wrapper.find('.fc-start-btn').trigger('click')
    await wrapper.vm.$nextTick()

    const input = wrapper.find('.fc-spell-input')
    await input.setValue('错误答案')
    await wrapper.find('.fc-practice-stage .fc-btn-primary').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.fc-answer-feedback').text()).toContain('正确答案：间隔重复调度')
  })

  it('默写：正确提交后判对并推进 SM-2', async () => {
    const wrapper = await mountPanel({ [CARDS_KEY]: [card({ id: 's2', front: 'SM-2', back: '间隔重复调度' })] })
    await findMode(wrapper, '默写').trigger('click')
    await wrapper.find('.fc-start-btn').trigger('click')
    await wrapper.vm.$nextTick()

    await wrapper.find('.fc-spell-input').setValue(' 间隔重复调度 ')
    await wrapper.find('.fc-practice-stage .fc-btn-primary').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.fc-answer-feedback').text()).toContain('默写正确')
    const kv = await readKv()
    expect(kv[CARDS_KEY][0].sm2.repetitions).toBe(1)
  })

  it('配对：左右点选配对并全部完成后结算', async () => {
    const wrapper = await mountPanel({ [CARDS_KEY]: [FOUR_CARDS[0], FOUR_CARDS[1]] })
    await findMode(wrapper, '配对').trigger('click')
    await wrapper.find('.fc-start-btn').trigger('click')
    await wrapper.vm.$nextTick()

    const cols = wrapper.findAll('.fc-match-col')
    expect(cols.length).toBe(2)

    for (const c of [FOUR_CARDS[0], FOUR_CARDS[1]]) {
      const left = cols[0].findAll('button').find((b: any) => b.text() === c.front)!
      await left.trigger('click')
      await wrapper.vm.$nextTick()
      const right = wrapper.findAll('.fc-match-col')[1].findAll('button').find((b: any) => b.text() === c.back)!
      await right.trigger('click')
      await wrapper.vm.$nextTick()
    }

    expect(wrapper.text()).toContain('配对完成')
    await wrapper.find('.fc-answer-feedback .fc-next-btn').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('练习完成')
    const kv = await readKv()
    expect(kv[CARDS_KEY][0].sm2.repetitions).toBe(1)
    expect(kv[CARDS_KEY][1].sm2.repetitions).toBe(1)
  })

  it('听写：无本地 TTS 时给出降级提示且朗读按钮禁用', async () => {
    const wrapper = await mountPanel({ [CARDS_KEY]: [FOUR_CARDS[0]] })
    await findMode(wrapper, '听写').trigger('click')
    await wrapper.find('.fc-start-btn').trigger('click')
    await wrapper.vm.$nextTick()

    const speakBtn = wrapper.findAll('.fc-practice-stage .fc-btn').find((b: any) => b.text().includes('朗读'))!
    expect(speakBtn.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('当前环境不支持本地语音朗读')
  })

  it('只有 1 张卡时选择题/配对模式禁用开始并提示原因', async () => {
    const wrapper = await mountPanel({ [CARDS_KEY]: [FOUR_CARDS[0]] })
    await findMode(wrapper, '选择题').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.fc-start-btn').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('至少需要 2 张')

    await findMode(wrapper, '配对').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.fc-start-btn').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('至少需要 2 张')
  })

  it('展示未来 7 天到期预测条（无痛单词 遗忘曲线可视化 本地等价）', async () => {
    const wrapper = await mountPanel({ [CARDS_KEY]: [FOUR_CARDS[0]] })
    expect(wrapper.find('.fc-forecast').exists()).toBe(true)
    expect(wrapper.text()).toContain('未来 7 天到期')
    expect(wrapper.find('.fc-forecast').text()).toContain('今天')
  })

  it('测验卷：混合题型逐题作答后结算，并写入 SM-2 调度', async () => {
    const wrapper = await mountPanel({ [CARDS_KEY]: FOUR_CARDS })
    await findMode(wrapper, '测验卷').trigger('click')
    await wrapper.find('.fc-start-btn').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('第 1 /')

    for (let guard = 0; guard < 12; guard++) {
      if (wrapper.text().includes('练习完成')) break
      const choiceBtns = wrapper.findAll('.fc-practice-stage .fc-choice-btn')
      const spellInput = wrapper.find('.fc-practice-stage .fc-spell-input')
      if (choiceBtns.length) {
        await choiceBtns[0].trigger('click')
      } else if (spellInput.exists()) {
        await spellInput.setValue('随机答案')
        await wrapper.find('.fc-practice-stage .fc-btn-primary').trigger('click')
      }
      await wrapper.vm.$nextTick()
      const next = wrapper.find('.fc-next-btn')
      if (next.exists()) {
        await next.trigger('click')
        await wrapper.vm.$nextTick()
      }
    }

    expect(wrapper.text()).toContain('练习完成')
    const kv = await readKv()
    expect(kv[CARDS_KEY].every((c: any) => c.sm2.lastReviewedAt)).toBe(true)
  })
})
