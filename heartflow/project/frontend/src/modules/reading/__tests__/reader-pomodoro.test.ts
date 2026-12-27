import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  POMODORO_STORAGE_KEY,
  formatPomodoroClock,
  loadPomodoroState,
  savePomodoroState,
  useReaderPomodoro,
} from '../reader-pomodoro'

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => { map.delete(k) },
    setItem: (k: string, v: string) => { map.set(k, String(v)) },
  }
}

describe('阅读番茄钟 reader-pomodoro', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-20T10:00:00'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('格式化倒计时为 mm:ss', () => {
    expect(formatPomodoroClock(1500)).toBe('25:00')
    expect(formatPomodoroClock(65)).toBe('01:05')
    expect(formatPomodoroClock(-3)).toBe('00:00')
  })

  it('完成一个番茄后计入当日统计并回调分钟数', () => {
    const storage = memoryStorage()
    const onComplete = vi.fn()
    const p = useReaderPomodoro({ storage, onComplete })
    p.setPreset(15)
    p.start()
    expect(p.running.value).toBe(true)
    expect(p.remainingSec.value).toBe(15 * 60)
    vi.advanceTimersByTime(15 * 60 * 1000)
    expect(p.phase.value).toBe('idle')
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(onComplete).toHaveBeenCalledWith(15)
    expect(p.completedToday.value).toBe(1)
    expect(p.minutesToday.value).toBe(15)
    p.dispose()
  })

  it('普通模式可暂停/继续，暂停期间不走秒', () => {
    const storage = memoryStorage()
    const p = useReaderPomodoro({ storage })
    p.start()
    vi.advanceTimersByTime(10 * 1000)
    expect(p.remainingSec.value).toBe(25 * 60 - 10)
    expect(p.pause()).toBe(true)
    expect(p.paused.value).toBe(true)
    vi.advanceTimersByTime(60 * 1000)
    expect(p.remainingSec.value).toBe(25 * 60 - 10)
    p.start()
    vi.advanceTimersByTime(5 * 1000)
    expect(p.remainingSec.value).toBe(25 * 60 - 15)
    p.dispose()
  })

  it('严格模式拒绝暂停，结束不记入统计', () => {
    const storage = memoryStorage()
    const onComplete = vi.fn()
    const p = useReaderPomodoro({ storage, onComplete })
    p.toggleStrict()
    p.start()
    expect(p.pause()).toBe(false)
    expect(p.running.value).toBe(true)
    p.stop()
    expect(p.active.value).toBe(false)
    expect(p.completedToday.value).toBe(0)
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('预设与当日进度本地持久化，隔日清零', () => {
    const storage = memoryStorage()
    const p = useReaderPomodoro({ storage })
    p.setPreset(45)
    p.toggleStrict()
    p.start()
    vi.advanceTimersByTime(45 * 60 * 1000)
    p.dispose()

    const raw = JSON.parse(storage.getItem(POMODORO_STORAGE_KEY)!)
    expect(raw.presetMin).toBe(45)
    expect(raw.strict).toBe(true)
    expect(raw.completedToday).toBe(1)

    // 同一天再次进入：保留统计与偏好
    const today = loadPomodoroState(storage, '2026-12-20')
    expect(today.completedToday).toBe(1)
    expect(today.presetMin).toBe(45)
    expect(today.strict).toBe(true)

    // 第二天：偏好保留，当日统计归零
    const next = loadPomodoroState(storage, '2026-12-21')
    expect(next.presetMin).toBe(45)
    expect(next.strict).toBe(true)
    expect(next.completedToday).toBe(0)
    expect(next.minutesToday).toBe(0)
  })

  it('运行中不允许改预设/严格开关，损坏的本地状态回退默认', () => {
    const storage = memoryStorage()
    storage.setItem(POMODORO_STORAGE_KEY, '{broken')
    expect(loadPomodoroState(storage, '2026-12-20').presetMin).toBe(25)

    const p = useReaderPomodoro({ storage })
    p.start()
    p.setPreset(15)
    p.toggleStrict()
    expect(p.presetMin.value).toBe(25)
    expect(p.strict.value).toBe(false)
    p.stop()

    savePomodoroState(null, {
      presetMin: 25, strict: false, day: '2026-12-20', completedToday: 1, minutesToday: 25,
    })
  })
})