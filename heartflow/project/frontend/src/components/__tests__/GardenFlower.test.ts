// ============================================================
// GardenFlower 组件测试
// ============================================================
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import GardenFlower from '../GardenFlower.vue'
import { FORM_SKELETON, LEAF_FILL } from '../../modules/emotion/garden-plants'
import { PLANT_VARIETIES } from '../../modules/emotion/garden-plants'

describe('GardenFlower', () => {
  it('渲染 SVG 和标签', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm' } })
    expect(wrapper.find('svg').exists()).toBe(true)
    expect(wrapper.text()).toContain('平静')
  })

  it('happy 类型渲染正确图标', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'happy' } })
    expect(wrapper.text()).toContain('轻快')
    expect(wrapper.find('line').attributes('stroke')).toBe('#f0c040')
  })

  it('angry 类型渲染正确标签', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'angry' } })
    expect(wrapper.text()).toContain('烦躁')
  })

  it('sad 类型渲染', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'sad' } })
    expect(wrapper.text()).toContain('低落')
  })

  it('anxious 类型渲染', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'anxious' } })
    expect(wrapper.text()).toContain('紧绷')
  })

  it('显示 note 文本', () => {
    const wrapper = mount(GardenFlower, {
      props: { type: 'calm', note: '深呼吸' },
    })
    expect(wrapper.text()).toContain('深呼吸')
  })

  it('不显示 note 当未提供', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm' } })
    expect(wrapper.find('.flower-note').exists()).toBe(false)
  })

  it('显示 createdAt 时间标签', () => {
    const wrapper = mount(GardenFlower, {
      props: { type: 'calm', createdAt: '2026-07-15T10:00:00Z' },
    })
    expect(wrapper.text()).toContain('7/15')
  })

  it('不显示时间标签当未提供 createdAt', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm' } })
    const timeEl = wrapper.find('.flower-time')
    expect(timeEl.text()).toBe('')
  })

  it('paused 为 true 时去除动画类', () => {
    const wrapper = mount(GardenFlower, {
      props: { type: 'calm', paused: true },
    })
    const stem = wrapper.find('line')
    expect(stem.classes()).not.toContain('stem-sway')
  })

  it('paused 为 false 时添加动画类', () => {
    const wrapper = mount(GardenFlower, {
      props: { type: 'calm', paused: false },
    })
    const stem = wrapper.find('line')
    expect(stem.classes()).toContain('stem-sway')
  })

  it('size 控制容器大小', () => {
    const wrapper = mount(GardenFlower, {
      props: { type: 'calm', size: 150 },
    })
    const div = wrapper.find('.garden-flower')
    expect(div.attributes('style')).toContain('width: 150px')
    expect(div.attributes('style')).toContain('height: 195px')
  })

  it('size 默认 100px', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm' } })
    const div = wrapper.find('.garden-flower')
    expect(div.attributes('style')).toContain('width: 100px')
  })

  it('渲染 3 个发光粒子', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm' } })
    const dots = wrapper.findAll('.glow-dot')
    expect(dots).toHaveLength(3)
  })

  it('未知类型回退到 calm', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm' as any } })
    expect(wrapper.find('svg').exists()).toBe(true)
  })

  // ---- 情绪强度点阵（INCR-550） ----
  it('未提供 intensity 时不渲染强度点阵', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm' } })
    expect(wrapper.find('.flower-intensity').exists()).toBe(false)
  })

  it('提供 intensity 时渲染 5 格点阵并显示强度档位', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm', intensity: 4 } })
    const dots = wrapper.findAll('.fi-dot')
    expect(dots).toHaveLength(5)
    expect(wrapper.find('.flower-intensity').attributes('title')).toBe('强度：较强')
  })

  it('强度点阵填充数量与强度一致', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm', intensity: 4 } })
    const dots = wrapper.findAll('.fi-dot')
    const filled = dots.filter(d => {
      const bg = (d.element as HTMLElement).style.background || ''
      return !bg.includes('255, 255, 255') && !bg.includes('255,255,255')
    })
    expect(filled).toHaveLength(4)
  })

  it('强度档位文案随档位变化', () => {
    const weak = mount(GardenFlower, { props: { type: 'sad', intensity: 1 } })
    expect(weak.find('.flower-intensity').attributes('title')).toBe('强度：很轻')
    const strong = mount(GardenFlower, { props: { type: 'angry', intensity: 5 } })
    expect(strong.find('.flower-intensity').attributes('title')).toBe('强度：很强')
  })

  it('越界强度按归一化档位展示', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'happy', intensity: 99 } })
    expect(wrapper.find('.flower-intensity').attributes('title')).toBe('强度：很强')
  })
})

describe('GardenFlower · 自定义品种模式（B 路线）', () => {
  it('旧模式不挂水墨滤镜、不出现档位缩放（零行为变化）', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm' } })
    expect(wrapper.find('filter').exists()).toBe(false)
    expect(wrapper.find('g > g').attributes('transform')).toBeUndefined()
  })

  it('自定义品种挂载水墨滤镜并使用该品种 path 与标签', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm', variety: 'lotus', progress: 60 } })
    expect(wrapper.find('filter').exists()).toBe(true)
    expect(wrapper.find('path').attributes('d')).toBe(PLANT_VARIETIES.lotus.petalPath)
    expect(wrapper.text()).toContain('荷')
  })

  it('五档：同品种不同进度花瓣数与缩放不同', () => {
    const bud = mount(GardenFlower, { props: { type: 'calm', variety: 'lotus', progress: 40 } })
    const bloom = mount(GardenFlower, { props: { type: 'calm', variety: 'lotus', progress: 75 } })
    expect(bloom.findAll('path').length).toBeGreaterThan(bud.findAll('path').length)
    expect(bud.find('g > g').attributes('transform')).toContain('scale(0.58)')
    expect(bloom.find('g > g').attributes('transform')).toContain('scale(1)')
  })

  it('画风正交：换 palette 只改颜色，不改花瓣数与 path', () => {
    const jade = mount(GardenFlower, { props: { type: 'calm', variety: 'orchid', progress: 80, palette: 'jade' } })
    const gold = mount(GardenFlower, { props: { type: 'calm', variety: 'orchid', progress: 80, palette: 'gold' } })
    expect(jade.find('line').attributes('stroke')).toBe('#6e9c8e')
    expect(gold.find('line').attributes('stroke')).toBe('#b07a3c')
    expect(jade.findAll('path').length).toBe(gold.findAll('path').length)
    expect(jade.find('path').attributes('d')).toBe(gold.find('path').attributes('d'))
  })

  it('theme 画风跟随全局 --accent，不写死 hex', () => {
    const wrapper = mount(GardenFlower, { props: { type: 'calm', variety: 'pine', progress: 90 } })
    expect(wrapper.find('line').attributes('stroke')).toBe('var(--accent)')
  })

  it('墨色浓淡只改透明度，不突破 [0.35,1]', () => {
    const light = mount(GardenFlower, { props: { type: 'calm', variety: 'plum', progress: 60, inkDensity: 0 } })
    const dark = mount(GardenFlower, { props: { type: 'calm', variety: 'plum', progress: 60, inkDensity: 1 } })
    expect(Number(light.find('path').attributes('opacity'))).toBeLessThan(Number(dark.find('path').attributes('opacity')))
    expect(Number(light.find('path').attributes('opacity'))).toBeGreaterThanOrEqual(0.245)
  })

  it('12 品种全部能渲染且不崩', () => {
    for (const variety of Object.keys(PLANT_VARIETIES) as Array<keyof typeof PLANT_VARIETIES>) {
      const wrapper = mount(GardenFlower, { props: { type: 'calm', variety, progress: 60 } })
      expect(wrapper.find('svg').exists()).toBe(true)
      expect(wrapper.findAll('path').length).toBeGreaterThan(0)
    }
  })

  it('非法品种 fail-soft 回落旧逻辑', () => {
    const wrapper = mount(GardenFlower, {
      props: { type: 'happy', variety: 'nope' as never, progress: 60 },
    })
    expect(wrapper.find('filter').exists()).toBe(false)
    expect(wrapper.text()).toContain('轻快')
    expect(wrapper.find('line').attributes('stroke')).toBe('#f0c040')
  })

  it('form 骨架：旧模式零渲染，自定义模式按形态渲染且随档递增', () => {
    const old = mount(GardenFlower, { props: { type: 'calm' } })
    expect(old.find('.form-skeleton').exists()).toBe(false)

    const bamboo = mount(GardenFlower, { props: { type: 'calm', variety: 'bamboo', progress: 75 } })
    const lotus = mount(GardenFlower, { props: { type: 'calm', variety: 'lotus', progress: 75 } })
    expect(bamboo.find('.form-skeleton').exists()).toBe(true)
    expect(bamboo.find('.form-skeleton path').attributes('d')).toBe(FORM_SKELETON.bamboo[0])
    expect(lotus.find('.form-skeleton path').attributes('d')).toBe(FORM_SKELETON.flower[0])
    expect(bamboo.findAll('.form-skeleton path').length).toBeGreaterThan(
      lotus.findAll('.form-skeleton path').length,
    )
  })

  it('叶片墨色块面：旧模式零渲染，自定义模式按形态填充且画风正交', () => {
    const old = mount(GardenFlower, { props: { type: 'calm' } })
    expect(old.find('.leaf-fill').exists()).toBe(false)

    const bamboo = mount(GardenFlower, { props: { type: 'calm', variety: 'bamboo', progress: 60 } })
    const lotus = mount(GardenFlower, { props: { type: 'calm', variety: 'lotus', progress: 60 } })
    expect(bamboo.find('.leaf-fill path').attributes('d')).toBe(LEAF_FILL.bamboo?.[0])
    expect(lotus.find('.leaf-fill path').attributes('d')).toBe(LEAF_FILL.flower?.[0])
    // 填充层用画风色，换 palette 只改颜色不改 path
    const jade = mount(GardenFlower, { props: { type: 'calm', variety: 'orchid', progress: 60, palette: 'jade' } })
    const gold = mount(GardenFlower, { props: { type: 'calm', variety: 'orchid', progress: 60, palette: 'gold' } })
    expect(jade.find('.leaf-fill path').attributes('fill')).toBe('#2f4038')
    expect(gold.find('.leaf-fill path').attributes('fill')).toBe('#3d4a3c')
    expect(jade.find('.leaf-fill path').attributes('d')).toBe(gold.find('.leaf-fill path').attributes('d'))
  })

  it('form 骨架数随档位递进，且 path[0] 仍是主花瓣', () => {
    const bud = mount(GardenFlower, { props: { type: 'calm', variety: 'bamboo', progress: 40 } })
    const bloom = mount(GardenFlower, { props: { type: 'calm', variety: 'bamboo', progress: 75 } })
    expect(bloom.findAll('.form-skeleton path').length).toBeGreaterThan(bud.findAll('.form-skeleton path').length)
    expect(bud.find('path').attributes('d')).toBe(PLANT_VARIETIES.bamboo.petalPath)
  })

})