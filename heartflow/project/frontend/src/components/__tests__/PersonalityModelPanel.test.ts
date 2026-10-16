// ============================================================
// PersonalityModelPanel 组件测试（INCR-82：镜我·人格建模）
// ============================================================
import { describe, expect, it, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import PersonalityModelPanel from '../PersonalityModelPanel.vue'
import type { DialogueEntry } from '../../modules/mirror'
import type { SelfTalk } from '../../modules/self'

const storageMock = new Map<string, unknown>()

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: <T>(key: string, defaultValue: T): T => {
      const val = storageMock.get(key)
      return val !== undefined ? val as T : defaultValue
    },
    setKV: (key: string, value: unknown) => {
      storageMock.set(key, value)
    },
    removeKV: (key: string) => {
      storageMock.delete(key)
    },
  },
}))

function iso(daysAgo: number): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return d.toISOString()
}

function mkDialogues(count: number): DialogueEntry[] {
  const templates = [
    '我今天感觉很开心，因为完成了一个重要的项目。',
    '最近在想，为什么我总是容易焦虑？也许需要更深入地反思一下。',
    '我觉得自己需要更多的独立空间，但同时也渴望与人连接。',
    '今天学习了一些新的知识，感觉成长了很多。',
    '和朋友聊天让我感到温暖，谢谢他们的陪伴。',
    '我想创建一个新的计划，帮助自己更好地管理时间。',
    '最近在思考人生的意义，有时候觉得迷茫，有时候又觉得充满希望。',
    '完成了一个目标！虽然过程很辛苦，但结果很值得。',
    '今天尝试了一些新的方法，发现效果很好，很有创造力的一天。',
    '我觉得应该更坦诚地面对自己的感受，不要总是伪装。',
    '工作太累了，需要好好休息一下，找到生活的平衡。',
    '好奇心驱使我探索了很多新领域，这个世界真有趣。',
    '为什么我总是在重复同样的模式？也许需要认真分析一下。',
    '谢谢你的建议，我会认真考虑的。',
    '今天心情不太好，但没关系，明天会更好。',
  ]
  return Array.from({ length: count }, (_, i) => ({
    id: `e${i}`,
    role: 'user' as const,
    text: `${templates[i % templates.length]} ${i}`,
    timestamp: new Date(iso(i)).getTime(),
  }))
}

beforeEach(() => {
  storageMock.clear()
})

describe('PersonalityModelPanel', () => {
  it('无画像时展示空态', () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: [] } })
    expect(wrapper.find('.pmp-panel').exists()).toBe(true)
    expect(wrapper.text()).toContain('人格建模')
    expect(wrapper.text()).toContain('暂无人格画像')
  })

  it('对话不足时提示还需多少条', () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(5) } })
    expect(wrapper.text()).toContain('还需 15 条对话')
  })

  it('有足够对话时点击分析风格生成画像', async () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(30) } })
    const btn = wrapper.findAll('button').find((b) => b.text().includes('分析风格'))
    expect(btn).toBeDefined()
    await btn!.trigger('click')
    expect(wrapper.text()).toContain('人格风格')
    expect(wrapper.text()).toContain('表达偏好')
  })

  it('标签导航可切换到价值观页并分析', async () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(60) } })
    const valuesTab = wrapper.findAll('.pmp-tab').find((t) => t.text().includes('价值观'))
    expect(valuesTab).toBeDefined()
    await valuesTab!.trigger('click')
    const btn = wrapper.findAll('button').find((b) => b.text().includes('分析价值观'))
    expect(btn).toBeDefined()
    await btn!.trigger('click')
    expect(wrapper.text()).toContain('核心价值观')
    expect(wrapper.text()).toContain('价值观取向')
  })

  it('徽标展示画像与报告计数', async () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(60) } })
    const styleBtn = wrapper.findAll('button').find((b) => b.text().includes('分析风格'))
    await styleBtn!.trigger('click')
    expect(wrapper.find('.pmp-badge').text()).toContain('1 画像')
  })

  it('演化与洞察 tab 渲染实时画像内容而不报错', async () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(60) } })
    const evoTab = wrapper.findAll('.pmp-tab').find((t) => t.text().includes('演化'))
    expect(evoTab).toBeDefined()
    await evoTab!.trigger('click')
    const insTab = wrapper.findAll('.pmp-tab').find((t) => t.text().includes('洞察'))
    expect(insTab).toBeDefined()
    await insTab!.trigger('click')
  })
})

// ---- P5 并入：原 SelfTalkArchivePanel 的自我对话档案域（仅提供 talks 时可见） ----

function mkTalks(): SelfTalk[] {
  return [
    { id: '1', text: '今天专注了很久，我看见自己在往前走，也看见自己的疲惫。', at: iso(0), roomContext: '时间长廊' },
    { id: '2', text: '不必急着评判，先安静地观察自己的情绪变化。', at: iso(0), roomContext: '情绪花房' },
    { id: '3', text: '我看到了。', at: iso(1), roomContext: null },
    { id: '4', text: '给自己一点耐心，慢慢来，不需要立刻有答案。', at: iso(2), roomContext: '逐日心锚' },
  ]
}

async function openRhythmTab(wrapper: ReturnType<typeof mount>) {
  const tab = wrapper.findAll('.pmp-tab').find((t) => t.text().includes('留声'))
  expect(tab).toBeDefined()
  await tab!.trigger('click')
}

describe('PersonalityModelPanel · 自我对话档案域（P5 并入）', () => {
  it('未提供 talks 时不出现留声 tab 与健康条', () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(30) } })
    expect(wrapper.findAll('.pmp-tab').some((t) => t.text().includes('留声'))).toBe(false)
    expect(wrapper.find('.pmp-score').exists()).toBe(false)
  })

  it('提供 talks 时概览补充来源房间与长对话，并渲染档案健康条', () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(30), talks: mkTalks() } })
    expect(wrapper.text()).toContain('来源房间')
    expect(wrapper.text()).toContain('长对话')
    expect(wrapper.find('.pmp-score').exists()).toBe(true)
    expect(wrapper.find('.pmp-score-num').text()).toContain('/100')
  })

  it('概览数字正确：来源房间 3 个', () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(30), talks: mkTalks() } })
    const items = wrapper.findAll('.pmp-ov-item')
    const srcCell = items.find((i) => i.text().includes('来源房间'))
    expect(srcCell).toBeDefined()
    expect(srcCell!.find('b').text()).toBe('3')
  })

  it('留声 tab 渲染近 14 天柱状与节律', async () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(30), talks: mkTalks() } })
    await openRhythmTab(wrapper)
    expect(wrapper.text()).toContain('近 14 天留声')
    expect(wrapper.findAll('.pmp-bar-col').length).toBeGreaterThan(0)
  })

  it('留声 tab 展示来源分布与房间名', async () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(30), talks: mkTalks() } })
    await openRhythmTab(wrapper)
    expect(wrapper.text()).toContain('来自哪里的自己')
    expect(wrapper.text()).toContain('时间长廊')
  })

  it('留声 tab 渲染温和回看', async () => {
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(30), talks: mkTalks() } })
    await openRhythmTab(wrapper)
    expect(wrapper.text()).toContain('温和回看')
    expect(wrapper.findAll('.pmp-item').length).toBeGreaterThan(0)
  })

  it('无来源房间时自主记录计入分布', async () => {
    const talks = mkTalks().filter((t) => t.roomContext === null)
    const wrapper = mount(PersonalityModelPanel, { props: { dialogues: mkDialogues(30), talks } })
    await openRhythmTab(wrapper)
    expect(wrapper.find('.pmp-source').exists()).toBe(true)
    expect(wrapper.text()).toContain('自主')
  })
})
