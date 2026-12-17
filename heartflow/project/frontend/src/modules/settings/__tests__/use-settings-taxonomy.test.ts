import { describe, it, expect, vi, afterEach } from 'vitest'
import { ref } from 'vue'
import type { CustomGroup, NavTaxonomy } from '../../room-taxonomy'
import { useSettingsTaxonomy } from '../use-settings-taxonomy'

function makeTaxonomy() {
  return {
    selectedTaxonomy: ref<NavTaxonomy>('domain'),
    customGroups: ref<CustomGroup[]>([{ id: 'g1', name: '甲', roomIds: [] }, { id: 'g2', name: '乙', roomIds: [] }]),
    TAXONOMY_ORDER: ['domain', 'group', 'slot', 'custom'] as NavTaxonomy[],
    TAXONOMY_LABELS: { domain: '领域', group: '分组', slot: '时段', custom: '自定义' } as Record<NavTaxonomy, string>,
    setTaxonomy: vi.fn(),
    renameCustomGroup: vi.fn(),
    createCustomGroup: vi.fn(),
    deleteCustomGroup: vi.fn(),
    reorderCustomGroups: vi.fn(),
  }
}

function dragEvent(target: HTMLElement | null, currentTarget: HTMLElement | null, dataTransfer: DataTransfer | null = null): DragEvent {
  return { target, currentTarget, dataTransfer, preventDefault: vi.fn() } as unknown as DragEvent
}

function el(): HTMLElement {
  return { classList: { add: vi.fn(), remove: vi.fn() }, closest: vi.fn(() => null) } as unknown as HTMLElement
}

afterEach(() => vi.restoreAllMocks())

describe('useSettingsTaxonomy · 透传与删除', () => {
  it('透传 taxonomy 的 ref/常量/CRUD', () => {
    const t = makeTaxonomy()
    const u = useSettingsTaxonomy(t)
    expect(u.selectedTaxonomy).toBe(t.selectedTaxonomy)
    expect(u.customGroups).toBe(t.customGroups)
    expect(u.TAXONOMY_ORDER).toBe(t.TAXONOMY_ORDER)
    expect(u.TAXONOMY_LABELS).toBe(t.TAXONOMY_LABELS)
    u.setTaxonomy('custom')
    u.renameCustomGroup('g1', '新名')
    u.createCustomGroup('丙')
    expect(t.setTaxonomy).toHaveBeenCalledWith('custom')
    expect(t.renameCustomGroup).toHaveBeenCalledWith('g1', '新名')
    expect(t.createCustomGroup).toHaveBeenCalledWith('丙')
  })

  it('删除确认后调用 deleteCustomGroup，取消则不调', async () => {
    const t = makeTaxonomy()
    const u = useSettingsTaxonomy(t)
    const yes = vi.fn(() => true)
    window.confirm = yes as unknown as typeof window.confirm
    await u.deleteGroup('g1')
    expect(t.deleteCustomGroup).toHaveBeenCalledWith('g1')
    yes.mockReturnValue(false)
    t.deleteCustomGroup.mockClear()
    await u.deleteGroup('g2')
    expect(t.deleteCustomGroup).not.toHaveBeenCalled()
  })
})

describe('useSettingsTaxonomy · 拖拽排序', () => {
  it('从输入框/按钮起拖被取消', () => {
    const u = useSettingsTaxonomy(makeTaxonomy())
    const target = el()
    ;(target.closest as ReturnType<typeof vi.fn>).mockReturnValue(el())
    const e = dragEvent(target, el())
    u.onGroupDragStart(0, e)
    expect(e.preventDefault).toHaveBeenCalled()
    expect(u.groupDragFrom.value).toBe(-1)
  })

  it('拖拽起/悬/止维护状态与 class', () => {
    const u = useSettingsTaxonomy(makeTaxonomy())
    const current = el()
    const dataTransfer = { effectAllowed: '', setData: vi.fn(), dropEffect: '' } as unknown as DataTransfer
    u.onGroupDragStart(1, dragEvent(el(), current, dataTransfer))
    expect(u.groupDragFrom.value).toBe(1)
    expect(dataTransfer.effectAllowed).toBe('move')
    expect(dataTransfer.setData).toHaveBeenCalledWith('text/plain', '1')
    expect(current.classList.add).toHaveBeenCalledWith('is-dragging')

    const over = dragEvent(el(), el(), dataTransfer)
    u.onGroupDragOver(2, over)
    expect(over.preventDefault).toHaveBeenCalled()
    expect(dataTransfer.dropEffect).toBe('move')
    expect(u.groupDragOver.value).toBe(2)

    const endTarget = el()
    u.onGroupDragEnd(dragEvent(el(), endTarget))
    expect(endTarget.classList.remove).toHaveBeenCalledWith('is-dragging')
    expect(u.groupDragFrom.value).toBe(-1)
    expect(u.groupDragOver.value).toBe(-1)
  })

  it('未起拖时 dragover 直接返回，不 preventDefault', () => {
    const u = useSettingsTaxonomy(makeTaxonomy())
    const e = dragEvent(el(), el())
    u.onGroupDragOver(2, e)
    expect(e.preventDefault).not.toHaveBeenCalled()
  })

  it('drop 有效位移调用 reorder 并清状态', () => {
    const t = makeTaxonomy()
    const u = useSettingsTaxonomy(t)
    u.onGroupDragStart(0, dragEvent(el(), el()))
    const dropTarget = el()
    u.onGroupDrop(2, dragEvent(el(), dropTarget))
    expect(t.reorderCustomGroups).toHaveBeenCalledWith(0, 2)
    expect(dropTarget.classList.remove).toHaveBeenCalledWith('is-dragging')
    expect(u.groupDragFrom.value).toBe(-1)
    expect(u.groupDragOver.value).toBe(-1)
  })

  it('drop 同位置不 reorder', () => {
    const t = makeTaxonomy()
    const u = useSettingsTaxonomy(t)
    u.onGroupDragStart(1, dragEvent(el(), el()))
    u.onGroupDrop(1, dragEvent(el(), el()))
    expect(t.reorderCustomGroups).not.toHaveBeenCalled()
  })
})
