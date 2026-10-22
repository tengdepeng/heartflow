// ============================================================
// StarChart 组件测试
//
// 判别力：断言**真实交互后的状态变化**，不是只断言"渲染成功"。
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import StarChart from '../StarChart.vue'

async function mountChart() {
  const w = mount(StarChart)
  await w.vm.$nextTick()
  return w
}

function stars(w: any) {
  return w.findAll('.sc-star')
}

function metaText(w: any): string {
  return w.find('[data-test="sc-meta"]').text()
}

describe('星盘渲染', () => {
  it('画出星官点，且坐标均为有效数值', async () => {
    const w = await mountChart()
    const pts = stars(w)
    expect(pts.length).toBeGreaterThan(0)
    for (const p of pts) {
      const cx = Number(p.attributes('cx'))
      const cy = Number(p.attributes('cy'))
      expect(Number.isFinite(cx)).toBe(true)
      expect(Number.isFinite(cy)).toBe(true)
      expect(cx).toBeGreaterThanOrEqual(0)
      expect(cx).toBeLessThanOrEqual(320)
    }
  })

  it('视场元信息随参数变化（不是写死的文案）', async () => {
    const w = await mountChart()
    const before = metaText(w)
    const fov = w.find('[data-test="sc-fov"]')
    await fov.setValue('60')
    await w.vm.$nextTick()
    expect(metaText(w)).not.toBe(before)
  })

  it('缩小视角 → 视场内星官变少（投影真的响应 fov）', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-fov"]').setValue('180')
    await w.vm.$nextTick()
    const wide = stars(w).length
    await w.find('[data-test="sc-fov"]').setValue('40')
    await w.vm.$nextTick()
    const narrow = stars(w).length
    expect(narrow).toBeLessThan(wide)
  })

  it('旋转视场中心 → 星官点位置发生变化', async () => {
    const w = await mountChart()
    const before = stars(w).map((p: any) => `${p.attributes('cx')},${p.attributes('cy')}`).join('|')
    const ra = w.find('[data-test="sc-ra"]')
    await ra.setValue('18')
    await w.vm.$nextTick()
    const after = stars(w).map((p: any) => `${p.attributes('cx')},${p.attributes('cy')}`).join('|')
    expect(after).not.toBe(before)
  })

  it('按钮微调与复位生效', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-nudge-e"]').trigger('click')
    await w.vm.$nextTick()
    const moved = w.find('[data-test="sc-meta"]').text()
    await w.find('[data-test="sc-nudge-w"]').trigger('click')
    await w.find('[data-test="sc-nudge-w"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-meta"]').text()).not.toBe(moved)

    await w.find('[data-test="sc-reset"]').trigger('click')
    await w.vm.$nextTick()
    expect((w.find('[data-test="sc-ra"]').element as HTMLInputElement).value).toBe('12')
    expect((w.find('[data-test="sc-fov"]').element as HTMLInputElement).value).toBe('120')
  })

  it('经度回绕：23.9h 再 +1h 应回到 0.9h 而非 24.9', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-ra"]').setValue('23.9')
    await w.vm.$nextTick()
    await w.find('[data-test="sc-nudge-e"]').trigger('click')
    await w.vm.$nextTick()
    const v = Number((w.find('[data-test="sc-ra"]').element as HTMLInputElement).value)
    expect(v).toBeGreaterThanOrEqual(0)
    expect(v).toBeLessThan(24)
    expect(v).toBeCloseTo(0.9, 1)
  })

  it('切换宿界连线 / 参考圈真的改变 DOM', async () => {
    const w = await mountChart()
    expect(w.findAll('.sc-link path').length).toBeGreaterThan(0)
    await w.find('[data-test="sc-toggle-link"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.sc-link path')).toHaveLength(0)
    // 再开回来
    await w.find('[data-test="sc-toggle-link"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.sc-link path').length).toBeGreaterThan(0)

    await w.find('[data-test="sc-toggle-grid"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.sc-grid path')).toHaveLength(0)
  })
})

describe('点选与详情', () => {
  it('点星官 → 就地展开详情（不弹窗），含高度角/方位角/角距', async () => {
    const w = await mountChart()
    expect(w.find('[data-test="sc-detail"]').exists()).toBe(false)
    await stars(w)[0].trigger('click')
    await w.vm.$nextTick()
    const d = w.find('[data-test="sc-detail"]')
    expect(d.exists()).toBe(true)
    const txt = d.text()
    expect(txt).toContain('高度角')
    expect(txt).toContain('方位角')
    expect(txt).toContain('角距')
  })

  it('再次点同一颗 → 详情收起（可切换）', async () => {
    const w = await mountChart()
    const s = stars(w)[0]
    await s.trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-detail"]').exists()).toBe(true)
    await s.trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-detail"]').exists()).toBe(false)
  })

  it('详情里的星名与被点的星一致（不是随便显示第一个）', async () => {
    const w = await mountChart()
    const target = stars(w)[2]
    const id = target.attributes('data-test')!.replace('sc-star-', '') // 「名|宿」
    const [nm, ms] = id.split('|')
    await target.trigger('click')
    await w.vm.$nextTick()
    const detailText = w.find('[data-test="sc-detail"]').text()
    expect(detailText).toContain(nm)
    // 关键：显示的是被点那颗的「宿」——重名星官靠宿区分，不能随便显示第一个重名
    expect(detailText).toContain(ms)
  })

  it('关闭按钮收起详情，复位也会清掉选中', async () => {
    const w = await mountChart()
    await stars(w)[0].trigger('click')
    await w.vm.$nextTick()
    await w.find('.sc-d-close').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-detail"]').exists()).toBe(false)

    await stars(w)[1].trigger('click')
    await w.vm.$nextTick()
    await w.find('[data-test="sc-reset"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-detail"]').exists()).toBe(false)
  })
})

describe('本地私有与无障碍', () => {
  it('SVG 有 role=img 与描述性 aria-label（含实测星数）', async () => {
    const w = await mountChart()
    const svg = w.find('[data-test="sc-svg"]')
    expect(svg.attributes('role')).toBe('img')
    const label = svg.attributes('aria-label') ?? ''
    expect(label).toContain('星盘')
    expect(label).toContain(`${stars(w).length} 个星官`)
  })

  it('组件源码内无任何外链（本地私有：不得引远程资源）', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync(
      require('path').resolve(__dirname, '../StarChart.vue'),
      'utf8',
    ) as string
    expect(src).not.toMatch(/https?:\/\//)
    expect(src).not.toMatch(/@import\s+url\(\s*['"]?https?:/)
  })
})
describe('全天模式', () => {
  it('默认只显示地平线以上（真实肉眼可见范围）', async () => {
    const w = await mountChart()
    expect(w.find('[data-test="sc-meta"]').text()).toContain('地平以上')
    // 默认态下不应出现地平下的星
    const shown = w.findAll('.sc-star')
    expect(shown.length).toBeGreaterThan(0)
  })

  it('开启全天模式 → 可见星官变多（此前被地平线裁掉的也画出来）', async () => {
    const w = await mountChart()
    const near = w.findAll('.sc-star').length
    await w.find('[data-test="sc-toggle-allsky"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-meta"]').text()).toContain('全天')
    expect(w.findAll('.sc-star').length).toBeGreaterThan(near)
  })

  it('全天模式下全部点的坐标仍为有限值', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-allsky"]').trigger('click')
    await w.vm.$nextTick()
    for (const p of w.findAll('.sc-star')) {
      expect(Number.isFinite(Number(p.attributes('cx')))).toBe(true)
      expect(Number.isFinite(Number(p.attributes('cy')))).toBe(true)
    }
  })
})

// ============================================================
// 重名星官身份（「名|宿」）
//
// 背景：数据补全后有 9 个重名星官（天田/柱/从官/杵/积尸/积水/五诸侯/御女/三公，
//   各在 2 个宿）。原先星点用 name 作 key/选中值/data-test ⇒ 重复 key 漏渲染、
//   点一个高亮两个、详情恒显第一个。已改用「名|宿」身份，此处回归守护。
// ============================================================
describe('重名星官身份', () => {
  it('全天模式下星点 data-test 全局唯一（重名不撞 key、不漏渲染）', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-allsky"]').trigger('click')
    await w.vm.$nextTick()
    const tests = w.findAll('.sc-star').map((s) => s.attributes('data-test'))
    expect(tests.length).toBeGreaterThan(200) // 全天模式显示地平线上绝大部分星官
    // 关键：9 个重名若仍用 name 作 data-test，这里会出现重复 → size < length
    expect(new Set(tests).size).toBe(tests.length)
    expect(tests.every((t) => (t ?? '').includes('|'))).toBe(true) // 「名|宿」格式
  })

  it('点选某星只高亮一个，再点同一星取消选中', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-allsky"]').trigger('click')
    await w.vm.$nextTick()
    const first = w.findAll('.sc-star')[0]
    await first.trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.sc-star.is-sel')).toHaveLength(1)
    expect(w.find('[data-test="sc-detail"]').exists()).toBe(true)
    await first.trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.sc-star.is-sel')).toHaveLength(0)
  })
})
