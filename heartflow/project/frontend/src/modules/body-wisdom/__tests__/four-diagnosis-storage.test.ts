// ============================================================
// 四诊聚合存储单测：normalize 兜底 / CRUD / 读-改-写契约
// ============================================================

import { describe, expect, it, beforeEach } from 'vitest'
import { getKV, setKV } from '../../../engine/storage/kv'
import { clearAll } from '../../../engine/storage/core'
import { BODY_WISDOM_STORAGE_KEYS } from '../types'
import {
  FOUR_DIAGNOSIS_STORAGE_KEY,
  addRecord,
  listRecords,
  loadFourDiagnosis,
  normalizeFourDiagnosis,
  removeRecord,
  updateRecord,
} from '../four-diagnosis'

describe('四诊存储 · normalize 脏数据兜底', () => {
  it('非法输入恒返回合法空 store（records 恒为数组）', () => {
    for (const raw of [null, undefined, 42, 'x', [], { records: 'oops' }]) {
      const out = normalizeFourDiagnosis(raw)
      expect(Array.isArray(out.records)).toBe(true)
      expect(out.records).toHaveLength(0)
      expect(out.version).toBe(1)
    }
  })

  it('过滤非法 category / 非字符串 id / 非法枚举', () => {
    const out = normalizeFourDiagnosis({
      version: 1,
      updatedAt: '2026-12-03T00:00:00.000Z',
      records: [
        { id: 'ok', category: 'inspection', recordedAt: '2026-12-03T01:00:00.000Z', inspection: { complexion: 'ruddy', spirit: 'bogus' } },
        { id: 'bad', category: 'unknown', recordedAt: '2026-12-03T02:00:00.000Z' },
        { id: 123, category: 'inquiry', recordedAt: '2026-12-03T03:00:00.000Z' },
        { id: 'no-time', category: 'palpation' },
      ],
    })
    expect(out.records).toHaveLength(1)
    expect(out.records[0].id).toBe('ok')
    expect(out.records[0].inspection?.complexion).toBe('ruddy')
    expect(out.records[0].inspection?.spirit).toBeUndefined()
  })

  it('photoRefs 只保留合法 photoId + sceneId', () => {
    const out = normalizeFourDiagnosis({
      records: [{
        id: 'p1', category: 'inspection', recordedAt: '2026-12-03T00:00:00.000Z',
        photoRefs: [
          { photoId: 'pc_1', sceneId: 'tongue' },
          { photoId: 'pc_2', sceneId: 'unknown' },
          { photoId: 7, sceneId: 'face' },
        ],
      }],
    })
    expect(out.records[0].photoRefs).toEqual([{ photoId: 'pc_1', sceneId: 'tongue' }])
  })

  it('切诊多选脉象过滤非法项', () => {
    const out = normalizeFourDiagnosis({
      records: [{
        id: 'p2', category: 'palpation', recordedAt: '2026-12-03T00:00:00.000Z',
        palpation: { pulseSigns: ['wiry', 'nope', 'slippery'], pulseStrength: 'weak' },
      }],
    })
    expect(out.records[0].palpation?.pulseSigns).toEqual(['wiry', 'slippery'])
    expect(out.records[0].palpation?.pulseStrength).toBe('weak')
  })
})

describe('四诊存储 · CRUD 与聚合键', () => {
  beforeEach(() => {
    clearAll()
  })

  it('存储键登记在 BODY_WISDOM_STORAGE_KEYS 且为单一聚合键', () => {
    expect(BODY_WISDOM_STORAGE_KEYS.FOUR_DIAGNOSIS).toBe('hf:body_wisdom_four_diagnosis')
    expect(FOUR_DIAGNOSIS_STORAGE_KEY).toBe('hf:body_wisdom_four_diagnosis')
  })

  it('新增 / 查询 / 更新 / 删除全链路', () => {
    const a = addRecord({ category: 'inspection', inspection: { tongueCoating: 'thick-greasy' } })
    const b = addRecord({ category: 'palpation', palpation: { pulseSigns: ['wiry'] } })
    expect(a.id).not.toBe(b.id)
    expect(a.recordedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)

    expect(listRecords()).toHaveLength(2)
    expect(listRecords('inspection')).toHaveLength(1)
    expect(listRecords('auscultation')).toHaveLength(0)

    const updated = updateRecord(a.id, { note: '补充备注' })
    expect(updated?.note).toBe('补充备注')
    expect(updated?.id).toBe(a.id)
    expect(listRecords().find(r => r.id === a.id)?.note).toBe('补充备注')

    expect(updateRecord('missing', { note: 'x' })).toBeNull()
    expect(removeRecord(b.id)).toBe(true)
    expect(removeRecord(b.id)).toBe(false)
    expect(listRecords()).toHaveLength(1)
  })

  it('历史列表按时间倒序', () => {
    const store = loadFourDiagnosis()
    store.records = [
      { id: 'old', category: 'inquiry', recordedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'new', category: 'inquiry', recordedAt: '2026-12-01T00:00:00.000Z' },
      { id: 'mid', category: 'inquiry', recordedAt: '2026-06-01T00:00:00.000Z' },
    ]
    // 通过 setKV 直写种子（正常写路径由 addRecord 负责）
    setKV(FOUR_DIAGNOSIS_STORAGE_KEY, store)
    expect(listRecords().map(r => r.id)).toEqual(['new', 'mid', 'old'])
  })

  it('写入走聚合键整体写回，getKV 返回的副本不会被外部 push 污染', () => {
    const created = addRecord({ category: 'auscultation', auscultation: { voice: { cough: 'dry' } } })
    const stored = getKV<unknown>(FOUR_DIAGNOSIS_STORAGE_KEY, null)
    expect(stored).not.toBeNull()
    const store = normalizeFourDiagnosis(stored)
    expect(store.records[0].id).toBe(created.id)

    const copy = loadFourDiagnosis()
    copy.records.push({ id: 'ghost', category: 'inquiry', recordedAt: '2026-12-03T00:00:00.000Z' })
    expect(listRecords()).toHaveLength(1)
  })
})
