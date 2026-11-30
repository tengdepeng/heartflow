import { ref, computed, nextTick } from 'vue'
import { describe, it, expect, vi } from 'vitest'
import { useDailyAnchorResonance } from '../use-daily-anchor-resonance'
import { todayKey } from '../photo-diary'
import type { RoomKey, RoomSignal } from '../../room-resonance'

type TArgs = Parameters<typeof useDailyAnchorResonance>

function signal(room: string, ts: number): RoomSignal {
  return { room: room as RoomSignal['room'], kind: 'focus', label: 'x', ts, strength: 0.5 }
}

function photoEntry(date: string, count: number) {
  return { date, images: Array.from(Array(count).keys(), i => `img${i}`) } as TArgs[2]['entries']['value'][number]
}

function setup(options: { pending?: number; done?: number; photos?: number; todayPhotos?: number } = {}) {
  const anchors = [
    ...Array.from(Array(options.pending ?? 0).keys(), i => ({ id: `p${i}`, done: false })),
    ...Array.from(Array(options.done ?? 0).keys(), i => ({ id: `d${i}`, done: true })),
  ]
  const anchor = {
    todayAnchors: ref(anchors),
    allAnchors: computed(() => anchors),
  } as unknown as TArgs[0]
  const signals = [
    signal('daily-anchor', 1),
    signal('garden', 2),
    signal('knowledge', 3),
  ]
  const resonance = {
    emitRoomSignal: vi.fn(),
    crossRoomFeed: ref(signals),
    getSignals: vi.fn(() => signals),
    summarizeClimate: vi.fn(() => '共鸣摘要'),
  } as unknown as TArgs[1]
  const entries = [
    photoEntry(todayKey(), options.todayPhotos ?? 0),
    photoEntry('2020-01-01', options.photos ?? 0),
  ]
  const diary = { entries: ref(entries), load: vi.fn() } as unknown as TArgs[2]
  return { api: useDailyAnchorResonance(anchor, resonance, diary), anchor, resonance, diary, entries }
}

describe('useDailyAnchorResonance', () => {
  it('初始化加载照片日记，外部动态排除本房回声', () => {
    const ctx = setup()
    expect(ctx.diary.load).toHaveBeenCalledOnce()
    expect(ctx.api.externalFeed.value.map(s => s.room)).toEqual(['garden', 'knowledge'])
    expect(ctx.api.roomLabel('study')).toBeTruthy()
    expect(ctx.api.roomLabel('unknown-room' as RoomKey)).toBe('unknown-room')
  })

  it('externalClimate 只聚合其他房间的信号', () => {
    const ctx = setup()
    const climate = ctx.api.externalClimate.value // computed 惰性求值：先读值再断言 mock
    expect(ctx.resonance.getSignals).toHaveBeenCalled()
    expect(climate.rooms).not.toContain('daily-anchor')
  })

  it('照片计数按今日/历史分别统计', () => {
    const ctx = setup({ photos: 4, todayPhotos: 2 })
    expect(ctx.api.photoTotalCount.value).toBe(6)
    expect(ctx.api.todayPhotoCount.value).toBe(2)
  })

  it('发射信号：有待完成锚点 + 今日照片，强度按待办数归一', () => {
    const ctx = setup({ pending: 2, done: 1, todayPhotos: 3, photos: 5 })
    ctx.api.emitAnchorResonanceSignal()
    const payload = vi.mocked(ctx.resonance.emitRoomSignal).mock.calls[0]![0]
    expect(payload).toMatchObject({
      room: 'daily-anchor',
      kind: 'focus',
      label: '待完成 2 项心锚 · 今日 3 张照片',
      detail: '今日共 3 项',
      strength: 0.4,
    })
    expect(payload.ts).toEqual(expect.any(Number))
  })

  it('发射信号：无待办时展示已清空 + 历史照片总数', () => {
    const ctx = setup({ done: 1, photos: 7 })
    ctx.api.emitAnchorResonanceSignal()
    const payload = vi.mocked(ctx.resonance.emitRoomSignal).mock.calls[0]![0]
    expect(payload.label).toBe('今日心锚已清空 · 共 7 张照片')
    expect(payload.detail).toBe('今日共 1 项')
    expect(payload.strength).toBe(0)
  })

  it('完全空态时无照片文案与 detail', () => {
    const ctx = setup()
    ctx.api.emitAnchorResonanceSignal()
    const payload = vi.mocked(ctx.resonance.emitRoomSignal).mock.calls[0]![0]
    expect(payload.label).toBe('今日心锚已清空')
    expect(payload.detail).toBeUndefined()
  })

  it('心锚数量或照片增删变化后自动刷新信号', async () => {
    const ctx = setup({ pending: 1 })
    expect(ctx.resonance.emitRoomSignal).not.toHaveBeenCalled()
    await nextTick()
    ctx.anchor.todayAnchors.value.push({ id: 'new', done: false } as never)
    await nextTick()
    expect(ctx.resonance.emitRoomSignal).toHaveBeenCalled()
    const callsAfterAnchor = vi.mocked(ctx.resonance.emitRoomSignal).mock.calls.length
    ctx.diary.entries.value[0]!.images.push('new-photo')
    await nextTick()
    expect(vi.mocked(ctx.resonance.emitRoomSignal).mock.calls.length).toBeGreaterThan(callsAfterAnchor)
  })
})
