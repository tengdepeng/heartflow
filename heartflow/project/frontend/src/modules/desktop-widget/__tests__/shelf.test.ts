// 书架卡快照透传测试（P3 · 默认关时调用侧不下发 shelf 字段）
import { describe, it, expect } from 'vitest'
import { composeWidgetSnapshot } from '../snapshot'

describe('书架卡快照字段（默认关）', () => {
  function baseBuild(extra: Record<string, unknown> = {}) {
    return composeWidgetSnapshot.build({
      anchors: [],
      timer: { status: '', clock: '00:00', progress: 0, running: false },
      emotion: { todayCount: 0, lastMood: '' },
      ...extra,
    } as Parameters<typeof composeWidgetSnapshot.build>[0])
  }

  it('缺省时 shelf=undefined（原生维持既有卡，零行为变化）', () => {
    expect(baseBuild().shelf).toBeUndefined()
  })

  it('下发 shelf 时原样透传最近在读', () => {
    const shelf = [
      { title: '心流', progress: 42 },
      { title: '围城', progress: 8 },
    ]
    expect(baseBuild({ shelf }).shelf).toEqual(shelf)
  })
})
