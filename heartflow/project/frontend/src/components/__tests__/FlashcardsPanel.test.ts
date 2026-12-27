// ============================================================
// 经略阁 · 间隔复习面板测试
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

/** vi.resetModules() 后必须取同一模块图里的 flush，否则读原始 KV 会拿到防抖前旧值。 */
let flushPanelStorage: () => Promise<void> = async () => {}

const CARDS_KEY = 'hf:knowledge_flashcards'

function card(overrides: Record<string, any> = {}) {
  return {
    id: `fc_${Math.random().toString(36).slice(2, 8)}`,
    front: '什么是 SM-2？',
    back: '间隔重复调度算法',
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

async function mountPanel(kv: Record<string, any> = {}) {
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

/** 带 props 挂载（用于 initialDeck 判别力测试；不改上面 helper 以免影响既有用例） */
async function mountPanelWithProps(props: Record<string, any>, kv: Record<string, any> = {}) {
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
  const mod = await import('../FlashcardsPanel.vue')
  const wrapper = mount(mod.default, { props })
  await wrapper.vm.$nextTick()
  return wrapper
}

describe('FlashcardsPanel 间隔复习', () => {
  it('initialDeck 缺省 = 全部牌组（向后兼容，改造前行为不变）', async () => {
    const wrapper = await mountPanel({
      [CARDS_KEY]: [
        card({ deck: '古典语引', front: 'bhave' }),
        card({ deck: '经略阁', front: '别的牌组' }),
      ],
    })
    // 不传 prop 时两张卡都可见
    expect(wrapper.text()).toContain('bhave')
    expect(wrapper.text()).toContain('别的牌组')
  })

  it('initialDeck 传入牌组名 = 进房即锁定该牌组（只显该组卡片）', async () => {
    const wrapper = await mountPanelWithProps(
      { initialDeck: '古典语引' },
      {
        [CARDS_KEY]: [
          card({ deck: '古典语引', front: 'bhave' }),
          card({ deck: '经略阁', front: '别的牌组' }),
        ],
      },
    )
    // 断言落在「牌组与卡片」管理区（deckFilter 作用域）：
    // 管理区只列古典语引那张卡，不列经略阁那张。
    const manage = wrapper.find('.fc-manage-list')
    expect(manage.exists()).toBe(true)
    expect(manage.text()).toContain('bhave')
    expect(manage.text()).not.toContain('别的牌组')
  })

  it('initialDeck 锁定后仍可点 chip 切到其它牌组（不把用户锁死）', async () => {
    const wrapper = await mountPanelWithProps(
      { initialDeck: '古典语引' },
      {
        [CARDS_KEY]: [
          card({ deck: '古典语引', front: 'bhave' }),
          card({ deck: '经略阁', front: '别的牌组' }),
        ],
      },
    )
    expect(wrapper.find('.fc-manage-list').text()).not.toContain('别的牌组')
    // 点「经略阁」chip 切换
    const chip = wrapper.findAll('.fc-deck-chip').find((c) => c.text().includes('经略阁'))
    expect(chip).toBeTruthy()
    await chip!.trigger('click')
    const manage = wrapper.find('.fc-manage-list')
    expect(manage.text()).toContain('别的牌组')
    expect(manage.text()).not.toContain('bhave')
  })

  it('空状态提示', async () => {
    const wrapper = await mountPanel({})
    expect(wrapper.text()).toContain('间隔复习')
    expect(wrapper.text()).toContain('复习概览')
    expect(wrapper.text()).toContain('添加卡片')
  })

  it('展示卡片统计', async () => {
    const wrapper = await mountPanel({
      [CARDS_KEY]: [card(), card({ front: '第二张卡' })],
    })
    expect(wrapper.text()).toContain('2')
    expect(wrapper.text()).toContain('2.50')
  })

  it('添加卡片并持久化', async () => {
    const wrapper = await mountPanel({})
    const inputs = wrapper.findAll('input.fc-input')
    await inputs[0].setValue('前端三件套')
    await inputs[1].setValue('HTML/CSS/JS')
    await wrapper.find('button.hf-btn--primary').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('前端三件套')
    const kv = await readKv()
    expect(kv[CARDS_KEY]).toHaveLength(1)
    expect(kv[CARDS_KEY][0].front).toBe('前端三件套')
  })

  it('复习推进 SM-2 状态', async () => {
    const wrapper = await mountPanel({
      [CARDS_KEY]: [card()],
    })
    expect(wrapper.text()).toContain('待复习')
    await wrapper.find('button.fc-btn-good').trigger('click')
    await wrapper.vm.$nextTick()
    const kv = await readKv()
    expect(kv[CARDS_KEY][0].sm2.repetitions).toBe(1)
    expect(kv[CARDS_KEY][0].sm2.interval).toBe(1)
  })

  it('展示牌组列表', async () => {
    const wrapper = await mountPanel({
      [CARDS_KEY]: [card({ deck: '前端' }), card({ deck: '算法' })],
    })
    expect(wrapper.text()).toContain('前端')
    expect(wrapper.text()).toContain('算法')
  })

  it('无到期卡片提示', async () => {
    const future = new Date(Date.now() + 86400000).toISOString()
    const wrapper = await mountPanel({
      [CARDS_KEY]: [card({ sm2: { repetitions: 1, easiness: 2.5, interval: 6, lastReviewedAt: new Date().toISOString(), nextReviewAt: future } })],
    })
    expect(wrapper.text()).toContain('当前没有到期的卡片')
  })

  it('困难卡视图默认关，勾选后只复习反复答错的卡', async () => {
    const hardCard = card({
      front: '困难卡正面',
      sm2: { repetitions: 0, easiness: 1.7, interval: 1, lastReviewedAt: null, nextReviewAt: '2026-08-20T08:00:00.000Z', lapses: 2 },
    })
    const easyCard = card({ front: '普通卡正面' })
    const wrapper = await mountPanel({ [CARDS_KEY]: [easyCard, hardCard] })
    expect(wrapper.find('[data-test="fc-hard-count"]').text()).toBe('1')
    expect(wrapper.find('[data-test="fc-hard-only"]').attributes('checked')).toBeUndefined()

    await wrapper.find('[data-test="fc-hard-only"]').setValue(true)
    await wrapper.find('button.fc-start-btn').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.fc-flip-front').text()).toBe('困难卡正面')
    expect(wrapper.find('.fc-progress-text').text()).toBe('1 / 1')
  })
})
