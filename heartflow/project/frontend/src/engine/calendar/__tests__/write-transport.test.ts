import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const { kvStore } = vi.hoisted(() => ({
  kvStore: {} as Record<string, any>,
}))

vi.mock('../../storage/kv', () => ({
  getKV: <T>(key: string, def: T): T => {
    const v = kvStore[key]
    return v !== undefined ? v : def
  },
  setKV: (key: string, val: any) => { kvStore[key] = val },
  removeKV: (key: string) => { delete kvStore[key] },
}))

import { addSource, createLocalCalendarEvent, listEvents, writeEventToSource } from '../api'
import { createMockCalendarWriteTransport, setCalendarWriteTransport } from '../write-transport'

function seedCaldav() {
  return addSource({
    kind: 'caldav',
    name: '本地测试 CalDAV',
    enabled: true,
    pollIntervalMin: 0,
    syncWindowDays: 30,
    config: { url: 'http://127.0.0.1:9/caldav' },
  })
}

function event() {
  const start = Date.now()
  return createLocalCalendarEvent({ title: '写入测试', start, end: start + 3_600_000 })
}

describe('日历外部源写入传输抽象', () => {
  beforeEach(() => {
    for (const k of Object.keys(kvStore)) delete kvStore[k]
    setCalendarWriteTransport(null)
  })

  afterEach(() => {
    setCalendarWriteTransport(null)
  })

  const pooledCount = () => listEvents({ start: 0, end: Number.MAX_SAFE_INTEGER }).length

  it('未注入且无 Tauri 后端时仍是 unsupported，不伪造写入', async () => {
    const source = seedCaldav()
    const r = await writeEventToSource(source.id, event())
    expect(r.ok).toBe(false)
    expect(r.status).toBe('unsupported')
    expect(pooledCount()).toBe(0)
  })

  it('注入 mock 后 caldav 可写入，请求带齐 sourceId/kind/event/config', async () => {
    const source = seedCaldav()
    const mock = createMockCalendarWriteTransport()
    setCalendarWriteTransport(mock.transport)
    const ev = event()

    const r = await writeEventToSource(source.id, ev)
    expect(r).toMatchObject({ ok: true, sourceId: source.id, status: 'synced', error: '' })
    expect(mock.calls).toHaveLength(1)
    expect(mock.calls[0]).toMatchObject({
      sourceId: source.id,
      kind: 'caldav',
      event: ev,
      config: source.config,
    })
    // 外部源写入不得污染本地事件池
    expect(pooledCount()).toBe(0)
  })

  it('注入传输返回失败时如实收敛，本地池不变', async () => {
    const source = seedCaldav()
    setCalendarWriteTransport(createMockCalendarWriteTransport({
      ok: false,
      status: 'error',
      error: '后端拒绝',
    }).transport)
    const r = await writeEventToSource(source.id, event())
    expect(r.ok).toBe(false)
    expect(r.status).toBe('error')
    expect(r.error).toBe('后端拒绝')
    expect(pooledCount()).toBe(0)
  })

  it('注入 null 可撤销，恢复 unsupported 口径', async () => {
    const source = seedCaldav()
    setCalendarWriteTransport(createMockCalendarWriteTransport().transport)
    await writeEventToSource(source.id, event())
    setCalendarWriteTransport(null)
    const r = await writeEventToSource(source.id, event())
    expect(r.status).toBe('unsupported')
  })
})
