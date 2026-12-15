// 四路自选分流器验收
// 攻击面：四卡同权 / 无默认选中 / 点开不跳 / B 不自动落库 /
//         B 保存由用户点且走既有语丝或安全岛 API / 安全岛先 load 再 add 不覆盖旧便签
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'

const spies = vi.hoisted(() => ({
  createNote: vi.fn(),
  loadNotes: vi.fn(),
  addNote: vi.fn(),
}))

vi.mock('../../modules/note', () => ({
  getNoteStore: () => ({ create: spies.createNote }),
}))

vi.mock('../../modules/sanctuary', () => ({
  useSanctuary: () => ({ loadNotes: spies.loadNotes, addNote: spies.addNote }),
}))

async function mountChooser(open = true) {
  vi.resetModules()
  const { default: WritingIntentChooser } = await import('../WritingIntentChooser.vue')
  return mount(WritingIntentChooser, {
    props: { open },
    global: { stubs: { Teleport: true, Transition: true } },
  })
}

// 焦点连续性需 attachTo 真实 document 才能测（设计稿 P1-2 落地）
async function mountChooserAttached(open = true) {
  vi.resetModules()
  const { default: WritingIntentChooser } = await import('../WritingIntentChooser.vue')
  const host = document.createElement('div')
  document.body.appendChild(host)
  return { wrapper: mount(WritingIntentChooser, {
    attachTo: host,
    props: { open },
    global: { stubs: { Teleport: true, Transition: true } },
  }), host }
}

describe('WritingIntentChooser · 四路自选', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('关闭时什么都不渲染；打开后四条路齐平且没有默认选中', async () => {
    const closed = await mountChooser(false)
    expect(closed.find('[data-test="intent-grid"]').exists()).toBe(false)

    const wrapper = await mountChooser(true)
    const cards = wrapper.findAll('.wi-card')
    expect(cards.length).toBe(4)
    expect(wrapper.findAll('[data-test^="choose-"]').map(b => b.text())).toEqual(['去记录', '写给自己', '去省察', '去放下'])
    expect(wrapper.find('[aria-pressed="true"]').exists()).toBe(false)
    expect(wrapper.find('.wi-card--selected').exists()).toBe(false)
    for (const card of cards) {
      expect(card.text()).toContain('会得到')
      expect(card.text()).toContain('不会得到')
      expect(card.text()).toContain('去哪')
    }
  })

  it('展开说明只是看，不发出选择', async () => {
    const wrapper = await mountChooser(true)
    await wrapper.get('[data-test="detail-record"]').trigger('click')
    expect(wrapper.text()).toContain('记录层保留原文')
    expect(wrapper.emitted('choose')).toBeUndefined()
    await wrapper.get('[data-test="detail-record"]').trigger('click')
    expect(wrapper.text()).not.toContain('记录层保留原文')
  })

  it('点 A / C / D 才导航事件，且不碰存储', async () => {
    const wrapper = await mountChooser(true)
    await wrapper.get('[data-test="choose-record"]').trigger('click')
    expect(wrapper.emitted('choose')).toEqual([['record']])
    await wrapper.get('[data-test="choose-inquire"]').trigger('click')
    expect(wrapper.emitted('choose')).toEqual([['record'], ['inquire']])
    await wrapper.get('[data-test="choose-release"]').trigger('click')
    expect(wrapper.emitted('choose')).toEqual([['record'], ['inquire'], ['release']])
    expect(spies.createNote).not.toHaveBeenCalled()
    expect(spies.addNote).not.toHaveBeenCalled()
  })

  it('B 留在当前页；空草稿不保存、不生成回应', async () => {
    const wrapper = await mountChooser(true)
    await wrapper.get('[data-test="choose-receive"]').trigger('click')
    expect(wrapper.find('[data-test="receive-stage"]').exists()).toBe(true)
    expect(wrapper.emitted('choose')).toBeUndefined()
    expect((wrapper.get('[data-test="receive-draft"]').element as HTMLTextAreaElement).value).toBe('')
    expect(wrapper.get('[data-test="receive-readback-toggle"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-test="save-note"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-test="save-sanctuary"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('没有回应者')
  })

  it('B 可再读一遍；不保存结束时零落库', async () => {
    const wrapper = await mountChooser(true)
    await wrapper.get('[data-test="choose-receive"]').trigger('click')
    await wrapper.get('[data-test="receive-draft"]').setValue('今天有点累，但说完了。')
    await wrapper.get('[data-test="receive-readback-toggle"]').trigger('click')
    expect(wrapper.get('[data-test="receive-readback"]').text()).toBe('今天有点累，但说完了。')
    await wrapper.get('[data-test="receive-finish"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(spies.createNote).not.toHaveBeenCalled()
    expect(spies.loadNotes).not.toHaveBeenCalled()
    expect(spies.addNote).not.toHaveBeenCalled()
  })

  it('B 只有点「存成语丝」才写入既有语丝 API', async () => {
    const wrapper = await mountChooser(true)
    await wrapper.get('[data-test="choose-receive"]').trigger('click')
    await wrapper.get('[data-test="receive-draft"]').setValue('  想留一段话  ')
    await wrapper.get('[data-test="save-note"]').trigger('click')
    expect(spies.createNote).toHaveBeenCalledWith('写给自己', '想留一段话', [])
    expect(spies.addNote).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="receive-saved"]').text()).toContain('已存成语丝')
    // 已保存后不允许重复落库
    await wrapper.get('[data-test="save-note"]').trigger('click')
    expect(spies.createNote).toHaveBeenCalledTimes(1)
  })

  it('B 只有点「留到安全岛」才保存，且先 load 再 add 不覆盖旧便签', async () => {
    const wrapper = await mountChooser(true)
    await wrapper.get('[data-test="choose-receive"]').trigger('click')
    await wrapper.get('[data-test="receive-draft"]').setValue('先放着，等下再看。')
    await wrapper.get('[data-test="save-sanctuary"]').trigger('click')
    expect(spies.loadNotes).toHaveBeenCalledTimes(1)
    expect(spies.addNote).toHaveBeenCalledWith('先放着，等下再看。')
    expect(spies.loadNotes.mock.invocationCallOrder[0]).toBeLessThan(spies.addNote.mock.invocationCallOrder[0]!)
    expect(spies.createNote).not.toHaveBeenCalled()
  })
})

describe('WritingIntentChooser · 焦点连续性（设计稿 P1-2 落地）', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('打开对话框焦点落在关闭钮；进书写态落到 textarea；返回落在首卡 CTA，均不退回 body', async () => {
    const { wrapper, host } = await mountChooserAttached(false)
    try {
      await wrapper.setProps({ open: true })
      await nextTick()
      expect(document.activeElement?.classList.contains('wi-close')).toBe(true)

      await wrapper.get('[data-test="choose-receive"]').trigger('click')
      await nextTick()
      expect(document.activeElement?.classList.contains('wi-textarea')).toBe(true)

      await wrapper.get('[data-test="receive-back"]').trigger('click')
      await nextTick()
      const active = document.activeElement as HTMLElement | null
      expect(active?.classList.contains('wi-choose')).toBe(true)
      expect(active).not.toBe(document.body)
    } finally {
      wrapper.unmount()
      host.remove()
    }
  })
})

describe('WritingIntentChooser · 复审 P2 无障碍契约', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('aria-live 通道陈述平权，且随视图切换更新', async () => {
    const wrapper = await mountChooser(false)
    await wrapper.setProps({ open: true })
    expect(wrapper.get('[data-test="chooser-live"]').text()).toContain('没有默认，也没有推荐')

    await wrapper.get('[data-test="choose-receive"]').trigger('click')
    expect(wrapper.get('[data-test="chooser-live"]').text()).toContain('不自动保存')

    await wrapper.get('[data-test="receive-back"]').trigger('click')
    expect(wrapper.get('[data-test="chooser-live"]').text()).toContain('仍然没有默认，也没有推荐')
  })

  it('展开钮 aria-controls 指向真实的 detail id', async () => {
    const wrapper = await mountChooser(true)
    const btn = wrapper.get('[data-test="detail-record"]')
    expect(btn.attributes('aria-controls')).toBe('exp-record')
    await btn.trigger('click')
    expect(wrapper.find('#exp-record').exists()).toBe(true)
    expect(btn.attributes('aria-expanded')).toBe('true')
  })
})
