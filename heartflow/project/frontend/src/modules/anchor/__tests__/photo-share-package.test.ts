// F2：离线加密共享包——真 AES-GCM 往返、失败零写入、指纹去重追加、KV 只存元信息
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import JSZip from 'jszip'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import {
  DEFAULT_SHARE_PACKAGE,
  DEFAULT_SHARE_PERMISSIONS,
  LEGACY_SHARE_PERMISSIONS,
  describeSharePermissions,
  SHARE_ALGORITHM,
  SHARE_KIND,
  SHARE_MANIFEST_FILE,
  buildSharePackage,
  fingerprintOf,
  loadSharePackage,
  mergeSharePackage,
  normalizeSharePackage,
  parseSharePackage,
  saveSharePackage,
} from '../photo-share-package'

const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='
const PNG = 'data:image/png;base64,iVBORw0KGgo='
const PASSPHRASE = 'correct horse battery staple'
const IMPORTED_AT = '2026-12-01T00:00:00.000Z'

let packageBlob: Blob

beforeAll(async () => {
  packageBlob = await buildSharePackage({
    title: '春日旅行',
    passphrase: PASSPHRASE,
    images: [GIF, PNG],
    captions: ['第一张', '第二张'],
  })
})

beforeEach(() => clearAll())

async function asFile(blob: Blob): Promise<File> {
  return new File([blob], 'share.zip', { type: 'application/zip' })
}

async function repack(blob: Blob, mutate: (zip: JSZip) => void | Promise<void>): Promise<Blob> {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer())
  await mutate(zip)
  return zip.generateAsync({ type: 'blob' })
}

async function readEntry(blob: Blob, name: string): Promise<string> {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer())
  const entry = zip.file(name)
  if (!entry) throw new Error(`missing ${name}`)
  return entry.async('string') as Promise<string>
}

describe('默认关与 fail-soft 归一化', () => {
  it('默认关零写入：读路径不落盘', () => {
    expect(loadSharePackage()).toEqual(DEFAULT_SHARE_PACKAGE)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })

  it('脏 KV：非对象/非数组回落默认，逐项校验、去重、拒绝 dataURL 指纹、深拷贝', () => {
    expect(normalizeSharePackage(null)).toEqual(DEFAULT_SHARE_PACKAGE)
    expect(normalizeSharePackage({ enabled: 1, imports: 'bad' })).toEqual(DEFAULT_SHARE_PACKAGE)

    const dirty = {
      id: 'r1',
      title: '旧导入',
      importedAt: IMPORTED_AT,
      fingerprints: [fingerprintOf(GIF), 'data:image/png;base64,evil', ''],
      count: 2,
    }
    const normalized = normalizeSharePackage({
      enabled: true,
      imports: [dirty, { ...dirty, count: 99 }, { id: 'r2', title: '另一批', importedAt: IMPORTED_AT, fingerprints: ['xyz'] }, null],
    })
    expect(normalized.enabled).toBe(true)
    expect(normalized.imports).toHaveLength(2)
    expect(normalized.imports[0].fingerprints).toEqual([fingerprintOf(GIF)])
    expect(normalized.imports[0].count).toBe(2)
    expect(normalized.imports[1].count).toBe(1)

    normalized.imports[0].fingerprints.push('mutated')
    expect(dirty.fingerprints).toEqual([fingerprintOf(GIF), 'data:image/png;base64,evil', ''])
  })
})

describe('加密共享包构造与解析', () => {
  it('构造→解包逐字节一致；zip 仅两条且零图片明文；manifest 零 dataURL；全程零 fetch', async () => {
    const fetchSpy = typeof globalThis.fetch === 'function' ? vi.spyOn(globalThis, 'fetch') : null
    const parsed = await parseSharePackage(await asFile(packageBlob), PASSPHRASE)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.images).toEqual([GIF, PNG])
    expect(parsed.captions).toEqual(['第一张', '第二张'])
    expect(parsed.manifest).toMatchObject({
      kind: SHARE_KIND,
      version: 1,
      title: '春日旅行',
      count: 2,
      algorithm: SHARE_ALGORITHM,
    })

    const zip = await JSZip.loadAsync(await packageBlob.arrayBuffer())
    expect(Object.keys(zip.files).filter(name => !zip.files[name].dir).sort()).toEqual(['manifest.json', 'payload.json'])
    const manifestText = await readEntry(packageBlob, 'manifest.json')
    const payloadRaw = JSON.parse(await readEntry(packageBlob, 'payload.json')) as Record<string, unknown>
    expect(manifestText).not.toContain('data:image')
    expect(payloadRaw).toMatchObject({ v: 2 })
    expect(typeof payloadRaw.salt).toBe('string')
    expect(typeof payloadRaw.iv).toBe('string')
    expect(typeof payloadRaw.data).toBe('string')
    expect(manifestText + JSON.stringify(payloadRaw)).not.toContain('data:image')
    expect(fetchSpy?.mock.calls.length ?? 0).toBe(0)
    fetchSpy?.mockRestore()
  })

  it('非法 dataURL 跳过并如实调整 count，caption 与保留图同序', async () => {
    const blob = await buildSharePackage({
      title: '过滤测试',
      passphrase: 'pw',
      images: ['oops', GIF],
      captions: ['x', 'y'],
    })
    const parsed = await parseSharePackage(await asFile(blob), 'pw')
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.images).toEqual([GIF])
    expect(parsed.captions).toEqual(['y'])
    expect(parsed.manifest.count).toBe(1)
  })

  it('口令错误 → BAD_PASSPHRASE_OR_TAMPERED', async () => {
    expect(await parseSharePackage(await asFile(packageBlob), 'WRONG')).toEqual({
      ok: false,
      reason: 'BAD_PASSPHRASE_OR_TAMPERED',
    })
    expect(await parseSharePackage(await asFile(packageBlob), '')).toEqual({
      ok: false,
      reason: 'BAD_PASSPHRASE_OR_TAMPERED',
    })
  })

  it('篡改 payload.data 末字节 → BAD_PASSPHRASE_OR_TAMPERED', async () => {
    const tampered = await repack(packageBlob, async zip => {
      const payload = JSON.parse(await readEntry(packageBlob, 'payload.json')) as { data: string }
      payload.data = payload.data.slice(0, -1) + (payload.data.endsWith('A') ? 'B' : 'A')
      zip.file('payload.json', JSON.stringify(payload))
    })
    expect(await parseSharePackage(await asFile(tampered), PASSPHRASE)).toEqual({
      ok: false,
      reason: 'BAD_PASSPHRASE_OR_TAMPERED',
    })
  })

  it('篡改 manifest.kind → BAD_FORMAT', async () => {
    const tampered = await repack(packageBlob, async zip => {
      const manifest = JSON.parse(await readEntry(packageBlob, 'manifest.json')) as Record<string, unknown>
      manifest.kind = 'hacked-kind'
      zip.file('manifest.json', JSON.stringify(manifest))
    })
    expect(await parseSharePackage(await asFile(tampered), PASSPHRASE)).toEqual({
      ok: false,
      reason: 'BAD_FORMAT',
    })
  })

  it('payload 结构坏（缺 data）→ BAD_FORMAT，且多余明文文件一并拒绝', async () => {
    const broken = await repack(packageBlob, zip => {
      zip.file('payload.json', JSON.stringify({ v: 2, salt: 'abc', iv: 'abc' }))
    })
    expect(await parseSharePackage(await asFile(broken), PASSPHRASE)).toEqual({
      ok: false,
      reason: 'BAD_FORMAT',
    })

    const extra = await repack(packageBlob, zip => {
      zip.file('images/0.jpg', 'plain-image-bytes')
    })
    expect(await parseSharePackage(await asFile(extra), PASSPHRASE)).toEqual({
      ok: false,
      reason: 'BAD_FORMAT',
    })
  })
})

describe('追加不覆盖与指纹去重', () => {
  const existing = {
    ...DEFAULT_SHARE_PACKAGE,
    enabled: true,
    imports: [{
      id: 'old',
      title: '旧导入',
      importedAt: IMPORTED_AT,
      fingerprints: [fingerprintOf(GIF)],
      count: 1,
    }],
  }

  it('只追加新图，旧记录不动；重复导入 0 新增；不 mutate 入参', () => {
    const snapshot = JSON.stringify(existing)
    const merged = mergeSharePackage(existing, { images: [GIF, PNG], title: '春日旅行' })
    expect(JSON.stringify(existing)).toBe(snapshot)
    expect(merged.imports).toHaveLength(2)
    expect(merged.imports[0].fingerprints).toEqual([fingerprintOf(PNG)])
    expect(merged.imports[0].count).toBe(1)
    expect(merged.imports[1]).toEqual(existing.imports[0])

    const again = mergeSharePackage(merged, { images: [GIF, PNG], title: '春日旅行' })
    expect(again).toEqual(merged)
    expect(again).not.toBe(merged)
    // 调用方在 0 新增时跳过 save：磁盘仍为空
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })

  it('KV 只存元信息与指纹，不含任何 dataURL / base64；save/load 回读一致', async () => {
    const merged = mergeSharePackage(DEFAULT_SHARE_PACKAGE, { images: [GIF, PNG], title: '春日旅行' })
    const saved = saveSharePackage(merged)
    expect(saved).toEqual(merged)
    expect(loadSharePackage()).toEqual(saved)

    // KV 落盘有 300ms 防抖，读取磁盘快照前显式 flush
    await flushStorage()
    const raw = localStorage.getItem('heartflow:storage') ?? ''
    expect(raw).toContain(fingerprintOf(GIF))
    expect(raw).toContain(fingerprintOf(PNG))
    expect(raw).not.toContain('data:image')
    expect(raw).not.toContain('base64')

    const enabled = saveSharePackage({ ...DEFAULT_SHARE_PACKAGE, enabled: true })
    expect(enabled.enabled).toBe(true)
    expect(loadSharePackage().enabled).toBe(true)
  })
})

describe('F3 · 共享包权限元数据', () => {
  const CUSTOM = { view: true, edit: false, download: true }

  it('新包默认最小授权（只可查看），显式权限随包往返', async () => {
    const minimal = await buildSharePackage({
      title: '默认权限', passphrase: PASSPHRASE, images: [GIF],
      permissions: DEFAULT_SHARE_PERMISSIONS,
    })
    const parsedMinimal = await parseSharePackage(await asFile(minimal), PASSPHRASE)
    expect(parsedMinimal.ok && parsedMinimal.permissions).toEqual(DEFAULT_SHARE_PERMISSIONS)

    const blob = await buildSharePackage({
      title: '带权限', passphrase: PASSPHRASE, images: [GIF], permissions: CUSTOM,
    })
    const manifest = JSON.parse(await readEntry(blob, SHARE_MANIFEST_FILE))
    expect(manifest.permissions).toEqual(CUSTOM)
    const parsed = await parseSharePackage(await asFile(blob), PASSPHRASE)
    expect(parsed.ok && parsed.permissions).toEqual(CUSTOM)
    expect(describeSharePermissions(CUSTOM)).toBe('可见 / 可下载')
  })

  it('旧包无权限元数据仍按历史全权限解释，零行为变化', async () => {
    const parsed = await parseSharePackage(await asFile(packageBlob), PASSPHRASE)
    expect(parsed.ok && parsed.permissions).toEqual(LEGACY_SHARE_PERMISSIONS)
  })

  it('manifest 与 payload 权限不一致 / 单边缺失 / 脏字段一律 BAD_FORMAT', async () => {
    const blob = await buildSharePackage({
      title: '带权限', passphrase: PASSPHRASE, images: [GIF], permissions: CUSTOM,
    })
    const tampered = await repack(blob, async (zip) => {
      const m = JSON.parse(await zip.file(SHARE_MANIFEST_FILE)!.async('string') as string)
      m.permissions.download = false
      zip.file(SHARE_MANIFEST_FILE, JSON.stringify(m))
    })
    expect(await parseSharePackage(await asFile(tampered), PASSPHRASE)).toMatchObject({
      ok: false, reason: 'BAD_FORMAT',
    })

    const oneSide = await repack(blob, async (zip) => {
      const m = JSON.parse(await zip.file(SHARE_MANIFEST_FILE)!.async('string') as string)
      delete m.permissions
      zip.file(SHARE_MANIFEST_FILE, JSON.stringify(m))
    })
    expect(await parseSharePackage(await asFile(oneSide), PASSPHRASE)).toMatchObject({
      ok: false, reason: 'BAD_FORMAT',
    })

    const dirty = await repack(blob, async (zip) => {
      const m = JSON.parse(await zip.file(SHARE_MANIFEST_FILE)!.async('string') as string)
      m.permissions = { view: 'yes' }
      zip.file(SHARE_MANIFEST_FILE, JSON.stringify(m))
    })
    expect(await parseSharePackage(await asFile(dirty), PASSPHRASE)).toMatchObject({
      ok: false, reason: 'BAD_FORMAT',
    })
  })

  it('导入账本逐批记录权限；归一化拒绝脏权限且不泄漏图片', async () => {
    const merged = mergeSharePackage(DEFAULT_SHARE_PACKAGE, {
      images: [GIF], title: '带权限', permissions: CUSTOM,
    })
    expect(merged.imports[0].permissions).toEqual(CUSTOM)
    expect(normalizeSharePackage({
      enabled: true,
      imports: [{
        id: 'r1', title: '脏权限', importedAt: IMPORTED_AT,
        fingerprints: ['fp'], permissions: { view: 1 },
      }],
    }).imports[0].permissions).toBeUndefined()
  })
})
