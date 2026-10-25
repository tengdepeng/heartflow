import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import StrokeOrderPlayer from './StrokeOrderPlayer.vue'
import { getStrokeData } from '../modules/hanzi/stroke-data'

// 第04类借鉴点⑤「笔顺动画 / 逐笔描红」组件单测
// 覆盖：有数据渲染、无数据态、播放计数推进
const HAS_CHAR = '中' // hanzi-strokes.json 已收录
const NODATA_CHAR = 'A' // 不在词典笔画子集，应走无数据分支

describe('StrokeOrderPlayer', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('有笔顺数据时渲染 SVG 与逐笔路径', () => {
    const data = getStrokeData(HAS_CHAR)
    expect(data).toBeDefined()
    const n = data!.strokes.length

    const wrapper = mount(StrokeOrderPlayer, { props: { char: HAS_CHAR } })

    // SVG 画布存在，且每笔有轮廓(ghost)与描红(ink)两条 path
    expect(wrapper.find('svg.sop-svg').exists()).toBe(true)
    expect(wrapper.findAll('path.sop-ghost')).toHaveLength(n)
    expect(wrapper.findAll('path.sop-ink')).toHaveLength(n)
    // 初始未播放，计数 0 / N
    expect(wrapper.find('.sop-count').text()).toBe(`0 / ${n} 画`)
    // 不应出现无数据提示
    expect(wrapper.find('.sop-none').exists()).toBe(false)
  })

  it('词典未收录字显示无数据提示', () => {
    expect(getStrokeData(NODATA_CHAR)).toBeUndefined()

    const wrapper = mount(StrokeOrderPlayer, { props: { char: NODATA_CHAR } })
    expect(wrapper.find('svg.sop-svg').exists()).toBe(true)
    expect(wrapper.find('.sop-none').exists()).toBe(true)
    expect(wrapper.find('.sop-none').text()).toContain('暂无笔顺数据')
    // 无笔画 → 不渲染描红路径，不显计数条
    expect(wrapper.findAll('path.sop-ink')).toHaveLength(0)
    expect(wrapper.find('.sop-count').exists()).toBe(false)
  })

  it('播放时逐笔计数推进并在末笔停止', async () => {
    const n = getStrokeData(HAS_CHAR)!.strokes.length
    const wrapper = mount(StrokeOrderPlayer, { props: { char: HAS_CHAR, speed: 10 } })

    // @vue/test-utils 暴露 defineExpose 出的方法/状态
    const vm = wrapper.vm as unknown as {
      playing: boolean
      activeIndex: number
      start: () => void
    }

    vm.start()
    await flushPromises()

    // 首笔已激活、正在播放
    expect(vm.playing).toBe(true)
    expect(vm.activeIndex).toBe(0)
    expect(wrapper.find('.sop-count').text()).toBe(`1 / ${n} 画`)

    // 推进 N 个间隔（每画一个 timer），覆盖全部笔画
    vi.advanceTimersByTime(10 * n + 50)
    await flushPromises()

    // 末笔结束 → 计数满、停止播放
    expect(vm.playing).toBe(false)
    expect(vm.activeIndex).toBe(n - 1)
    expect(wrapper.find('.sop-count').text()).toBe(`${n} / ${n} 画`)
  })

  it('重播可重置并再次播放', async () => {
    const n = getStrokeData(HAS_CHAR)!.strokes.length
    const wrapper = mount(StrokeOrderPlayer, { props: { char: HAS_CHAR, speed: 10 } })
    const vm = wrapper.vm as unknown as { playing: boolean; start: () => void; replay: () => void }

    vm.start()
    await flushPromises()
    expect(vm.playing).toBe(true)

    vm.replay()
    await flushPromises()
    expect(vm.playing).toBe(true)
    expect(wrapper.find('.sop-count').text()).toBe(`1 / ${n} 画`)
  })
})
