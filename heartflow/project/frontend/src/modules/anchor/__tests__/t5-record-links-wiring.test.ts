// ============================================================
// T5-5 接线测试 · 删除记录后同步 prune 失效关联边
// 证明「写盘后同步清理」真的触发，且 trashImage/trashEntry/remove
// 仍保持同步 boolean 签名（batchDelete/purgeDuplicates 依赖）。
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'

const IMG_A = 'data:image/jpeg;base64,AAAA'
const IMG_B = 'data:image/jpeg;base64,BBBB'

function setup() {
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({
    version: 10, kvStore: {}, sessions: [], crystals: [],
  }))
  ;(globalThis as any).localStorage = mock
  invalidateCache()
  return mock
}

async function fresh() {
  setup()
  const rl = await import('../record-links')
  const pd = await import('../photo-diary')
  const aj = await import('../anchor-journal')
  const ref = await import('../photo-diary-ref')
  return { rl, pd, aj, ref }
}

beforeEach(() => vi.restoreAllMocks())

describe('T5-5 · 照片删除后同步 prune', () => {
  it('trashImage 删单图：该图关联边被清，返回同步 boolean true', async () => {
    const { rl, pd, ref } = await fresh()
    const d = pd.usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG_A, IMG_B], '两图')
    const pidA = rl.photoRecordId('2026-09-26', ref.buildPhotoImageKey(IMG_A))
    const pidB = rl.photoRecordId('2026-09-26', ref.buildPhotoImageKey(IMG_B))
    const j = { kind: 'journal' as const, id: 'j1' }
    rl.addRecordLink({ kind: 'photo', id: pidA }, j)
    rl.addRecordLink({ kind: 'photo', id: pidB }, j)
    expect(rl.linksOf({ kind: 'photo', id: pidA })).toHaveLength(1)
    expect(rl.linksOf({ kind: 'photo', id: pidB })).toHaveLength(1)

    const result = d.trashImage('2026-09-26', 0)
    expect(result).toBe(true)
    expect(typeof result).toBe('boolean')
    expect(rl.linksOf({ kind: 'photo', id: pidA })).toHaveLength(0)
    // 未被删的图边保留（存活集构造正确，没误清全部）
    expect(rl.linksOf({ kind: 'photo', id: pidB })).toHaveLength(1)
  })

  it('trashEntry 删整条：该日全部图关联边被清', async () => {
    const { rl, pd, ref } = await fresh()
    const d = pd.usePhotoDiary()
    d.load()
    const entry = d.addImages('2026-09-27', [IMG_A, IMG_B], '整条')
    expect(entry).not.toBeNull()
    const pidA = rl.photoRecordId('2026-09-27', ref.buildPhotoImageKey(IMG_A))
    const pidB = rl.photoRecordId('2026-09-27', ref.buildPhotoImageKey(IMG_B))
    rl.addRecordLink({ kind: 'photo', id: pidA }, { kind: 'note', id: 'n1' })
    rl.addRecordLink({ kind: 'photo', id: pidB }, { kind: 'note', id: 'n2' })

    const result = d.trashEntry(entry!.id)
    expect(result).toBe(true)
    expect(typeof result).toBe('boolean')
    expect(rl.linksOf({ kind: 'photo', id: pidA })).toHaveLength(0)
    expect(rl.linksOf({ kind: 'photo', id: pidB })).toHaveLength(0)
  })

  it('trashImage 不存在时返回 false，且不误清关联', async () => {
    const { rl, pd, ref } = await fresh()
    const d = pd.usePhotoDiary()
    d.load()
    d.addImages('2026-09-28', [IMG_A])
    const pid = rl.photoRecordId('2026-09-28', ref.buildPhotoImageKey(IMG_A))
    rl.addRecordLink({ kind: 'photo', id: pid }, { kind: 'journal', id: 'j1' })

    const result = d.trashImage('2026-09-28', 99)
    expect(result).toBe(false)
    expect(rl.linksOf({ kind: 'photo', id: pid })).toHaveLength(1)
  })
})

describe('T5-5 · 手札删除后同步 prune', () => {
  it('remove 删手札：该手札关联边被清，返回同步 boolean true', async () => {
    const { rl, aj } = await fresh()
    const j = aj.useAnchorJournal()
    j.load()
    const created = j.create({ title: '待删手札', content: '内容', type: 'diary' })
    expect(created).not.toBeNull()
    const jref = { kind: 'journal' as const, id: created!.id }
    rl.addRecordLink(jref, { kind: 'photo', id: 'p1' })
    expect(rl.linksOf(jref)).toHaveLength(1)

    const result = j.remove(created!.id)
    expect(result).toBe(true)
    expect(typeof result).toBe('boolean')
    expect(rl.linksOf(jref)).toHaveLength(0)
  })

  it('删手札只清 journal 端边，不误删 photo↔note 边（prune 分类型）', async () => {
    const { rl, aj } = await fresh()
    const j = aj.useAnchorJournal()
    j.load()
    const created = j.create({ title: '待删手札', content: '内容', type: 'diary' })
    const jref = { kind: 'journal' as const, id: created!.id }
    const pref = { kind: 'photo' as const, id: 'p1' }
    const nref = { kind: 'note' as const, id: 'n1' }
    rl.addRecordLink(jref, pref)
    rl.addRecordLink(pref, nref)

    j.remove(created!.id)
    expect(rl.linksOf(jref)).toHaveLength(0)
    // photo↔note 边两端都不是被删的 journal，必须保留
    expect(rl.hasLink(pref, nref)).toBe(true)
  })
})
