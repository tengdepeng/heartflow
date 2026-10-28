// ============================================================
// 宪法第1条（本地私有）· Breeze TTS 2 本地边界守卫回归
// ------------------------------------------------------------
// 为什么必须有本文件：宪法合规闸门（constitution-compliance.test.ts 第1条）
// 是**纯文本扫描** —— 只要文件进了 SANCTIONED_NETWORK_FILES，即使守卫被删掉
// 它也照样绿（假绿）。本文件盯着**守卫本身**：
//   端点非本地 ⇒ 绝不发起请求（fail-closed）；端点本地 ⇒ 正常发起（阳性对照）。
// 若有人删掉 speak() 里的 isLocalBoundaryUrl 硬校验，第一条会立刻报红。
//
// 攻击面：
//   1. 公网/任意远端端点 ⇒ fetch 一次都不该发生（仅降级到系统语音）
//   2. 127.0.0.1 / localhost 私有段 ⇒ 请求正常发出（守卫不过度拦截）
//   3. 0.0.0.0 一律拒绝（isLocalBoundaryUrl 的既有口径）
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { BreezeTTS2Provider } from './breeze-tts2-provider'

const LOCAL_OK = 'http://127.0.0.1:7860'
const REMOTE = 'https://evil.example.com'

function makeProvider(endpoint: string): BreezeTTS2Provider {
  const p = new BreezeTTS2Provider()
  p.configure({ endpoint, instruction: '', cfgScale: 4 })
  return p
}

describe('BreezeTTS2Provider · 宪法第1条 本地边界守卫', () => {
  let fetchSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    // 记录型 fetch 桩：只记录调用，返回最小可用响应（下游失败会被 speak 内部 catch 兜住）
    fetchSpy = vi.fn(async (_url: string) => ({
      ok: true,
      body: { getReader: () => ({ read: async () => ({ done: true, value: undefined }) }) },
    }))
    vi.stubGlobal('fetch', fetchSpy)
    // 让降级路径安全返回：无 speechSynthesis ⇒ WebSpeechTtsProvider.speak 直接 return false，不抛错
    vi.stubGlobal('speechSynthesis', undefined)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('非本地端点 ⇒ 绝不发起请求（fail-closed），不向公网外发一字', async () => {
    makeProvider(REMOTE).speak('测试文本')
    await new Promise((r) => setTimeout(r, 20))
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('0.0.0.0 一律拒绝（非本地边界）', async () => {
    makeProvider('http://0.0.0.0:7860').speak('测试文本')
    await new Promise((r) => setTimeout(r, 20))
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('本地端点 127.0.0.1 ⇒ 正常发起请求（阳性对照，守卫不过度拦截）', async () => {
    makeProvider(LOCAL_OK).speak('测试文本')
    await new Promise((r) => setTimeout(r, 20))
    expect(fetchSpy).toHaveBeenCalled()
    expect(String(fetchSpy.mock.calls[0][0])).toContain('127.0.0.1')
  })

  it('localhost 主机名同样放行', async () => {
    makeProvider('http://localhost:7860').speak('测试文本')
    await new Promise((r) => setTimeout(r, 20))
    expect(fetchSpy).toHaveBeenCalled()
    expect(String(fetchSpy.mock.calls[0][0])).toContain('localhost')
  })
})
