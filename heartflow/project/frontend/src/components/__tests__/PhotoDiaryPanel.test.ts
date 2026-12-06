// ============================================================
// 逐日心锚 · 照片日记面板测试
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'

/** After vi.resetModules() a static import points at the old core instance. */
let flushPanelDiary: () => Promise<void> = async () => {}

function entry(overrides: Record<string, any> = {}) {
  return {
    id: `pd_${Math.random().toString(36).slice(2, 8)}`,
    date: '2026-08-20',
    images: ['data:image/png;base64,AAAA'],
    caption: '今天的天空',
    createdAt: '2026-08-20T08:00:00.000Z',
    ...overrides,
  }
}

async function mountPanel(kvStore: Record<string, any> = {}, props: Record<string, any> = {}) {
  await flushPanelDiary()
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore,
    sessions: [],
    crystals: [],
  }))
  ;(globalThis as any).localStorage = storageMock
  const core = await import('../../engine/storage/core')
  core.invalidateCache()
  flushPanelDiary = core.flushStorage
  const mod = await import('../PhotoDiaryPanel.vue')
  // Teleport 桩掉：全屏浮层内容改在原地渲染，便于断言
  const wrapper = mount(mod.default, { props, global: { stubs: { Teleport: true } } })
  await wrapper.vm.$nextTick()
  return wrapper
}

async function savedEntry() {
  await flushPanelDiary()
  const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
  return saved.kvStore['hf:anchor:photo_diary'][0]
}

describe('PhotoDiaryPanel 照片日记', () => {
  it('空状态提示', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('照片日记')
    expect(wrapper.text()).toContain('还没有照片日记')
  })

  it('展示预置照片', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ images: ['data:image/png;base64,AAAA', 'data:image/png;base64,BBBB'] }),
        entry({ date: '2026-08-19', images: ['data:image/png;base64,CCCC'], caption: '晨光' }),
      ],
    })
    expect(wrapper.text()).toContain('3')
    expect(wrapper.text()).toContain('照片')
    expect(wrapper.text()).toContain('今天的天空')
    expect(wrapper.text()).toContain('晨光')
  })

  it('私密相册默认关，开启后可限时解锁并复位', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry()],
    })
    const toggle = wrapper.find('[data-test="pd-privacy-toggle"]')
    expect(toggle.text()).toContain('关')
    expect(wrapper.find('[data-test="pd-privacy-unlock"]').exists()).toBe(false)

    await toggle.trigger('click')
    expect(wrapper.find('[data-test="pd-privacy-unlock"]').exists()).toBe(true)
    await wrapper.find('[data-test="pd-privacy-unlock"]').trigger('click')
    expect(wrapper.find('[data-test="pd-privacy-unlock"]').exists()).toBe(false)

    const privacy = await import('../../modules/anchor/photo-privacy')
    privacy.setPhotoPrivacyEnabled(false)
  })

  it('删除照片并持久化', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ images: ['data:image/png;base64,AAAA', 'data:image/png;base64,BBBB'] }),
      ],
    })
    await wrapper.find('.pd-img-remove').trigger('click')
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore['hf:anchor:photo_diary'][0].images.length).toBe(1)
  })
})

// ============================================================
// T03：图像编辑（运行时壳 + 工具条）
// ============================================================
describe('PhotoDiaryPanel T03 编辑', () => {
  it('点旋转 → edits[index].rotateTurns 变 1 且持久化', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ images: ['data:image/png;base64,AAAA', 'data:image/png;base64,BBBB'] }),
      ],
    })
    // 打开查看器（月视图默认）
    await wrapper.findAll('.pd-img')[0].trigger('click')
    expect(wrapper.find('[data-test="pd-edit-open"]').exists()).toBe(true)
    // 打开编辑工具条
    await wrapper.find('[data-test="pd-edit-open"]').trigger('click')
    const rotateBtn = wrapper.find('[data-test="pd-edit-rotate"]')
    expect(rotateBtn.exists()).toBe(true)
    await rotateBtn.trigger('click')
    // 编辑参数落库
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    const e = saved.kvStore['hf:anchor:photo_diary'][0]
    expect(e.edits[0]).toEqual({ rotateTurns: 1, flipped: false, filter: 'none' })
  })

  it('点重置 → edits[index] 归零', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ images: ['data:image/png;base64,AAAA'] }),
      ],
    })
    await wrapper.findAll('.pd-img')[0].trigger('click')
    await wrapper.find('[data-test="pd-edit-open"]').trigger('click')
    await wrapper.find('[data-test="pd-edit-rotate"]').trigger('click')
    await wrapper.find('[data-test="pd-edit-reset"]').trigger('click')
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    const e = saved.kvStore['hf:anchor:photo_diary'][0]
    expect(e.edits[0]).toBeNull()
  })
})

// ============================================================
// P1：拖拽排序 / 逐图说明 / 全屏导航 / 日期绑定
// ============================================================
describe('PhotoDiaryPanel P1', () => {
  const A = 'data:image/png;base64,AAA'
  const B = 'data:image/png;base64,BBB'
  const C = 'data:image/png;base64,CCC'

  it('拖拽缩略图可排序并持久化', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ images: [A, B, C] })],
    })
    const wraps = wrapper.findAll('.pd-img-wrap')
    expect(wraps.length).toBe(3)

    await wraps[0].trigger('dragstart')
    await wraps[2].trigger('dragover')
    await wraps[2].trigger('drop')

    expect((await savedEntry()).images).toEqual([B, C, A])
    // 顺序徽标随之重排
    expect(wrapper.findAll('.pd-img-order').map(n => n.text())).toEqual(['1', '2', '3'])
  })

  it('点击缩略图打开全屏并能翻页', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ images: [A, B] })],
    })
    expect(wrapper.find('.pd-viewer').exists()).toBe(false)
    await wrapper.findAll('.pd-img')[0].trigger('click')
    expect(wrapper.find('.pd-viewer').exists()).toBe(true)
    expect(wrapper.find('.pd-viewer-idx').text()).toBe('1 / 2')

    const next = wrapper.findAll('.pd-viewer-bar .pd-btn').find(b => b.text().includes('下一张'))!
    await next.trigger('click')
    expect(wrapper.find('.pd-viewer-idx').text()).toBe('2 / 2')
    expect(wrapper.find('.pd-viewer-img').attributes('src')).toBe(B)
  })

  it('I1 查看器可把当前照片设为启动空间壁纸，取消后恢复默认背景', async () => {
    const A = 'data:image/png;base64,AAA'
    const B = 'data:image/png;base64,BBB'
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ images: [A, B] })],
    })
    await wrapper.findAll('.pd-img')[0].trigger('click')
    await wrapper.find('[data-test="pd-wallpaper-set"]').trigger('click')
    expect(wrapper.find('[data-test="pd-wallpaper-status"]').text()).toContain('已设为启动空间壁纸')

    await flushPanelDiary()
    let saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore['hf:anchor:photo_wallpaper']).toMatchObject({
      enabled: true, image: A, date: '2026-08-20',
    })
    expect(saved.kvStore['launcher:space']).toMatchObject({
      backgroundKind: 'image', backgroundSource: A,
    })

    await wrapper.find('[data-test="pd-wallpaper-clear"]').trigger('click')
    await flushPanelDiary()
    saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore['hf:anchor:photo_wallpaper'].enabled).toBe(false)
    expect(saved.kvStore['launcher:space'].backgroundKind).toBe('none')
  })

  it('全屏内写单图说明并持久化到 captions 下标位', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ images: [A, B] })],
    })
    await wrapper.findAll('.pd-img')[1].trigger('click')
    const input = wrapper.find('.pd-viewer-cap-input')
    await input.setValue('第二张的说明')
    await input.trigger('change')
    expect((await savedEntry()).captions).toEqual(['', '第二张的说明'])
  })

  it('全屏内可前移排序与删除当前图', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ images: [A, B, C] })],
    })
    await wrapper.findAll('.pd-img')[1].trigger('click')
    const shiftBack = wrapper.findAll('.pd-viewer-bar .pd-btn').find(b => b.text() === '前移')!
    await shiftBack.trigger('click')
    expect((await savedEntry()).images).toEqual([B, A, C])

    const del = wrapper.findAll('.pd-viewer-bar .pd-btn').find(b => b.text() === '删除此图')!
    await del.trigger('click')
    expect((await savedEntry()).images).toEqual([A, C])
  })

  it('日期绑定：展示该日心锚数并提供心锚日期快速跳转', async () => {
    const today = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
    const wrapper = await mountPanel(
      { 'hf:anchor:photo_diary': [entry({ date: todayStr, images: [A] })] },
      { anchorDates: [todayStr, '2026-09-20', '2026-09-18'] },
    )
    expect(wrapper.text()).toContain('该日心锚')
    const chips = wrapper.findAll('.pd-date-chip')
    expect(chips.length).toBe(3)
    expect(chips[0].text()).toBe(todayStr.slice(5))

    // 今日已有 1 张 → 余量 8
    expect(wrapper.text()).toContain('8')
    expect(wrapper.text()).toContain('1 / 9 张')
  })

  it('无心锚日期时不渲染跳转 chips', async () => {
    const wrapper = await mountPanel({ 'hf:anchor:photo_diary': [entry({ images: [A] })] })
    expect(wrapper.findAll('.pd-date-chip').length).toBe(0)
    expect(wrapper.text()).toContain('该日心锚')
  })
})

// ============================================================
// P2：照片进手札（全屏「收入手札」→ emit send-to-journal）
// ============================================================
describe('PhotoDiaryPanel 照片进手札', () => {
  it('全屏点击「收入手札」触发 send-to-journal 事件', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ images: ['data:image/png;base64,AAAA', 'data:image/png;base64,BBBB'] })],
    })
    await wrapper.findAll('.pd-img')[0].trigger('click')
    const btn = wrapper.find('[data-test="pd-send-journal"]')
    expect(btn.exists()).toBe(true)
    await btn.trigger('click')
    const ev = wrapper.emitted('send-to-journal')
    expect(ev).toBeTruthy()
    expect(ev![0]).toEqual([{ date: '2026-08-20', index: 0 }])
  })
})

// ============================================================
// P2：孤儿 API 挂 UI（续11）
//  - 整条（按日）日记说明编辑 → usePhotoDiary().setEntryCaption
//  - 整日删除 → usePhotoDiary().removeEntry
// ============================================================
describe('PhotoDiaryPanel 孤儿 API 挂 UI', () => {
  async function savedEntries() {
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    return saved.kvStore['hf:anchor:photo_diary']
  }

  it('编辑整条日记说明并持久化（setEntryCaption）', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ caption: '今天的天空' })],
    })
    await wrapper.find('[data-test="pd-edit-cap"]').trigger('click')
    const input = wrapper.find('[data-test="pd-cap-input"]')
    expect(input.exists()).toBe(true)
    await input.setValue('改后的整日说明')
    await wrapper.find('[data-test="pd-cap-save"]').trigger('click')
    expect((await savedEntries())[0].caption).toBe('改后的整日说明')
    // 编辑态退出
    expect(wrapper.find('[data-test="pd-cap-input"]').exists()).toBe(false)
  })

  it('取消编辑整条说明不改写原值', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ caption: '原说明' })],
    })
    await wrapper.find('[data-test="pd-edit-cap"]').trigger('click')
    await wrapper.find('[data-test="pd-cap-input"]').setValue('临时改')
    await wrapper.find('[data-test="pd-cap-cancel"]').trigger('click')
    expect((await savedEntries())[0].caption).toBe('原说明')
  })

  it('删除整日条目（removeEntry）', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ id: 'day_a', date: '2026-08-20', images: ['data:image/png;base64,AAAA'] }),
        entry({ id: 'day_b', date: '2026-08-19', images: ['data:image/png;base64,BBBB'] }),
      ],
    })
    expect((await savedEntries()).length).toBe(2)
    // 渲染顺序为倒序（最新在前）→ 第一条即 2026-08-20
    const delBtns = wrapper.findAll('[data-test="pd-del-day"]')
    expect(delBtns.length).toBe(2)
    await delBtns[0].trigger('click')
    const left = await savedEntries()
    expect(left.length).toBe(1)
    expect(left[0].id).toBe('day_b')
  })
})

// ============================================================
// 续13：照片墙按月分组（长列表可读性）
// ============================================================
describe('PhotoDiaryPanel 照片墙按月分组', () => {
  it('跨月照片按月份分组渲染并标注年月，组内按日倒序', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ id: 'a', date: '2026-09-20', images: ['data:image/png;base64,AAAA'] }),
        entry({ id: 'b', date: '2026-09-05', images: ['data:image/png;base64,BBBB'] }),
        entry({ id: 'c', date: '2026-08-15', images: ['data:image/png;base64,CCCC'] }),
      ],
    })
    const months = wrapper.findAll('.pd-month')
    expect(months.length).toBe(2)
    expect(months[0].text()).toBe('2026 年 9 月')
    expect(months[1].text()).toBe('2026 年 8 月')
    const entriesEls = wrapper.findAll('.pd-entry')
    expect(entriesEls.length).toBe(3)
    // 第一条为最新（9 月 20 日）
    expect(entriesEls[0].find('.pd-entry-date').text()).toBe('2026-09-20')
  })

  it('单月照片只渲染一个月份标题', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ id: 'a', date: '2026-08-20', images: ['A'] }),
        entry({ id: 'b', date: '2026-08-19', images: ['B'] }),
      ],
    })
    expect(wrapper.findAll('.pd-month').length).toBe(1)
    expect(wrapper.find('.pd-month').text()).toBe('2026 年 8 月')
  })
})

// ============================================================
// 相册：模式切换（长廊 / 按月 / 收藏册）+ 收藏册（新建/归入/筛选）
// ============================================================
describe('PhotoDiaryPanel 相册（长廊 + 收藏册）', () => {
  it('模式切换到长廊渲染扁平画廊，总数=全部照片，按月标题消失', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ date: '2026-09-20', images: ['A', 'B'] }),
        entry({ date: '2026-08-15', images: ['C'] }),
      ],
    })
    // 默认按月
    expect(wrapper.findAll('.pd-month').length).toBe(2)
    await wrapper.find('[data-test="pd-mode-corridor"]').trigger('click')
    expect(wrapper.find('.pd-corridor').exists()).toBe(true)
    expect(wrapper.findAll('.pd-corridor-item').length).toBe(3)
    expect(wrapper.findAll('.pd-month').length).toBe(0)
    // 点击长廊项开灯箱
    await wrapper.findAll('.pd-corridor-item')[0].trigger('click')
    expect(wrapper.find('.pd-viewer').exists()).toBe(true)
  })

  it('收藏册空状态提示', async () => {
    const wrapper = await mountPanel({ 'hf:anchor:photo_diary': [entry({ images: ['A'] })] })
    await wrapper.find('[data-test="pd-mode-album"]').trigger('click')
    expect(wrapper.text()).toContain('还没有相册')
  })

  it('新建相册并归入某日，相册视图只显示该日照片', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ id: 'day_a', date: '2026-08-20', images: ['A'] }),
        entry({ id: 'day_b', date: '2026-08-19', images: ['B'] }),
      ],
    })
    // 进入收藏册 → 新建
    await wrapper.find('[data-test="pd-mode-album"]').trigger('click')
    await wrapper.find('[data-test="pd-new-album-input"]').setValue('旅行')
    await wrapper.find('[data-test="pd-new-album"]').trigger('click')
    // 自动选中 → 相册视图
    expect(wrapper.find('.pd-album-title').text()).toBe('旅行')
    expect(wrapper.text()).toContain('这个相册还没有照片')
    // 返回列表，卡片可见
    await wrapper.find('[data-test="pd-album-back"]').trigger('click')
    const card = wrapper.find('[data-test="pd-album-card"]')
    expect(card.exists()).toBe(true)
    expect(card.find('.pd-album-name').text()).toBe('旅行')

    // 读取随机相册 id
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    const albumId = saved.kvStore['hf:anchor:photo_albums'][0].id

    // 切到按月，把 day_a 归入相册（渲染倒序：首条为 08-20）
    await wrapper.find('[data-test="pd-mode-month"]').trigger('click')
    const selects = wrapper.findAll('[data-test="pd-album-select"]')
    await selects[0].setValue(albumId)

    // 回到收藏册，点开相册 → 仅 day_a
    await wrapper.find('[data-test="pd-mode-album"]').trigger('click')
    await wrapper.find('[data-test="pd-album-card"]').trigger('click')
    const entriesEls = wrapper.findAll('.pd-entry')
    expect(entriesEls.length).toBe(1)
    expect(entriesEls[0].find('.pd-entry-date').text()).toBe('2026-08-20')
  })

  it('相册视图全屏内「设为封面」写封面且卡片列表随之变', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ id: 'day_a', date: '2026-08-20', images: ['A', 'B'] }),
      ],
    })
    // 进入收藏册 → 新建相册（建完自动选中进入相册视图）
    await wrapper.find('[data-test="pd-mode-album"]').trigger('click')
    await wrapper.find('[data-test="pd-new-album-input"]').setValue('旅行')
    await wrapper.find('[data-test="pd-new-album"]').trigger('click')
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    const albumId = saved.kvStore['hf:anchor:photo_albums'][0].id

    // 返回相册列表（清除选中），以便后续从卡片进入
    await wrapper.find('[data-test="pd-album-back"]').trigger('click')
    await wrapper.vm.$nextTick()

    // 切到按月，把 day_a 归入相册
    await wrapper.find('[data-test="pd-mode-month"]').trigger('click')
    const selects = wrapper.findAll('[data-test="pd-album-select"]')
    await selects[0].setValue(albumId)
    await wrapper.vm.$nextTick()

    // 回到收藏册列表 → 点开卡片
    await wrapper.find('[data-test="pd-mode-album"]').trigger('click')
    await wrapper.find('[data-test="pd-album-card"]').trigger('click')
    await wrapper.vm.$nextTick()

    // 点开第 2 张（index 1）灯箱 → 设为封面
    const imgs = wrapper.findAll('.pd-grid .pd-img')
    expect(imgs.length).toBe(2)
    await imgs[1].trigger('click')
    await wrapper.vm.$nextTick()
    const setBtn = wrapper.find('[data-test="pd-set-cover"]')
    expect(setBtn.exists()).toBe(true)
    await setBtn.trigger('click')
    await wrapper.vm.$nextTick()

    // 封面写入相册（date + index）
    await flushPanelDiary()
    const saved2 = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    const album = saved2.kvStore['hf:anchor:photo_albums'][0]
    expect(album.coverDate).toBe('2026-08-20')
    expect(album.coverIndex).toBe(1)
    // 当前封面按钮出现
    expect(wrapper.find('[data-test="pd-clear-cover"]').exists()).toBe(true)

    // 关闭灯箱，返回列表，卡片封面应反映自定义封面（index 1 = B）
    await wrapper.findAll('.pd-viewer-bar .pd-btn').find(b => b.text() === '关闭')!.trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-test="pd-album-back"]').trigger('click')
    await wrapper.vm.$nextTick()
    const cardImg = wrapper.find('[data-test="pd-album-card"] .pd-album-cover .pd-img')
    // PhotoTile 根为 <figure>，src 落在其内部 <img> 上，故查内层 img
    expect(cardImg.find('img').attributes('src')).toBe('B')
  })
})

// ============================================================
// 日历视图：连续记录 / 月历网格 / 近一年热力 / 那年今日
// （对标 Day One 日历+streak、一本日记 日历热力）
// ============================================================
describe('PhotoDiaryPanel 日历视图', () => {
  const A = 'data:image/png;base64,AAA'
  const B = 'data:image/png;base64,BBB'
  const pad = (n: number) => String(n).padStart(2, '0')
  const now = new Date()
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const thisMonthLabel = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月`

  it('切到日历渲染连续统计、月历与热力网格', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ id: 'today', date: todayStr, images: [A, B] })],
    })
    expect(wrapper.find('[data-test="pd-calendar"]').exists()).toBe(false)

    await wrapper.find('[data-test="pd-mode-calendar"]').trigger('click')
    expect(wrapper.find('[data-test="pd-calendar"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-cal-title"]').text()).toBe(thisMonthLabel)

    // 连续统计：今日 1 张 → 当前连续 1 天
    expect(wrapper.find('[data-test="pd-streak-current"]').text()).toBe('1')

    // 月历补齐整周；今日格显示张数徽标
    expect(wrapper.findAll('.pd-cal-cell').length % 7).toBe(0)
    const cell = wrapper.find(`[data-test="pd-cal-cell-${todayStr}"]`)
    expect(cell.exists()).toBe(true)
    expect(cell.find('.pd-cal-count').text()).toBe('2')

    // 热力：53 列 × 7 格
    expect(wrapper.findAll('.pd-heat-grid .pd-heat-col').length).toBe(53)
    expect(wrapper.findAll('.pd-heat-grid .pd-heat-cell').length).toBe(53 * 7)
  })

  it('点有照片的日期打开全屏查看', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ date: todayStr, images: [A, B] })],
    })
    await wrapper.find('[data-test="pd-mode-calendar"]').trigger('click')
    await wrapper.find(`[data-test="pd-cal-cell-${todayStr}"]`).trigger('click')
    expect(wrapper.find('.pd-viewer').exists()).toBe(true)
    expect(wrapper.find('.pd-viewer-idx').text()).toBe('1 / 2')
  })

  it('月份可前后切换并可回到本月', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ date: todayStr, images: [A] })],
    })
    await wrapper.find('[data-test="pd-mode-calendar"]').trigger('click')

    await wrapper.find('[data-test="pd-cal-prev"]').trigger('click')
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    expect(wrapper.find('[data-test="pd-cal-title"]').text()).toBe(
      `${prev.getFullYear()} 年 ${prev.getMonth() + 1} 月`,
    )

    await wrapper.find('[data-test="pd-cal-today"]').trigger('click')
    expect(wrapper.find('[data-test="pd-cal-title"]').text()).toBe(thisMonthLabel)
  })

  it('往年同月同日渲染「那年今日」卡片', async () => {
    const lastYear = `${now.getFullYear() - 1}-${todayStr.slice(5)}`
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ id: 'old', date: lastYear, images: [A], caption: '去年的今天' }),
        entry({ id: 'today', date: todayStr, images: [B] }),
      ],
    })
    await wrapper.find('[data-test="pd-mode-calendar"]').trigger('click')
    const otd = wrapper.find('[data-test="pd-otd"]')
    expect(otd.exists()).toBe(true)
    expect(otd.text()).toContain('1 年前')
    expect(otd.text()).toContain('去年的今天')
  })
})

// ============================================================
// T04：导出 zip + 打印 PDF（按钮存在 + 单张导出走通）
// ============================================================
describe('PhotoDiaryPanel T04 导出', () => {
  const IMG_A = 'data:image/png;base64,AAAA'
  const IMG_B = 'data:image/png;base64,BBBB'

  it('备份区含「导出 zip」「导出 PDF」按钮', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ images: [IMG_A] })],
    })
    expect(wrapper.find('[data-test="pd-export-zip"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-export-pdf"]').exists()).toBe(true)
  })

  it('查看器含「导出此张」按钮', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ images: [IMG_A, IMG_B] })],
    })
    await wrapper.findAll('.pd-img')[0].trigger('click')
    expect(wrapper.find('[data-test="pd-export-single"]').exists()).toBe(true)
  })

  it('点「导出此张」走通（触发下载，不抛）', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ images: [IMG_A] })],
    })
    // happy-dom 无 createObjectURL → 桩掉，避免 downloadBlob 抛错
    const origCreate = (URL as any).createObjectURL
    const origRevoke = (URL as any).revokeObjectURL
    const createSpy = vi.fn(() => 'blob:fake')
    ;(URL as any).createObjectURL = createSpy
    ;(URL as any).revokeObjectURL = vi.fn()
    await wrapper.findAll('.pd-img')[0].trigger('click')
    await wrapper.find('[data-test="pd-export-single"]').trigger('click')
    // 导出是异步（jszip 动态加载 + generateAsync），时长随机器抖动
    // ⇒ 轮询等待而非固定 sleep（固定 60ms 在全量跑时会 flaky）
    const deadline = Date.now() + 3000
    while (createSpy.mock.calls.length === 0 && Date.now() < deadline) {
      await new Promise(r => setTimeout(r, 25))
    }
    await wrapper.vm.$nextTick()
    expect((URL as any).createObjectURL).toHaveBeenCalled()
    ;(URL as any).createObjectURL = origCreate
    ;(URL as any).revokeObjectURL = origRevoke
  })
})

// ============================================================
describe('PhotoDiaryPanel 地图视图', () => {
  const A = 'data:image/png;base64,AAA'
  const B = 'data:image/png;base64,BBB'
  const D = '2026-10-01'

  const place = (over: Record<string, any> = {}) => ({
    id: 'pl1',
    name: '西湖',
    city: '杭州',
    type: 'travel',
    note: '',
    visitCount: 1,
    at: D,
    lng: 120.15,
    lat: 30.25,
    ...over,
  })

  it('照片日期匹配地点到访日期 → 渲染地球落点与统计', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ id: 'p1', date: D, images: [A, B] })],
      'hf:map_places_v2': [place()],
    })
    expect(wrapper.find('[data-test="pd-map"]').exists()).toBe(false)

    await wrapper.find('[data-test="pd-mode-map"]').trigger('click')
    expect(wrapper.find('[data-test="pd-map"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-map-place-count"]').text()).toBe('1')
    expect(wrapper.find('[data-test="pgb"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pgb-pin-pl1"]').exists()).toBe(true)
  })

  it('点落点展开当日照片，点缩略图打开灯箱', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ id: 'p1', date: D, images: [A, B] })],
      'hf:map_places_v2': [place()],
    })
    await wrapper.find('[data-test="pd-mode-map"]').trigger('click')
    expect(wrapper.find('[data-test="pd-map-detail"]').exists()).toBe(false)

    await wrapper.find('[data-test="pgb-pin-pl1"]').trigger('click')
    const detail = wrapper.find('[data-test="pd-map-detail"]')
    expect(detail.exists()).toBe(true)
    expect(detail.text()).toContain('西湖')
    expect(detail.text()).toContain('2 张')

    await wrapper.find('.pd-map-thumb').trigger('click')
    expect(wrapper.find('.pd-viewer').exists()).toBe(true)
  })

  it('无地点数据 → 地图空态引导', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ id: 'p1', date: D, images: [A] })],
    })
    await wrapper.find('[data-test="pd-mode-map"]').trigger('click')
    expect(wrapper.find('[data-test="pd-map-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-map-place-count"]').text()).toBe('0')
    expect(wrapper.find('[data-test="pgb"]').exists()).toBe(false)
  })
})

// ============================================================
// 长廊多选批量操作（多选/全选/批量删除入回收站/批量说明/按天归册）
// ============================================================
describe('PhotoDiaryPanel 长廊批量操作', () => {
  const IMG_A = 'data:image/png;base64,AAAA'
  const IMG_B = 'data:image/png;base64,BBBB'
  const IMG_C = 'data:image/png;base64,CCCC'

  async function enterMulti(kvStore: Record<string, any>) {
    const wrapper = await mountPanel(kvStore)
    await wrapper.find('[data-test="pd-mode-corridor"]').trigger('click')
    await wrapper.find('[data-test="pd-multi-toggle"]').trigger('click')
    return wrapper
  }

  it('进入多选后可选中/取消，统计与清空正确', async () => {
    const wrapper = await enterMulti({
      'hf:anchor:photo_diary': [entry({ images: [IMG_A, IMG_B] }), entry({ date: '2026-08-19', images: [IMG_C] })],
    })
    expect(wrapper.find('[data-test="pd-multi-toggle"]').text()).toContain('退出多选')
    const items = wrapper.findAll('[data-test="pd-corridor-item"]')
    expect(items.length).toBe(3)
    await items[0].trigger('click')
    expect(wrapper.find('[data-test="pd-sel-count"]').text()).toContain('1')
    // 再点同一张 = 取消
    await wrapper.findAll('[data-test="pd-corridor-item"]')[0].trigger('click')
    expect(wrapper.find('[data-test="pd-sel-count"]').text()).toContain('0')
    // 全选
    await wrapper.find('[data-test="pd-sel-all"]').trigger('click')
    expect(wrapper.find('[data-test="pd-sel-count"]').text()).toContain('3')
    await wrapper.find('[data-test="pd-sel-clear"]').trigger('click')
    expect(wrapper.find('[data-test="pd-sel-count"]').text()).toContain('0')
  })

  it('批量删除：所选照片移入回收站（而非物理删）', async () => {
    const wrapper = await enterMulti({
      'hf:anchor:photo_diary': [entry({ images: [IMG_A, IMG_B] })],
    })
    const prevConfirm = (window as any).confirm
    ;(window as any).confirm = vi.fn().mockReturnValue(true)
    const items = wrapper.findAll('[data-test="pd-corridor-item"]')
    await items[0].trigger('click')
    await items[1].trigger('click')
    expect(wrapper.find('[data-test="pd-sel-toolbar"]').exists()).toBe(true)
    await wrapper.find('[data-test="pd-batch-del"]').trigger('click')
    ;(window as any).confirm = prevConfirm
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    // 一天两图全删 → 整条移出，回收站两条
    expect(saved.kvStore['hf:anchor:photo_diary'].length).toBe(0)
    expect(saved.kvStore['hf:anchor:photo_trash'].length).toBe(2)
  })

  it('批量加说明：同一文案写入每张选中图', async () => {
    const wrapper = await enterMulti({
      'hf:anchor:photo_diary': [entry({ images: [IMG_A, IMG_B] })],
    })
    const items = wrapper.findAll('[data-test="pd-corridor-item"]')
    await items[0].trigger('click')
    await items[1].trigger('click')
    await wrapper.find('[data-test="pd-batch-caption-input"]').setValue('同游')
    await wrapper.find('[data-test="pd-batch-caption"]').trigger('click')
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore['hf:anchor:photo_diary'][0].captions).toEqual(['同游', '同游'])
  })

  it('按天归入相册：选中任一即把当天整组归册', async () => {
    const wrapper = await enterMulti({
      'hf:anchor:photo_diary': [entry({ images: [IMG_A, IMG_B] })],
      'hf:anchor:photo_albums': [{ id: 'al_1', name: '旅行', createdAt: '2026-01-01T00:00:00.000Z' }],
    })
    await wrapper.findAll('[data-test="pd-corridor-item"]')[0].trigger('click')
    await wrapper.find('[data-test="pd-batch-album-select"]').setValue('al_1')
    await wrapper.find('[data-test="pd-batch-album"]').trigger('click')
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore['hf:anchor:photo_diary'][0].albumId).toBe('al_1')
  })
})

// ============================================================
// 最爱（智能收藏相册）+ 查看器星标
// ============================================================
describe('PhotoDiaryPanel 最爱 / 收藏', () => {
  const IMG_A = 'data:image/png;base64,AAAA'
  const IMG_B = 'data:image/png;base64,BBBB'
  const IMG_C = 'data:image/png;base64,CCCC'

  it('最爱视图只显示收藏照片；无收藏给引导', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ date: '2026-08-20', images: [IMG_A, IMG_B] }),
        entry({ date: '2026-08-19', images: [IMG_C], favorites: [true] }),
      ],
    })
    await wrapper.find('[data-test="pd-mode-favorites"]').trigger('click')
    const favs = wrapper.findAll('[data-test="pd-fav-item"]')
    expect(favs.length).toBe(1) // 仅 08-19 收藏的那张（按图粒度，同日两张只收一张时也只出一张）
  })

  it('查看器星标按图切换收藏并反映到按钮态', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ date: '2026-08-20', images: [IMG_A, IMG_B] })],
    })
    await wrapper.find('[data-test="pd-mode-corridor"]').trigger('click')
    await wrapper.findAll('[data-test="pd-corridor-item"]')[0].trigger('click')
    const favBtn = wrapper.find('[data-test="pd-fav-toggle"]')
    expect(favBtn.text()).toContain('☆ 收藏')
    await favBtn.trigger('click')
    expect(wrapper.find('[data-test="pd-fav-toggle"]').text()).toContain('★ 已收藏')
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    // A1 按图：收藏的是当前这张（index 0），另一张不受影响
    expect(saved.kvStore['hf:anchor:photo_diary'][0].favorites).toEqual([true, false])
    // 再点取消
    await wrapper.find('[data-test="pd-fav-toggle"]').trigger('click')
    expect(wrapper.find('[data-test="pd-fav-toggle"]').text()).toContain('☆ 收藏')
  })
})

// ============================================================
// T05：每日一瞬 / 标签 / 筛选 / 仪式感 / 幻灯片入口
// ============================================================
describe('PhotoDiaryPanel T05 视图与筛选', () => {
  const seed = async () => ({
    'hf:anchor:photo_diary': [
      entry({
        date: '2026-08-20',
        images: ['data:image/png;base64,AAAA', 'data:image/png;base64,BBBB'],
        thumbs: ['data:image/png;base64,TA', 'data:image/png;base64,TB'],
        captions: ['海边', '山顶'],
        tags: [['旅行'], []],
      }),
      entry({ date: '2026-08-19', images: ['data:image/png;base64,CCCC'], caption: '晨光' }),
    ],
  })

  it('「每日一瞬」视图渲染横条', async () => {
    const wrapper = await mountPanel(await seed())
    await wrapper.find('[data-test="pd-mode-daily"]').trigger('click')
    expect(wrapper.find('[data-test="pd-daily"]').exists()).toBe(true)
  })

  it('「标签」视图按标签分组渲染', async () => {
    const wrapper = await mountPanel(await seed())
    await wrapper.find('[data-test="pd-mode-tags"]').trigger('click')
    expect(wrapper.find('[data-test="pd-tags"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-tag-旅行"]').exists()).toBe(true)
  })

  it('标签视图点标签 → 跳到长廊并只显示命中', async () => {
    const wrapper = await mountPanel(await seed())
    await wrapper.find('[data-test="pd-mode-tags"]').trigger('click')
    await wrapper.find('[data-test="pd-tag-旅行"]').trigger('click')
    // 跳到长廊（筛选生效）。语义：filterPhotoEntries「任一图命中即保留该天」
    // ⇒ 命中 1 天，该天 2 张全部保留（E6），故长廊显示 2 项。
    expect(wrapper.find('[data-test="pd-filter-count"]').text()).toContain('命中 1 天')
    const items = wrapper.findAll('[data-test="pd-corridor-item"]')
    expect(items.length).toBe(2)
  })

  it('筛选栏关键词命中说明', async () => {
    const wrapper = await mountPanel(await seed())
    await wrapper.find('[data-test="pd-mode-corridor"]').trigger('click')
    await wrapper.find('[data-test="pd-filter-keyword"]').setValue('晨光')
    const items = wrapper.findAll('[data-test="pd-corridor-item"]')
    expect(items.length).toBe(1)
  })

  it('清除筛选恢复全量', async () => {
    const wrapper = await mountPanel(await seed())
    await wrapper.find('[data-test="pd-mode-corridor"]').trigger('click')
    await wrapper.find('[data-test="pd-filter-keyword"]').setValue('晨光')
    expect(wrapper.findAll('[data-test="pd-corridor-item"]').length).toBe(1)
    await wrapper.find('[data-test="pd-filter-reset"]').trigger('click')
    expect(wrapper.findAll('[data-test="pd-corridor-item"]').length).toBe(3)
  })

  it('筛选栏只出现在长廊/按月/收藏册，不出现在日历/地图', async () => {
    const wrapper = await mountPanel(await seed())
    await wrapper.find('[data-test="pd-mode-calendar"]').trigger('click')
    expect(wrapper.find('[data-test="pd-filter"]').exists()).toBe(false)
    await wrapper.find('[data-test="pd-mode-corridor"]').trigger('click')
    expect(wrapper.find('[data-test="pd-filter"]').exists()).toBe(true)
  })

  it('仪式感卡片渲染（四态之一）', async () => {
    const wrapper = await mountPanel(await seed())
    expect(wrapper.find('[data-test="pd-ritual-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-ritual-card"]').text().length).toBeGreaterThan(0)
  })

  it('放映按钮打开幻灯片覆盖层', async () => {
    const wrapper = await mountPanel(await seed())
    await wrapper.find('[data-test="pd-slideshow-open"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="pd-slideshow"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-slideshow-count"]').text()).toContain('/ 3')
    // 关闭覆盖层，清掉放映定时器——避免遗留 setInterval 跨文件污染后续用例（§0.6 零泄漏）
    await wrapper.find('[data-test="pd-slideshow-close"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="pd-slideshow"]').exists()).toBe(false)
  })

  it('幻灯片关闭后覆盖层消失', async () => {
    const wrapper = await mountPanel(await seed())
    await wrapper.find('[data-test="pd-slideshow-open"]').trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-test="pd-slideshow-close"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="pd-slideshow"]').exists()).toBe(false)
  })

  it('查看器内加标签 → 落库', async () => {
    const wrapper = await mountPanel(await seed())
    await wrapper.find('[data-test="pd-mode-corridor"]').trigger('click')
    await wrapper.findAll('[data-test="pd-corridor-item"]')[0].trigger('click')
    const input = wrapper.find('[data-test="pd-viewer-tag-input"]')
    expect(input.exists()).toBe(true)
    await input.setValue('日落')
    await wrapper.find('[data-test="pd-viewer-tag-add"]').trigger('click')
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore['hf:anchor:photo_diary'][0].tags[0]).toContain('日落')
  })
})

// ============================================================
// T05-5d 跨房间联动：「完成并留影」意图
// ============================================================
describe('PhotoDiaryPanel T05 跨房间留影意图', () => {
  const seed = () => ({
    'hf:anchor:photo_diary': [
      entry({ date: '2026-08-19', images: ['data:image/png;base64,CCCC'] }),
    ],
  })

  /**
   * 内联挂载（不复用 mountPanel）：因为要测的是「意图在面板挂载**前**已存在」，
   * 必须在**同一个模块 registry** 里先 import bridge 发意图、再 import 面板。
   * mountPanel() 内部会 vi.resetModules() ⇒ 会让桥变成另一个实例，测不到真实路径。
   */
  async function mountWithPresetIntent(date: string) {
    await flushPanelDiary()
  vi.resetModules()
    const storageMock = createMockStorage()
    storageMock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: await seed(), sessions: [], crystals: [] }))
    ;(globalThis as any).localStorage = storageMock
    const core = await import('../../engine/storage/core')
  core.invalidateCache()
  flushPanelDiary = core.flushStorage
    const bridge = await import('../../modules/anchor/photo-diary-bridge')
    bridge.requestPhotoCapture(date)
    const mod = await import('../PhotoDiaryPanel.vue')
    const wrapper = mount(mod.default, { global: { stubs: { Teleport: true } } })
    await wrapper.vm.$nextTick()
    return { wrapper, bridge }
  }

  it('面板挂载前已存在的留影意图也要被响应（immediate watch）', async () => {
    // 复现真实流程：Dock 先 requestPhotoCapture() 再 router.push 跳 /anchor
    // ⇒ 面板是在意图已存在**之后**才挂载的。若 watch 无 immediate，回调永不触发。
    const { wrapper } = await mountWithPresetIntent('2026-08-19')
    const dateInput = wrapper.find('input[type="date"].pd-date')
    expect((dateInput.element as HTMLInputElement).value).toBe('2026-08-19')
  })

  it('意图被消费后清除，不会重复响应', async () => {
    const { bridge } = await mountWithPresetIntent('2026-08-19')
    expect(bridge.hasPhotoCaptureIntent(), '第一次挂载应已消费意图').toBe(false)
  })
})

// ============================================================
// P3：照片统计视图（按张 / 按天 / 按月 / 按年 / 自定义时间段）
// ============================================================
describe('PhotoDiaryPanel P3 统计视图', () => {
  const statsSeed = () => ({
    'hf:anchor:photo_diary': [
      entry({ date: '2026-08-20', images: ['data:image/png;base64,AAAA', 'data:image/png;base64,BBBB'] }),
      entry({ date: '2026-08-19', images: ['data:image/png;base64,CCCC'] }),
    ],
  })

  it('统计按钮进入统计视图：总览卡数字 + 按月柱状图（默认维度）', async () => {
    const wrapper = await mountPanel(statsSeed())
    await wrapper.find('[data-test="pd-mode-stats"]').trigger('click')
    expect(wrapper.find('[data-test="pd-stats"]').exists()).toBe(true)
    // 总张数 3（2 + 1）；记录天数 2
    expect(wrapper.find('[data-test="pd-stats-total"]').text()).toBe('3')
    expect(wrapper.text()).toContain('记录天数')
    // 默认按月 ⇒ 2026-08 柱存在且 count 为 3
    const bar = wrapper.find('[data-test="pd-stats-bar-2026-08"]')
    expect(bar.exists()).toBe(true)
    expect(bar.text()).toContain('3')
  })

  it('维度切换：按年 / 按日 / 自定义', async () => {
    const wrapper = await mountPanel(statsSeed())
    await wrapper.find('[data-test="pd-mode-stats"]').trigger('click')

    await wrapper.find('[data-test="pd-stats-tab-year"]').trigger('click')
    expect(wrapper.find('[data-test="pd-stats-bar-2026"]').exists()).toBe(true)

    await wrapper.find('[data-test="pd-stats-tab-day"]').trigger('click')
    // 按日 = 最近 30 天逐日连续 ⇒ 恰好 30 根柱
    expect(wrapper.findAll('.pd-stats-bar').length).toBe(30)

    await wrapper.find('[data-test="pd-stats-tab-range"]').trigger('click')
    expect(wrapper.find('[data-test="pd-stats-range"]').exists()).toBe(true)
    // 默认预设「这一年」⇒ 起止均为本年内
    expect(wrapper.find('[data-test="pd-stats-range-result"]').text()).toContain('3')
  })

  it('自定义时间段：预设 chip「全部」取库内首末有照日', async () => {
    const wrapper = await mountPanel(statsSeed())
    await wrapper.find('[data-test="pd-mode-stats"]').trigger('click')
    await wrapper.find('[data-test="pd-stats-tab-range"]').trigger('click')
    await wrapper.find('[data-test="pd-stats-preset-all"]').trigger('click')
    const result = wrapper.find('[data-test="pd-stats-range-result"]')
    expect(result.text()).toContain('3') // 共 3 张
    expect(result.text()).toContain('2') // 2 天有记录
    // 起止输入框回填为库内首末
    const from = wrapper.find('[data-test="pd-stats-range-from"]').element as HTMLInputElement
    const to = wrapper.find('[data-test="pd-stats-range-to"]').element as HTMLInputElement
    expect(from.value).toBe('2026-08-19')
    expect(to.value).toBe('2026-08-20')
  })

  it('统计视图不受筛选栏影响（不在 filterableView 三视图内）', async () => {
    const wrapper = await mountPanel(statsSeed())
    await wrapper.find('[data-test="pd-mode-stats"]').trigger('click')
    expect(wrapper.find('[data-test="pd-filter"]').exists()).toBe(false)
  })
})

// ============================================================
// T06-1 查看器缩放 + 滑动手势
// ============================================================
describe('PhotoDiaryPanel T06-1 缩放与手势', () => {
  const IMG_A = 'data:image/png;base64,AAAA'
  const IMG_B = 'data:image/png;base64,BBBB'
  const seedTwo = () => ({
    'hf:anchor:photo_diary': [entry({ date: '2026-08-20', images: [IMG_A, IMG_B] })],
  })

  async function openViewerAt(wrapper: any) {
    await wrapper.find('[data-test="pd-mode-corridor"]').trigger('click')
    await wrapper.findAll('[data-test="pd-corridor-item"]')[0].trigger('click')
    await wrapper.vm.$nextTick()
  }

  it('双击stage在1x↔2.5x间切换', async () => {
    const wrapper = await mountPanel(seedTwo())
    await openViewerAt(wrapper)
    const stage = wrapper.find('[data-test="pd-viewer-stage"]')
    expect(stage.attributes('data-zoom')).toBe('1.00')
    await stage.trigger('dblclick', { clientX: 400, clientY: 300 })
    expect(wrapper.find('[data-test="pd-viewer-stage"]').attributes('data-zoom')).toBe('2.50')
    expect(wrapper.find('[data-test="pd-viewer-zoom-badge"]').exists()).toBe(true)
    await stage.trigger('dblclick', { clientX: 400, clientY: 300 })
    expect(wrapper.find('[data-test="pd-viewer-stage"]').attributes('data-zoom')).toBe('1.00')
  })

  it('滚轮向上放大、向下缩小，且钳制在1–4x', async () => {
    const wrapper = await mountPanel(seedTwo())
    await openViewerAt(wrapper)
    const stage = wrapper.find('[data-test="pd-viewer-stage"]')
    await stage.trigger('wheel', { deltaY: -100, clientX: 400, clientY: 300 })
    const z1 = Number(wrapper.find('[data-test="pd-viewer-stage"]').attributes('data-zoom'))
    expect(z1).toBeGreaterThan(1)
    expect(z1).toBeLessThan(1.3) // 1×1.15
    // 一路放大到顶
    for (let i = 0; i < 20; i++) await stage.trigger('wheel', { deltaY: -100, clientX: 400, clientY: 300 })
    expect(Number(wrapper.find('[data-test="pd-viewer-stage"]').attributes('data-zoom'))).toBe(4)
    // 一路缩小回底
    for (let i = 0; i < 40; i++) await stage.trigger('wheel', { deltaY: 100, clientX: 400, clientY: 300 })
    expect(Number(wrapper.find('[data-test="pd-viewer-stage"]').attributes('data-zoom'))).toBe(1)
  })

  it('1x态横拖超过阈值切图；未达阈值不切', async () => {
    const wrapper = await mountPanel(seedTwo())
    await openViewerAt(wrapper)
    const stage = wrapper.find('[data-test="pd-viewer-stage"]')
    // 小拖拽（<80px）⇒ 不切
    await stage.trigger('pointerdown', { pointerId: 1, clientX: 500, clientY: 300 })
    await stage.trigger('pointermove', { pointerId: 1, clientX: 460, clientY: 300 })
    await stage.trigger('pointerup', { pointerId: 1, clientX: 460, clientY: 300 })
    expect(wrapper.find('.pd-viewer-idx').text()).toContain('1 / 2')
    // 大拖拽（<-80px，向左滑 ⇒ 下一张）
    await stage.trigger('pointerdown', { pointerId: 1, clientX: 500, clientY: 300 })
    await stage.trigger('pointermove', { pointerId: 1, clientX: 380, clientY: 300 })
    await stage.trigger('pointermove', { pointerId: 1, clientX: 300, clientY: 300 })
    await stage.trigger('pointerup', { pointerId: 1, clientX: 300, clientY: 300 })
    expect(wrapper.find('.pd-viewer-idx').text()).toContain('2 / 2')
    // 切图即复位缩放
    expect(wrapper.find('[data-test="pd-viewer-stage"]').attributes('data-zoom')).toBe('1.00')
  })

  it('缩放态拖拽=pan（不切图），且平移量写进transform', async () => {
    const wrapper = await mountPanel(seedTwo())
    await openViewerAt(wrapper)
    const stage = wrapper.find('[data-test="pd-viewer-stage"]')
    await stage.trigger('dblclick', { clientX: 400, clientY: 300 }) // 2.5x
    await stage.trigger('pointerdown', { pointerId: 1, clientX: 500, clientY: 300 })
    await stage.trigger('pointermove', { pointerId: 1, clientX: 420, clientY: 280 })
    await stage.trigger('pointerup', { pointerId: 1, clientX: 420, clientY: 280 })
    // 未切图
    expect(wrapper.find('.pd-viewer-idx').text()).toContain('1 / 2')
    // transform 含非零 translate（pan 生效）
    const img = wrapper.find('.pd-viewer-img')
    expect(img.attributes('style')).toContain('translate(')
    const m = /translate\((-?[\d.]+)px/.exec(img.attributes('style') || '')
    expect(m && Number(m[1])).not.toBe(0)
  })

  it('拖拽后的合成click被吞（不误关闭查看器）', async () => {
    const wrapper = await mountPanel(seedTwo())
    await openViewerAt(wrapper)
    const stage = wrapper.find('[data-test="pd-viewer-stage"]')
    await stage.trigger('pointerdown', { pointerId: 1, clientX: 500, clientY: 300 })
    await stage.trigger('pointermove', { pointerId: 1, clientX: 460, clientY: 300 })
    await stage.trigger('pointerup', { pointerId: 1, clientX: 460, clientY: 300 })
    await stage.trigger('click')
    // 查看器仍在
    expect(wrapper.find('[data-test="pd-viewer-stage"]').exists()).toBe(true)
    // 无拖拽的单击才关闭
    await stage.trigger('click')
    expect(wrapper.find('[data-test="pd-viewer-stage"]').exists()).toBe(false)
  })
})

// ============================================================
// T06-2 重复照片清理（查重视图）
// ============================================================
describe('PhotoDiaryPanel T06-2 重复照片清理', () => {
  const IMG_A = 'data:image/png;base64,AAAA'
  const IMG_B = 'data:image/png;base64,BBBB'
  const IMG_C = 'data:image/png;base64,CCCC'
  // 08-20 有 A 的两个副本（index 0 / 2）；08-19 全独一张
  const dupesSeed = async () => ({
    'hf:anchor:photo_diary': [
      entry({ date: '2026-08-20', images: [IMG_A, IMG_B, IMG_A] }),
      entry({ date: '2026-08-19', images: [IMG_C] }),
    ],
  })
  const savedEntries = async () => {
    await flushPanelDiary()
    return JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage')).kvStore['hf:anchor:photo_diary']
  }
  const savedTrash = async () => {
    await flushPanelDiary()
    return JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage')).kvStore['hf:anchor:photo_trash']
  }

  it('pd-mode-dupes 切换到查重视图，渲染组卡片与汇总徽章', async () => {
    const wrapper = await mountPanel(await dupesSeed())
    await wrapper.find('[data-test="pd-mode-dupes"]').trigger('click')
    expect(wrapper.find('[data-test="pd-dupes"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-dupes-group-0"]').exists()).toBe(true)
    const badge = wrapper.find('[data-test="pd-dupes-summary"]')
    expect(badge.text()).toContain('1 组')
    expect(badge.text()).toContain('可清理 1 张')
    // 组内两张缩略图：keep 带「保留」、副本带「待清理」
    const flags = wrapper.findAll('[data-test="pd-dupes-group-0"] .pd-dupes-flag').map(n => n.text())
    expect(flags).toEqual(['保留', '待清理'])
  })

  it('点击缩略图切换 keep ⇒ 「清理此组」后库中留下的是新 keep', async () => {
    const wrapper = await mountPanel(await dupesSeed())
    await wrapper.find('[data-test="pd-mode-dupes"]').trigger('click')
    // 组内渲染序：[keep(08-20#0), dupe(08-20#2)] ⇒ 点第二张把 keep 换成原 index 2
    await wrapper.find('[data-test="pd-dupes-thumb-0-1"]').trigger('click')
    await wrapper.find('[data-test="pd-dupes-clean-0"]').trigger('click')

    const d820 = (await savedEntries()).find((e: any) => e.date === '2026-08-20')
    // 删的是旧 keep（原 index 0）⇒ 剩 [B, A]（若删错成 index 2 则会剩 [A, B]）
    expect(d820.images).toEqual([IMG_B, IMG_A])
    expect((await savedTrash()).length).toBe(1)
    expect((await savedTrash())[0].images).toEqual([IMG_A])
  })

  it('「一键清理全部」⇒ entries 减少、回收站计数增加', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [
        entry({ date: '2026-08-20', images: [IMG_A, IMG_B, IMG_A] }),
        entry({ date: '2026-08-19', images: [IMG_C, IMG_C] }),
      ],
    })
    await wrapper.find('[data-test="pd-mode-dupes"]').trigger('click')
    expect(wrapper.find('[data-test="pd-dupes-summary"]').text()).toContain('可清理 2 张')

    await wrapper.find('[data-test="pd-dupes-purge-all"]').trigger('click')

    const entries = await savedEntries()
    expect(entries.find((e: any) => e.date === '2026-08-20').images).toEqual([IMG_A, IMG_B])
    expect(entries.find((e: any) => e.date === '2026-08-19').images).toEqual([IMG_C])
    expect((await savedTrash()).length).toBe(2)
    // 回收站按钮徽章计数同步 +2
    expect(wrapper.text()).toContain('(2)')
  })

  it('无重复时显示 pd-dupes-empty，一键清理按钮禁用', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ date: '2026-08-20', images: [IMG_A, IMG_B] })],
    })
    await wrapper.find('[data-test="pd-mode-dupes"]').trigger('click')
    expect(wrapper.find('[data-test="pd-dupes-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-dupes-empty"]').text()).toContain('每张都是独一张')
    const purgeAll = wrapper.find('[data-test="pd-dupes-purge-all"]')
    expect(purgeAll.exists()).toBe(true)
    expect(purgeAll.attributes('disabled')).toBeDefined()
  })
})

// ============================================================
// T06-3 存储用量管理（存储视图：进度条 / 预算 / 备份引导 / 清空回收站）
// ============================================================
describe('PhotoDiaryPanel T06-3 存储用量', () => {
  const IMG_A = 'data:image/png;base64,' + 'A'.repeat(200)
  const IMG_B = 'data:image/png;base64,' + 'B'.repeat(200)
  const storageSeed = async () => ({
    'hf:anchor:photo_diary': [entry({ date: '2026-08-20', images: [IMG_A, IMG_B] })],
  })

  it('pd-mode-storage 切到存储视图：进度条 / 分项条 / 预算区渲染，fill 带宽高样式', async () => {
    const wrapper = await mountPanel(await storageSeed())
    await wrapper.find('[data-test="pd-mode-storage"]').trigger('click')
    expect(wrapper.find('[data-test="pd-storage"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-storage-bar"]').exists()).toBe(true)
    const fill = wrapper.find('[data-test="pd-storage-fill"]')
    expect(fill.exists()).toBe(true)
    expect(fill.attributes('style')).toContain('width')
    expect(wrapper.find('[data-test="pd-storage-breakdown"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-storage-budget-input"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-storage-level"]').text()).toBe('安全')
  })

  it('预算改极小 + 保存 ⇒ pct 封顶 100%，分档显示「已超预算」且落库', async () => {
    const wrapper = await mountPanel(await storageSeed())
    await wrapper.find('[data-test="pd-mode-storage"]').trigger('click')
    expect(wrapper.find('[data-test="pd-storage-pct"]').text()).toBe('0%')

    // 种子图约 600+ 字符；预算 0.0002 MB = 200 字符 < 占用 ⇒ 超预算
    await wrapper.find('[data-test="pd-storage-budget-input"]').setValue('0.0002')
    await wrapper.find('[data-test="pd-storage-budget-save"]').trigger('click')
    await wrapper.vm.$nextTick()

    // pct 文本展示真实超用比例（进度条视觉封顶 100%，但文案如实显示 >100%）
    const pctText = wrapper.find('[data-test="pd-storage-pct"]').text()
    expect(parseInt(pctText, 10)).toBeGreaterThanOrEqual(100)
    expect(wrapper.find('[data-test="pd-storage-level"]').text()).toBe('已超预算')
    // H4 后预算走统一 KV：flush 后读 heartflow:storage.kvStore，且不再产生裸键
    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage')!)
    expect(saved.kvStore['hf:anchor:photo_budget']).toBe(0.0002)
    expect((globalThis as any).localStorage.getItem('hf:anchor:photo_budget')).toBeNull()
  })

  it('pd-storage-backup 点击 ⇒ 走导出 zip 链路（触发下载）', async () => {
    const wrapper = await mountPanel(await storageSeed())
    await wrapper.find('[data-test="pd-mode-storage"]').trigger('click')
    // happy-dom 无 createObjectURL → 桩掉，避免 downloadBlob 抛错
    const origCreate = (URL as any).createObjectURL
    const origRevoke = (URL as any).revokeObjectURL
    const createSpy = vi.fn(() => 'blob:fake')
    ;(URL as any).createObjectURL = createSpy
    ;(URL as any).revokeObjectURL = vi.fn()
    await wrapper.find('[data-test="pd-storage-backup"]').trigger('click')
    // 导出是异步（jszip 动态加载 + generateAsync）⇒ 轮询等待而非固定 sleep
    const deadline = Date.now() + 3000
    while (createSpy.mock.calls.length === 0 && Date.now() < deadline) {
      await new Promise(r => setTimeout(r, 25))
    }
    await wrapper.vm.$nextTick()
    expect((URL as any).createObjectURL).toHaveBeenCalled()
    ;(URL as any).createObjectURL = origCreate
    ;(URL as any).revokeObjectURL = origRevoke
  })

  it('pd-storage-empty-trash 点击 ⇒ 回收站清空、徽章归零', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ date: '2026-08-20', images: [IMG_A] })],
      'hf:anchor:photo_trash': [
        {
          id: 't1',
          date: '2026-08-19',
          images: [IMG_B],
          thumbs: [],
          captions: [],
          deletedAt: new Date().toISOString(),
        },
      ],
    })
    // 回收站按钮徽章先显示 1 项
    expect(wrapper.text()).toContain('(1)')
    await wrapper.find('[data-test="pd-mode-storage"]').trigger('click')
    // emptyTrashAll 走 window.confirm ⇒ 桩掉（恢复原实现，避免污染后续用例）
    const origConfirm = window.confirm
    window.confirm = vi.fn(() => true) as any
    const emptyBtn = wrapper.find('[data-test="pd-storage-empty-trash"]')
    expect(emptyBtn.exists()).toBe(true)
    expect(emptyBtn.attributes('disabled')).toBeUndefined()
    await emptyBtn.trigger('click')
    expect(window.confirm).toHaveBeenCalled()
    window.confirm = origConfirm

    await flushPanelDiary()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore['hf:anchor:photo_trash']).toEqual([])
    // 徽章归零（v-if="trashCount" 的 span 消失）
    expect(wrapper.text()).not.toContain('(1)')
  })
})

// ============================================================
// T06-4 照片详情页（查看器内详情抽屉）
// ============================================================
describe('PhotoDiaryPanel T06-4 照片详情', () => {
  // 'QUJDRA==' → 4 字节；格式 PNG
  const IMG = 'data:image/png;base64,QUJDRA=='
  const seedOne = () => ({
    'hf:anchor:photo_diary': [entry({ date: '2026-08-20', images: [IMG] })],
  })

  async function openDetail(wrapper: any) {
    await wrapper.find('[data-test="pd-mode-corridor"]').trigger('click')
    await wrapper.findAll('[data-test="pd-corridor-item"]')[0].trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-test="pd-detail-open"]').trigger('click')
    await wrapper.vm.$nextTick()
  }

  it('详情抽屉：归属日期 / 格式 / 体积 / 收藏 / 相册 / 标签 全部渲染', async () => {
    const wrapper = await mountPanel(seedOne())
    // 未打开查看器 ⇒ 无详情抽屉
    expect(wrapper.find('[data-test="pd-detail"]').exists()).toBe(false)

    await openDetail(wrapper)

    expect(wrapper.find('[data-test="pd-detail"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-detail-date"]').text()).toContain('2026-08-20')
    expect(wrapper.find('[data-test="pd-detail-format"]').text()).toContain('PNG')
    // 4 字节 ⇒ formatPhotoBytes ⇒ '4 B'
    expect(wrapper.find('[data-test="pd-detail-bytes"]').text()).toContain('4 B')
    expect(wrapper.find('[data-test="pd-detail-fav"]').text()).toContain('未收藏')
    expect(wrapper.find('[data-test="pd-detail-album"]').text()).toContain('未归入相册')
    expect(wrapper.find('[data-test="pd-detail-dims"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-detail-created"]').text()).not.toHaveLength(0)
    expect(wrapper.find('[data-test="pd-detail-edits"]').text()).toContain('原图未编辑')
  })

  it('关闭按钮 ⇒ 抽屉消失；重新打开仍可用', async () => {
    const wrapper = await mountPanel(seedOne())
    await openDetail(wrapper)
    expect(wrapper.find('[data-test="pd-detail"]').exists()).toBe(true)

    await wrapper.find('[data-test="pd-detail-close"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="pd-detail"]').exists()).toBe(false)

    await wrapper.find('[data-test="pd-detail-open"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="pd-detail"]').exists()).toBe(true)
  })

  it('关闭查看器 ⇒ 详情抽屉一并收起', async () => {
    const wrapper = await mountPanel(seedOne())
    await openDetail(wrapper)
    expect(wrapper.find('[data-test="pd-detail"]').exists()).toBe(true)

    // 点查看器底栏「关闭」
    const closeBtn = wrapper.findAll('.pd-viewer-bar .pd-btn').find((b: any) => b.text() === '关闭')
    expect(closeBtn).toBeTruthy()
    await closeBtn!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="pd-detail"]').exists()).toBe(false)
  })

  it('已归入相册时显示相册名（相册为条目级 albumId）', async () => {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ date: '2026-08-20', images: [IMG], albumId: 'alb_1' })],
      'hf:anchor:photo_albums': [{ id: 'alb_1', name: '秋日散步', createdAt: '2026-08-01T00:00:00.000Z' }],
    })
    await openDetail(wrapper)
    expect(wrapper.find('[data-test="pd-detail-album"]').text()).toContain('秋日散步')
  })
})

// ============================================================
// 键盘可达性 / 可访问名（交互语义补齐波）
// ============================================================
describe('PhotoDiaryPanel 键盘可达性与可访问名', () => {
  const IMG = 'data:image/png;base64,AAA'
  const IMG2 = 'data:image/png;base64,BBB'

  /** 默认按月分组；长廊（扁平缩略图）需切模式才有 */
  async function mountCorridor() {
    const wrapper = await mountPanel({
      'hf:anchor:photo_diary': [entry({ images: [IMG, IMG2] })],
    })
    await wrapper.find('[data-test="pd-mode-corridor"]').trigger('click')
    await wrapper.vm.$nextTick()
    return wrapper
  }

  it('长廊缩略图是 role=button + tabindex=0 且可访问名非空', async () => {
    const wrapper = await mountCorridor()
    const items = wrapper.findAll('.pd-corridor-item')
    expect(items.length).toBeGreaterThan(0)
    for (const it of items) {
      expect(it.attributes('role')).toBe('button')
      expect(it.attributes('tabindex')).toBe('0')
      expect(it.attributes('aria-label')).toBeTruthy()
    }
  })

  it('键盘 Enter 可打开全屏查看器（无需鼠标）', async () => {
    const wrapper = await mountCorridor()
    expect(wrapper.find('.pd-viewer').exists()).toBe(false)
    await wrapper.findAll('.pd-corridor-item')[0].trigger('keydown.enter')
    expect(wrapper.find('.pd-viewer').exists()).toBe(true)
  })

  it('全屏查看器具备 dialog 语义且打开时焦点移入浮层', async () => {
    const wrapper = await mountCorridor()
    // VTU 默认挂载到游离节点，happy-dom 不会更新 document.activeElement
    // ⇒ 改为断言 focus() 的调用目标就是对话框本体
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')
    await wrapper.findAll('.pd-img')[0].trigger('click')
    await wrapper.vm.$nextTick()
    const dlg = wrapper.find('.pd-viewer')
    expect(dlg.attributes('role')).toBe('dialog')
    expect(dlg.attributes('aria-modal')).toBe('true')
    expect(dlg.attributes('aria-label')).toBeTruthy()
    expect(dlg.attributes('tabindex')).toBe('-1')
    const dlgEl = dlg.element
    expect(focusSpy.mock.instances.some((el: any) => el === dlgEl)).toBe(true)
    focusSpy.mockRestore()
  })

  it('Esc 可关闭全屏查看器（未缩放时）', async () => {
    const wrapper = await mountCorridor()
    await wrapper.findAll('.pd-img')[0].trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.pd-viewer').exists()).toBe(true)
    await wrapper.find('.pd-viewer').trigger('keydown.esc')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.pd-viewer').exists()).toBe(false)
  })

  it('日期 / 文件 / 筛选控件均有可访问名', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('input.pd-date').attributes('aria-label')).toBe('记录日期')
    const fileInputs = wrapper.findAll('input[type="file"]')
    expect(fileInputs.length).toBeGreaterThan(0)
    for (const f of fileInputs) expect(f.attributes('aria-label')).toBeTruthy()
  })
})

// ============================================================
// T5-5 · 灯箱关联入口（按钮 + 相关记录计数 + 打开选择器）
// ============================================================
describe('PhotoDiaryPanel 灯箱关联入口', () => {
  const A = 'data:image/png;base64,AAA_T55'

  it('灯箱显示「关联」按钮与相关记录数，点击打开共用选择器', async () => {
    const wrapper = await mountPanel({ 'hf:anchor:photo_diary': [entry({ images: [A] })] })
    await wrapper.findAll('.pd-img')[0].trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.pd-viewer').exists()).toBe(true)

    const linkBtn = wrapper.find('[data-test="pd-link-open"]')
    expect(linkBtn.exists()).toBe(true)
    const count = wrapper.find('[data-test="pd-link-count"]')
    expect(count.exists()).toBe(true)
    expect(count.text()).toContain('相关记录')

    await linkBtn.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent({ name: 'RecordLinkPicker' }).exists()).toBe(true)
  })
})
