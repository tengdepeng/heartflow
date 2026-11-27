// ============================================================
// NaturalLanguageCreate 组件测试
// ============================================================
import { describe, expect, it, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import NaturalLanguageCreate from '../NaturalLanguageCreate.vue'

function freshRouter() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div/>' } }],
  })
  vi.spyOn(router, 'push')
  return router
}

describe('NaturalLanguageCreate', () => {
  beforeEach(async () => {
    ;(globalThis as any).localStorage = createMockStorage()
    const { invalidateCache } = await import('../../engine/storage/core')
    invalidateCache()
  })

  async function setup() {
    const router = freshRouter()
    const wrapper = mount(NaturalLanguageCreate, {
      global: { plugins: [router] },
    })
    return { router, wrapper }
  }

  it('习惯指令：创建并提示前往自律工坊', async () => {
    const { router, wrapper } = await setup()
    await wrapper.find('input').setValue('每天坚持跑步')
    await wrapper.find('.nl-create__btn').trigger('click')
    await nextTick()

    expect(wrapper.text()).toContain('已创建习惯')
    const goto = wrapper.find('.nl-create__goto')
    expect(goto.exists()).toBe(true)

    await goto.trigger('click')
    expect(router.push).toHaveBeenCalledWith('/discipline-workshop')
  })

  it('计划指令：创建并提示前往经略阁', async () => {
    const { router, wrapper } = await setup()
    await wrapper.find('input').setValue('制定计划：季度复盘')
    await wrapper.find('.nl-create__btn').trigger('click')
    await nextTick()

    expect(wrapper.text()).toContain('已创建计划')
    await wrapper.find('.nl-create__goto').trigger('click')
    expect(router.push).toHaveBeenCalledWith('/knowledge')
  })

  it('笔记指令：创建并提示前往思绪书房', async () => {
    const { router, wrapper } = await setup()
    await wrapper.find('input').setValue('记一下刚才的灵感')
    await wrapper.find('.nl-create__btn').trigger('click')
    await nextTick()

    expect(wrapper.text()).toContain('已创建笔记')
    await wrapper.find('.nl-create__goto').trigger('click')
    expect(router.push).toHaveBeenCalledWith('/study')
  })

  it('无法识别指令：提示暂不支持且不出现前往', async () => {
    const { wrapper } = await setup()
    await wrapper.find('input').setValue('随便说点没有意义的话')
    await wrapper.find('.nl-create__btn').trigger('click')
    await nextTick()

    expect(wrapper.text()).toContain('暂不支持')
    expect(wrapper.find('.nl-create__goto').exists()).toBe(false)
  })

  it('compact 模式不渲染标题', async () => {
    const router = freshRouter()
    const wrapper = mount(NaturalLanguageCreate, {
      props: { compact: true },
      global: { plugins: [router] },
    })
    expect(wrapper.find('.nl-create__title').exists()).toBe(false)
  })

  it('T5-2 片段插入：常用片段追加到输入文本尾部且预览随之更新', async () => {
    const { wrapper } = await setup()
    await wrapper.find('input').setValue('记一下：')
    await nextTick()

    const snippetBtn = wrapper.findComponent({ name: 'SnippetInsertButton' })
    expect(snippetBtn.exists()).toBe(true)
    snippetBtn.vm.$emit('insert', '今天读到的一句话')
    await nextTick()

    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('记一下：今天读到的一句话')
    // 原预览/提交逻辑未破坏：插入后仍可提交
    await wrapper.find('.nl-create__btn').trigger('click')
    await nextTick()
    expect(wrapper.text()).toContain('已创建')
  })

  it('T5-5 关联入口：带 id 的创建结果显示「关联」并可打开选择器；unsupported 不显示', async () => {
    const { wrapper } = await setup()
    // 笔记结果带 id ⇒ 关联按钮出现
    await wrapper.find('input').setValue('记一下刚才的灵感')
    await wrapper.find('.nl-create__btn').trigger('click')
    await nextTick()
    const linkBtn = wrapper.find('[data-test="nl-link-open"]')
    expect(linkBtn.exists()).toBe(true)
    await linkBtn.trigger('click')
    await nextTick()
    expect(wrapper.findComponent({ name: 'RecordLinkPicker' }).exists()).toBe(true)

    // 再次创建 unsupported 结果 ⇒ linkFrom=null ⇒ 按钮消失
    await wrapper.find('input').setValue('随便说点没有意义的话')
    await wrapper.find('.nl-create__btn').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="nl-link-open"]').exists()).toBe(false)
  })
})
