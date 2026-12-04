// ============================================================
// H4/J2：相册预算键必须从裸 localStorage 迁到统一 KV
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache, flushStorage } from '../../engine/storage/core'
import PhotoStorageView from '../PhotoStorageView.vue'

const BUDGET_KEY = 'hf:anchor:photo_budget'

function makeStorage(kvStore: Record<string, any> = {}, legacyBudget?: string) {
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore,
    sessions: [],
    crystals: [],
  }))
  if (legacyBudget !== undefined) mock.setItem(BUDGET_KEY, legacyBudget)
  ;(globalThis as any).localStorage = mock
  invalidateCache()
  return mock
}

function mountView() {
  return mount(PhotoStorageView, {
    props: {
      usage: {
        imagesChars: 0, thumbsChars: 0, metaChars: 0, totalChars: 0,
        imagesBytes: 0, thumbsBytes: 0, metaBytes: 0, totalBytes: 0,
      } as any,
      detail: { diaryChars: 0, trashChars: 0, totalChars: 0, backend: 'localStorage' } as any,
      trashCount: 0,
    },
  })
}

beforeEach(() => {
  invalidateCache()
})

describe('PhotoStorageView · 预算键统一 KV', () => {
  it('旧裸键存在时一次性迁入 KV，并清除原 localStorage 键', async () => {
    const mock = makeStorage({}, '2.25')
    const wrapper = mountView()
    expect((wrapper.get('[data-test="pd-storage-budget-input"]').element as HTMLInputElement).value).toBe('2.25')
    expect(mock.getItem(BUDGET_KEY)).toBeNull()
    await flushStorage()
    const disk = JSON.parse(mock.getItem('heartflow:storage')!)
    expect(disk.kvStore[BUDGET_KEY]).toBe(2.25)
  })

  it('KV 已有预算时不读旧裸键（迁移只发生一次）', () => {
    makeStorage({ [BUDGET_KEY]: 1.75 }, '9')
    const wrapper = mountView()
    expect((wrapper.get('[data-test="pd-storage-budget-input"]').element as HTMLInputElement).value).toBe('1.75')
  })

  it('保存预算只写 KV，不再产生裸 localStorage 键', async () => {
    const mock = makeStorage()
    const wrapper = mountView()
    const input = wrapper.get('[data-test="pd-storage-budget-input"]')
    await input.setValue('3.125')
    await wrapper.get('[data-test="pd-storage-budget-save"]').trigger('click')
    await flushStorage()
    const disk = JSON.parse(mock.getItem('heartflow:storage')!)
    expect(disk.kvStore[BUDGET_KEY]).toBe(3.125)
    expect(mock.getItem(BUDGET_KEY)).toBeNull()
  })
})
