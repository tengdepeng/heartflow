// ============================================================
// MorphologyAnalysis 视图测试 · 古典语引形态解析房间（Phase A）
// 验证：标题经 RoomLayout 下传、希腊/梵语解析、连声还原、一形多解、房间注册。
// 宪法红线：全本地静态数据、零网络；引擎纯函数，测试不 mock 引擎、只桩 RoomLayout。
// ============================================================
import { describe, expect, it, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { invalidateCache } from '../../engine/storage/core'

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
  beforeEach(() => {
    localStorage.clear()
    invalidateCache()
  })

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

  it('待考语料：未命中输入存为待考，转规则预填 form，删除后清空', async () => {
    const wrapper = await mountView()
    await typeForm(wrapper, 'zzzznewword')
    // 未命中分支出现「存为待考语料」按钮
    const saveBtn = wrapper.find('.mc-pending-save')
    expect(saveBtn.exists()).toBe(true)
    await saveBtn.trigger('click')
    await flushPromises()
    await wrapper.vm.$nextTick()
    const pendingText = wrapper.find('.mc-pending').text()
    expect(pendingText).toContain('待考语料')
    expect(pendingText).toContain('zzzznewword')
    // 转规则：预填 draft.form（规则录入输入）
    const toRule = wrapper.find('.mc-pending .mc-vocab-mini')
    expect(toRule.text()).toBe('转规则')
    await toRule.trigger('click')
    await flushPromises()
    await wrapper.vm.$nextTick()
    const formInput = wrapper.findAll('input').find(i => i.attributes('aria-label') === '自定义变形体')
    expect((formInput!.element as HTMLInputElement).value).toBe('zzzznewword')
    // 删除待考项 → 面板消失
    const delPending = wrapper.find('.mc-pending .mc-vocab-del')
    await delPending.trigger('click')
    await flushPromises()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.mc-pending').exists()).toBe(false)
  })

  it('待考语料：命中输入不显示存为待考按钮', async () => {
    const wrapper = await mountView()
    await typeForm(wrapper, 'esti')
    expect(wrapper.find('.mc-pending-save').exists()).toBe(false)
  })

  it('生词本（Phase B）：解析后点击「加入生词本」，分段出现该条；删除后清空', async () => {
    const wrapper = await mountView()
    await typeForm(wrapper, 'esti')
    // 卡片下方「加入生词本」按钮存在且可点
    const addBtn = wrapper.find('.mc-add')
    expect(addBtn.exists()).toBe(true)
    expect(addBtn.text()).toBe('加入生词本')
    await addBtn.trigger('click')
    await flushPromises()
    await wrapper.vm.$nextTick()
    // 生词本分段渲染该 form，计数徽标为 1
    const vocabText = wrapper.find('.mc-vocab').text()
    expect(vocabText).toContain('esti')
    expect(vocabText).toContain('1')
    // 删除按钮移除该条，回到空态
    const delBtn = wrapper.find('.mc-vocab-del')
    expect(delBtn.exists()).toBe(true)
    await delBtn.trigger('click')
    await flushPromises()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.mc-vocab-empty').exists()).toBe(true)
  })

  it('生词本：回填按钮把已收藏的 form 写回输入框', async () => {
    const { addVocabEntry } = await import('../../modules/morphology-vocab')
    addVocabEntry('asmyasti', undefined, [])
    const wrapper = await mountView()
    const refiBtn = wrapper.find('.mc-vocab-form')
    expect(refiBtn.exists()).toBe(true)
    await refiBtn.trigger('click')
    await flushPromises()
    await wrapper.vm.$nextTick()
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('asmyasti')
  })

  it('规则录入（Phase C）：自定义形态让原本未命中的形可解析，删除后回到未命中', async () => {
    const { addOverride } = await import('../../modules/morphology-overrides')
    addOverride({
      form: 'zzzzcustom',
      language: 'greek',
      citation: 'ζζζ',
      lemma: 'ζζζ',
      mood: 'ind',
      voice: 'act',
      tense: 'pres',
    })
    const wrapper = await mountView()
    await typeForm(wrapper, 'zzzzcustom')
    const text = wrapper.text()
    // canonical 词库未命中，但覆盖层使其可解析（追加语义）
    expect(text).toContain('ζζζ')
    expect(text).not.toContain('未命中词库')
    // 规则录入分段列出该条并标记「自定义」
    expect(wrapper.find('.mc-rules').text()).toContain('zzzzcustom')
    expect(wrapper.find('.mc-rules').text()).toContain('自定义')
    // 删除覆盖层条目后回到未命中
    const del = wrapper.findAll('.mc-rules .mc-vocab-del')[0]
    await del.trigger('click')
    await flushPromises()
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('未命中词库')
  })

  it('规则录入：通过录入表单新增形态，条目出现在覆盖层列表', async () => {
    const wrapper = await mountView()
    const inputs = wrapper.findAll('.mc-input--sm')
    expect(inputs.length).toBeGreaterThanOrEqual(3)
    await inputs[0].setValue('myform')
    await inputs[1].setValue('εἰμί')
    await inputs[2].setValue('εἶναι')
    await flushPromises()
    await wrapper.vm.$nextTick()
    const submitBtn = wrapper.find('.mc-rule-actions .mc-add')
    expect(submitBtn.exists()).toBe(true)
    expect((submitBtn.element as HTMLButtonElement).disabled).toBe(false)
    await submitBtn.trigger('click')
    await flushPromises()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.mc-rules').text()).toContain('myform')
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
