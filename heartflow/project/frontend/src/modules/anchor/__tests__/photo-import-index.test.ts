// A2：目录导入指纹去重与 dry-run 预览
import { describe, expect, it, beforeEach } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import {
  loadPhotoImportIndex,
  photoFileKey,
  previewImport,
  recordPhotoImportKeys,
} from '../photo-import-index'

function folderFile(path: string, size: number): File {
  return { name: path.split('/').pop(), webkitRelativePath: path, size } as unknown as File
}

beforeEach(() => clearAll())

describe('photo-import-index', () => {
  it('指纹含相对路径与字节数，同名不同大小不算重复', () => {
    expect(photoFileKey(folderFile('旅行/a.jpg', 100))).toBe('旅行/a.jpg|100')
    expect(photoFileKey(folderFile('旅行/a.jpg', 101))).not.toBe(photoFileKey(folderFile('旅行/a.jpg', 100)))
  })

  it('dry-run 同时剔除批次内重复与历史已导入项，不写 KV', () => {
    const files = [
      folderFile('旅行/a.jpg', 100),
      folderFile('旅行/a.jpg', 100),
      folderFile('旅行/b.jpg', 200),
    ]
    const first = previewImport(files)
    expect(first).toMatchObject({ total: 3, duplicate: 1, fresh: 2 })
    expect(loadPhotoImportIndex().entries).toHaveLength(0)

    recordPhotoImportKeys(first.keys, '2026-12-01')
    const second = previewImport([...files, folderFile('旅行/c.jpg', 300)])
    expect(second).toMatchObject({ total: 4, duplicate: 3, fresh: 1 })
    expect(second.picked[0].name).toBe('c.jpg')
  })

  it('索引键按指纹去重，重复记录不膨胀', () => {
    recordPhotoImportKeys(['a|1', 'a|1', 'b|2'], '2026-12-01')
    expect(loadPhotoImportIndex().entries.map(e => e.key)).toEqual(['a|1', 'b|2'])
  })
})
