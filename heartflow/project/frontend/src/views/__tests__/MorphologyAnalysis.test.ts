// ============================================================
// MorphologyAnalysis 视图测试 · 古典语引形态解析房间（Phase A）
// 验证：标题经 RoomLayout 下传、希腊/梵语解析、连声还原、一形多解、房间注册。
// 宪法红线：全本地静态数据、零网络；引擎纯函数，测试不 mock 引擎、只桩 RoomLayout。
// ============================================================
import { describe, expect, it } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

// ---- 桩 RoomLayout：渲染 title props + 默认插槽（shallow 下透传正文）----
const roomLayoutStub = {
  props: ['title', 'kicker', 'subtitle'],
  template:
    '<div><i class="stub-room-title">{{ title }}</i><i class="stub-room-kicker">{{ kicker }}</i><slot /></div>',
}

async function mountView() {
  const { default: MorphologyAnalysis } = await import('../MorphologyAnalysis.vue')
  return mount(MorphologyAnalysis, {
    shallow: true,
    global: {
      stubs: {
        Teleport: true,
        Transition: true,
        RoomLayout: roomLayoutStub,
      },
    },
  })
}

async function typeForm(wrapper: any, value: string) {
  const input = wrapper.find('input')
  await input.setValue(value)
  await flushPromises()
  await wrapper.vm.$nextTick()
}

describe('MorphologyAnalysis 视图', () => {
  it('标题经 RoomLayout 下传为「古典语引」', async () => {
    const wrapper = await mountView()
    expect(wrapper.find('.stub-room-title').text()).toBe('古典语引')
  })

  it('罗马化希腊语 esti 自动多语言匹配 → 古希腊语 + 引用形 εἰμί', async () => {
    const wrapper = await mountView()
    await typeForm(wrapper, 'esti')
    const text = wrapper.text()
    expect(text).toContain('古希腊语')
    expect(text).toContain('εἰμί')
  })

  it('梵语连声 asmyasti → 梵语解析 + 连声还原提示 asmyasti = asmi + asti', async () => {
    const wrapper = await mountView()
    await typeForm(wrapper, 'asmyasti')
    const text = wrapper.text()
    expect(text).toContain('梵语')
    expect(text).toContain('asmyasti = asmi + asti')
  })

  it('梵语 āsa 一形多解 → 展示「一形多解」提示', async () => {
    const wrapper = await mountView()
    await typeForm(wrapper, 'āsa')
    const text = wrapper.text()
    expect(text).toContain('一形多解')
  })

  it('罗马化希腊语 eimi（多解）→ 命中古希腊语', async () => {
    const wrapper = await mountView()
    await typeForm(wrapper, 'eimi')
    const text = wrapper.text()
    expect(text).toContain('古希腊语')
  })

  it('无法识别的输入 → 不展示「一形多解」，并提示未命中词库', async () => {
    const wrapper = await mountView()
    await typeForm(wrapper, 'zzzznotaword')
    const text = wrapper.text()
    expect(text).not.toContain('一形多解')
    expect(text).toContain('未命中词库')
  })
})

describe('古典语引房间注册', () => {
  it('room-graph 已注册 morphology 且路径与路由一致', async () => {
    const { getRoom, getRoomByPath } = await import('../../engine/room-graph')
    const room = getRoom('morphology')
    expect(room).toBeDefined()
    expect(room?.path).toBe('/morphology')
    expect(room?.group).toBe('world')
    expect(room?.domain).toBe('knowledge')
    expect(room?.adjacentTo.length).toBeGreaterThan(0)
    if (room?.branchFrom) {
      expect(getRoom(room.branchFrom)).toBeDefined()
    }
    expect(getRoomByPath('/morphology')?.id).toBe('morphology')
  })
})
