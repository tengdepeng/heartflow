// ============================================================
// useConfirm · 统一确认框契约单测
// ------------------------------------------------------------
// 契约：确认→true；取消→false；新请求把旧请求按取消结算；ConfirmDialog 渲染并可点按钮结算；
//       未挂载宿主时回退原生 confirm（这里只测宿主在位的站内路径）
// ============================================================
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import ConfirmDialog from '../../components/ui/ConfirmDialog.vue'
import { askConfirm, settleConfirm } from '../useConfirm'

let host: VueWrapper

beforeEach(() => {
  host = mount(ConfirmDialog, { global: { stubs: { teleport: true } } })
})

afterEach(() => {
  settleConfirm(false)
  host.unmount()
})

describe('useConfirm · 统一确认框契约', () => {
  it('settleConfirm(true) 让等待中的 Promise 结算为 true', async () => {
    const p = askConfirm('确定删除？')
    settleConfirm(true)
    await expect(p).resolves.toBe(true)
  })

  it('settleConfirm(false) 结算为 false；无待确认请求时调用是空操作', async () => {
    const p = askConfirm('确定删除？')
    settleConfirm(false)
    await expect(p).resolves.toBe(false)
    expect(() => settleConfirm(true)).not.toThrow()
  })

  it('同一时刻只保留一个请求：新请求到来时旧请求按取消结算', async () => {
    const p1 = askConfirm('旧请求')
    const p2 = askConfirm('新请求')
    await expect(p1).resolves.toBe(false)
    settleConfirm(true)
    await expect(p2).resolves.toBe(true)
  })

  it('ConfirmDialog 渲染标题与消息，点「确定」结算 true', async () => {
    const p = askConfirm('确定清空快照？此操作不可撤销。', { title: '清空快照', danger: true })
    await flushPromises()
    expect(host.text()).toContain('清空快照')
    expect(host.text()).toContain('确定清空快照？此操作不可撤销。')
    const ok = host.findAll('button').find((b) => b.text() === '确定')
    expect(ok).toBeTruthy()
    await ok!.trigger('click')
    await expect(p).resolves.toBe(true)
    expect(host.find('.hf-modal').exists()).toBe(false)
  })

  it('ConfirmDialog 点「取消」结算 false', async () => {
    const p = askConfirm('移入未完成花园？')
    await flushPromises()
    const cancel = host.findAll('button').find((b) => b.text() === '取消')
    expect(cancel).toBeTruthy()
    await cancel!.trigger('click')
    await expect(p).resolves.toBe(false)
  })
})