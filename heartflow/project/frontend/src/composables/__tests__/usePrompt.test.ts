// ============================================================
// usePrompt · 统一输入框契约单测
// ------------------------------------------------------------
// 契约：确定→输入字符串；取消→null；新请求把旧请求按取消结算；
//       PromptDialog 渲染输入框与按钮，Enter 提交；未挂载宿主时回退原生 prompt。
// ============================================================
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import PromptDialog from '../../components/ui/PromptDialog.vue'
import { askPrompt, settlePrompt } from '../usePrompt'

let host: VueWrapper

beforeEach(() => {
  host = mount(PromptDialog, { global: { stubs: { teleport: true } } })
})

afterEach(() => {
  settlePrompt(null)
  host.unmount()
})

describe('usePrompt · 统一输入框契约', () => {
  it('settlePrompt(文本) 让等待中的 Promise 结算为文本', async () => {
    const p = askPrompt('更新最新价', { defaultValue: '12.5' })
    settlePrompt('13.0')
    await expect(p).resolves.toBe('13.0')
  })

  it('settlePrompt(null) 结算为 null；无请求时调用是空操作', async () => {
    const p = askPrompt('名称')
    settlePrompt(null)
    await expect(p).resolves.toBeNull()
    expect(() => settlePrompt('x')).not.toThrow()
  })

  it('同一时刻只保留一个请求：新请求到来时旧请求按取消结算', async () => {
    const p1 = askPrompt('旧请求')
    const p2 = askPrompt('新请求')
    await expect(p1).resolves.toBeNull()
    settlePrompt('ok')
    await expect(p2).resolves.toBe('ok')
  })

  it('PromptDialog 渲染默认值，点「确定」返回输入值', async () => {
    const p = askPrompt('卡片名称', { title: '新建卡片', defaultValue: '默认名' })
    await flushPromises()
    expect(host.text()).toContain('新建卡片')
    expect(host.text()).toContain('卡片名称')
    const input = host.find('input.hf-prompt-input')
    expect(input.exists()).toBe(true)
    expect((input.element as HTMLInputElement).value).toBe('默认名')
    await input.setValue('新名字')
    const ok = host.findAll('button').find((b) => b.text() === '确定')
    expect(ok).toBeTruthy()
    await ok!.trigger('click')
    await expect(p).resolves.toBe('新名字')
    expect(host.find('.hf-modal').exists()).toBe(false)
  })

  it('输入框按 Enter 提交', async () => {
    const p = askPrompt('名称')
    await flushPromises()
    const input = host.find('input.hf-prompt-input')
    await input.setValue('回车提交')
    await input.trigger('keydown.enter')
    await expect(p).resolves.toBe('回车提交')
  })

  it('点「取消」返回 null', async () => {
    const p = askPrompt('名称')
    await flushPromises()
    const cancel = host.findAll('button').find((b) => b.text() === '取消')
    expect(cancel).toBeTruthy()
    await cancel!.trigger('click')
    await expect(p).resolves.toBeNull()
  })
})