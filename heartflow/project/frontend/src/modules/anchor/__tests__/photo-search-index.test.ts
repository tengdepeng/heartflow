// C2：本地多字段检索——默认关、确定性打分、命中理由可解释
import { describe, expect, it, beforeEach } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import {
  DEFAULT_PHOTO_SEARCH,
  loadPhotoSearch,
  normalizePhotoSearch,
  rebuildFromEntries,
  removeSearchDoc,
  searchPhotoIndex,
  setPhotoSearchEnabled,
  tokenize,
  upsertSearchDoc,
} from '../photo-search-index'

beforeEach(() => clearAll())

describe('photo-search-index', () => {
  it('默认关闭：检索返回空，旧搜索行为不变', () => {
    expect(loadPhotoSearch()).toEqual(DEFAULT_PHOTO_SEARCH)
    expect(searchPhotoIndex('旅行', loadPhotoSearch())).toEqual([])
  })

  it('脏数据 fail-soft：重复 key 去重，非法字段归空', () => {
    const n = normalizePhotoSearch({
      enabled: 1,
      docs: [
        { key: 'a', tags: ['x', 2], caption: null, attrs: [null, '红'] },
        { key: 'a', caption: 'dup' },
        null,
      ],
    })
    expect(n.enabled).toBe(false)
    expect(n.docs).toHaveLength(1)
    expect(n.docs[0]).toMatchObject({ key: 'a', caption: '', tags: ['x'], attrs: ['红'] })
  })

  it('从条目重建索引：继承 OCR/地点/属性，不复制像素', () => {
    const entries = [{
      date: '2026-12-01',
      images: ['i0', 'i1'], thumbs: ['t0', 't1'],
      captions: ['海边', ''], caption: '旅行日记', tags: [['海'], []], albumId: 'alb1',
    }]
    let d = rebuildFromEntries(entries, [{ id: 'alb1', name: '假期' }])
    d = upsertSearchDoc({ key: '2026-12-01#0', ocr: '门票', location: '青岛', attrs: ['蓝'] })
    d = rebuildFromEntries(entries, [{ id: 'alb1', name: '假期' }])
    expect(d.docs).toHaveLength(2)
    expect(d.docs[0]).toMatchObject({ caption: '旅行日记 海边', tags: ['海'], album: '假期', ocr: '门票', location: '青岛', attrs: ['蓝'] })
    expect(d.docs[0]).not.toHaveProperty('images')
  })

  it('多字段打分：说明权重高于属性，理由逐字段列出', () => {
    let d = setPhotoSearchEnabled(true)
    d = upsertSearchDoc({ key: 'k1', caption: '海边旅行', attrs: ['蓝'] })
    d = upsertSearchDoc({ key: 'k2', caption: '工作', attrs: ['海'] })
    const hits = searchPhotoIndex('海', d)
    expect(hits).toHaveLength(2)
    expect(hits[0].key).toBe('k1')
    expect(hits[0].score).toBeGreaterThan(hits[1].score)
    expect(hits[0].reasons).toContain('说明:海')
    expect(hits[1].reasons).toContain('属性:海')
  })

  it('中文按字分词、确定性排序（同分按 key）', () => {
    expect(tokenize('海边 旅行')).toContain('海')
    let d = setPhotoSearchEnabled(true)
    d = upsertSearchDoc({ key: 'b', caption: '海' })
    d = upsertSearchDoc({ key: 'a', caption: '海' })
    expect(searchPhotoIndex('海', d).map(h => h.key)).toEqual(['a', 'b'])
  })

  it('删除索引条目不影响其它照片', () => {
    let d = setPhotoSearchEnabled(true)
    d = upsertSearchDoc({ key: 'a', caption: '海' })
    d = upsertSearchDoc({ key: 'b', caption: '海' })
    d = removeSearchDoc('a')
    expect(d.docs.map(x => x.key)).toEqual(['b'])
  })
})
