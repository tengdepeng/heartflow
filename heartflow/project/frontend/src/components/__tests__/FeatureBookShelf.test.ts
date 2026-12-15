import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import FeatureBookShelf from '../FeatureBookShelf.vue'
import { chaptersOf } from '../../modules/reading/feature-books'

const { push } = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => ({ push }),
}))

describe('FeatureBookShelf', () => {
  it('默认展示 19 本书脊', () => {
    const wrapper = mount(FeatureBookShelf)
    expect(wrapper.findAll('[data-test^="feature-book-photo-"]').length).toBe(10)
    expect(wrapper.findAll('[data-test^="feature-book-tcm-"]').length).toBe(9)
    expect(wrapper.find('[data-test="feature-book-page"]').exists()).toBe(false)
  })

  it('点书翻开后按编号列出全部章节', async () => {
    const wrapper = mount(FeatureBookShelf)
    await wrapper.get('[data-test="feature-book-photo-A"]').trigger('click')
    expect(wrapper.find('[data-test="feature-book-page"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-test="feature-chapter"]').length).toBe(chaptersOf('photo-A').length)
    expect(wrapper.text()).toContain('A1')
  })

  it('点章节跳到对应房间', async () => {
    push.mockClear()
    const wrapper = mount(FeatureBookShelf)
    await wrapper.get('[data-test="feature-book-tcm-T1"]').trigger('click')
    await wrapper.get('[data-test="feature-go-T1-7"]').trigger('click')
    expect(push).toHaveBeenCalledWith('/body-wisdom')
  })

  it('收起书页后回到书架', async () => {
    const wrapper = mount(FeatureBookShelf)
    await wrapper.get('[data-test="feature-book-photo-G"]').trigger('click')
    await wrapper.get('[data-test="feature-book-close"]').trigger('click')
    expect(wrapper.find('[data-test="feature-book-page"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="feature-book-photo-G"]').exists()).toBe(true)
  })
})
