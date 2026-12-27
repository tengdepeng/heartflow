import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

async function mountPanel() {
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: {}, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = storageMock
  invalidateCache()
  const mod = await import('../HanziLookupPanel.vue')
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

/** 按可见标签点模式按钮（不依赖索引顺序，新增模式不会误伤既有断言） */
async function switchMode(wrapper: any, label: string) {
  const btn = wrapper.findAll('button.hz-mode').find((b: any) => b.text() === label)
  expect(btn, `找不到模式按钮「${label}」`).toBeTruthy()
  await btn.trigger('click')
  await wrapper.vm.$nextTick()
}

describe('HanziLookupPanel 字源随手查面板', () => {
  it('渲染标题并展示库内字数', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('字源随手查')
    expect(wrapper.text()).toContain('字')
  })

  it('默认查找模式下按汉字/拼音检索', async () => {
    const wrapper = await mountPanel()
    const input = wrapper.find('input.hz-input')
    await input.setValue('心')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('心')
    expect(wrapper.text()).toContain('xīn')
  })

  it('无匹配时给出空态文案', async () => {
    const wrapper = await mountPanel()
    const input = wrapper.find('input.hz-input')
    await input.setValue('不存在之字')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('没有匹配的汉字')
  })

  it('部首模式下按部首分组查字', async () => {
    const wrapper = await mountPanel()
    await switchMode(wrapper, '部首')
    const radicalBtn = wrapper.findAll('button.hz-o').find((b) => b.text().startsWith('日'))
    expect(radicalBtn).toBeTruthy()
    await (radicalBtn as any).trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('日')
    expect(wrapper.text()).toContain('象形')
  })

  it('笔画模式下双端范围默认全量可见', async () => {
    const wrapper = await mountPanel()
    await switchMode(wrapper, '笔画')
    // 双端滑块存在，且默认覆盖全库（起 1 画、止 = 库内最大画数）
    expect(wrapper.findAll('input.hz-slider').length).toBe(2)
    expect(wrapper.text()).toContain('起 1 画')
    expect(wrapper.find('.hz-stroke-count').text()).toMatch(/\d+ 字命中/)
  })

  it('笔画模式点快捷分桶即设定双端范围', async () => {
    const wrapper = await mountPanel()
    await switchMode(wrapper, '笔画')
    const bucketBtn = wrapper.findAll('button.hz-o').find((b) => b.text().includes('6-10 画'))
    expect(bucketBtn).toBeTruthy()
    await (bucketBtn as any).trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('起 6 画')
    expect(wrapper.text()).toContain('止 10 画')
    // 6-10 画的字，如「地」(6画)
    expect(wrapper.text()).toContain('地')
  })

  it('笔画双端：拖动上限收窄后结果随之减少（判别力）', async () => {
    const wrapper = await mountPanel()
    await switchMode(wrapper, '笔画')
    const before = parseInt(wrapper.find('.hz-stroke-count').text(), 10)
    // 「止」滑块收窄到 5 画 → 只剩 5 画及以下
    const sliders = wrapper.findAll('input.hz-slider')
    await sliders[1].setValue(5)
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('止 5 画')
    const after = parseInt(wrapper.find('.hz-stroke-count').text(), 10)
    expect(after).toBeLessThan(before)
  })

  it('笔画双端：起止拖反时仍按升序区间查询（不返回空）', async () => {
    const wrapper = await mountPanel()
    await switchMode(wrapper, '笔画')
    const sliders = wrapper.findAll('input.hz-slider')
    // 人为拖反：起=12、止=2 → 有效区间应为 2-12
    await sliders[0].setValue(12)
    await sliders[1].setValue(2)
    await wrapper.vm.$nextTick()
    const count = parseInt(wrapper.find('.hz-stroke-count').text(), 10)
    expect(count).toBeGreaterThan(0)
  })

  it('点击结果展开单字详解，包含部首/画数/构字/释义', async () => {
    const wrapper = await mountPanel()
    const input = wrapper.find('input.hz-input')
    await input.setValue('水')
    await wrapper.vm.$nextTick()
    const card = wrapper.find('div.hz-card')
    await card.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('构字')
    expect(wrapper.text()).toContain('象形')
    expect(wrapper.text()).toContain('组词')
  })

  // ---- 拼音专模式：同音字分组（第04类借鉴点：拼音查字→同音字分组列表）----

  it('拼音模式输入全拼后按同音分组展示（shi 组含多字且按笔画升序）', async () => {
    const wrapper = await mountPanel()
    await switchMode(wrapper, '拼音')
    const input = wrapper.find('input.hz-input')
    await input.setValue('shi')
    await wrapper.vm.$nextTick()
    // 分组头：带调拼音 + 「N 字同音」（体感修复：消除 'shi4字' 粘连，计数弱化）
    const head = wrapper.find('.hz-group-head').text()
    expect(head).toContain('shí')
    expect(head).toContain('字同音')
    // 同组多个字（十/时/是/石），且组内按笔画升序（查字由简到难）
    const cards = wrapper.findAll('button.hz-card')
    expect(cards.length).toBeGreaterThanOrEqual(3)
    const strokes = cards.map((c) => parseInt(c.find('.hz-meta').text().match(/(\d+)画/)![1], 10))
    const sorted = [...strokes].sort((a, b) => a - b)
    expect(strokes).toEqual(sorted)
  })

  it('笔画模式首字母只返回该声母的字（判别力）', async () => {
    const wrapper = await mountPanel()
    await switchMode(wrapper, '拼音')
    const input = wrapper.find('input.hz-input')
    await input.setValue('y')
    await wrapper.vm.$nextTick()
    // 首字母 y 的字必然是 y 开头拼音
    const groups = wrapper.findAll('.hz-group-head')
    expect(groups.length).toBeGreaterThan(0)
    for (const g of groups) {
      expect(g.find('.hz-group-py').text().trim().startsWith('y')).toBe(true)
    }
  })

  it('笔画模式显示分布直方图，选区随滑块高亮联动', async () => {
    const wrapper = await mountPanel()
    await switchMode(wrapper, '笔画')
    // 直方图存在且每画一根柱
    const bars = wrapper.findAll('.hz-bar')
    expect(bars.length).toBeGreaterThan(5)
    // 默认全选：所有有字的柱都高亮
    const onCount = () => wrapper.findAll('.hz-bar.on').length
    const allOn = onCount()
    expect(allOn).toBeGreaterThan(0)
    // 收窄上限到 5 画 → 高亮柱数减少
    await wrapper.findAll('input.hz-slider')[1].setValue(5)
    await wrapper.vm.$nextTick()
    expect(onCount()).toBeLessThan(allOn)
  })

  it('拼音分组按拼音序排列、单字组视觉减重（体感修复）', async () => {
    const wrapper = await mountPanel()
    await switchMode(wrapper, '拼音')
    await wrapper.find('input.hz-input').setValue('sh')
    await wrapper.vm.$nextTick()
    const pys = wrapper.findAll('.hz-group-py').map((p) => p.text().trim())
    expect(pys.length).toBeGreaterThan(1)
    // 组按拼音升序（顺读前缀结果）
    const sorted = [...pys].sort((a, b) => a.localeCompare(b, 'zh'))
    expect(pys).toEqual(sorted)
    // 存在单字组且被标记为 solo（视觉减重）
    expect(wrapper.findAll('button.hz-card-btn.solo').length).toBeGreaterThan(0)
  })

  it('拼音模式无匹配时给空态', async () => {
    const wrapper = await mountPanel()
    await switchMode(wrapper, '拼音')
    const input = wrapper.find('input.hz-input')
    await input.setValue('zzzz')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('没有匹配的汉字')
  })

  it('单字详解可一键生成复习卡，重复点击幂等', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('input.hz-input').setValue('心')
    await wrapper.vm.$nextTick()
    await wrapper.find('div.hz-card').trigger('click')
    await wrapper.vm.$nextTick()
    const btn = wrapper.find('[data-test="hz-to-review"]')
    expect(btn.text()).toBe('生成复习卡')
    await btn.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="hz-to-review"]').text()).toBe('已加入复习')
    expect(wrapper.find('[data-test="hz-to-review"]').attributes('disabled')).toBeDefined()
    const { storage } = await import('../../engine/storage')
    const cards = storage.getKV<any[]>('hf:knowledge_flashcards', [])
    expect(cards).toHaveLength(1)
    expect(cards[0].front).toBe('心')
    expect(cards[0].deck).toBe('字词卡片')
  })

  it('单字详情可展开本地释义来源对照，默认收起', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('input.hz-input').setValue('心')
    await wrapper.vm.$nextTick()
    await wrapper.find('div.hz-card').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="meaning-sources-panel"]').exists()).toBe(false)
    await wrapper.find('[data-test="hz-sources-toggle"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="msp-definition"]').text()).toContain('本体释义')
    expect(wrapper.find('[data-test="msp-usage"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('不联网抓取')
  })
})
