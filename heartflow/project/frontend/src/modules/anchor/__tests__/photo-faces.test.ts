// B3：端侧相似照片分组——默认关、零网络、确定性聚类
import { describe, expect, it, beforeEach } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import {
  DEFAULT_PHOTO_FACES,
  faceSimilarity,
  clusterFaces,
  loadPhotoFaces,
  mergeFaceGroups,
  normalizePhotoFaces,
  removeFaceMember,
  renameFaceGroup,
  scanIntoFaces,
  setFacesEnabled,
  setFaceThreshold,
  type FaceSample,
} from '../photo-faces'

beforeEach(() => clearAll())

const vec = (seed: number): number[] => Array.from({ length: 64 }, (_, i) => ((seed + i * 3) % 17) / 16)

describe('photo-faces 数据层', () => {
  it('默认关闭，关闭时扫描不产生任何分组或扫描记录', () => {
    expect(loadPhotoFaces()).toEqual(DEFAULT_PHOTO_FACES)
    const r = scanIntoFaces(loadPhotoFaces(), [{ key: '2026-01-01#0', vector: vec(1) }])
    expect(r.groups).toHaveLength(0)
    expect(r.scannedKeys).toHaveLength(0)
  })

  it('脏数据 fail-soft：非法向量与阈值被夹回安全区间', () => {
    const n = normalizePhotoFaces({
      enabled: 'yes', threshold: 99,
      groups: [{ id: 'g', name: 5, members: [{ key: 'k', vector: [2, -1] }, null] }],
      scannedKeys: ['a', 'a', 3],
    })
    expect(n.enabled).toBe(false)
    expect(n.threshold).toBe(0.99)
    expect(n.groups).toHaveLength(0)
    expect(n.scannedKeys).toEqual(['a'])
  })

  it('余弦相似度：同向 1、正交 0、长度不符 0', () => {
    expect(faceSimilarity([1, 0], [1, 0])).toBeCloseTo(1)
    expect(faceSimilarity([1, 0], [0, 1])).toBeCloseTo(0)
    expect(faceSimilarity([1, 0], [1])).toBe(0)
  })

  it('确定性聚类：相近样本归一组，差异大的另起一组', () => {
    const a = vec(1)
    const noise = Array.from({ length: 64 }, (_, i) => (i % 2 ? 0.9 : 0.05))
    const groups = clusterFaces([
      { key: 'a#0', vector: a },
      { key: 'a#1', vector: a.map(x => Math.min(1, x + 0.01)) },
      { key: 'b#0', vector: noise },
    ], 0.95)
    expect(groups).toHaveLength(2)
    expect(groups[0].members.map(m => m.key)).toEqual(['a#0', 'a#1'])
    expect(groups[1].members.map(m => m.key)).toEqual(['b#0'])
  })

  it('开启后增量扫描：重复扫描同一张不重复入组，阈值落 KV', () => {
    let d = setFacesEnabled(true)
    d = setFaceThreshold(0.9)
    const samples: FaceSample[] = [{ key: 'x#0', vector: vec(3) }]
    d = scanIntoFaces(d, samples)
    expect(d.groups).toHaveLength(1)
    const again = scanIntoFaces(d, samples)
    expect(again.groups[0].members).toHaveLength(1)
    expect(loadPhotoFaces().threshold).toBe(0.9)
    expect(loadPhotoFaces().scannedKeys).toEqual(['x#0'])
  })

  it('手工命名在增量扫描后保留；合并与移除只动引用', () => {
    let d = setFacesEnabled(true)
    const g1 = { key: 'a#0', vector: vec(1) }
    const g2 = { key: 'b#0', vector: Array.from({ length: 64 }, (_, i) => (i % 2 ? 0.9 : 0.05)) }
    d = scanIntoFaces(d, [g1, g2])
    expect(d.groups).toHaveLength(2)
    const named = renameFaceGroup(d.groups[0].id, '家人')
    expect(named.groups[0].name).toBe('家人')
    d = scanIntoFaces(named, [{ key: 'c#0', vector: vec(1).map(x => Math.min(1, x + 0.01)) }])
    expect(d.groups.some(g => g.name === '家人')).toBe(true)
    d = mergeFaceGroups(d.groups.map(g => g.id))
    expect(d.groups).toHaveLength(1)
    expect(d.groups[0].name).toBe('家人')
    d = removeFaceMember('a#0')
    expect(d.groups[0].members.some(m => m.key === 'a#0')).toBe(false)
  })
})
