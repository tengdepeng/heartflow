// EmotionGarden.vue 拆分守恒：输入/氛围/共鸣/导出四个 composable 的行为契约
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ref, nextTick } from 'vue'

const h = vi.hoisted(() => ({
  emitSignal: vi.fn(),
  navigate: vi.fn(),
  detectTraps: vi.fn(() => []),
  reframe: vi.fn((): string[] => []),
  bodyMatrix: vi.fn(() => []),
  mapCore: vi.fn((w: string) => (w === '委屈' ? 'sad' : null)),
}))

vi.mock('../index', () => ({
  EMOTION_FLOWERS: { calm: { label: '平静' }, sad: { label: '低落' }, angry: { label: '烦躁' } },
  WEATHER_OPTIONS: [{ type: 'sunny', label: '晴' }],
  INTENSITY_LEVELS: [{ value: 1, label: '轻' }, { value: 3, label: '中' }, { value: 5, label: '强' }],
  DEFAULT_INTENSITY: 3,
  DEFAULT_AXIS: 3,
  moodMeterQuadrant: () => 'balanced',
  MOOD_QUADRANT_LABELS: { balanced: '平稳' },
  mapToCoreEmotion: h.mapCore,
  emotionBodyMatrix: h.bodyMatrix,
  suggestCoping: () => ['先深呼吸一次'],
  detectThinkingTraps: h.detectTraps,
  reframePrompts: h.reframe,
  EMOTION_OPTIONS: [{ type: 'calm', icon: '🌿' }, { type: 'sad', icon: '🌧' }, { type: 'angry', icon: '🔥' }],
  normalizeIntensity: (n: number) => n,
}))
vi.mock('../../room-resonance', () => ({
  useRoomResonance: () => ({ emitRoomSignal: h.emitSignal }),
}))
vi.mock('../../../composables/useRoomNavigation', () => ({ navigateToRoom: h.navigate }))

import { useEmotionInput } from '../use-emotion-input'
import { useEmotionAmbience } from '../use-emotion-ambience'
import { useEmotionResonance } from '../use-emotion-resonance'
import { useEmotionExport } from '../use-emotion-export'

function rec(id: string, type: string, note = '') {
  return { id, type, note, createdAt: '2026-11-28T09:05:00.000Z', weather: 'sunny', intensity: 3 }
}

beforeEach(() => { vi.clearAllMocks() })

describe('useEmotionInput 输入表单', () => {
  function setup() {
    const add = vi.fn()
    const onLogged = vi.fn()
    const records = ref<any[]>([])
    const input = useEmotionInput({
      getRecords: () => records.value, add, onLogged,
    })
    return { input, add, onLogged, records }
  }

  it('活动/身体多选互斥切换，细分词回映射核心类型', () => {
    const { input } = setup()
    input.toggleActivity('散步')
    expect(input.selectedActivities.value).toEqual(['散步'])
    input.toggleActivity('散步')
    expect(input.selectedActivities.value).toEqual([])
    input.toggleBody('肩颈')
    expect(input.selectedBody.value).toEqual(['肩颈'])
    input.toggleBody('肩颈')
    expect(input.selectedBody.value).toEqual([])
    input.pickFineWord('委屈')
    expect(input.selectedType.value).toBe('sad')
    input.pickFineWord('未知词')
    expect(input.selectedType.value).toBe('sad')
    expect(input.moodQuadrantLabel.value).toBe('平稳')
  })

  it('种花透传八参、通知幕僚，并重置一次性输入', () => {
    const { input, add, onLogged } = setup()
    input.selectedType.value = 'calm'
    input.noteText.value = '今天很安静'
    input.selectedWeather.value = 'sunny'
    input.selectedIntensity.value = 5
    input.toggleActivity('散步')
    input.toggleBody('肩颈')
    input.plantFlower()
    expect(add).toHaveBeenCalledWith('calm', '今天很安静', 'sunny', 5, ['散步'], 3, 3, ['肩颈'])
    expect(onLogged).toHaveBeenCalledWith('calm', '今天很安静')
    expect(input.noteText.value).toBe('')
    expect(input.selectedWeather.value).toBeNull()
    expect(input.selectedIntensity.value).toBe(3)
    expect(input.selectedActivities.value).toEqual([])
    expect(input.selectedBody.value).toEqual([])
    expect(input.weatherLabel.value).toBe('')
  })

  it('备注非空才检测陷阱，命中时给出换视角提示', () => {
    const { input } = setup()
    h.detectTraps.mockReturnValueOnce([{ id: 'all_or_nothing', label: '全或无' }] as never)
    h.reframe.mockReturnValueOnce(['试试看有没有中间地带'])
    input.noteText.value = '我总是做不好'
    input.plantFlower()
    expect(input.showThinkingTraps.value).toBe(true)
    expect(input.thinkingReframes.value).toEqual(['试试看有没有中间地带'])
    input.noteText.value = ''
    input.plantFlower()
    expect(input.showThinkingTraps.value).toBe(false)
  })
})

describe('useEmotionAmbience 氛围关怀', () => {
  function setup(records: any[] = []) {
    const neutral = ref(false)
    return {
      neutral,
      a: useEmotionAmbience({
        getRecords: () => records,
        getAmbientMood: () => 'normal',
        selectedType: () => 'calm',
        neutralActive: neutral,
      }),
    }
  }

  it('连续三条负面触发关怀，非连续不触发', async () => {
    // 复现真实时序：load 前为空，load 后一次性写入三条负面
    const records = ref<any[]>([])
    const neutral = ref(false)
    const a = useEmotionAmbience({
      getRecords: () => records.value,
      getAmbientMood: () => 'normal',
      selectedType: () => 'calm',
      neutralActive: neutral,
    })
    await nextTick()
    records.value = [rec('1', 'sad'), rec('2', 'anxious'), rec('3', 'angry')]
    await nextTick()
    expect(a.showCare.value).toBe(true)
    expect(a.careMessage.value).not.toBe('')
    const b = setup([rec('1', 'sad'), rec('2', 'calm'), rec('3', 'angry')])
    await nextTick()
    expect(b.a.showCare.value).toBe(false)
    expect(b.a.careMessage.value).toBe('')
  })

  it('中性门控优先于氛围倾向；收暗时出现安全岛光路', () => {
    const { a, neutral } = setup()
    a.ambientMood.value = 'warm'
    expect(a.ambientClass.value).toBe('ambient-warm')
    neutral.value = true
    expect(a.ambientClass.value).toBe('ambient-neutral')
    neutral.value = false
    a.ambientMood.value = 'dim'
    expect(a.showSafetyPath.value).toBe(true)
    expect(a.overviewCards.value).toHaveLength(3)
  })

  it('安全岛入口走房间导航', () => {
    const { a } = setup()
    a.goSanctuary()
    expect(h.navigate).toHaveBeenCalledWith('sanctuary')
  })
})

describe('useEmotionResonance 共鸣信号', () => {
  it('空花房与有记录分别给出信号文案', () => {
    const records = ref<any[]>([])
    const r = useEmotionResonance({
      getRecords: () => records.value,
      mostFrequentLabel: ref('平静'),
      ambientMood: ref('warm'),
    })
    r.emitGardenSignal()
    expect(h.emitSignal).toHaveBeenLastCalledWith(expect.objectContaining({
      room: 'emotion-garden', kind: 'mood', label: '花房待第一朵花',
    }))
    records.value = [rec('1', 'calm'), rec('2', 'sad')]
    r.emitGardenSignal()
    expect(h.emitSignal).toHaveBeenLastCalledWith(expect.objectContaining({
      label: '平静 · 偏暖 · 2朵',
    }))
  })
})

describe('useEmotionExport 导出与删除', () => {
  it('空记录给出明确提示，有记录按时间倒序列出', () => {
    const records = ref<any[]>([])
    const remove = vi.fn()
    const e = useEmotionExport({ getRecords: () => records.value, remove })
    e.toggleExport()
    expect(e.exportText.value).toBe('暂无情绪记录。')
    e.toggleExport()
    records.value = [rec('1', 'sad', '写点什么')]
    e.toggleExport()
    expect(e.exportText.value).toContain('总记录数：1')
    expect(e.exportText.value).toContain('低落')
    expect(e.exportText.value).toContain('备注：写点什么')
    e.deleteRecord('1')
    expect(remove).toHaveBeenCalledWith('1')
  })
})
