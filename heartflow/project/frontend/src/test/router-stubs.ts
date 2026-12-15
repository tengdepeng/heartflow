// 测试用 router-link / router-view 替身。
// 关键点：必须用渲染函数（h）而不是 template 字符串 —— Vitest 跑的是 runtime-only Vue，
// template 字符串无法编译，会退化成 "Invalid vnode type: undefined" / 组件解析失败。
import { defineComponent, h } from 'vue'

export const RouterLinkStub = defineComponent({
  name: 'RouterLink',
  props: {
    to: { type: [String, Object], default: '/' },
    custom: { type: Boolean, default: false },
    replace: { type: Boolean, default: false },
  },
  setup(_props, { slots }) {
    return () => h('a', { href: '#' }, slots.default ? slots.default() : [])
  },
})

export const RouterViewStub = defineComponent({
  name: 'RouterView',
  setup(_props, { slots }) {
    return () => h('div', {}, slots.default ? slots.default() : [])
  },
})