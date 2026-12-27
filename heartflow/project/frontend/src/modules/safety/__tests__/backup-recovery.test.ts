import { describe, it, expect, beforeEach, vi } from 'vitest'
import { storage, flushStorage } from '../../../engine/storage'
import { useBackupRecovery } from '../backup-recovery'

describe('useBackupRecovery 加密落库与恢复', () => {
  beforeEach(() => {
    storage.clear()
    vi.restoreAllMocks()
  })

  it('createBackup 经 storage.setKV 落库 vault-cipher 密文载荷（非明文）', async () => {
    storage.setKV('hf:config', { theme: 'dark' })
    storage.setKV('hf:note', { text: 'hello' })

    const setSpy = vi.spyOn(storage, 'setKV')
    const { createBackup, getBackupSnapshot } = useBackupRecovery()
    const meta = await createBackup('full', '测试备份', 'test-pass')
    expect(meta).not.toBeNull()

    expect(setSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^hf:backup_/),
      expect.anything(),
    )

    const backupKey = `hf:backup_${meta!.id}`
    const payload = storage.getKV<any>(backupKey, null)
    // 落库的是密文载荷（vault-cipher 形态），不是 {metadata,data} 明文
    expect(payload).not.toBeNull()
    expect(payload.v).toBe(2)
    expect(payload.data).toEqual(expect.any(String)) // base64 密文
    expect(payload.metadata).toBeUndefined() // 明文 metadata 不应直接暴露

    // 正确口令可解密还原
    const snapshot = await getBackupSnapshot(meta!.id, 'test-pass')
    expect(snapshot).not.toBeNull()
    expect(snapshot!.data['hf:config']).toEqual({ theme: 'dark' })
    expect(snapshot!.data['hf:note']).toEqual({ text: 'hello' })
  })

  it('restoreBackup 正确口令还原数据', async () => {
    storage.setKV('hf:config', { theme: 'dark' })
    const { createBackup, restoreBackup } = useBackupRecovery()
    const meta = await createBackup('full', undefined, 'test-pass')
    const backupKey = `hf:backup_${meta!.id}`
    const backupBody = storage.getKV(backupKey, null)

    storage.clear()
    storage.setKV(backupKey, backupBody!)

    const result = await restoreBackup(meta!.id, 'test-pass')
    expect(result.success).toBe(true)
    expect(result.restored).toBeGreaterThan(0)
    expect(storage.getKV('hf:config', null)).toEqual({ theme: 'dark' })
  })

  // 判别力用例：恢复 N 个键必须只触发「一次」整库落盘。
  // 缺陷版（逐键 setKV）每次 setKV 都 loadSchema+saveSchema → N 次整库序列化写盘，
  // 备份含全量 kvStore（可达数百键）时即 O(N×库大小)，会把主线程卡死、
  // 甚至中途超配额留下「半恢复」状态。修复版改为一次性 setKVs 批量落盘 = 1 次写。
  it('restoreBackup 批量恢复：N 键仅一次整库落盘（非逐键 O(N²) 写）', async () => {
    const N = 20
    for (let i = 0; i < N; i++) storage.setKV(`hf:k${i}`, { i })

    const { createBackup, restoreBackup } = useBackupRecovery()
    const meta = await createBackup('full', undefined, 'test-pass')
    const backupKey = `hf:backup_${meta!.id}`
    const backupBody = storage.getKV(backupKey, null)

    storage.clear()
    storage.setKV(backupKey, backupBody!)

    // 统计恢复期间真实整库落盘次数（LocalStorageBackend.save = 一次 setItem）
    const setItemSpy = vi.spyOn(globalThis.localStorage, 'setItem')
    const result = await restoreBackup(meta!.id, 'test-pass')
    // ★ Web 端存储已改为防抖落盘：setKVs 只调用一次 saveSchema，
    //   实际 setItem 延后到 flush。显式 flush 后才可数整库落盘次数。
    await flushStorage()
    const writeCount = setItemSpy.mock.calls.length
    setItemSpy.mockRestore()

    // 数据正确性：N 键全部还原
    expect(result.success).toBe(true)
    expect(result.restored).toBe(N)
    for (let i = 0; i < N; i++) {
      expect(storage.getKV(`hf:k${i}`, null)).toEqual({ i })
    }

    // 关键判别：N 键只落盘 1 次（缺陷版为 N 次）
    expect(writeCount).toBe(1)
  })

  it('restoreBackup 错误口令无法解密', async () => {
    storage.setKV('hf:config', { theme: 'dark' })
    const { createBackup, restoreBackup } = useBackupRecovery()
    const meta = await createBackup('full', undefined, 'test-pass')

    const result = await restoreBackup(meta!.id, 'wrong-pass')
    expect(result.success).toBe(false)
    expect(result.errors.join('')).toContain('备份口令错误')
  })

  it('restoreBackup 开启安全快照时先建回滚点，并可一键回到恢复前数据', async () => {
    storage.setKV('hf:note', 'before')
    const { createBackup, restoreBackup } = useBackupRecovery()
    const meta = await createBackup('full', '旧备份', 'test-pass')
    const backupKey = `hf:backup_${meta!.id}`
    const backupBody = storage.getKV(backupKey, null)

    storage.setKV('hf:note', 'current')
    const result = await restoreBackup(meta!.id, 'test-pass', { createSafetySnapshot: true })
    expect(result.success).toBe(true)
    expect(result.rollbackBackupId).toBeTruthy()
    expect(result.rollbackBackupId).not.toBe(meta!.id)
    expect(storage.getKV('hf:note', null)).toBe('before')

    const rollback = await restoreBackup(result.rollbackBackupId!, 'test-pass')
    expect(rollback.success).toBe(true)
    expect(storage.getKV('hf:note', null)).toBe('current')
    expect(backupBody).toBeTruthy()
  })

  it('restoreBackup 安全快照失败时中止恢复，不裸写业务键', async () => {
    storage.setKV('hf:note', 'before')
    const { createBackup, restoreBackup } = useBackupRecovery()
    const meta = await createBackup('full', '旧备份', 'test-pass')

    storage.setKV('hf:note', 'current')
    const setSpy = vi.spyOn(storage, 'setKV').mockImplementation(() => {
      throw new Error('quota')
    })
    const result = await restoreBackup(meta!.id, 'test-pass', { createSafetySnapshot: true })
    setSpy.mockRestore()
    expect(result.success).toBe(false)
    expect(result.errors.join('')).toContain('恢复前安全快照创建失败')
    expect(storage.getKV('hf:note', null)).toBe('current')
  })

  it('deleteBackup 经 storage.removeKV 移除密文载荷', async () => {
    storage.setKV('hf:config', { n: 1 })
    const { createBackup, deleteBackup } = useBackupRecovery()
    const meta = await createBackup('full', undefined, 'test-pass')
    const backupKey = `hf:backup_${meta!.id}`
    expect(storage.getKV(backupKey, null)).not.toBeNull()

    const ok = deleteBackup(meta!.id)
    expect(ok).toBe(true)
    expect(storage.getKV(backupKey, null)).toBeNull()
  })

  it('cleanupOldBackups 仅保留最近 N 个备份体', async () => {
    storage.setKV('hf:config', { n: 1 })
    const { createBackup, cleanupOldBackups, backups } = useBackupRecovery()
    for (let i = 0; i < 7; i++) {
      await createBackup('full', `b${i}`, 'test-pass')
    }
    expect(backups.value.length).toBe(7)

    cleanupOldBackups(3)
    expect(backups.value.length).toBe(3)

    const remaining = Object.keys(storage.exportAllData().kvStore).filter(k =>
      k.startsWith('hf:backup_'),
    ).length
    expect(remaining).toBe(3)
  })

  it('getBackupSnapshot 错误口令返回 null', async () => {
    storage.setKV('hf:config', { x: 1 })
    const { createBackup, getBackupSnapshot } = useBackupRecovery()
    const meta = await createBackup('full', undefined, 'test-pass')
    const snap = await getBackupSnapshot(meta!.id, 'test-pass')
    expect(snap).not.toBeNull()
    expect(snap!.metadata.id).toBe(meta!.id)
    expect(snap!.data['hf:config']).toEqual({ x: 1 })

    const wrong = await getBackupSnapshot(meta!.id, 'wrong-pass')
    expect(wrong).toBeNull()
  })
})
