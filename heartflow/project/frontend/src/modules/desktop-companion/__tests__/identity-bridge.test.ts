// 幕僚球身份桥单测：旧 KV 迁移、真源单一、fail-soft
import { describe, expect, it, vi, beforeEach } from 'vitest'

const { mockGetKV, mockSetKV, mockGetAdvisors, mockSetAdvisors } = vi.hoisted(() => ({
  mockGetKV: vi.fn(),
  mockSetKV: vi.fn(),
  mockGetAdvisors: vi.fn(),
  mockSetAdvisors: vi.fn(),
}))

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, def: unknown) => mockGetKV(k, def),
    setKV: (k: string, v: unknown) => mockSetKV(k, v),
    getAdvisors: () => mockGetAdvisors(),
    setAdvisors: (a: unknown) => mockSetAdvisors(a),
  },
  storageVersion: { value: 0 },
}))

import { COMPANION_ID, readCare, readAffinity, writeCare } from '../identity-bridge'
import type { AdvisorProfile } from '../../../types/advisor'

function profile(overrides: Partial<AdvisorProfile> = {}): AdvisorProfile {
  return {
    id: COMPANION_ID, name: '镜我', role: 'hermit', personality: 'intuitive',
    state: 'awake', affinity: 0, level: 0, totalInteractions: 0,
    createdAt: '2026-01-01T00:00:00.000Z', lastActiveAt: null, unlocked: true,
    ...overrides,
  }
}

describe('desktop-companion identity-bridge', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetAdvisors.mockReturnValue([profile()])
  })

  it('旧 KV 一次性迁移到 preset-jingwo.care，旧 KV 不删除', () => {
    mockGetKV.mockImplementation((k: string, def: unknown) =>
      k === 'hf:desktop_companion'
        ? { adopted: true, name: '小灯', form: 'wisp', satiety: 90, affection: 75, energy: 40 }
        : def,
    )

    const care = readCare()
    expect(care?.name).toBe('小灯')
    expect(care?.satiety).toBe(90)
    expect(mockSetAdvisors).toHaveBeenCalledTimes(1)
    const written = mockSetAdvisors.mock.calls[0][0] as AdvisorProfile[]
    expect(written[0].care?.name).toBe('小灯')
    expect(written[0].name).toBe('小灯')
    expect(mockSetKV).toHaveBeenCalledWith('hf:companion_care_migrated', true)
  })

  it('care 已存在时直接读取，不再迁移旧 KV', () => {
    mockGetAdvisors.mockReturnValue([profile({ name: '晓满', care: {
      adopted: true, name: '晓满', level: 2, xp: 0, satiety: 70, affection: 88,
      energy: 60, homeLevel: 0, lastFedDate: '2026-12-07', lastPlayDate: '', createdAt: '',
    } })])
    expect(readCare()?.name).toBe('晓满')
    expect(mockGetKV).not.toHaveBeenCalled()
    expect(mockSetAdvisors).not.toHaveBeenCalled()
  })

  it('readAffinity 读同一份好感与互动次数', () => {
    mockGetAdvisors.mockReturnValue([profile({ affinity: 37, totalInteractions: 12 })])
    expect(readAffinity()).toEqual({ affinity: 37, interactions: 12 })
  })

  it('写回只同步称呼，不覆盖 carrier（形态真源唯一）', () => {
    const withCarrier = profile({ carrier: { kind: 'user-image', imageData: 'data:image/png;base64,x' } })
    mockGetAdvisors.mockReturnValue([withCarrier])
    writeCare({
      adopted: true, name: '新名字', level: 1, xp: 0, satiety: 80, affection: 80,
      energy: 80, homeLevel: 0, lastFedDate: '', lastPlayDate: '', createdAt: '',
    })
    const written = (mockSetAdvisors.mock.calls[0][0] as AdvisorProfile[])[0]
    expect(written.name).toBe('新名字')
    expect(written.carrier).toEqual(withCarrier.carrier)
    expect(written.care?.name).toBe('新名字')
  })

  it('storage 不完整时 fail-soft，不抛异常', () => {
    mockGetAdvisors.mockImplementation(() => { throw new Error('storage not ready') })
    expect(readCare()).toBeNull()
    expect(() => writeCare({
      adopted: false, name: '', level: 1, xp: 0, satiety: 0, affection: 0,
      energy: 0, homeLevel: 0, lastFedDate: '', lastPlayDate: '', createdAt: '',
    })).not.toThrow()
  })
})
