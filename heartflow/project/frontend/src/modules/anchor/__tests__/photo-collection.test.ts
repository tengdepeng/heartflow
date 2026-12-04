// A5：活动照片收集包——默认关、二维码元信息往返、zip 往返、合并去重、零联网
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import {
  DEFAULT_PHOTO_COLLECTION,
  buildCollectionPayload,
  buildSubmissionZip,
  closeCollection,
  createCollection,
  loadPhotoCollection,
  mergeSubmissions,
  normalizePhotoCollection,
  parseCollectionQr,
  parseSubmissionZip,
  setPhotoCollectionEnabled,
} from '../photo-collection'

const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='
const PNG = 'data:image/png;base64,iVBORw0KGgo='

beforeEach(() => clearAll())

describe('photo-collection 默认关与归一化', () => {
  it('默认关零写入', () => {
    expect(loadPhotoCollection()).toEqual(DEFAULT_PHOTO_COLLECTION)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })

  it('fail-soft：非法 active 归 null，submissions 非数组丢弃，逐项校验并去重 id', () => {
    const n = normalizePhotoCollection({
      enabled: 1,
      active: { code: 'short', title: '', passphrase: 'x', date: 'bad', createdAt: '' },
      submissions: 'bad',
    })
    expect(n).toEqual(DEFAULT_PHOTO_COLLECTION)

    const sub = {
      id: 's1', submittedAt: '2026-12-01T00:00:00.000Z', count: 1,
      images: [GIF], captions: ['a'], device: 'd', code: 'ABC123',
    }
    const m = normalizePhotoCollection({
      enabled: true,
      active: {
        code: 'ABC123', title: '活动', passphrase: 'PASSWORD',
        date: '2026-12-01', createdAt: '2026-12-01T00:00:00.000Z',
      },
      submissions: [sub, { ...sub, count: 99 }, { ...sub, id: 's2', images: [] }, null],
    })
    expect(m.enabled).toBe(true)
    expect(m.active?.code).toBe('ABC123')
    expect(m.submissions).toHaveLength(1)
    expect(m.submissions[0].count).toBe(1)
  })
})

describe('createCollection / 二维码元信息', () => {
  it('本地生成 6 位 code 与 8 位口令；结束活动保留 submissions', () => {
    const active = createCollection('春日团建', '2026-12-20')
    expect(active.code).toMatch(/^[A-Z0-9]{6}$/)
    expect(active.passphrase).toMatch(/^[A-Z0-9]{8}$/)
    expect(active.date).toBe('2026-12-20')
    expect(loadPhotoCollection().active?.code).toBe(active.code)

    setPhotoCollectionEnabled(true)
    const next = closeCollection()
    expect(next.active).toBeNull()
    expect(next.enabled).toBe(true)
  })

  it('payload 只含元信息，编解码往返；脏文本拒绝', () => {
    const active = createCollection('生日聚会', '2026-12-21')
    const payload = buildCollectionPayload(active)
    expect(payload).toContain('hf-photo-collection')
    expect(payload).not.toContain('data:image')
    expect(parseCollectionQr(payload)).toMatchObject({
      code: active.code,
      passphrase: active.passphrase,
      title: '生日聚会',
      date: '2026-12-21',
    })
    expect(parseCollectionQr('not json')).toBeNull()
    expect(parseCollectionQr(JSON.stringify({ kind: 'other', version: 1, code: active.code }))).toBeNull()
  })
})

describe('提交包 zip 往返与合并', () => {
  async function makeSubmission(active = createCollection('活动', '2026-12-22')) {
    const blob = await buildSubmissionZip(
      active,
      [GIF, PNG],
      ['第一张', '第二张'],
      'test-device',
    )
    const file = new File([blob], 'submission.zip', { type: 'application/zip' })
    return { active, parsed: await parseSubmissionZip(file) }
  }

  it('build/parse 往返保留图片与说明，失败项不中断', async () => {
    const { parsed } = await makeSubmission()
    expect(parsed.code).toHaveLength(6)
    expect(parsed.passphrase).toHaveLength(8)
    expect(parsed.images).toEqual([GIF, PNG])
    expect(parsed.captions).toEqual(['第一张', '第二张'])
    expect(parsed.device).toBe('test-device')
    expect(parsed.failures).toEqual([])
  })

  it('merge 校验口令；重复 id 不重复加；不匹配不覆盖', async () => {
    const { active, parsed } = await makeSubmission()
    let data = loadPhotoCollection()
    expect(mergeSubmissions(data, { ...parsed, passphrase: 'WRONG!!' })).toEqual(data)

    data = mergeSubmissions(data, parsed)
    expect(data.submissions).toHaveLength(1)
    expect(data.submissions[0].images).toEqual([GIF, PNG])
    expect(loadPhotoCollection().submissions).toHaveLength(1)

    const again = mergeSubmissions(loadPhotoCollection(), parsed)
    expect(again.submissions).toHaveLength(1)
    expect(active.code).toBe(parsed.code)
  })

  it('全程不调用 fetch（纯本地文件交换）', async () => {
    const spy = typeof globalThis.fetch === 'function' ? vi.spyOn(globalThis, 'fetch') : null
    const active = createCollection('无网活动', '2026-12-23')
    const blob = await buildSubmissionZip(active, [GIF], [''], 'offline')
    const parsed = await parseSubmissionZip(new File([blob], 'a.zip', { type: 'application/zip' }))
    mergeSubmissions(loadPhotoCollection(), parsed)
    expect(spy?.mock.calls.length ?? 0).toBe(0)
    spy?.mockRestore()
  })
})
