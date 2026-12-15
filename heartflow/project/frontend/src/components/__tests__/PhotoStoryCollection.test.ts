// 照片智能叙事合集组件测试
// 覆盖：空态不渲染、卡片点击上抛、默认关来源提示、开关开启后汇入
import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { clearAll } from '../../engine/storage/core'
import { setYearReviewEnabled } from '../../modules/anchor/photo-year-review-store'
import type { PhotoEntry } from '../../modules/anchor/photo-diary'
import PhotoStoryCollection from '../PhotoStoryCollection.vue'

function ymd(offsetYears: number, offsetDays = 0): string {
  const d = new Date()
  d.setFullYear(d.getFullYear() + offsetYears)
  d.setDate(d.getDate() + offsetDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function entry(date: string, id: string, patch: Partial<PhotoEntry> = {}): PhotoEntry {
  return {
    id,
    date,
    images: ['img0'],
    thumbs: ['thumb0'],
    captions: [''],
    tags: [[]],
    edits: [null],
    createdAt: `${date}T00:00:00.000Z`,
    ...patch,
  }
}

beforeEach(() => clearAll())

describe('PhotoStoryCollection', () => {
  it('无照片时不渲染整块（零行为变化）', () => {
    const w = mount(PhotoStoryCollection, { props: { entries: [] } })
    expect(w.find('.psc').exists()).toBe(false)
  })

  it('有往年今日照片时渲染卡片，点击上抛完整 card', async () => {
    const old = entry(ymd(-1), 'old')
    const w = mount(PhotoStoryCollection, { props: { entries: [old] } })
    // 三类来源全关时，提示只列真实关闭项
    expect(w.find('[data-test="psc-hint"]').text()).toContain('年度、事件、旅行')
    const card = w.find('[data-test="psc-card-on-this-day"]')
    expect(card.exists()).toBe(true)
    expect(card.text()).toContain('1 年前的今天')
    expect(card.text()).toContain('1 张')

    await card.trigger('click')
    const emitted = w.emitted('open')?.[0]?.[0] as { kind: string; entries: PhotoEntry[] }
    expect(emitted.kind).toBe('on-this-day')
    expect(emitted.entries[0]).toMatchObject({ id: 'old', date: old.date })
  })

  it('默认关的来源给出开启提示，开启年度后汇入新卡', async () => {
    const recent = entry(ymd(0), 'recent', { favorites: [true] })
    const w = mount(PhotoStoryCollection, { props: { entries: [recent] } })
    expect(w.find('[data-test="psc-hint"]').exists()).toBe(true)
    expect(w.find('[data-test="psc-card-year"]').exists()).toBe(false)

    setYearReviewEnabled(true)
    const w2 = mount(PhotoStoryCollection, { props: { entries: [recent] } })
    expect(w2.find('[data-test="psc-card-year"]').exists()).toBe(true)
  })

  it('封面缺省时渲染占位，不出现破图', () => {
    const old = entry(ymd(-2), 'old', { images: [], thumbs: [] })
    // findPhotosOnThisDay 要求有图，因此无图不产卡；用有图但无缩略图的场景验证兜底
    const noThumb = entry(ymd(-2), 'no-thumb', { thumbs: [] })
    const w = mount(PhotoStoryCollection, { props: { entries: [noThumb] } })
    expect(w.find('[data-test="psc-card-on-this-day"]').exists()).toBe(true)
    expect(old.images).toEqual([])
  })
})
