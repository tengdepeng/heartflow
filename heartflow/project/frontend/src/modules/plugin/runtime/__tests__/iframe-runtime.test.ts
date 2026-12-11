// ============================================================
// 插件运行时 · iframe sandbox + 白名单桥单测
// ============================================================
import { describe, expect, it, vi, afterEach } from 'vitest'
import { createIframeHost } from '../iframe-host'
import { createApiBroker, scopedKey, pluginKeyPrefix } from '../api-broker'
import type { PluginRequestHandler } from '../types'

afterEach(() => {
  document.body.innerHTML = ''
})

function dispatch(source: Window | null, data: unknown): void {
  const event = new MessageEvent('message', { data, source: source as any })
  window.dispatchEvent(event)
}

async function flush(): Promise<void> {
  await new Promise(r => setTimeout(r, 0))
}

describe('iframe-host 容器安全基线', () => {
  it('iframe 只有 allow-scripts，绝不带 allow-same-origin，且 srcdoc 内含 CSP', () => {
    const host = createIframeHost({
      pluginId: 'p1',
      code: 'window.HF.log("hi")',
      requestHandler: vi.fn(),
    })
    expect(host.iframe.getAttribute('sandbox')).toBe('allow-scripts')
    expect(host.iframe.getAttribute('sandbox')).not.toContain('allow-same-origin')
    expect(host.iframe.srcdoc).toContain("default-src 'none'")
    expect(host.iframe.srcdoc).toContain("script-src 'unsafe-inline'")
    host.destroy()
  })

  it('拒绝伪造来源的消息，只接受来自自身 iframe.contentWindow 的请求', async () => {
    const handler = vi.fn(() => 'ok') as PluginRequestHandler
    const host = createIframeHost({
      pluginId: 'p2',
      code: '',
      requestHandler: handler,
    })
    const id = 'fake-1'
    dispatch(window, { __hf: true, id, method: 'getContext', args: [] })
    await flush()
    expect(handler).not.toHaveBeenCalled()

    dispatch(host.iframe.contentWindow, { __hf: true, id, method: 'getContext', args: [] })
    await flush()
    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler).toHaveBeenCalledWith('getContext', [])
    host.destroy()
  })

  it('事件只派发 manifest 声明过的 hook，destroy 后不再接受消息', async () => {
    const host = createIframeHost({
      pluginId: 'p3',
      code: '',
      requestHandler: vi.fn(),
      allowedEvents: ['focusComplete'],
    })
    const post = vi.spyOn(host.iframe.contentWindow!, 'postMessage')
    host.sendEvent('focusComplete', { n: 1 })
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ __hf: true, type: 'event', event: 'focusComplete' }),
      '*',
    )
    host.sendEvent('notDeclared', {})
    expect(post).toHaveBeenCalledTimes(1)

    host.destroy()
    expect(document.body.contains(host.iframe)).toBe(false)
    dispatch(host.iframe.contentWindow, { __hf: true, type: 'ready' })
    await flush()
    expect(post).toHaveBeenCalledTimes(1)
  })
})

describe('api-broker 权限与命名空间', () => {
  it('按方法要求逐项权限，拒绝时写审计且不触碰存储', async () => {
    const getKV = vi.fn((_key: string, _fallback: unknown) => 'secret') as unknown as <T>(key: string, fallback: T) => T
    const audit = vi.fn()
    const handler = createApiBroker({
      pluginId: 'p4',
      hasPermission: () => false,
      getKV,
      setKV: vi.fn(),
      audit,
    })
    await expect(handler('getKV', ['x'])).rejects.toThrow('权限不足')
    expect(getKV).not.toHaveBeenCalled()
    expect(audit).toHaveBeenCalledWith('getKV', false, expect.stringContaining('read:history'))
  })

  it('所有 KV 访问被限制在插件命名空间内', async () => {
    const getKV = vi.fn((_key: string, _fallback: unknown) => null) as unknown as <T>(key: string, fallback: T) => T
    const setKV = vi.fn()
    const handler = createApiBroker({
      pluginId: 'p5',
      hasPermission: () => true,
      getKV,
      setKV,
    })
    await handler('getKV', ['mine'])
    expect(getKV).toHaveBeenCalledWith('hf:plugin:p5:mine', null)
    await handler('setKV', ['mine', { a: 1 }])
    expect(setKV).toHaveBeenCalledWith('hf:plugin:p5:mine', { a: 1 })
    expect(() => scopedKey('p5', '../other')).toThrow('禁止跨命名空间访问')
    expect(pluginKeyPrefix('p5')).toBe('hf:plugin:p5:')
  })

  it('log 无需权限即可用，未知方法仍被拒', async () => {
    const handler = createApiBroker({
      pluginId: 'p7',
      hasPermission: () => false,
      getKV: vi.fn() as any,
      setKV: vi.fn(),
    })
    expect(await handler('log', ['hello'])).toBe(true)
    await expect(handler('fetch' as any, ['http://x'])).rejects.toThrow('未知插件 API')
  })

  it('能力调用只走宿主注入的门控，插件拿不到 kernel 引用', async () => {
    const invoke = vi.fn(() => ({ ok: true }))
    const handler = createApiBroker({
      pluginId: 'p6',
      hasPermission: () => true,
      getKV: vi.fn(),
      setKV: vi.fn(),
      invokeCapability: invoke,
    })
    expect(await handler('capability', ['start-focus', { duration: 5 }])).toEqual({ ok: true })
    expect(invoke).toHaveBeenCalledWith('p6', 'start-focus', { duration: 5 })
  })
})
