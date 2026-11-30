import { describe, it, expect } from 'vitest'
import { nextTick } from 'vue'
import {
  ENV_OPTIMAL,
  scoreParam,
  useGreenhouseEnvironment,
  type TGreenhouseParamKey,
} from '../use-greenhouse-environment'

describe('温室环境参数评分（纯函数）', () => {
  it('区间内满分，区间外按距离递减且不低于 0', () => {
    expect(scoreParam(23, ENV_OPTIMAL.temperature)).toBe(100)
    expect(scoreParam(20, ENV_OPTIMAL.temperature)).toBe(100)
    expect(scoreParam(26, ENV_OPTIMAL.temperature)).toBe(100)
    expect(scoreParam(18, ENV_OPTIMAL.temperature)).toBe(90) // 距 min 2 → 100-10
    expect(scoreParam(30, ENV_OPTIMAL.temperature)).toBe(80) // 距 max 4 → 100-20
    expect(scoreParam(-100, ENV_OPTIMAL.temperature)).toBe(0)
  })

  it('ideal 落在 min/max 内（数据自检）', () => {
    for (const o of Object.values(ENV_OPTIMAL)) {
      expect(o.ideal).toBeGreaterThanOrEqual(o.min)
      expect(o.ideal).toBeLessThanOrEqual(o.max)
    }
  })
})

describe('useGreenhouseEnvironment（组件逻辑抽取）', () => {
  it('默认参数与原视图内联值一致，初始评分与氛围', () => {
    const g = useGreenhouseEnvironment()
    expect(g.greenhouseParams.value).toEqual({ temperature: 22, humidity: 60, light: 70 })
    // 22/60/70 均在最优区间内 → 100
    expect(g.envScore.value).toBe(100)
    expect(g.ambientMoodByEnv.value).toBe('bright')
  })

  it('调节参数后评分与氛围同步更新（响应式）', async () => {
    const g = useGreenhouseEnvironment()
    g.adjustParam('temperature', -10) // 22→12 被钳到 limits.min 18，距最优 min 20 为 2 → 90
    g.adjustParam('humidity', -30)    // 60→30，距最优 min 50 为 20 → 0
    g.adjustParam('light', -60)       // 70→10，距最优 min 40 为 30 → 0
    await nextTick()
    expect(g.greenhouseParams.value).toEqual({ temperature: 18, humidity: 30, light: 10 })
    expect(g.envScore.value).toBe(30) // (90+0+0)/3
    expect(g.ambientMoodByEnv.value).toBe('normal')
  })

  it('调节受上下限钳制，不会越界', async () => {
    const g = useGreenhouseEnvironment()
    g.adjustParam('temperature', -100)
    g.adjustParam('humidity', 100)
    g.adjustParam('light', 100)
    await nextTick()
    expect(g.greenhouseParams.value).toEqual({ temperature: 18, humidity: 90, light: 100 })
  })

  it('三档氛围阈值：打到最低落在 normal（钳制下限所致），回到最优为 bright', async () => {
    const g = useGreenhouseEnvironment()
    // 全打到 limits 下限：温度 18→90 分、湿度 30→0、光照 0→0
    // 注意：温度 limits.min(18) 高于 optimal.min(20)，故最低只能到 90 分，
    // envScore 最低 30 → normal；dim 档在当前调节范围内不可达（既有行为，锁定它）。
    g.adjustParam('temperature', -100)
    g.adjustParam('humidity', -100)
    g.adjustParam('light', -100)
    await nextTick()
    expect(g.envScore.value).toBe(30)
    expect(g.ambientMoodByEnv.value).toBe('normal')

    // 全打到 limits 上限：温度 30→80（距最优 max 26 为 4）、
    // 湿度 90→25（距 max 75 为 15）、光照 100→25（距 max 85 为 15）。
    // 既有行为：limits 上限高于 optimal 上限，故打满反而降分 → 43 → normal；
    // bright 档只在默认参数（22/60/70 全在最优区间）下可达。锁定此行为，不改产品逻辑。
    g.adjustParam('temperature', 100)
    g.adjustParam('humidity', 100)
    g.adjustParam('light', 100)
    await nextTick()
    expect(g.envScore.value).toBe(43) // (80+25+25)/3
    expect(g.ambientMoodByEnv.value).toBe('normal')
  })

  it('各参数键可独立调节，互不影响', async () => {
    const g = useGreenhouseEnvironment()
    const keys: TGreenhouseParamKey[] = ['temperature', 'humidity', 'light']
    for (const k of keys) {
      const before = { ...g.greenhouseParams.value }
      g.adjustParam(k, 1)
      await nextTick()
      const after = g.greenhouseParams.value
      for (const other of keys) {
        if (other !== k) expect(after[other]).toBe(before[other])
      }
    }
  })
})
