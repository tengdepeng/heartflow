import { describe, it, expect, vi } from 'vitest'
import { dispatchWidgetActions, WIDGET_ACTIONS } from '../actions'

describe('小组件交互动作分派', () => {
  it('白名单覆盖五类原生按钮动作', () => {
    expect(WIDGET_ACTIONS).toEqual([
      'focus_toggle', 'mood_quick', 'anchor_toggle_first', 'open_notes', 'open_tasks',
    ])
  })

  it('按 action 分派到对应 handler 并回传已消费列表', async () => {
    const focus = vi.fn()
    const mood = vi.fn()
    const done = await dispatchWidgetActions(
      [
        { action: 'focus_toggle', ts: 1 },
        { action: 'mood_quick', arg: 'quick-good', ts: 2 },
      ],
      { focus_toggle: focus, mood_quick: mood },
    )
    expect(focus).toHaveBeenCalledTimes(1)
    expect(mood).toHaveBeenCalledWith('quick-good')
    expect(done).toEqual(['focus_toggle', 'mood_quick'])
  })

  it('畸形/未登记/无 handler 的动作被跳过，不抛错', async () => {
    const focus = vi.fn()
    const done = await dispatchWidgetActions(
      [
        { action: '' },
        { action: 'evil_script' },
        { action: 'focus_toggle' },
        { action: 'open_tasks' }, // 无 handler
        null as any,
      ],
      { focus_toggle: focus },
    )
    expect(focus).toHaveBeenCalledTimes(1)
    expect(done).toEqual(['focus_toggle'])
  })

  it('某 handler 抛错时 fail-soft，后续动作继续执行', async () => {
    const after = vi.fn()
    const done = await dispatchWidgetActions(
      [{ action: 'focus_toggle' }, { action: 'open_notes' }],
      {
        focus_toggle: () => { throw new Error('boom') },
        open_notes: after,
      },
    )
    expect(after).toHaveBeenCalledTimes(1)
    expect(done).toEqual(['open_notes'])
  })

  it('异步 handler 会被 await 后再计入消费', async () => {
    const order: string[] = []
    const done = await dispatchWidgetActions(
      [{ action: 'mood_quick' }],
      {
        mood_quick: async () => {
          await new Promise(r => setTimeout(r, 5))
          order.push('mood-done')
        },
      },
    )
    expect(order).toEqual(['mood-done'])
    expect(done).toEqual(['mood_quick'])
  })
})
