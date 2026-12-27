import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('../../../engine/storage', () => {
  const data = new Map<string, unknown>()
  return {
    storage: {
      __data: data,
      getKV: (k: string, d: unknown) => (data.has(k) ? data.get(k) : d),
      setKV: (k: string, v: unknown) => { data.set(k, v) },
    },
  }
})

import { storage } from '../../../engine/storage'
import {
  GARDEN_CYCLE_TARGET_MINUTES,
  gardenCyclePercent,
  gardenSlotReady,
  harvestGardenSlot,
  isGardenFocusMode,
  readGardenGrowth,
  reloadGardenGrowth,
  setActiveGardenSlot,
  useGardenPlantGrowth,
} from '../plant-growth'

const kvData = (storage as unknown as { __data: Map<string, unknown> }).__data

describe('心流花园 · 长期生长 plant-growth', () => {
  beforeEach(() => {
    kvData.clear()
    reloadGardenGrowth()
    setActiveGardenSlot('novel')
  })

  it('默认三株各自为 0，正在照料的是写小说', () => {
    const { growth, activeSlot } = useGardenPlantGrowth()
    expect(activeSlot.value).toBe('novel')
    expect(growth.value.novel.cycleMinutes).toBe(0)
    expect(growth.value.reading.cycleMinutes).toBe(0)
    expect(growth.value.calligraphy.cycleMinutes).toBe(0)
  })

  it('一轮专注只记到当前照料的那株，其它两株不动；同一 sessionId 不重复记账', () => {
    const { growth, creditSession } = useGardenPlantGrowth()
    expect(creditSession('s-1', 25)).toBe('novel')
    expect(growth.value.novel.cycleMinutes).toBe(25)
    expect(growth.value.novel.lifetimeMinutes).toBe(25)
    expect(growth.value.novel.rounds).toBe(1)
    expect(growth.value.reading.cycleMinutes).toBe(0)
    expect(growth.value.calligraphy.cycleMinutes).toBe(0)

    // 同一会话重复触发（切回首页 / 刷新）不重复计分
    expect(creditSession('s-1', 25)).toBeNull()
    expect(growth.value.novel.cycleMinutes).toBe(25)
    expect(growth.value.novel.rounds).toBe(1)
  })

  it('切换正在照料的花株后，后续专注记到新株，三株进度互相独立', () => {
    const { growth, creditSession } = useGardenPlantGrowth()
    creditSession('s-1', 25)
    setActiveGardenSlot('reading')
    creditSession('s-2', 25)
    setActiveGardenSlot('calligraphy')
    creditSession('s-3', 25)

    expect(growth.value.novel.cycleMinutes).toBe(25)
    expect(growth.value.reading.cycleMinutes).toBe(25)
    expect(growth.value.calligraphy.cycleMinutes).toBe(25)
    expect(growth.value.novel.lifetimeMinutes).toBe(25)
    expect(growth.value.reading.lifetimeMinutes).toBe(25)
    expect(growth.value.calligraphy.lifetimeMinutes).toBe(25)
  })

  it('新的一轮从旧进度继续长，不会因为计时器归零就退回芽', () => {
    const { growth, creditSession } = useGardenPlantGrowth()
    creditSession('s-1', 25)
    creditSession('s-2', 25)
    expect(growth.value.novel.cycleMinutes).toBe(50)
    expect(gardenCyclePercent(growth.value.novel)).toBe(67)
    expect(growth.value.novel.lifetimeMinutes).toBe(50)
  })

  it('本轮封顶 75 分钟；满 100% 才能收成，收后本轮归零、开花 +1、累计保留', () => {
    const { growth, creditSession } = useGardenPlantGrowth()
    creditSession('s-1', 50)
    // 单轮实耗很长（如溢出/手动完成）也不让本轮超过目标
    creditSession('s-2', 120)
    expect(growth.value.novel.cycleMinutes).toBe(GARDEN_CYCLE_TARGET_MINUTES)
    expect(growth.value.novel.lifetimeMinutes).toBe(170)
    expect(gardenCyclePercent(growth.value.novel)).toBe(100)
    expect(gardenSlotReady(growth.value.novel)).toBe(true)

    expect(harvestGardenSlot('novel')).toBe(true)
    expect(growth.value.novel.cycleMinutes).toBe(0)
    expect(growth.value.novel.lifetimeMinutes).toBe(170)
    expect(growth.value.novel.blooms).toBe(1)

    // 未再次满轮不可重复收成
    expect(harvestGardenSlot('novel')).toBe(false)
  })

  it('未满 100% 时收成失败，不产生虚假开花', () => {
    const { growth, creditSession } = useGardenPlantGrowth()
    creditSession('s-1', 50)
    expect(harvestGardenSlot('novel')).toBe(false)
    expect(growth.value.novel.blooms).toBe(0)
    expect(growth.value.novel.cycleMinutes).toBe(50)
  })

  it('跨天后今日分钟归零，但本轮与累计保留', () => {
    const day1 = new Date(2026, 11, 19, 10, 0, 0)
    const day2 = new Date(2026, 11, 20, 9, 0, 0)
    const { growth, creditSession } = useGardenPlantGrowth()
    creditSession('s-1', 25, day1)
    expect(growth.value.novel.todayMinutes).toBe(25)
    creditSession('s-2', 25, day2)
    expect(growth.value.novel.cycleMinutes).toBe(50)
    expect(growth.value.novel.lifetimeMinutes).toBe(50)
    expect(growth.value.novel.todayMinutes).toBe(25)
    expect(growth.value.novel.todayDate).toBe('2026-12-20')
  })

  it('落盘后可重读恢复（刷新不丢）', () => {
    const { creditSession } = useGardenPlantGrowth()
    creditSession('s-1', 25)
    const raw = readGardenGrowth()
    expect(raw.novel.cycleMinutes).toBe(25)
    expect(raw.novel.lifetimeMinutes).toBe(25)
    // 重新读取模块状态
    reloadGardenGrowth()
    const { growth } = useGardenPlantGrowth()
    expect(growth.value.novel.cycleMinutes).toBe(25)
  })

  it('专注口径：普通/自由/倒计时/正计时都养花，小憩/番茄不直接计入', () => {
    expect(isGardenFocusMode('focus')).toBe(true)
    expect(isGardenFocusMode('free')).toBe(true)
    expect(isGardenFocusMode('countdown')).toBe(true)
    expect(isGardenFocusMode('countup')).toBe(true)
    expect(isGardenFocusMode('nap')).toBe(false)
    expect(isGardenFocusMode('pomodoro')).toBe(false)
    expect(isGardenFocusMode(undefined)).toBe(false)
  })
})