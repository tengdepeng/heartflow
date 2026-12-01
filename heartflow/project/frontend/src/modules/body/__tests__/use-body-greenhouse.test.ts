import { describe, expect, it, vi } from 'vitest'
import { ref, nextTick } from 'vue'
import { useBgGuide } from '../use-bg-guide'
import { useBgDashboard } from '../use-bg-dashboard'
import { useBgRecovery } from '../use-bg-recovery'
import { useBgFactors } from '../use-bg-factors'
import { useBgPerception } from '../use-bg-perception'
import { useBgEntryForms } from '../use-bg-entry-forms'
import { useBgSleepVisual } from '../use-bg-sleep-visual'
import { useBgMealVisual } from '../use-bg-meal-visual'
import { useBgCycleVisual } from '../use-bg-cycle-visual'
import { useBgEffects } from '../use-bg-effects'
import { useBgRecentLogs } from '../use-bg-recent-logs'

const DAY = '2026-08-10'

describe('useBgGuide', () => {
  it('从 storage 读初值、变更落盘', async () => {
    const store = new Map<string, any>([['hf:greenhouse_guide', true]])
    const storage = {
      getKV: vi.fn((k: string, d: any) => store.has(k) ? store.get(k) : d),
      setKV: vi.fn((k: string, v: any) => { store.set(k, v) }),
    } as any
    const g = useBgGuide(storage)
    expect(g.breathGuideVisible.value).toBe(true)
    g.breathGuideVisible.value = false
    await nextTick()
    expect(storage.setKV).toHaveBeenCalledWith('hf:greenhouse_guide', false)
  })
})

describe('useBgDashboard', () => {
  it('汇总仪表盘分数并判定温和引导', () => {
    const d = useBgDashboard({ dashboard: ref({ overallScore: 88, achievementRate: 0.7, greenhouseHealth: 55, streak: 0, activeGoals: [{}, {}] }) } as any)
    expect(d.dashboardSummary.value).toEqual({ overallScore: 88, achievementRate: 0.7, greenhouseHealth: 55, streak: 0, activeGoals: 2 })
    expect(d.showBodyEmotionLink.value).toBe(true)
    const nav = vi.fn()
    d.goEmotionGarden(nav)
    expect(nav).toHaveBeenCalledWith('garden')
  })
})

describe('useBgRecovery', () => {
  it('静息心率与禁食回调透传，数组兜底', () => {
    const health: any = {
      logRestingHr: vi.fn(), removeRestingHr: vi.fn(),
      startFasting: vi.fn(), endFasting: vi.fn(),
      updateFastingReflection: vi.fn(), removeFastingSession: vi.fn(),
    }
    const r = useBgRecovery(health, {
      bodyLogs: ref([]), restingHrRecords: ref([{ id: 'h1' }]), fastingSessions: undefined as any,
    })
    expect(r.restingRecords.value).toHaveLength(1)
    expect(r.fastingList.value).toEqual([])
    r.onLogRestingHr({ bpm: 70 })
    expect(health.logRestingHr).toHaveBeenCalledWith({ bpm: 70 })
    r.onEndFasting({ id: 'f1', reflection: 'ok' })
    expect(health.endFasting).toHaveBeenCalledWith('f1', 'ok')
  })
})

describe('useBgFactors', () => {
  it('跨域因素按来源聚合，自评按本地日键归一化', () => {
    const logs = ref([
      { type: 'sleep', at: `${DAY}T06:00:00.000Z`, value: { hours: 7 } },
      { type: 'exercise', at: `${DAY}T08:00:00.000Z`, value: { minutes: 30 } },
    ] as any)
    const metrics = ref([
      { type: 'water', value: 300, timestamp: `${DAY}T09:00:00.000Z`, date: DAY },
      { type: 'energy', value: 4, date: DAY },
      { type: 'mood', value: 8, date: DAY },
    ] as any)
    const emotionBridge: any = { records: ref([{ createdAt: `${DAY}T10:00:00.000Z`, type: 'calm' }]) }
    const sessions = [{ status: 'completed', completedAt: `${DAY}T11:00:00.000Z`, elapsed: 600000 }] as any
    const f = useBgFactors(logs, metrics, emotionBridge, () => sessions, { calm: 2 } as any)
    expect(f.factorEntries.value.map((e: any) => e.factor)).toEqual(['sleep', 'exercise', 'water', 'focus', 'emotion'])
    expect(f.bodyRatings.value).toEqual([{ date: DAY, score: 80 }])
  })
})

describe('useBgPerception', () => {
  it('趋势/时段提示与有无上下文', () => {
    const env = ref({
      healthSummary: { lastSynced: 1, stepsTrend: 'more', sleepTrend: 'shorter', heartRateTrend: 'lower' },
      timeOfDay: 'morning', ambientLight: null,
    }) as any
    const p = useBgPerception(env)
    expect(p.healthTrendHint.value).toContain('步数多于昨日')
    expect(p.timeOfDayHint.value).toContain('晨间')
    expect(p.hasPerceptionContext.value).toBe(true)
  })
})

describe('useBgEntryForms', () => {
  it('睡眠分期非空才带 stages；运动/饮食/补水记录和复位', () => {
    const health: any = {
      addSleepLog: vi.fn(), addBodyLog: vi.fn(), setSleepGoal: vi.fn(), setWaterGoal: vi.fn(),
      addSymptomLog: vi.fn(), addMedicationItem: vi.fn(), removeMedicationItem: vi.fn(),
      toggleMedicationItem: vi.fn(), logMedicationDose: vi.fn(), addSideEffectLog: vi.fn(),
      logCycle: vi.fn(), cycleData: ref({ history: [], lastStart: '', lastDuration: 5 }),
    }
    const greenhouse: any = { addMetric: vi.fn() }
    const notice: any = { isInQuietHours: () => false, send: vi.fn() }
    const f = useBgEntryForms(health, greenhouse, notice)
    f.sleepStageForm.value.light = 30
    expect(f.stageMinutes.value).toBe(30)
    f.logSleep()
    expect(health.addSleepLog).toHaveBeenCalledWith({ hours: 7, stages: { light: 30, deep: 0, rem: 0, awake: 0 } })
    expect(f.sleepForm.value.hours).toBe(7)
    expect(f.stageMinutes.value).toBe(0)
    f.exerciseForm.value.minutes = 45
    f.logExercise()
    expect(health.addBodyLog).toHaveBeenCalledWith('exercise', { minutes: 45, type: '运动' })
    f.waterForm.value.ml = 200
    f.logWater()
    expect(greenhouse.addMetric).toHaveBeenCalledWith('water', 200)
    f.onSyncMedicationReminders([{ itemId: 'm1', name: '维C', slot: '早' }])
    expect(notice.send).toHaveBeenCalled()
    f.cycleForm.value.start = DAY
    f.logCycle()
    expect(health.logCycle).toHaveBeenCalledWith(DAY, 5)
  })
})

describe('useBgSleepVisual', () => {
  it('睡眠均值与植物形态', () => {
    const logs = ref([{ type: 'sleep', at: `${DAY}T06:00:00.000Z`, value: { hours: 8 } }] as any)
    const s = useBgSleepVisual(logs, ref(8))
    expect(s.sleepAvg.value).toBe('8.0')
    expect(s.sleepChartData.value.length).toBe(7)
    expect(s.sleepPlantIcon.value).toBe('🌳')
  })
})

describe('useBgMealVisual', () => {
  it('饮食分类计数与洞察', () => {
    const logs = ref([
      { type: 'meal', value: { note: '沙拉' } },
      { type: 'meal', value: { note: '奶茶' } },
    ] as any)
    const m = useBgMealVisual(logs)
    expect(m.mealHealthyCount.value).toBe(1)
    expect(m.mealIndulgentCount.value).toBe(1)
    expect(m.recentMeals.value).toHaveLength(2)
    expect(m.mealInsightText.value).not.toBe('')
  })
})

describe('useBgCycleVisual', () => {
  it('周期派生值与分数档位', () => {
    const record = ref({ lastStart: DAY, lastDuration: 5, history: [
      { start: '2026-07-10', duration: 5 }, { start: '2026-07-15', duration: 5 }, { start: DAY, duration: 5 },
    ] }) as any
    const c = useBgCycleVisual(record)
    expect(c.scoreClass(85)).toBe('score-good')
    expect(c.scoreClass(45)).toBe('score-ok')
    expect(c.sortedCycleHistory.value[0].start).toBe(DAY)
    expect(c.cyclePhase.value).not.toBe('')
    expect(c.cycleDisclaimer).toBeTruthy()
  })
})

describe('useBgEffects', () => {
  it('植物关联效果与连接文案', () => {
    const e = useBgEffects(ref(4), ref(20), ref(1), ref(10))
    expect(e.sleepEffect.value?.text).toContain('睡眠不足')
    expect(e.exerciseEffect.value?.text).toContain('运动偏少')
    expect(e.connectionText.value).not.toBe('')
  })
})

describe('useBgRecentLogs', () => {
  it('按类型与关键字过滤、格式化近期记录', () => {
    const logs = ref([
      { id: 'a', type: 'sleep', at: `${DAY}T06:00:00.000Z`, value: { hours: 7 } },
      { id: 'b', type: 'meal', at: `${DAY}T12:00:00.000Z`, value: { note: '沙拉' } },
    ] as any)
    const q = ref('')
    const t = ref('')
    const r = useBgRecentLogs(logs, q, t)
    expect(r.recentLogs.value).toHaveLength(2)
    q.value = '沙拉'
    expect(r.recentLogs.value).toHaveLength(1)
    t.value = 'sleep'
    expect(r.recentLogs.value).toHaveLength(0)
  })
})
