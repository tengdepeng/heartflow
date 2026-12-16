// ============================================================
// 网页剪藏面板测试（bookmarks · clip）
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

/** vi.resetModules() 后必须取同一模块图里的 flush，否则读原始 KV 会拿到防抖前旧值。 */
let flushPanelStorage: () => Promise<void> = async () => {}

const BOOKMARKS_KEY = 'hf:bookmarks_v2'

const SAMPLE_HTML = `<!DOCTYPE html>
<html><head>
  <meta property="og:title" content="深入浅出 TypeScript" />
  <meta property="og:description" content="一份写给前端工程师的 TypeScript 进阶指南" />
  <meta property="og:image" content="https://example.com/cover.png" />
  <meta property="og:type" content="article" />
  <title>深入浅出 TypeScript</title>
</head><body>
  <p>这里是正文内容，介绍类型系统、泛型与装饰器。</p>
</body></html>`

async function mountPanel(kv: Record<string, any> = {}, config?: Record<string, any>) {
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore: kv,
    sessions: [],
    crystals: [],
    ...(config ? { config } : {}),
  }))
  ;(globalThis as any).localStorage = storageMock
  invalidateCache()
  const core = await import('../../engine/storage/core')
  core.invalidateCache()
  const mod = await import('../ClipPanel.vue')
  flushPanelStorage = core.flushStorage
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

/** 点「抓取元信息」 */
async function clickFetch(wrapper: any) {
  await wrapper.findAll('button.hf-btn.hf-btn--primary').find((b: any) => b.text() === '抓取元信息')!.trigger('click')
  await wrapper.vm.$nextTick()
}

/** 若出现「确认抓取」横幅则确认（外部地址需两步，本机地址一步到位） */
async function confirmIfShown(wrapper: any) {
  const btn = wrapper.findAll('button').find((b: any) => b.text() === '确认抓取')
  if (btn) {
    await btn.trigger('click')
    await wrapper.vm.$nextTick()
  }
}

async function readKv() {
  await flushPanelStorage()
  return JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage')).kvStore
}

describe('ClipPanel 网页剪藏', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('渲染面板标题与输入框', async () => {
    const wrapper = await mountPanel({})
    expect(wrapper.text()).toContain('网页剪藏')
    expect(wrapper.find('input.cl-input').exists()).toBe(true)
    expect(wrapper.findAll('button.hf-btn.hf-btn--primary').find(b => b.text() === '抓取元信息')!.attributes('disabled')).toBeDefined()
  })

  it('抓取 URL 元信息并展示预览', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(SAMPLE_HTML, { status: 200, headers: { 'Content-Type': 'text/html' } })))
    const wrapper = await mountPanel({})
    await wrapper.find('input.cl-input').setValue('https://example.com/article')
    await clickFetch(wrapper)
    await confirmIfShown(wrapper)
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('深入浅出 TypeScript')
    expect(wrapper.text()).toContain('文章')
    expect(wrapper.text()).toContain('一份写给前端工程师的 TypeScript 进阶指南')
  })

  it('存入书签架并持久化到 hf:bookmarks_v2', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(SAMPLE_HTML, { status: 200, headers: { 'Content-Type': 'text/html' } })))
    const wrapper = await mountPanel({})
    await wrapper.find('input.cl-input').setValue('example.com/article')
    await clickFetch(wrapper)
    await confirmIfShown(wrapper)
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    await wrapper.findAll('button.hf-btn').find(b => b.text() === '存入书签架')!.trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('已存入书签架')
    const kv = await readKv()
    const bookmarks = kv[BOOKMARKS_KEY]
    expect(bookmarks).toHaveLength(1)
    expect(bookmarks[0].url).toBe('https://example.com/article')
    expect(bookmarks[0].title).toBe('深入浅出 TypeScript')
    expect(bookmarks[0].content_type).toBe('article')
  })

  it('跨域失败时优雅降级提示', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const wrapper = await mountPanel({})
    await wrapper.find('input.cl-input').setValue('https://blocked.example.com')
    await clickFetch(wrapper)
    await confirmIfShown(wrapper)
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('未能读取到元信息')
    expect(wrapper.text()).toContain('（无标题）')
  })

  it('降级结果仍可存入书签（URL 作标题）', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const wrapper = await mountPanel({})
    await wrapper.find('input.cl-input').setValue('https://blocked.example.com')
    await clickFetch(wrapper)
    await confirmIfShown(wrapper)
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    await wrapper.findAll('button.hf-btn').find(b => b.text() === '存入书签架')!.trigger('click')
    await wrapper.vm.$nextTick()

    const kv = await readKv()
    const bookmarks = kv[BOOKMARKS_KEY]
    expect(bookmarks).toHaveLength(1)
    expect(bookmarks[0].url).toBe('https://blocked.example.com')
    expect(bookmarks[0].title).toBe('https://blocked.example.com')
  })
})

// ============================================================
// 第1条·本地私有 · 外部抓取明示确认流程（breeze 范式）
// ⚠️ 这组用例是「确认后必须真正发起请求」的判别力测试：
//    若确认动作清空了待确认标记导致再次回到确认分支 ⇒ 永远抓不到 ⇒ 本组必红。
// ============================================================
describe('ClipPanel · 外部抓取明示确认', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('非本机地址：确认前零请求，且明示目标域名', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountPanel({})
    await wrapper.find('input.cl-input').setValue('https://example.com/article')
    await clickFetch(wrapper)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('example.com')
    expect(wrapper.text()).toContain('确认抓取')
  })

  it('点「确认抓取」后真正发起请求（判别力：确认不能是死循环）', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(SAMPLE_HTML, { status: 200, headers: { 'Content-Type': 'text/html' } }))
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountPanel({})
    await wrapper.find('input.cl-input').setValue('https://example.com/article')
    await clickFetch(wrapper)
    await confirmIfShown(wrapper)
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toContain('example.com')
    expect(wrapper.text()).toContain('深入浅出 TypeScript')
  })

  it('本机地址（127.0.0.1）：单击直接抓取，无确认横幅', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(SAMPLE_HTML, { status: 200, headers: { 'Content-Type': 'text/html' } }))
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountPanel({})
    await wrapper.find('input.cl-input').setValue('http://127.0.0.1:7860/article')
    await clickFetch(wrapper)
    await wrapper.vm.$nextTick()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).not.toContain('确认抓取')
  })

  it('换到另一个主机须重新确认（确认不跨主机复用）', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(SAMPLE_HTML, { status: 200, headers: { 'Content-Type': 'text/html' } }))
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountPanel({})
    await wrapper.find('input.cl-input').setValue('https://a.example.com/x')
    await clickFetch(wrapper)
    await confirmIfShown(wrapper)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // 换成另一主机 → 必须重新明示
    await wrapper.find('input.cl-input').setValue('https://b.example.org/y')
    await clickFetch(wrapper)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('b.example.org')
  })

  it('⚠️ 确认可跨越端口复用？不可：确认 https://A 后抓 https://A:8443 须重新明示', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(SAMPLE_HTML, { status: 200, headers: { 'Content-Type': 'text/html' } }))
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountPanel({})
    await wrapper.find('input.cl-input').setValue('https://example.com/x')
    await clickFetch(wrapper)
    await confirmIfShown(wrapper)
    await wrapper.vm.$nextTick()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // 换到同主机不同端口（= 不同 origin / 不同服务）⇒ 必须重新明示
    await wrapper.find('input.cl-input').setValue('https://example.com:8443/other')
    await clickFetch(wrapper)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('确认抓取')
    expect(wrapper.text()).toContain('https://example.com:8443')
  })

  it('⚠️ 确认可跨越协议复用？不可：确认 https://A 后抓 http://A（明文降级）须重新明示', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(SAMPLE_HTML, { status: 200, headers: { 'Content-Type': 'text/html' } }))
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountPanel({})
    await wrapper.find('input.cl-input').setValue('https://example.com/x')
    await clickFetch(wrapper)
    await confirmIfShown(wrapper)
    await wrapper.vm.$nextTick()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await wrapper.find('input.cl-input').setValue('http://example.com/plain')
    await clickFetch(wrapper)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('确认抓取')
    expect(wrapper.text()).toContain('http://example.com')
  })

  it('修改输入框后，待确认横幅立即作废（不显示陈旧目标）', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountPanel({})
    await wrapper.find('input.cl-input').setValue('https://a.example.com/x')
    await clickFetch(wrapper)
    expect(wrapper.text()).toContain('a.example.com')

    await wrapper.find('input.cl-input').setValue('https://b.example.org/y')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain('确认抓取')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('同意闸关闭 ⇒ 零请求并给出提示', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountPanel({}, { complianceOverride: { allowExternalClipFetch: false } })
    await wrapper.find('input.cl-input').setValue('https://example.com/article')
    await clickFetch(wrapper)
    await wrapper.vm.$nextTick()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('外部网页剪藏已关闭')
  })
})
