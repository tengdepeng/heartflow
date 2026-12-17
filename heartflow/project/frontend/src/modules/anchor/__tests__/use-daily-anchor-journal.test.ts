import { ref, nextTick } from 'vue'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useDailyAnchorJournal } from '../use-daily-anchor-journal'
import { useAnchorJournal } from '../anchor-journal'
import type { Anchor } from '../types'
import type { AnchorJournal } from '../anchor-journals'

type TAnchorApi = Parameters<typeof useDailyAnchorJournal>[0]

function makeAnchor(id: string, text: string, targetDate = '2026-11-30'): Anchor {
  return {
    id,
    text,
    targetDate,
    createdAt: '2026-11-30T08:00:00.000Z',
  } as Anchor
}

function setup(initial: AnchorJournal[] = []) {
  const allAnchors = ref<Anchor[]>([
    makeAnchor('a1', '晨间冥想'),
    makeAnchor('a2', '晚间复盘', '2026-11-29'),
  ])
  const anchor = { allAnchors } as unknown as TAnchorApi
  const relatedAnchorId = ref<string | null>(null)
  const scoped = ref<Anchor[]>(allAnchors.value)
  const journalStore = {
    items: ref<AnchorJournal[]>(initial),
    load: vi.fn(),
    save: vi.fn(),
  }
  const api = useDailyAnchorJournal(
    anchor,
    () => relatedAnchorId.value,
    () => scoped.value,
    journalStore,
  )
  return { api, anchor, relatedAnchorId, scoped, journalStore, allAnchors }
}

describe('useDailyAnchorJournal', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('初始化即调用 load，并透出 store 的手札列表', () => {
    const existing: AnchorJournal[] = [{
      anchorId: 'a1', content: '旧手札', createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z',
    }]
    const ctx = setup(existing)
    expect(ctx.journalStore.load).toHaveBeenCalledOnce()
    expect(ctx.api.journals.value).toEqual(existing)
  })

  it('toggleJournal 展开已有手札时载入草稿，再次点击仅收起不清草稿', () => {
    const ctx = setup([{
      anchorId: 'a1', content: '旧手札', createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z',
    }])
    ctx.api.toggleJournal('a1')
    expect(ctx.api.selectedJournalAnchorId.value).toBe('a1')
    expect(ctx.api.journalDraft.value).toBe('旧手札')
    ctx.api.journalDraft.value = '未保存修改'
    ctx.api.toggleJournal('a1')
    expect(ctx.api.selectedJournalAnchorId.value).toBeNull()
    expect(ctx.api.journalDraft.value).toBe('未保存修改')
  })

  it('切换锚点时载入对应草稿并清空保存提示', () => {
    const ctx = setup([{
      anchorId: 'a1', content: '甲手札', createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z',
    }])
    ctx.api.toggleJournal('a1')
    ctx.api.journalSavedHint.value = '已保存'
    ctx.api.toggleJournal('a2')
    expect(ctx.api.selectedJournalAnchorId.value).toBe('a2')
    expect(ctx.api.journalDraft.value).toBe('')
    expect(ctx.api.journalSavedHint.value).toBe('')
  })

  it('saveJournal 更新已有条目并落盘，2 秒后提示自动消失', async () => {
    const ctx = setup([{
      anchorId: 'a1', content: '旧内容', createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z',
    }])
    ctx.api.toggleJournal('a1')
    ctx.api.journalDraft.value = '新内容'
    ctx.api.saveJournal()
    expect(ctx.api.journals.value).toHaveLength(1)
    expect(ctx.api.journals.value[0]!.content).toBe('新内容')
    expect(ctx.api.journals.value[0]!.updatedAt).not.toBe('2026-11-29T00:00:00.000Z')
    expect(ctx.journalStore.save).toHaveBeenCalledOnce()
    expect(ctx.api.journalSavedHint.value).toBe('已保存')
    vi.advanceTimersByTime(2000)
    expect(ctx.api.journalSavedHint.value).toBe('')
    await nextTick()
  })

  it('saveJournal 未选中锚点时静默返回', () => {
    const ctx = setup()
    ctx.api.saveJournal()
    expect(ctx.journalStore.save).not.toHaveBeenCalled()
    expect(ctx.api.journalSavedHint.value).toBe('')
  })

  it('saveJournal 新建条目带时间戳与 anchorId', () => {
    const ctx = setup()
    ctx.api.toggleJournal('a2')
    ctx.api.journalDraft.value = '晚间内容'
    ctx.api.saveJournal()
    expect(ctx.api.journals.value).toHaveLength(1)
    expect(ctx.api.journals.value[0]!.anchorId).toBe('a2')
    expect(ctx.api.journals.value[0]!.content).toBe('晚间内容')
    expect(ctx.api.journals.value[0]!.createdAt).toBe(ctx.api.journals.value[0]!.updatedAt)
    expect(ctx.journalStore.save).toHaveBeenCalledOnce()
  })

  it('activeJournalAnchorText / relatedAnchorText 从注入的 getter 读取当前文本', async () => {
    const ctx = setup()
    ctx.api.toggleJournal('a2')
    ctx.relatedAnchorId.value = 'a1'
    await nextTick()
    expect(ctx.api.activeJournalAnchorText.value).toBe('晚间复盘')
    expect(ctx.api.relatedAnchorText.value).toBe('晨间冥想')
    ctx.relatedAnchorId.value = 'missing'
    await nextTick()
    expect(ctx.api.relatedAnchorText.value).toBe('')
  })

  it('G1：默认无地点关联，toggleJournal 载入已有关联地点，空串代表不关联', () => {
    const ctx = setup([{
      anchorId: 'a1', content: '旧手札', createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z',
      locationId: 'p1',
    }])
    expect(ctx.api.journalLocationId.value).toBe('')
    ctx.api.toggleJournal('a1')
    expect(ctx.api.journalLocationId.value).toBe('p1')
    ctx.api.toggleJournal('a2')
    expect(ctx.api.journalLocationId.value).toBe('')
  })

  it('G1：saveJournal 写入 locationId；清空后从既有条目删除该字段', () => {
    const ctx = setup()
    ctx.api.toggleJournal('a2')
    ctx.api.journalDraft.value = '在北京'
    ctx.api.journalLocationId.value = 'p-beijing'
    ctx.api.saveJournal()
    expect(ctx.api.journals.value[0]!.locationId).toBe('p-beijing')

    ctx.api.journalLocationId.value = ''
    ctx.api.saveJournal()
    expect(ctx.api.journals.value[0]!.locationId).toBeUndefined()
  })

  it('G1：位置 id 去空格，纯空格视为不关联', () => {
    const ctx = setup()
    ctx.api.toggleJournal('a1')
    ctx.api.journalLocationId.value = '   '
    ctx.api.saveJournal()
    expect(ctx.api.journals.value[0]!.locationId).toBeUndefined()
  })

  it('onSendPhotoToJournal 命中当日锚点时写入 photoRef，未命中时静默跳过', () => {
    const ctx = setup()
    ctx.api.onSendPhotoToJournal({ date: '2026-11-29', index: 2 })
    expect(ctx.api.journals.value).toHaveLength(1)
    const entry = ctx.api.journals.value[0]!
    expect(entry.anchorId).toBe('a2')
    expect(entry.content).toBe('📷 照片手札 · 2026-11-29 · 第 3 张')
    expect(entry.photoRef).toEqual([{ date: '2026-11-29', index: 2 }])
    expect(entry.createdAt).toBe(entry.updatedAt)
    expect(ctx.journalStore.save).toHaveBeenCalledOnce()

    ctx.api.onSendPhotoToJournal({ date: '2020-01-01', index: 0 })
    expect(ctx.api.journals.value).toHaveLength(1)
    expect(ctx.journalStore.save).toHaveBeenCalledOnce()
  })

  it('retroJournals 同时汇总完整手札面板与旧版手札数据', () => {
    const modern = useAnchorJournal()
    const created = modern.create({ anchorId: 'a1', title: '新版手札', content: '新版内容', mood: '开心' })
    try {
      const ctx = setup([{
        anchorId: 'a1',
        content: '旧版手札',
        createdAt: '2026-11-29T00:00:00.000Z',
        updatedAt: '2026-11-29T00:00:00.000Z',
      }])
      const list = ctx.api.retroJournals.value
      expect(list.some(j => j.title === '新版手札' && j.mood === '开心' && j.content === '新版内容')).toBe(true)
      expect(list.some(j => j.content === '旧版手札')).toBe(true)
    } finally {
      modern.remove(created.id)
    }
  })
})
