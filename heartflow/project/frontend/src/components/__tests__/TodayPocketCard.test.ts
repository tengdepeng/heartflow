// ============================================================
// 今日小笺：点击计时球弹出的 Apple 风格浮层（统计 / 今日 / 计时）。
// 不再保留独立朱印入口；三个 Tab 复用现有组件，功能不变。
// ============================================================
import { describe, expect, it } from 'vitest'
import { mount, type MountingOptions } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import TodayPocketCard from '../TodayPocketCard.vue'

const src = readFileSync(resolve(__dirname, '../TodayPocketCard.vue'), 'utf-8')

function mountPocket(options: Record<string, unknown> = {}) {
  const opts = options as MountingOptions<any>
  return mount(TodayPocketCard as any, {
    ...opts,
    global: {
      ...(opts.global ?? {}),
      stubs: { teleport: true, ...((opts.global?.stubs as Record<string, unknown>) ?? {}) },
    },
  })
}

describe('TodayPocketCard 今日小笺', () => {
  it('不再渲染独立朱印入口；关闭时小笺本体不出现', () => {
    const w = mountPocket({ props: { open: false, tab: 'today' } })
    expect(w.find('[data-test="pocket-card"]').exists()).toBe(false)
    expect(w.find('[data-test="pocket-trigger"]').exists()).toBe(false)
    expect(src).not.toMatch(/pocket-seal|pocket-trigger/)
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

  it('计时 Tab 隐藏重复的大表盘/进度环，并使用暗夜墨金令牌', () => {
    expect(src).toMatch(/:deep\(\.timer-display\)/)
    expect(src).toMatch(/:deep\(\.progress-ring\)/)
    expect(src).toMatch(/display:\s*none\s*!important/)
    expect(src).toMatch(/--hf-panel:\s*#2a241d/)
    expect(src).toMatch(/--hf-panel-2:\s*#1c1814/)
    expect(src).not.toMatch(/#f6eddb/)
    expect(src).not.toMatch(/pocket-seal/)
  })

  it('Esc 与点击外部都能收起小笺', async () => {
    const w = mountPocket({
      props: { open: true, tab: 'today' },
      attachTo: document.body,
    })
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(w.emitted('update:open')?.[0]).toEqual([false])

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    const calls = w.emitted('update:open') ?? []
    expect(calls[calls.length - 1]).toEqual([false])
    w.unmount()
  })

  it('小笺 Teleport 到 body，不再被困在主内容栈层里被悬浮导航遮住', async () => {
    const w = mount(TodayPocketCard, {
      props: { open: true, tab: 'today' },
      attachTo: document.body,
    })
    await w.vm.$nextTick()
    await w.vm.$nextTick()
    const root = document.body.querySelector('.pocket-card')
    expect(root).toBeTruthy()
    expect(root?.getAttribute('data-test')).toBe('pocket-card')
    w.unmount()
    document.body.innerHTML = ''
  })
})