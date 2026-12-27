// ============================================================
// 书架 API 层 Web 降级测试
// 验证 safeInvoke 在断环后的本地降级仍工作，且 Tauri 真实错误不被吞掉。
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockInvoke = vi.fn()
const mockGetInvoke = vi.fn()
const mockHandleLibCommand = vi.fn()

vi.mock('../../tauri-invoke', () => ({
  getTauriInvoke: () => mockGetInvoke(),
}))

vi.mock('../local-backend', () => ({
  handleLibCommand: (...a: unknown[]) => (mockHandleLibCommand as any)(...a),
}))

import { listCollections } from '../api'

const WEB_ERR = 'Not running in Tauri environment'

beforeEach(() => {
  mockInvoke.mockReset()
  mockGetInvoke.mockReset()
  mockHandleLibCommand.mockReset()
})

describe('书架 API · libInvoke 降级', () => {
  it('Tauri 下成功：透传原生结果，不调用本地后端', async () => {
    mockGetInvoke.mockResolvedValue(mockInvoke)
    mockInvoke.mockResolvedValue('[]')
    const r = await listCollections()
    expect(r.success).toBe(true)
    expect(r.data).toEqual([])
    expect(mockHandleLibCommand).not.toHaveBeenCalled()
  })

  it('Web 无 runtime：降级到本地 KV 后端', async () => {
    mockGetInvoke.mockResolvedValue(null)
    mockHandleLibCommand.mockReturnValue({ success: true, data: '[]' })
    const r = await listCollections()
    expect(r.success).toBe(true)
    expect(mockHandleLibCommand).toHaveBeenCalledWith('cmd_lib_list_collections', undefined)
  })

  it('Tauri 下真实命令错误：原样返回，不吞成降级', async () => {
    mockGetInvoke.mockResolvedValue(mockInvoke)
    mockInvoke.mockRejectedValue(new Error('database locked'))
    const r = await listCollections()
    expect(r.success).toBe(false)
    expect(r.error).toBe('database locked')
    expect(mockHandleLibCommand).not.toHaveBeenCalled()
  })

  it('本地后端也不认识该命令：返回原始 runtime 错误', async () => {
    mockGetInvoke.mockResolvedValue(null)
    mockHandleLibCommand.mockReturnValue(null)
    const r = await listCollections()
    expect(r.success).toBe(false)
    expect(r.error).toBe(WEB_ERR)
  })
})