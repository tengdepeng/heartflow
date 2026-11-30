import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { useDailyAnchorBatch } from '../use-daily-anchor-batch'

type TBatchApi = ReturnType<typeof import('../anchor-batch').useAnchorBatch>
type TAnchorApi = ReturnType<typeof import('../index').useAnchor>

interface IResult {
  success: boolean
  successCount: number
  failureCount: number
  errors: string[]
}

function setup(selectedIds: string[] = ['a1', 'a2']) {
  const ok: IResult = { success: true, successCount: selectedIds.length, failureCount: 0, errors: [] }
  const batch = {
    selection: ref({ selectedIds: new Set(selectedIds) }),
    getSelectionCount: vi.fn(() => selectedIds.length),
    clearSelection: vi.fn(),
    batchComplete: vi.fn((...args: unknown[]) => {
      // 模拟真实 batch 实现：逐 id 回调，验证视图回调接线
      const ids = args[1] as string[]
      const cb = args[2] as (id: string) => boolean
      ids.forEach(cb)
      return ok
    }),
    batchPostpone: vi.fn(() => ok),
    batchSetPriority: vi.fn(() => ok),
    batchAddTag: vi.fn(() => ok),
    batchRemoveTag: vi.fn(() => ok),
    batchSetCategory: vi.fn(() => ok),
    batchMoveToPool: vi.fn(() => ok),
    batchPlaceFromPool: vi.fn(() => ok),
    batchDelete: vi.fn(() => ok),
    batchDuplicate: vi.fn(() => ok),
  } as unknown as TBatchApi
  const anchor = {
    anchors: ref([{ id: 'a1', text: 'one' }, { id: 'a2', text: 'two' }]),
    markDone: vi.fn(),
    postponeToTomorrow: vi.fn(),
    setPriority: vi.fn(),
    addTag: vi.fn(),
    removeTag: vi.fn(),
    update: vi.fn(),
    returnToPool: vi.fn(),
    placeFromPool: vi.fn(),
    remove: vi.fn(),
    addRaw: vi.fn(),
  } as unknown as TAnchorApi
  const api = useDailyAnchorBatch(anchor, batch)
  return { api, batch, anchor }
}

beforeEach(() => vi.clearAllMocks())

describe('useDailyAnchorBatch · 批量模式', () => {
  it('切换开关进入批量模式，退出时清选择/结果/删除确认', () => {
    const ctx = setup()
    ctx.api.batchResult.value = { success: true, successCount: 1, failureCount: 0, errors: [] }
    ctx.api.batchConfirmDelete.value = true
    ctx.api.toggleBatchMode()
    expect(ctx.api.batchMode.value).toBe(true)
    ctx.api.toggleBatchMode()
    expect(ctx.api.batchMode.value).toBe(false)
    expect(ctx.batch.clearSelection).toHaveBeenCalledTimes(1)
    expect(ctx.api.batchResult.value).toBeNull()
    expect(ctx.api.batchConfirmDelete.value).toBe(false)
  })

  it('selectedCount 来自 batch 单例', () => {
    const ctx = setup()
    expect(ctx.api.selectedCount.value).toBe(2)
  })
})

describe('useDailyAnchorBatch · 批量操作分派', () => {
  it('complete 走 batchComplete 并写入结果，成功后清选择', () => {
    const ctx = setup()
    ctx.api.executeBatch('complete')
    expect(ctx.batch.batchComplete).toHaveBeenCalledTimes(1)
    expect(ctx.anchor.markDone).toHaveBeenCalledTimes(2)
    expect(ctx.api.batchResult.value).toEqual({ success: true, successCount: 2, failureCount: 0, errors: [] })
    expect(ctx.batch.clearSelection).toHaveBeenCalledTimes(1)
  })

  it('addTag 读取并清空输入，trim 后下发', () => {
    const ctx = setup()
    ctx.api.batchTagInput.value = '  重点  '
    ctx.api.executeBatch('addTag')
    expect(ctx.batch.batchAddTag).toHaveBeenCalledWith(
      expect.any(Array), ['a1', 'a2'], '重点', expect.any(Function),
    )
    expect(ctx.api.batchTagInput.value).toBe('')
  })

  it('空标签输入不触发 addTag', () => {
    const ctx = setup()
    ctx.api.batchTagInput.value = '   '
    ctx.api.executeBatch('addTag')
    expect(ctx.batch.batchAddTag).not.toHaveBeenCalled()
  })

  // 既有行为照抄：executeBatch 开头会重置 batchConfirmDelete，
  // 而模板的确认按钮再次调 executeBatch('delete') 时又先重置 ⇒ 删除永不落到 batchDelete。
  // 这是上游逻辑，本刀纯迁移不改；测试如实锁定现状，避免"顺手修"越界。
  it('delete 只弹确认（既有行为：开头重置使二次确认不落库）', () => {
    const ctx = setup()
    ctx.api.executeBatch('delete')
    expect(ctx.batch.batchDelete).not.toHaveBeenCalled()
    expect(ctx.api.batchConfirmDelete.value).toBe(true)
    ctx.api.executeBatch('delete')
    expect(ctx.batch.batchDelete).not.toHaveBeenCalled()
    expect(ctx.api.batchConfirmDelete.value).toBe(true)
  })

  it('空选择不执行任何批量操作', () => {
    const ctx = setup([])
    ctx.api.executeBatch('complete')
    expect(ctx.batch.batchComplete).not.toHaveBeenCalled()
    expect(ctx.batch.clearSelection).not.toHaveBeenCalled()
  })
})
