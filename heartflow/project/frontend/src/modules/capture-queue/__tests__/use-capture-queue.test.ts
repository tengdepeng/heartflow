import { describe, expect, it } from 'vitest'
import { storage } from '../../../engine/storage'
import {
  CAPTURE_QUEUE_DATA_KEY, CAPTURE_QUEUE_KEY,
  reloadCaptureQueue, resetCaptureQueue, useCaptureQueue,
} from '../use-capture-queue'
import { enqueue, type ICaptureItem } from '../capture-queue'

function item(id: string, payload: string): ICaptureItem {
  return { id, kind: 'image', payload, createdAt: '2026-01-01' }
}

describe('use-capture-queue 状态层', () => {
  it('默认关 = 零行为变化', () => {
    resetCaptureQueue()
    resetCaptureQueue()
    expect(useCaptureQueue().enabled.value).toBe(false)
    expect(useCaptureQueue().queue.value).toEqual([])
  })

  it('候选入队 + 持久化，重载后仍在', () => {
    resetCaptureQueue()
    const q = useCaptureQueue()
    q.capture(item('c1', 'a'))
    q.capture(item('c2', 'b'))
    expect(storage.getKV(CAPTURE_QUEUE_DATA_KEY, [])).toHaveLength(2)
    reloadCaptureQueue()
    expect(useCaptureQueue().queue.value).toHaveLength(2)
  })

  it('关闭不丢候选', () => {
    resetCaptureQueue()
    const q = useCaptureQueue()
    q.setEnabled(true)
    q.capture(item('c1', 'a'))
    q.setEnabled(false)
    reloadCaptureQueue()
    expect(useCaptureQueue().enabled.value).toBe(false)
    expect(useCaptureQueue().queue.value).toHaveLength(1)
  })

  it('消费（入库/丢弃）移出队列并持久化', () => {
    resetCaptureQueue()
    const q = useCaptureQueue()
    q.captureMany([item('c1', 'a'), item('c2', 'b')])
    q.consume(['c1'])
    expect(q.queue.value.map(x => x.id)).toEqual(['c2'])
    expect(storage.getKV(CAPTURE_QUEUE_DATA_KEY, [])).toHaveLength(1)
    expect(storage.getKV(CAPTURE_QUEUE_KEY, false)).toBe(false)
  })

  it('脏 KV fail-soft', () => {
    resetCaptureQueue()
    storage.setKV(CAPTURE_QUEUE_DATA_KEY, [
      { id: 'ok', payload: 'x', createdAt: '2026-01-01' }, { payload: 'bad' }, null,
    ])
    reloadCaptureQueue()
    expect(enqueue([], item('seed', 'seed'))).toHaveLength(1)
    expect(useCaptureQueue().queue.value).toHaveLength(1)
    expect(useCaptureQueue().queue.value[0].id).toBe('ok')
  })
})
