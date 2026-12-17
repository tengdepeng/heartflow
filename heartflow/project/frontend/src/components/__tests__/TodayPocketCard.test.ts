// ============================================================
// 今日小笺：四块旧卡（统计/决策台/大开始胶囊/计时宣纸笺）收进一张
// 「点击才出现」的精致浮层，三个 Tab 复用现有组件，功能一条不丢。
// ============================================================
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import TodayPocketCard from '../TodayPocketCard.vue'

const src = readFileSync(resolve(__dirname, '../TodayPocketCard.vue'), 'utf-8')

/** 组件根节点是 <Teleport to="body">，单测里 stub 掉 Teleport 以便用 wrapper.find 断言 */
function mountPocket(options: Parameters<typeof mount>[1] = {}) {
  return mount(TodayPocketCard, {
    ...options,
    global: { ...(options.global ?? {}), stubs: { teleport: true, ...(options.global?.stubs ?? {}) } },
  })
}

describe('TodayPocketCard 今日小笺', () => {
  it('默认只渲染朱印入口，小笺本体不出现', () => {
    const w = mountPocket({ props: { open: false, tab: 'today' } })
    expect(w.find('[data-test="pocket-trigger"]').exists()).toBe(true)
    expect(w.find('[data-test="pocket-card"]').exists()).toBe(false)
  })

  it('点入口发出 open=true（点击才出现）', async () => {
    const w = mountPocket({ props: { open: false, tab: 'today' } })
    await w.find('[data-test="pocket-trigger"]').trigger('click')
    expect(w.emitted('update:open')?.[0]).toEqual([true])
  })

  it('展开后三个 Tab 齐备，关闭键发出 open=false', async () => {
    const w = mountPocket({ props: { open: true, tab: 'today' } })
    for (const t of ['stat', 'today', 'timer']) {
      expect(w.find(`[data-test="pocket-tab-${t}"]`).exists()).toBe(true)
    }
    await w.find('[data-test="pocket-close"]').trigger('click')
    expect(w.emitted('update:open')?.[0]).toEqual([false])
  })

  it('切 Tab 发出对应分区；当前 Tab 高亮并只渲染该 slot', async () => {
    const w = mountPocket({
      props: { open: true, tab: 'today' },
      slots: {
        stat: '<i class="slot-stat">统计内容</i>',
        today: '<i class="slot-today">今日内容</i>',
        timer: '<i class="slot-timer">计时内容</i>',
      },
    })
    expect(w.find('.slot-today').exists()).toBe(true)
    expect(w.find('.slot-stat').exists()).toBe(false)
    expect(w.find('[data-test="pocket-tab-today"]').classes()).toContain('active')

    await w.find('[data-test="pocket-tab-timer"]').trigger('click')
    expect(w.emitted('update:tab')?.[0]).toEqual(['timer'])
  })

  it('计时 Tab 隐藏重复的大表盘/进度环，保留全部控件（麻雀虽小五脏俱全）', () => {
    expect(src).toMatch(/:deep\(\.timer-display\)/)
    expect(src).toMatch(/:deep\(\.progress-ring\)/)
    expect(src).toMatch(/display:\s*none\s*!important/)
    // 浅墨令牌覆写：决策台/陪伴条在宣纸笺上不变深灰块
    expect(src).toMatch(/--hf-panel:\s*#f6eddb/)
    expect(src).toMatch(/--hf-panel-2:\s*#f0e2c8/)
  })

  it('Esc 与点击外部都能收起小笺', async () => {
    const w = mountPocket({
      props: { open: true, tab: 'today' },
      attachTo: document.body,
    })
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(w.emitted('update:open')?.[0]).toEqual([false])

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(w.emitted('update:open')?.at(-1)).toEqual([false])
    w.unmount()
  })

  it('朱印与小笺 Teleport 到 body，不再被困在主内容栈层里被悬浮导航遮住', () => {
    const w = mount(TodayPocketCard, {
      props: { open: true, tab: 'today' },
      attachTo: document.body,
    })
    const root = document.body.querySelector(':scope > .pocket-root')
    expect(root).toBeTruthy()
    expect(root?.querySelector('[data-test="pocket-trigger"]')).toBeTruthy()
    expect(root?.querySelector('[data-test="pocket-card"]')).toBeTruthy()
    w.unmount()
  })
})
