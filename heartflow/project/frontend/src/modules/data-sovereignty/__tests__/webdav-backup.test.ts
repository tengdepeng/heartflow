// ============================================================
// WebDAV 可选备份测试
// 重点：默认关零出网、配置门禁、只传密文、成功/失败路径。
// mock storage / safeInvoke / sync，不触碰真实 Tauri / 网络。
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest'

const h = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  invokeCalls: [] as Array<{ cmd: string; args: any }>,
  invokeResult: { success: true, data: { ok: true, status: 201, bytes: 1234, uploaded_at: '2026-12-17T00:00:00Z' } } as any,
  buildSnapshotCalls: 0,
}))

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (h.store.has(k) ? h.store.get(k) : d),
    setKV: (k: string, v: unknown) => void h.store.set(k, v),
    removeKV: (k: string) => void h.store.delete(k),
  },
}))

vi.mock('../../../engine/tauri-bridge', () => ({
  safeInvoke: async (cmd: string, args: any) => {
    h.invokeCalls.push({ cmd, args })
    return h.invokeResult
  },
}))

vi.mock('../../external-room/sync', () => ({
  buildSnapshot: async (pass: string, device: string) => {
    h.buildSnapshotCalls++
    return {
      appId: 'heartflow', format: 'sync-v1',
      syncedAt: '2026-12-17T08:30:00.000Z', device,
      ciphertext: { v: 2, salt: 's', iv: 'i', data: `encrypted:${pass}` },
    }
  },
  serializeSnapshot: (p: any) => JSON.stringify(p),
}))

import {
  getWebDavConfig,
  setWebDavEnabled,
  saveWebDavConfig,
  hasRequiredConfig,
  uploadEncryptedBackup,
  clearWebDavConfig,
} from '../webdav-backup'

function reset(): void {
  h.store.clear()
  h.invokeCalls.length = 0
  h.buildSnapshotCalls = 0
  h.invokeResult = { success: true, data: { ok: true, status: 201, bytes: 1234, uploaded_at: '2026-12-17T00:00:00Z' } }
}

describe('WebDAV 可选备份', () => {
  beforeEach(reset)

  it('默认关闭：getWebDavConfig 全部为安全缺省值', () => {
    const c = getWebDavConfig()
    expect(c.enabled).toBe(false)
    expect(c.url).toBe('')
    expect(c.username).toBe('')
    expect(c.lastAt).toBeNull()
    expect(c.lastError).toBeNull()
  })

  it('默认关时 uploadEncryptedBackup 不发任何请求', async () => {
    const r = await uploadEncryptedBackup()
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toBe('disabled')
    expect(h.invokeCalls.length).toBe(0)
    expect(h.buildSnapshotCalls).toBe(0)
  })

  it('开关开但配置不全：仍不发请求', async () => {
    setWebDavEnabled(true)
    saveWebDavConfig({ url: 'https://dav.example.com/' })
    expect(hasRequiredConfig(getWebDavConfig())).toBe(false)
    const r = await uploadEncryptedBackup()
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toBe('incomplete')
    expect(h.invokeCalls.length).toBe(0)
  })

  it('配置齐全后上传：调用 cmd_webdav_put 且只传密文', async () => {
    setWebDavEnabled(true)
    saveWebDavConfig({
      url: 'https://dav.example.com/heartflow/',
      username: 'u', password: 'p', syncPassphrase: 'secret',
    })
    const r = await uploadEncryptedBackup('test-device')
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.status).toBe(201)
      expect(r.bytes).toBe(1234)
    }
    expect(h.invokeCalls.length).toBe(1)
    expect(h.invokeCalls[0].cmd).toBe('cmd_webdav_put')
    const args = h.invokeCalls[0].args
    expect(args.url).toBe('https://dav.example.com/heartflow/')
    expect(args.username).toBe('u')
    expect(args.password).toBe('p')
    // 上传内容必须是序列化快照（sync-v1 + 密文），不含明文口令以外的可读数据
    const body = JSON.parse(args.content)
    expect(body.format).toBe('sync-v1')
    expect(body.ciphertext.data).toContain('encrypted:secret')
    expect(body.device).toBe('test-device')
    // 成功后清除上次错误、记录时间
    expect(getWebDavConfig().lastError).toBeNull()
    expect(getWebDavConfig().lastAt).not.toBeNull()
  })

  it('上传失败：写入 lastError 并返回 network', async () => {
    setWebDavEnabled(true)
    saveWebDavConfig({ url: 'https://dav.example.com/', username: 'u', password: 'p', syncPassphrase: 's' })
    h.invokeResult = { success: false, error: 'WebDAV 上传失败：连接超时' }
    const r = await uploadEncryptedBackup()
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.reason).toBe('network')
      expect(r.message).toContain('连接超时')
    }
    expect(getWebDavConfig().lastError).toContain('连接超时')
  })

  it('非 Tauri 环境：safeInvoke 失败归因 not-tauri', async () => {
    setWebDavEnabled(true)
    saveWebDavConfig({ url: 'https://dav.example.com/', username: 'u', password: 'p', syncPassphrase: 's' })
    h.invokeResult = { success: false, error: 'Not running in Tauri environment' }
    const r = await uploadEncryptedBackup()
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toBe('not-tauri')
  })

  it('clearWebDavConfig 清空所有本地配置（含口令）', () => {
    setWebDavEnabled(true)
    saveWebDavConfig({ url: 'u', username: 'n', password: 'pw', syncPassphrase: 'sp' })
    clearWebDavConfig()
    const c = getWebDavConfig()
    expect(c.enabled).toBe(false)
    expect(c.url).toBe('')
    expect(c.password).toBe('')
    expect(c.syncPassphrase).toBe('')
  })
})
