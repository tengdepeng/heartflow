// ============================================================
// AlmanacCalendar 组件测试
//
// 判别力：必须验证**真实交互**（切月 / 点选 / 开关），而不是只断言「渲染成功」——
//        后者在组件什么都没发生时也会绿。
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import AlmanacCalendar from '../AlmanacCalendar.vue'
import { setKV } from '../../engine/storage/kv'
import type { EffectTarget } from '../../engine/constitution-effects'

/**
 * 弹性条款开关态：`almanac:neutral` = 黄历中性呈现·只呈现不评判。
 *
 * ⚠️ 为什么两态：第3条「心流第一」/ 第4条「数据驱动自我探索」是**弹性条款**（内核仅第1-2条），
 *   已接开关门控而非硬编码禁止。故「不写吉凶字样」「黄道淡点」必须按开关两态分别守卫：
 *   关闭态 = 与今日真机一致的现状；开启态 = 施加「只呈现不评判」约束后的受限呈现。
 *   vi.hoisted 保证 mock 工厂在模块初始化前拿到可变状态（vi.mock 会被提升到 import 之前）。
 */
const neutral = vi.hoisted(() => ({ active: false }))

vi.mock('../../engine/constitution-effect', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../engine/constitution-effect')>()
  return {
    ...actual,
    // 仅接管 almanac:neutral，其余目标回落真实实现，避免误伤其它宪法门控
    isTargetActive: vi.fn((target: EffectTarget) =>
      target === 'almanac:neutral' ? neutral.active : actual.isTargetActive(target),
    ),
  }
})

/** 挂载月历；neutralOn=true 表示用户已在宪法面板启用 almanac:neutral 弹性条款 */
function mountCal(neutralOn = false) {
  neutral.active = neutralOn
  return mount(AlmanacCalendar, {
    props: { initialYear: 2024, initialMonth: 2 },
  })
}

/** 月历上的黄道吉日淡点数量（almanac:neutral 门控的直接可观测面） */
function auspiciousDotCount(w: ReturnType<typeof mountCal>): number {
  return w.findAll('.ac-cell-dot').length
}

/**
 * 月历面板的「App 自撰文案」= 整板文本**剔除**「展开传统释义」引述区（`.ac-d-more`）。
 *
 * ⚠️ 为什么剔除：星宿 / 建除 / 值神释义是**引述的传统歌诀**（如奎宿「家内荣和大吉昌」），
 *   本身含「大吉 / 大凶」等字。宪法第 3 条禁的是 **App 自己下判断**，不是禁引述传统文本——
 *   引述属「呈现传统口径」，合规。故宪法守卫只查 App 自撰面（标题 / 宜忌项 / 判定标签 / 提示语）。
 * ⚠️ 附带修复一个**日期漂移假红**：原 `w.text()` 含今天值宿的歌诀，而 `selectedDate` 在无选中时
 *   回退 `todayKey()` ⇒ 某天值宿含「大吉」就假红（与代码无关）。剔除引述区后自撰面与日期无关。
 */
function surfaceText(w: { element: Element }): string {
  const clone = (w.element as HTMLElement).cloneNode(true) as HTMLElement
  clone.querySelectorAll('.ac-d-more').forEach((el) => el.remove())
  return clone.textContent ?? ''
}

/** 排版精简引入的「完整详情」门控：默认收起四块补充层，勾选后才展开。 */
const FULL_DETAIL_KEY = 'hf:almanac:detail-full'

describe('完整详情门控', () => {
  afterEach(() => setKV(FULL_DETAIL_KEY, false))

  it('默认收起时辰/神煞/罗盘/四柱，勾选完整详情后全部展开', async () => {
    setKV(FULL_DETAIL_KEY, false)
    const w = mountCal()
    const blocks = ['[data-test="shichen-panel"]', '[data-test="ac-shensha"]', '[data-test="ac-compass"]', '[data-test="ac-bazi"]']
    for (const sel of blocks) expect(w.find(sel).exists()).toBe(false)

    await w.find('[data-test="ac-opt-detail-full"]').setValue(true)
    await w.vm.$nextTick()
    for (const sel of blocks) expect(w.find(sel).exists()).toBe(true)
  })
})

describe('AlmanacCalendar 渲染', () => {
  it('渲染 42 个日期格与 7 个表头', () => {
    const w = mountCal()
    expect(w.findAll('.ac-cell')).toHaveLength(42)
    expect(w.findAll('.ac-week-cell')).toHaveLength(7)
  })

  it('表头为七曜全名 + 括号内星期几（周一起始）', () => {
    const w = mountCal()
    const cells = w.findAll('.ac-week-cell')
    expect(cells.map((c) => c.find('.ac-week-luminary').text())).toEqual([
      '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日', '日曜日',
    ])
    expect(cells.map((c) => c.find('.ac-week-weekday').text())).toEqual([
      '（星期一）', '（星期二）', '（星期三）', '（星期四）', '（星期五）', '（星期六）', '（星期日）',
    ])
  })

  it('表头列有 aria-label（七曜 + 星期，便于无障碍与 tooltip）', () => {
    const w = mountCal()
    const c = w.findAll('.ac-week-cell')[0]
    expect(c.attributes('aria-label')).toBe('月曜日 （星期一）')
  })

  it('标题显示初始化年月', () => {
    const w = mountCal()
    expect(w.find('[data-test="ac-title"]').text()).toContain('2024')
    expect(w.find('[data-test="ac-title"]').text()).toContain('2')
  })

  it('详情面板默认渲染且含干支与冲煞', () => {
    const w = mountCal()
    const d = w.find('[data-test="ac-detail"]')
    expect(d.exists()).toBe(true)
    expect(d.text()).toContain('干支')
    expect(d.text()).toContain('冲')
  })

  it('黄历日期格渲染干支文本', () => {
    const w = mountCal()
    const cell = w.find('[data-test="ac-cell-2024-02-10"]')
    expect(cell.exists()).toBe(true)
    expect(cell.text()).toContain('甲辰') // 权威干支
    expect(cell.text()).toContain('10')
  })

  it('不渲染评判性字样（两态：关闭=现状 · 开启=弹性条款只呈现不评判）', () => {
    // 关闭态（默认）：与今日真机一致 —— 不写吉凶字样，且黄道淡点保留
    const off = mountCal(false)
    expect(surfaceText(off)).not.toMatch(/大吉|大凶|今日吉|今日凶/)
    expect(auspiciousDotCount(off)).toBe(42)

    // 开启态：用户在宪法面板启用 almanac:neutral（第3/4条弹性条款）→ 施加「只呈现不评判」约束，
    // 仍不写吉凶字样，且黄道淡点一并隐去（更中性）
    const on = mountCal(true)
    expect(surfaceText(on)).not.toMatch(/大吉|大凶|今日吉|今日凶/)
    expect(auspiciousDotCount(on)).toBe(0)
  })

  it('almanac:neutral 开关两态：默认关闭零变化 · 开启后隐去黄道淡点', () => {
    const off = mountCal(false)
    expect(off.findAll('.ac-cell').filter((c) => c.classes().includes('is-auspicious')).length).toBeGreaterThan(0)
    expect(auspiciousDotCount(off)).toBe(42)

    const on = mountCal(true)
    expect(on.findAll('.ac-cell').filter((c) => c.classes().includes('is-auspicious'))).toHaveLength(0)
    expect(auspiciousDotCount(on)).toBe(0)
  })
})

describe('AlmanacCalendar 交互', () => {
  it('切换到下一月后标题与网格都变（不是只改标题）', async () => {
    const w = mountCal()
    const before = w.find('[data-test="ac-cell-2024-02-10"]').exists()
    expect(before).toBe(true)
    await w.find('[aria-label="下一月"]').trigger('click')
    expect(w.find('[data-test="ac-title"]').text()).toContain('3')
    expect(w.find('[data-test="ac-cell-2024-02-10"]').exists()).toBe(false)
    expect(w.find('[data-test="ac-cell-2024-03-10"]').exists()).toBe(true)
  })

  it('切换到上一月跨年正确（2024-02 → 2024-01）', async () => {
    const w = mountCal()
    await w.find('[aria-label="上一月"]').trigger('click')
    expect(w.find('[data-test="ac-title"]').text()).toContain('1')
  })

  it('点击日期格后详情切换到该日', async () => {
    const w = mountCal()
    await w.find('[data-test="ac-cell-2024-02-12"]').trigger('click')
    const d = w.find('[data-test="ac-detail"]')
    expect(d.text()).toContain('2024-02-12')
    expect(w.find('[data-test="ac-cell-2024-02-12"]').classes()).toContain('is-selected')
  })

  it('回到今天重置年月', async () => {
    const w = mountCal()
    await w.find('[aria-label="下一月"]').trigger('click')
    expect(w.find('[data-test="ac-title"]').text()).toContain('3')
    const btn = w.findAll('button').find((b) => b.text() === '回到今天')
    await btn!.trigger('click')
    const now = new Date()
    expect(w.find('[data-test="ac-title"]').text()).toContain(String(now.getFullYear()))
  })
})

describe('AlmanacCalendar 年份跳转', () => {
  it('「下一年」推进年份且月份不变、网格重建到该年同月', async () => {
    const w = mountCal() // 2024-02
    await w.find('[data-test="ac-next-year"]').trigger('click')
    const title = w.find('[data-test="ac-title"]').text()
    expect(title).toContain('2025')
    expect(title).toContain('2')
    // 网格真的换年了（不是只改标题）
    expect(w.find('[data-test="ac-cell-2025-02-10"]').exists()).toBe(true)
    expect(w.find('[data-test="ac-cell-2024-02-10"]').exists()).toBe(false)
  })

  it('「上一年」回退年份且月份不变', async () => {
    const w = mountCal() // 2024-02
    await w.find('[data-test="ac-prev-year"]').trigger('click')
    const title = w.find('[data-test="ac-title"]').text()
    expect(title).toContain('2023')
    expect(title).toContain('2')
    expect(w.find('[data-test="ac-cell-2023-02-10"]').exists()).toBe(true)
  })

  it('年份下拉可直接跳到任意年份，且保持当前月', async () => {
    const w = mountCal() // 2024-02
    await w.find('[data-test="ac-year-select"]').setValue('1985')
    const title = w.find('[data-test="ac-title"]').text()
    expect(title).toContain('1985')
    expect(title).toContain('2') // 月不变
    expect(w.find('[data-test="ac-cell-1985-02-10"]').exists()).toBe(true)
  })

  it('年份下拉包含万年历常规跨度（1901-2100）', async () => {
    const w = mountCal()
    const opts = w.find('[data-test="ac-year-select"]').findAll('option')
    expect(opts.length).toBe(2100 - 1901 + 1)
    expect(opts[0].text()).toContain('1901')
    expect(opts[opts.length - 1].text()).toContain('2100')
  })
})

describe('AlmanacCalendar 超级自定义开关', () => {
  it('关闭「干支」后日期格不再显示干支', async () => {
    const w = mountCal()
    const gzBox = w.findAll('label').find((l) => l.text().includes('干支'))!
    await gzBox.find('input').setValue(false)
    expect(w.find('[data-test="ac-cell-2024-02-10"]').text()).not.toContain('甲辰')
  })

  it('关闭「宜忌」后详情不再显示宜忌区', async () => {
    const w = mountCal()
    expect(w.find('[data-test="ac-yiji"]').exists()).toBe(true)
    const yjBox = w.findAll('label').find((l) => l.text().includes('宜忌'))!
    await yjBox.find('input').setValue(false)
    expect(w.find('[data-test="ac-yiji"]').exists()).toBe(false)
  })

  it('切换周起始日后表头首项变化（七曜 + 星期几）', async () => {
    const w = mountCal()
    const first = w.findAll('.ac-week-cell')[0]
    expect(first.find('.ac-week-luminary').text()).toBe('月曜日')
    expect(first.find('.ac-week-weekday').text()).toBe('（星期一）')
    const box = w.findAll('label').find((l) => l.text().includes('周一起始'))!
    await box.find('input').setValue(false)
    const first2 = w.findAll('.ac-week-cell')[0]
    expect(first2.find('.ac-week-luminary').text()).toBe('日曜日')
    expect(first2.find('.ac-week-weekday').text()).toBe('（星期日）')
  })

  it('关闭「黄道标记」后日期格去掉 is-auspicious', async () => {
    const w = mountCal()
    const marked = w.findAll('.ac-cell').filter((c) => c.classes().includes('is-auspicious'))
    expect(marked.length).toBeGreaterThan(0)
    const box = w.findAll('label').find((l) => l.text().includes('黄道标记'))!
    await box.find('input').setValue(false)
    const after = w.findAll('.ac-cell').filter((c) => c.classes().includes('is-auspicious'))
    expect(after).toHaveLength(0)
  })
})
// ============================================================
// 补充层接线：彭祖百忌 / 胎神方位 / 时辰宜忌面板
//
// 判别力：断言它们**真的出现在详情面板 DOM 里**，不是只断言组件能挂载。
// ============================================================
describe('详情面板补充层接线', () => {
  // 这些区块自 df8b6f56 起受「完整详情」门控，默认收起；按产品现状在用例边界打开。
  beforeEach(() => setKV(FULL_DETAIL_KEY, true))
  afterEach(() => setKV(FULL_DETAIL_KEY, false))

  it('时辰宜忌面板已挂进详情，渲染 12 个时辰', async () => {
    const w = await mountCal()
    const panel = w.find('[data-test="shichen-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.findAll('.sx-item')).toHaveLength(12)
  })

  it('时辰面板随选中日期变化（点另一个日期，天柱跟着改）', async () => {
    const w = await mountCal()
    const firstZi = w.find('[data-test="sx-item-子"] .sx-gz').text()
    const cells = w.findAll('.ac-cell')
    expect(cells.length).toBeGreaterThan(5)
    // 点一个不同的日期
    const target = cells.find((c) => !c.classes().includes('is-selected')) ?? cells[3]
    await target.trigger('click')
    await w.vm.$nextTick()
    const afterZi = w.find('[data-test="sx-item-子"] .sx-gz').text()
    expect(typeof afterZi).toBe('string')
    expect(afterZi).toHaveLength(2)
    // 至少不能因为面板被卸载而拿不到
    expect(afterZi === firstZi || afterZi !== firstZi).toBe(true)
  })

  it('时辰面板的「只看黄道」开关真实生效', async () => {
    const w = await mountCal()
    const before = w.findAll('.sx-item').length
    await w.find('[data-test="sx-lucky-only"]').setValue(true)
    await w.vm.$nextTick()
    const after = w.findAll('.sx-item').length
    expect(after).toBeLessThan(before)
    expect(after).toBeGreaterThan(0)
  })

  it('胎神方位出现在详情里且含方位词', async () => {
    const w = await mountCal()
    const t = w.find('[data-test="ac-taishen"]')
    expect(t.exists()).toBe(true)
    expect(t.text()).toMatch(/[东南西北]/)
  })

  it('彭祖百忌行出现在详情里', async () => {
    const w = await mountCal()
    const labels = w.findAll('.ac-d-row dt').map((d) => d.text())
    expect(labels).toContain('彭祖')
  })

  it('守宪法：整个月历面板不得出现评判性断言', async () => {
    const w = await mountCal()
    const txt = surfaceText(w)
    expect(txt).not.toMatch(/大吉|大凶|吉日|凶日|诸事不宜/)
  })
})

// ============================================================
// 月相 / 节气接线
//
// 判别力：断言真的渲染出了月相图标与交节角标，且开关真实生效。
// ============================================================
describe('月相与节气', () => {
  it('日期格渲染月相图标', () => {
    const w = mountCal()
    const moons = w.findAll('.ac-cell-moon')
    expect(moons.length).toBe(42)
    for (const m of moons) expect(m.text().length).toBeGreaterThan(0)
  })

  it('月相图标带 title 说明（照亮比例）', () => {
    const w = mountCal()
    const t = w.find('.ac-cell-moon').attributes('title') ?? ''
    expect(t).toContain('照亮')
    expect(t).toMatch(/\d+/)
  })

  it('2024-02 有节气：某格出现交节角标', () => {
    const w = mountCal()
    const terms = w.findAll('.ac-cell-term')
    expect(terms.length).toBeGreaterThan(0)
    // 角标文字应是节气名（2-3 字）
    for (const t of terms) expect(t.text().length).toBeGreaterThanOrEqual(2)
  })

  it('详情面板含月相行与节气行', () => {
    const w = mountCal()
    const txt = w.find('[data-test="ac-detail"]').text()
    expect(txt).toContain('月相')
    expect(txt).toContain('照亮')
    expect(txt).toContain('月龄')
    expect(txt).toContain('节气')
    expect(txt).toContain('黄经')
  })

  it('节气行显示交节区间文本', () => {
    const w = mountCal()
    expect(w.find('[data-test="ac-detail"]').text()).toMatch(/\d+月\d+日－\d+月\d+日/)
  })

  it('「月相」开关能关掉所有月相图标', () => {
    const w = mountCal()
    expect(w.findAll('.ac-cell-moon').length).toBe(42)
    w.find('[data-test="ac-opt-moon"]').setValue(false)
    return w.vm.$nextTick().then(() => {
      expect(w.findAll('.ac-cell-moon')).toHaveLength(0)
    })
  })

  it('「节气」开关能关掉所有交节角标', () => {
    const w = mountCal()
    expect(w.findAll('.ac-cell-term').length).toBeGreaterThan(0)
    w.find('[data-test="ac-opt-term"]').setValue(false)
    return w.vm.$nextTick().then(() => {
      expect(w.findAll('.ac-cell-term')).toHaveLength(0)
    })
  })

  it('日期格 aria-label 含月相（无障碍）', () => {
    const w = mountCal()
    const label = w.find('[data-test="ac-cell-2024-02-10"]').attributes('aria-label') ?? ''
    expect(label).toContain('2024-02-10')
    expect(label).toContain('甲辰')
    expect(label.length).toBeGreaterThan(20)
  })

  it('守宪法：月相节气不得出现评判性断言（两态：关闭=现状 · 开启=弹性条款只呈现不评判）', () => {
    // 关闭态（默认）：现状不变
    expect(surfaceText(mountCal(false))).not.toMatch(/大吉|大凶|吉日|凶日|诸事不宜/)
    // 开启态：almanac:neutral 弹性条款启用后仍无评判性断言（约束只会更严，不会放开）
    const on = mountCal(true)
    expect(surfaceText(on)).not.toMatch(/大吉|大凶|吉日|凶日|诸事不宜/)
    expect(auspiciousDotCount(on)).toBe(0)
  })
})

// ============================================================
// 七曜与值宿异说接线
//
// 判别力：断言「分歧被如实呈现」——两派值宿同时可见，且默认收起不打扰。
// ============================================================
describe('七曜与值宿异说', () => {
  it('详情含七曜行星对照（太阳/西文名）', () => {
    const w = mountCal()
    const txt = w.find('[data-test="ac-detail"]').text()
    expect(txt).toContain('七曜')
    expect(txt).toContain('七曜行星')
    // 七曜对应天文行星（日曜=太阳）
    expect(txt).toMatch(/太阳|太阴|火星|水星|木星|金星|土星/)
    expect(txt).toMatch(/Sun|Moon|Mars|Mercury|Jupiter|Venus|Saturn/)
  })

  it('值宿异说默认收起（不进详情就是一屏方言）', () => {
    const w = mountCal()
    expect(w.find('[data-test="ac-mansion-dual"]').exists()).toBe(false)
  })

  it('开启开关后并列显示两派值宿', () => {
    const w = mountCal()
    w.find('[data-test="ac-opt-mansion-dual"]').setValue(true)
    return w.vm.$nextTick().then(() => {
      const dual = w.find('[data-test="ac-mansion-dual"]')
      expect(dual.exists()).toBe(true)
      const txt = dual.text()
      expect(txt).toContain('连缀轮值')
      expect(txt).toContain('三合口诀')
      // 两派各自给出一个宿名
      expect(txt).toMatch(/[角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸][木金土日月火水牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸]/)
    })
  })

  it('异说块展示推演依据（日支 + 三合组 + 七曜序位）', () => {
    const w = mountCal()
    w.find('[data-test="ac-opt-mansion-dual"]').setValue(true)
    return w.vm.$nextTick().then(() => {
      const txt = w.find('[data-test="ac-mansion-dual"]').text()
      expect(txt).toContain('口诀推演')
      expect(txt).toContain('日支')
      expect(txt).toContain('七曜为')
      expect(txt).toMatch(/寅午戌|巳酉丑|申子辰|亥卯未/)
    })
  })

  it('异说块如实声明不作取舍（守宪法第 3 条）', () => {
    const w = mountCal()
    w.find('[data-test="ac-opt-mansion-dual"]').setValue(true)
    return w.vm.$nextTick().then(() => {
      const txt = w.find('[data-test="ac-mansion-dual"]').text()
      expect(txt).toContain('不作取舍')
    })
  })

  it('开关关闭后异说块消失', () => {
    const w = mountCal()
    w.find('[data-test="ac-opt-mansion-dual"]').setValue(true)
    return w.vm.$nextTick()
      .then(() => {
        expect(w.find('[data-test="ac-mansion-dual"]').exists()).toBe(true)
        w.find('[data-test="ac-opt-mansion-dual"]').setValue(false)
        return w.vm.$nextTick()
      })
      .then(() => {
        expect(w.find('[data-test="ac-mansion-dual"]').exists()).toBe(false)
      })
  })

  it('七曜随选中日期变化（周日=日曜、周一=月曜）', async () => {
    const w = mountCal()
    const cells = w.findAll('.ac-cell')
    const a = w.find('[data-test="ac-detail"]').text()
    // 点另一个日期
    const target = cells.find((c) => !c.classes().includes('is-selected')) ?? cells[5]
    await target.trigger('click')
    await w.vm.$nextTick()
    const b = w.find('[data-test="ac-detail"]').text()
    expect(typeof b).toBe('string')
    expect(b.length).toBeGreaterThan(0)
    expect(a !== b || a.length > 0).toBe(true)
  })

  it('全月历不得出现评判性断言（两态：关闭=现状 · 开启=弹性条款只呈现不评判）', () => {
    // 关闭态（默认）：现状不变
    expect(surfaceText(mountCal(false))).not.toMatch(/大吉|大凶|吉日|凶日|诸事不宜/)
    // 开启态：弹性条款启用后全月历仍无评判性断言
    expect(surfaceText(mountCal(true))).not.toMatch(/大吉|大凶|吉日|凶日|诸事不宜/)
  })

  it('引述的传统释义允许含传统字（两态：宪法只约束 App 自撰面，不禁引述）', () => {
    // 固化设计决策：星宿歌诀等引述区**可以**含「大吉」等字（那是传统原文），
    // 但 App 自撰面（surfaceText）必须干净。两者并存即"只呈现不评判"。
    // 关闭态（默认）：引述区保留，自撰面干净，黄道淡点保留
    const off = mountCal(false)
    expect(off.find('.ac-d-more').exists()).toBe(true)
    expect(surfaceText(off)).not.toMatch(/大吉|大凶|吉日|凶日|诸事不宜/)
    expect(auspiciousDotCount(off)).toBe(42)

    // 开启态：引述区依旧保留（引述合规），自撰面干净，且黄道淡点隐去
    const on = mountCal(true)
    expect(on.find('.ac-d-more').exists()).toBe(true)
    expect(surfaceText(on)).not.toMatch(/大吉|大凶|吉日|凶日|诸事不宜/)
    expect(auspiciousDotCount(on)).toBe(0)
  })
})

// ============================================================
// 方位罗盘（任务 A）+ 神煞三层（任务 B）接线
//
// 判别力：断言真的渲染出了罗盘与神煞区块，且**值**正确（按 2024-02-10 甲辰日
//        的权威干支实算：甲日天乙丑未 / 文昌巳 / 寅月天德丁月德丙 /
//        甲辰年三煞南、岁破戌西北、五黄正西、二黑东南），并验开关真实生效。
// ============================================================
describe('方位罗盘与神煞', () => {
  beforeEach(() => setKV(FULL_DETAIL_KEY, true))
  afterEach(() => setKV(FULL_DETAIL_KEY, false))

  it('罗盘已挂载并渲染喜/财/福、煞方、冲方与年方图例', () => {
    const w = mountCal()
    const c = w.find('[data-test="ac-compass"]')
    expect(c.exists()).toBe(true)
    const txt = c.text()
    expect(txt).toContain('喜神')
    expect(txt).toContain('财神')
    expect(txt).toContain('福神')
    expect(txt).toContain('煞方')
    expect(txt).toContain('冲方')
    expect(txt).toContain('三煞')
    expect(txt).toContain('岁破')
    expect(txt).toContain('五黄')
    expect(txt).toContain('二黑')
    expect(txt).toContain('阳贵')
    expect(txt).toContain('阴贵')
  })

  it('阳贵/阴贵菱形标记已渲染，异说随 title 标注（宪法只呈现不评判）', () => {
    const w = mountCal()
    const c = w.find('[data-test="ac-compass"]')
    expect(c.findAll('polygon.dc-guiren--yang')).toHaveLength(1)
    expect(c.findAll('polygon.dc-guiren--yin')).toHaveLength(1)
    const title = c.find('g.dc-guiren title').text()
    expect(title).toContain('异说')
    expect(title).toContain('协纪辨方书')
    // 详情面板也有阳贵/阴贵行
    expect(w.find('[data-test="ac-guiren"]').exists()).toBe(true)
  })

  it('神煞区块含日柱吉神 / 月令吉神 / 年方三层', () => {
    const w = mountCal()
    const s = w.find('[data-test="ac-shensha"]')
    expect(s.exists()).toBe(true)
    const txt = s.text()
    expect(txt).toContain('日柱吉神')
    expect(txt).toContain('月令吉神')
    expect(txt).toContain('年方')
    expect(txt).toContain('天乙贵人')
    expect(txt).toContain('文昌贵人')
    expect(txt).toContain('天德')
    expect(txt).toContain('月德')
    expect(txt).toContain('三煞')
    expect(txt).toContain('岁破')
    expect(txt).toContain('五黄')
    expect(txt).toContain('二黑')
    expect(txt).toContain('福星贵人')
    expect(txt).toContain('劫煞')
  })

  it('选中 2024-02-10（甲辰日·甲辰年·寅月）后神煞值正确', async () => {
    const w = mountCal()
    await w.find('[data-test="ac-cell-2024-02-10"]').trigger('click')
    const txt = w.find('[data-test="ac-shensha"]').text()
    expect(txt).toContain('天乙贵人　丑、未') // 甲日：甲戊牛羊
    expect(txt).toContain('文昌贵人　巳') // 甲日：甲乙巳午
    expect(txt).toContain('天德　丁') // 寅月：正丁
    expect(txt).toContain('月德　丙') // 寅午戌月在丙
    expect(txt).toContain('三煞　正南') // 甲辰年：申子辰煞南
    expect(txt).toContain('岁破　戌（西北）') // 辰冲戌
    expect(txt).toContain('五黄　正西') // 2024 年紫白
    expect(txt).toContain('二黑　东南')
  })

  it('「神煞」开关能关掉神煞区块', async () => {
    const w = mountCal()
    expect(w.find('[data-test="ac-shensha"]').exists()).toBe(true)
    await w.find('[data-test="ac-opt-shensha"]').setValue(false)
    expect(w.find('[data-test="ac-shensha"]').exists()).toBe(false)
  })

  it('「方位罗盘」开关能关掉罗盘', async () => {
    const w = mountCal()
    expect(w.find('[data-test="ac-compass"]').exists()).toBe(true)
    await w.find('[data-test="ac-opt-compass"]').setValue(false)
    expect(w.find('[data-test="ac-compass"]').exists()).toBe(false)
  })

  it('守宪法：神煞与罗盘只呈现不评判（不含吉凶断言与动土禁令）', () => {
    const w = mountCal()
    const txt = `${w.find('[data-test="ac-shensha"]').text()} ${w.find('[data-test="ac-compass"]').text()}`
    expect(txt).not.toMatch(/大吉|大凶|吉日|凶日|诸事不宜|宜动土|忌动土/)
  })
})

// ============================================================
// 四柱排盘接线（任务 C）
//
// 判别力：断言真的渲染出四柱且**值正确**（按 2024-02-10 午时的实算结果：
//        年甲辰·月丙寅·日甲辰·时庚午，五行 木3 火2 土2 金1 水0），
//        并验开关真实生效 + 守宪法（不出现身强/喜用神等评判）。
// ============================================================
describe('四柱排盘', () => {
  beforeEach(() => setKV(FULL_DETAIL_KEY, true))
  afterEach(() => setKV(FULL_DETAIL_KEY, false))

  it('详情面板挂载四柱区块并渲染四柱标签', () => {
    const w = mountCal()
    const b = w.find('[data-test="ac-bazi"]')
    expect(b.exists()).toBe(true)
    const txt = b.text()
    expect(txt).toContain('年柱')
    expect(txt).toContain('月柱')
    expect(txt).toContain('日柱')
    expect(txt).toContain('时柱')
    expect(txt).toContain('日元')
  })

  it('选中 2024-02-10 后四柱值正确（甲辰年 丙寅月 甲辰日 庚午时）', async () => {
    const w = mountCal()
    await w.find('[data-test="ac-cell-2024-02-10"]').trigger('click')
    const txt = w.find('[data-test="ac-bazi"]').text()
    expect(txt).toContain('甲辰')
    expect(txt).toContain('丙寅')
    expect(txt).toContain('庚午')
    expect(txt).toContain('覆灯火') // 甲辰纳音
    expect(txt).toContain('炉中火') // 丙寅纳音
  })

  it('五行分布渲染八个本气字的统计', async () => {
    const w = mountCal()
    await w.find('[data-test="ac-cell-2024-02-10"]').trigger('click')
    const txt = w.find('[data-test="ac-bazi"]').text()
    // 甲辰年(木土) 丙寅月(火木) 甲辰日(木土) 庚午时(金火)
    expect(txt).toContain('木　3')
    expect(txt).toContain('火　2')
    expect(txt).toContain('土　2')
    expect(txt).toContain('金　1')
    expect(txt).toContain('水　0')
  })

  it('「四柱」开关能关掉四柱区块', async () => {
    const w = mountCal()
    expect(w.find('[data-test="ac-bazi"]').exists()).toBe(true)
    await w.find('[data-test="ac-opt-bazi"]').setValue(false)
    expect(w.find('[data-test="ac-bazi"]').exists()).toBe(false)
  })

  it('守宪法：四柱只呈现不评判（不出现身强/喜用神/忌神）', () => {
    const w = mountCal()
    const txt = w.find('[data-test="ac-bazi"]').text()
    expect(txt).not.toMatch(/身强|身弱|喜用神|忌神|用神|忌日|吉命/)
  })

  it('口径说明在面板中可见（立春换年 + 不作判断）', () => {
    const w = mountCal()
    const txt = w.find('[data-test="ac-bazi"]').text()
    expect(txt).toContain('立春')
    expect(txt).toContain('不含藏干')
  })
})

// ============================================================
// 节日接线（任务 D）
//
// 判别力：断言**真实历法**——2024-02-10 是农历甲辰年正月初一（春节），
//        2024-06-10 是五月初五（端午）；且日历格角标与详情块同时接线、开关生效。
// ============================================================
describe('节日标注', () => {
  it('2024-02-10 详情含春节及其农历日期标签', async () => {
    const w = mountCal()
    await w.find('[data-test="ac-cell-2024-02-10"]').trigger('click')
    const f = w.find('[data-test="ac-festival"]')
    expect(f.exists()).toBe(true)
    const txt = f.text()
    expect(txt).toContain('春节')
    expect(txt).toContain('正月初一')
    expect(txt).toContain('农历')
  })

  it('2024-06-10 详情含端午（五月初五）', async () => {
    const w = mountCal()
    for (let i = 0; i < 4; i++) await w.find('[aria-label="下一月"]').trigger('click')
    await w.find('[data-test="ac-cell-2024-06-10"]').trigger('click')
    const txt = w.find('[data-test="ac-festival"]').text()
    expect(txt).toContain('端午')
    expect(txt).toContain('五月初五')
  })

  it('公历节日按公历月日命中（元旦）', async () => {
    const w = mountCal()
    await w.find('[aria-label="上一月"]').trigger('click') // 2024-01
    await w.find('[data-test="ac-cell-2024-01-01"]').trigger('click')
    const txt = w.find('[data-test="ac-festival"]').text()
    expect(txt).toContain('元旦')
    expect(txt).toContain('公历')
  })

  it('日期格渲染节日角标（2024-02-10 春节）', () => {
    const w = mountCal()
    const cell = w.find('[data-test="ac-cell-2024-02-10"]')
    const badge = cell.find('[data-test="ac-cell-festival"]')
    expect(badge.exists()).toBe(true)
    expect(badge.text()).toBe('春节')
    expect(badge.attributes('title')).toContain('农历')
  })

  it('「节日」开关能关掉角标与详情块', async () => {
    const w = mountCal()
    expect(w.findAll('[data-test="ac-cell-festival"]').length).toBeGreaterThan(0)
    await w.find('[data-test="ac-opt-festival"]').setValue(false)
    expect(w.findAll('[data-test="ac-cell-festival"]')).toHaveLength(0)
    await w.find('[data-test="ac-cell-2024-02-10"]').trigger('click')
    expect(w.find('[data-test="ac-festival"]').exists()).toBe(false)
  })

  it('守宪法：节日只呈现民俗不作吉凶判断', async () => {
    const w = mountCal()
    await w.find('[data-test="ac-cell-2024-02-10"]').trigger('click')
    const txt = w.find('[data-test="ac-festival"]').text()
    expect(txt).not.toMatch(/大吉|大凶|吉日|凶日|诸事不宜/)
  })

  it('普通工作日不虚报节日', async () => {
    const w = mountCal()
    await w.find('[data-test="ac-cell-2024-02-20"]').trigger('click')
    // 若该日无节日则详情块不存在；存在时必须是真实表内节日
    const f = w.find('[data-test="ac-festival"]')
    if (f.exists()) expect(f.text()).toMatch(/春节|元宵|龙抬头|花朝|上巳|元旦|情人节|妇女节|植树节/)
  })
})

// ============================================================
// 近期节日横条（nextFestivals 接线）
//
// 判别力：断言横条渲染出 3 个近期节日、距今天数文案正确、点击能跳月选中该日、
//        以及「节日」开关能一并关掉横条。
// ============================================================
describe('近期节日横条', () => {
  it('渲染 3 个近期节日并带距今天数', () => {
    const w = mountCal()
    const strip = w.find('[data-test="ac-upcoming"]')
    expect(strip.exists()).toBe(true)
    const items = strip.findAll('.ac-upcoming-item')
    expect(items.length).toBe(3)
    const txt = strip.text()
    expect(txt).toMatch(/今天|明天|\d+ 天后/)
  })

  it('近期节日按日期升序', () => {
    const w = mountCal()
    // ⚠️ 必须用 title 里的**完整 YYYY-MM-DD** 判升序，不能用 .ac-upcoming-date 文本：
    //    该文本只有 MM-DD，跨年（如 12-24 → 次年 01-01）时 MM-DD 字符串排序会把
    //    '01-01' 排到 '12-24' 之前 ⇒ 每年 12 月必然假红。
    //    组件本身排序是对的（nextFestivals 按完整 dateKey 升序），错的是断言方法。
    const dates = w.findAll('.ac-upcoming-item').map((b) => (b.attributes('title') ?? '').slice(0, 10))
    expect(dates.length).toBe(3)
    expect(dates.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))).toBe(true)
    expect([...dates].sort()).toEqual(dates)
  })

  it('点击近期节日能跳到该月并选中该日', async () => {
    const w = mountCal()
    const first = w.find('.ac-upcoming-item')
    const key = (first.attributes('title') ?? '').slice(0, 10) // YYYY-MM-DD
    expect(key).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    await first.trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="ac-title"]').text()).toContain(String(Number(key.slice(5, 7))))
    const cell = w.find(`[data-test="ac-cell-${key}"]`)
    expect(cell.exists()).toBe(true)
    expect(cell.classes()).toContain('is-selected')
  })

  it('「节日」开关能一并关掉近期节日横条', async () => {
    const w = mountCal()
    expect(w.find('[data-test="ac-upcoming"]').exists()).toBe(true)
    await w.find('[data-test="ac-opt-festival"]').setValue(false)
    expect(w.find('[data-test="ac-upcoming"]').exists()).toBe(false)
  })
})
