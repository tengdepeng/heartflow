// ============================================================
// body 域 · 只读健康时间轴投影测试（#113）
// 覆盖：本地日历日、来源可追溯、去重、缺失不臆测、只读不写 KV
// ============================================================

const ORIGINAL_TZ = process.env.TZ
process.env.TZ = 'Asia/Shanghai'

import { describe, expect, it, beforeEach, afterAll } from 'vitest'
import {
  buildHealthTimeline,
  readHealthTimeline,
  groupByLocalDate,
  eventsOfKind,
  type HealthEvent,
} from '../health-timeline'
import {
  BODY_LOGS_KEY,
  CYCLE_KEY,
  FASTING_KEY,
  MEDICATION_DOSES_KEY,
  MERIDIAN_KEY,
  RESTING_HR_KEY,
  SIDE_EFFECTS_KEY,
} from '../../../stores/health'
import { BODY_STORAGE_KEYS } from '../types'
import { BODY_WISDOM_STORAGE_KEYS } from '../../body-wisdom/types'
import { storage } from '../../../engine/storage'
import { flushStorage, invalidateCache } from '../../../engine/storage/core'

function localISO(day: number, hour: number, minute = 0): string {
  const base = new Date(2026, 2, day, hour, minute, 0)
  return base.toISOString()
}

beforeEach(() => {
  localStorage.clear()
  invalidateCache()
})
afterAll(() => { process.env.TZ = ORIGINAL_TZ })

describe('buildHealthTimeline · 纯函数投影', () => {
  it('空输入返回空数组', () => {
    expect(buildHealthTimeline()).toEqual([])
  })

  it('body_logs：睡眠/运动/饮食/症状投影，周期双写不重复', () => {
    const at = localISO(15, 0, 30) // 本地 00:30 → UTC 前一天
    const events = buildHealthTimeline({
      bodyLogs: [
        {
          id: 'bl-sleep', type: 'sleep', at,
          value: { hours: 7.5, stages: { light: 200, deep: 90, rem: 100, awake: 60 }, bedtime: '23:30', wakeTime: '07:00' },
        },
        { id: 'bl-exercise', type: 'exercise', at, value: { minutes: 30, type: '跑步' } },
        { id: 'bl-meal', type: 'meal', at, value: { note: '早餐' } },
        { id: 'bl-symptom', type: 'symptom', at, value: { name: '头痛', severity: 2, part: '头' } },
        { id: 'bl-cycle', type: 'cycle', at, value: { start: '2026-03-15', duration: 5 } },
      ],
    })

    expect(events.map((e) => e.kind)).toEqual(['sleep', 'exercise', 'meal', 'symptom'])
    const sleep = events[0]
    expect(sleep.localDate).toBe('2026-03-15')
    expect(sleep.at).toBe(at)
    expect(sleep.value).toBe(450)
    expect(sleep.unit).toBe('min')
    expect(sleep.rawRef).toEqual({ key: BODY_LOGS_KEY, id: 'bl-sleep' })
    expect(sleep.detail?.stages).toBeDefined()
    expect(events[1].value).toBe(30)
    expect(events[2].detail?.note).toBe('早餐')
    expect(events[3].value).toBe(2)
    expect(events.every((e) => e.kind !== 'cycle')).toBe(true)
  })

  it('metrics：数值与单位来自指标元数据，来源可回溯', () => {
    const events = buildHealthTimeline({
      metrics: [
        { id: 'm1', type: 'water', value: 250, unit: 'ml', timestamp: localISO(15, 8, 0), date: '2026-03-15', note: '晨起' },
      ],
    })
    expect(events).toHaveLength(1)
    expect(events[0].kind).toBe('metric')
    expect(events[0].value).toBe(250)
    expect(events[0].unit).toBe('ml')
    expect(events[0].localDate).toBe('2026-03-15')
    expect(events[0].rawRef.key).toBe(BODY_STORAGE_KEYS.metrics)
    expect(events[0].detail?.note).toBe('晨起')
  })

  it('sleepRecords：duration 投影为分钟，date 优先于 UTC 推导', () => {
    const events = buildHealthTimeline({
      sleepRecords: [
        {
          id: 's1', sleepAt: localISO(15, 0, 30), wakeAt: localISO(15, 7, 0),
          duration: 390, quality: 4, date: '2026-03-15',
          stages: { light: 180, deep: 90, rem: 90, awake: 30 },
        },
      ],
    })
    expect(events).toHaveLength(1)
    expect(events[0].localDate).toBe('2026-03-15')
    expect(events[0].value).toBe(390)
    expect(events[0].detail?.quality).toBe(4)
  })

  it('restingHr：一条记录产出心率与可选 HRV 两条事件', () => {
    const events = buildHealthTimeline({
      restingHr: [
        { id: 'r1', bpm: 62, hrv: 55, date: '2026-03-15', at: localISO(15, 7, 0) },
        { id: 'r2', bpm: 70, date: '2026-03-16', at: localISO(16, 7, 0) },
      ],
    })
    expect(events.map((e) => e.kind)).toEqual(['resting_hr', 'hrv', 'resting_hr'])
    expect(events[0].value).toBe(62)
    expect(events[0].unit).toBe('bpm')
    expect(events[1].value).toBe(55)
    expect(events[1].unit).toBe('ms')
    expect(events[1].id).toBe(`${RESTING_HR_KEY}:r1:hrv`)
    expect(events[2].id).toBe(`${RESTING_HR_KEY}:r2`)
  })

  it('fasting：已完成算实际分钟，进行中不臆测时长', () => {
    const events = buildHealthTimeline({
      fastingSessions: [
        {
          id: 'f1', presetKey: '16:8', plannedHours: 16,
          startedAt: localISO(15, 20, 0), endedAt: localISO(16, 8, 0), date: '2026-03-15',
        },
        {
          id: 'f2', presetKey: '18:6', plannedHours: 18,
          startedAt: localISO(16, 20, 0), date: '2026-03-16',
        },
      ],
    })
    expect(events[0].value).toBe(720)
    expect(events[0].unit).toBe('min')
    expect(events[1].value).toBeUndefined()
    expect(events[1].detail?.ongoing).toBe(true)
  })

  it('用药/副作用/周期/经络：均带 rawRef 且按本地日归属', () => {
    const events = buildHealthTimeline({
      medicationDoses: [
        { id: 'd1', itemId: 'med1', slot: '08:00', skipped: false, date: '2026-03-15', at: localISO(15, 8, 0) },
      ],
      sideEffects: [
        { id: 'se1', name: '头晕', severity: 1, date: '2026-03-15', at: localISO(15, 9, 0) },
      ],
      cycleData: { lastStart: '', lastDuration: 5, history: [{ start: '2026-03-14', duration: 5 }] },
      meridianLogs: [
        { hour: 7, feeling: 'good', at: localISO(15, 7, 30), date: '2026-03-15', organ: '胃' },
      ],
      bodyWisdomMeridians: [
        { id: 'bw1', meridian: 'stomach', feeling: 'ok', hour: 7, recordedAt: localISO(15, 7, 45), note: '餐后' },
      ],
    })

    const kinds = events.map((e) => e.kind)
    expect(kinds).toContain('medication_dose')
    expect(kinds).toContain('side_effect')
    expect(kinds).toContain('cycle')
    expect(kinds.filter((k) => k === 'meridian')).toHaveLength(2)
    expect(events.find((e) => e.kind === 'cycle')?.rawRef.key).toBe(CYCLE_KEY)
    expect(events.find((e) => e.kind === 'cycle')?.localDate).toBe('2026-03-14')
    expect(events.find((e) => e.rawRef.key === MERIDIAN_KEY)?.value).toBe(2)
    expect(events.find((e) => e.rawRef.key === BODY_WISDOM_STORAGE_KEYS.MERIDIANS)?.value).toBe(1)
    expect(events.every((e) => !!e.rawRef.key && !!e.rawRef.id)).toBe(true)
  })

  it('同 id 重复记录去重；非法时刻不臆测本地日', () => {
    const events = buildHealthTimeline({
      bodyLogs: [
        { id: 'dup', type: 'exercise', at: localISO(15, 10, 0), value: { minutes: 20 } },
        { id: 'dup', type: 'exercise', at: localISO(15, 10, 0), value: { minutes: 20 } },
        { id: 'bad', type: 'sleep', at: 'garbage', value: { hours: 7 } },
      ],
      metrics: [
        { id: 'm-date', type: 'sleep', value: 8, timestamp: 'garbage', date: '2026-03-15' },
      ],
    })
    expect(events.filter((e) => e.id === `${BODY_LOGS_KEY}:dup`)).toHaveLength(1)
    const bad = events.find((e) => e.id === `${BODY_LOGS_KEY}:bad`)!
    expect(bad.at).toBe('')
    expect(bad.localDate).toBe('')
    const dated = events.find((e) => e.id === `${BODY_STORAGE_KEYS.metrics}:m-date`)!
    expect(dated.at).toBe('')
    expect(dated.localDate).toBe('2026-03-15')
  })

  it('groupByLocalDate / eventsOfKind 只做筛选分组，不改写事件', () => {
    const events: HealthEvent[] = buildHealthTimeline({
      metrics: [
        { id: 'm1', type: 'water', value: 200, timestamp: localISO(15, 8, 0), date: '2026-03-15' },
        { id: 'm2', type: 'water', value: 300, timestamp: localISO(16, 8, 0), date: '2026-03-16' },
      ],
    })
    const grouped = groupByLocalDate(events)
    expect(Object.keys(grouped).sort()).toEqual(['2026-03-15', '2026-03-16'])
    expect(grouped['2026-03-15']).toHaveLength(1)
    expect(eventsOfKind(events, 'metric')).toHaveLength(2)
    expect(eventsOfKind(events, 'sleep')).toHaveLength(0)
    expect(events).toHaveLength(2)
  })
})

describe('readHealthTimeline · 只读落盘校验', () => {
  it('从 storage 读出数组与 JSON 字符串两种形态，且调用前后落盘快照不变', () => {
    storage.setKV(BODY_LOGS_KEY, [
      { id: 'bl1', type: 'exercise', at: localISO(15, 10, 0), value: { minutes: 25 } },
    ])
    storage.setKV(BODY_STORAGE_KEYS.metrics, JSON.stringify([
      { id: 'm1', type: 'water', value: 300, timestamp: localISO(15, 9, 0), date: '2026-03-15' },
    ]))
    storage.setKV(CYCLE_KEY, { lastStart: '2026-03-15', lastDuration: 5, history: [] })
    storage.setKV(RESTING_HR_KEY, [])
    storage.setKV(FASTING_KEY, [])
    storage.setKV(MEDICATION_DOSES_KEY, [])
    storage.setKV(SIDE_EFFECTS_KEY, [])
    storage.setKV(MERIDIAN_KEY, [])
    storage.setKV(BODY_WISDOM_STORAGE_KEYS.MERIDIANS, [])
    flushStorage()

    const snapshotBefore = localStorage.getItem('heartflow:storage')
    const events = readHealthTimeline()
    const snapshotAfter = localStorage.getItem('heartflow:storage')

    expect(snapshotAfter).toBe(snapshotBefore)
    expect(events.map((e) => e.kind).sort()).toEqual(['cycle', 'exercise', 'metric'])
    expect(events.find((e) => e.kind === 'metric')?.value).toBe(300)
  })
})
