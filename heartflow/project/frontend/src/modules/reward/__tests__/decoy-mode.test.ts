// ============================================================
// 伪装模式 / 诱饵界面（一本日记 · 默认关）引擎测试
// 验收：默认关 / 伪装态不泄露真实数据 / 关闭后原数据一字未改 / 零网络
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { store, mockGetKV, mockSetKV } = vi.hoisted(() => {
  const store: Record<string, unknown> = {}
  return {
    store,
    mockGetKV: vi.fn((k: string, d?: unknown): unknown => store[k] ?? d),
    mockSetKV: vi.fn((k: string, v: unknown): void => {
      store[k] = v
    }),
  }
})

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: mockGetKV,
    setKV: mockSetKV,
  },
}))

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k]
  mockGetKV.mockClear()
  mockSetKV.mockClear()
  // 复位会话态
  decoyActive.value = false
})

import {
  DECOY_MODE_KEY,
  DEFAULT_DECOY_CONFIG,
  buildBlankMonth,
  decoyActive,
  decoyTitle,
  enterDecoy,
  evaluateDecoyExpression,
  normalizeDecoyConfig,
  shouldEnterDecoy,
  useDecoyMode,
} from '../decoy-mode'
import { usePrivacyLock } from '../privacy-lock'

describe('伪装模式纯函数', () => {
  it('默认关，且归一化拒绝非法视图与越界阈值', () => {
    expect(normalizeDecoyConfig(null)).toEqual(DEFAULT_DECOY_CONFIG)
    expect(normalizeDecoyConfig({ enabled: 1, view: 'evil', maxFailures: 999, title: '  日程  ' }))
      .toEqual({ enabled: false, view: 'calendar', maxFailures: 9, title: '日程' })
    expect(shouldEnterDecoy(DEFAULT_DECOY_CONFIG, 99, true)).toBe(false)
  })

  it('开关开启后仅紧急触发或连续错误达阈值才切入', () => {
    const cfg = { ...DEFAULT_DECOY_CONFIG, enabled: true, maxFailures: 3 }
    expect(shouldEnterDecoy(cfg, 2)).toBe(false)
    expect(shouldEnterDecoy(cfg, 3)).toBe(true)
    expect(shouldEnterDecoy(cfg, 0, true)).toBe(true)
  })

  it('自定义标题与空白月历零真实数据', () => {
    expect(decoyTitle({ ...DEFAULT_DECOY_CONFIG, title: '日程表' })).toBe('日程表')
    expect(decoyTitle({ ...DEFAULT_DECOY_CONFIG, view: 'calculator' })).toBe('普通计算器')
    const cells = buildBlankMonth(2026, 12)
    expect(cells.filter(x => x !== null)).toHaveLength(31)
    expect(cells.length % 7).toBe(0)
    expect(cells.every(x => x === null || (Number.isInteger(x) && x >= 1 && x <= 31))).toBe(true)
  })

  it('计算器四则表达式纯解析，非法输入不执行', () => {
    expect(evaluateDecoyExpression('1+2*3')).toBe('7')
    expect(evaluateDecoyExpression('10/4')).toBe('2.5')
    expect(evaluateDecoyExpression('1/0')).toBeNull()
    expect(evaluateDecoyExpression('alert(1)')).toBeNull()
    expect(evaluateDecoyExpression('1+')).toBeNull()
  })
})

describe('useDecoyMode 会话与数据边界', () => {
  it('未配置主密码时拒绝启用伪装模式，避免无法退出', () => {
    const decoy = useDecoyMode()
    expect(decoy.config.value.enabled).toBe(false)
    expect(decoy.setEnabled(true)).toBe(false)
    expect(decoy.config.value.enabled).toBe(false)
  })

  it('紧急避让 / 连续 3 次错误密码进入伪装；正确主密码才能退出且重新上锁', () => {
    const lock = usePrivacyLock()
    lock.setup('master')
    const decoy = useDecoyMode()
    expect(decoy.setEnabled(true)).toBe(true)
    expect(store[DECOY_MODE_KEY]).toBeTruthy()

    expect(decoy.recordFailure()).toBe(false)
    expect(decoy.recordFailure()).toBe(false)
    expect(decoy.recordFailure()).toBe(true)
    expect(enterDecoy(decoy.config.value)).toBe(true)
    expect(decoyActive.value).toBe(true)

    expect(decoy.exit('wrong')).toBe(false)
    expect(decoyActive.value).toBe(true)
    expect(decoy.exit('master')).toBe(true)
    expect(decoyActive.value).toBe(false)
    expect(lock.locked.value).toBe(true)
  })

  it('成功解锁清零错误计数；关闭伪装模式后真实数据零改动', () => {
    const lock = usePrivacyLock()
    lock.setup('master')
    store['hf:anchor:journal'] = { entries: [{ text: '一字未改的真实日记' }] }
    const snapshot = JSON.stringify(store['hf:anchor:journal'])

    const decoy = useDecoyMode()
    decoy.setEnabled(true)
    decoy.recordFailure()
    decoy.resetFailures()
    expect(decoy.recordFailure()).toBe(false)
    expect(decoy.emergencyExit()).toBe(true)
    expect(decoyActive.value).toBe(true)
    expect(decoy.exit('master')).toBe(true)

    expect(JSON.stringify(store['hf:anchor:journal'])).toBe(snapshot)
    expect(mockSetKV).not.toHaveBeenCalledWith('hf:anchor:journal', expect.anything())
    expect(mockSetKV.mock.calls.every(([k]) => k === 'hf:reward_privacy_lock' || k === DECOY_MODE_KEY)).toBe(true)
  })
})
