// 流星菜单共享表现层 · aria 与键盘可达回归（三形态共用本组件）
// 注意：菜单 Teleport 到 body，DOM 不在 wrapper 树内，须用 document 查询 + 原生事件。
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import CompanionMeteorMenu from '../CompanionMeteorMenu.vue'
import { meteorItemsOf } from '../companion-meteor-geometry'

function makeWrapper() {
  const items = meteorItemsOf()
  return mount(CompanionMeteorMenu, {
    props: { open: true, items, center: { x: 100, y: 100 }, firedKey: null },
    attachTo: document.body,
  })
}

describe('CompanionMeteorMenu · aria 与键盘', () => {
  it('容器 role=menu + aria-label，8 项 role=menuitem 且带 name：desc 标签', () => {
    const w = makeWrapper()
    const ring = document.querySelector('.ms-meteor-ring')!
    expect(ring.getAttribute('role')).toBe('menu')
    expect(ring.getAttribute('aria-label')).toBe('幕僚快捷功能')
    const items = [...document.querySelectorAll('.ms-meteor')]
    expect(items).toHaveLength(8)
    for (const item of items) {
      expect(item.getAttribute('role')).toBe('menuitem')
      expect(item.getAttribute('tabindex')).toBe('0')
      expect(item.getAttribute('aria-label')).toMatch(/：/)
    }
    w.unmount()
  })

  it('Enter / Space 触发 select，携带对应菜单项', async () => {
    const w = makeWrapper()
    const first = document.querySelector('.ms-meteor')!
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    first.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    await Promise.resolve()
    const emitted = w.emitted('select') ?? []
    expect(emitted).toHaveLength(2)
    expect(emitted[0][0]).toMatchObject({ key: 'dialogue' })
    w.unmount()
  })

  it('Escape 触发 close（不触发 select）', async () => {
    const w = makeWrapper()
    const layer = document.querySelector('.ms-meteor-layer')!
    layer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await Promise.resolve()
    expect(w.emitted('close')).toHaveLength(1)
    expect(w.emitted('select')).toBeUndefined()
    w.unmount()
  })

  it('关闭且焦点在菜单内时归还触发者', async () => {
    const trigger = document.createElement('button')
    document.body.appendChild(trigger)
    const w = mount(CompanionMeteorMenu, {
      props: { open: true, items: meteorItemsOf(), center: { x: 100, y: 100 }, firedKey: null, trigger },
      attachTo: document.body,
    })
    ;(document.querySelector('.ms-meteor') as HTMLElement).focus()
    expect(document.activeElement?.classList.contains('ms-meteor')).toBe(true)
    await w.setProps({ open: false })
    await Promise.resolve()
    await Promise.resolve()
    expect(document.activeElement).toBe(trigger)
    trigger.remove()
    w.unmount()
  })
})
