// ============================================================
// 设计令牌 · 三层作用域合并逻辑单测
// ------------------------------------------------------------
// 覆盖：全局 → 分组 → 房间 的覆盖优先级、清除回落、
// 语义刻度（发丝/徽章/设备/药丸/微标）不被误归位。
// 宪法第一条：全部本地，不联网。
// ============================================================

import { describe, expect, it } from 'vitest'
import {
  TOKEN_DEFS,
  defaultGlobalTokens,
  defaultDesignTokenState,
  effectiveVars,
  toCssVars,
  mapOffScaleToToken,
  isOnScale,
  nearestTokenVar,
  customVars,
  normalizeCustomTokenState,
  validateCustomToken,
  type DesignTokenState,
} from '../schema'

function makeState(): DesignTokenState {
  return defaultDesignTokenState()
}

describe('设计令牌 · 刻度定义', () => {
  it('刻度族齐全：圆角/间距/字号/控件/卡片/图标/层级/动效/字重', () => {
    const groups = new Set(TOKEN_DEFS.map((d) => d.group))
    expect([...groups].sort()).toEqual(['card', 'control', 'font', 'icon', 'motion', 'radius', 'space', 'weight', 'zindex'])
  })

  it('所有令牌默认值与变量名唯一', () => {
    const names = TOKEN_DEFS.map((d) => d.varName)
    expect(new Set(names).size).toBe(names.length)
    for (const d of TOKEN_DEFS) {
      // 层级档位 base 合法为 0（内容层），其余为正数
      if (d.group === 'zindex') expect(d.default).toBeGreaterThanOrEqual(0)
      else expect(d.default).toBeGreaterThan(0)
      expect(d.varName.startsWith('--hf-')).toBe(true)
    }
  })

  it('层级档位为无单位且结构固定（层级顺序是正确性约束）', () => {
    const z = TOKEN_DEFS.filter((d) => d.group === 'zindex')
    expect(z.length).toBe(7)
    for (const d of z) {
      expect(d.unit).toBe('')      // 无单位：写成 "1000px" 会被浏览器忽略整条声明
      expect(d.fixed).toBe(true)   // 不可开放调整，否则层内偏移会跨档越界
    }
    // 档位必须严格递增
    const vals = z.map((d) => d.default)
    for (let i = 1; i < vals.length; i++) expect(vals[i]).toBeGreaterThan(vals[i - 1])
  })

  it('无单位令牌输出裸数字（不追加 px）', () => {
    const out = toCssVars({ '--hf-z-dialog': 1000, '--hf-r-md': 10 })
    expect(out['--hf-z-dialog']).toBe('1000')
    expect(out['--hf-r-md']).toBe('10px')
  })

  it('圆角含语义档：发丝/徽章/设备/药丸（不强行归位）', () => {
    const r = TOKEN_DEFS.filter((d) => d.group === 'radius').map((d) => d.default)
    expect(r).toContain(2)   // 发丝（细进度条）
    expect(r).toContain(4)   // 微小
    expect(r).toContain(20)  // 徽章胶囊
    expect(r).toContain(32)  // 设备外框
    expect(r).toContain(999) // 药丸
  })

  it('字号含微标档 11px（可读性下限，不再下探 8px）', () => {
    const f = TOKEN_DEFS.filter((d) => d.group === 'font').map((d) => d.default)
    expect(f).toContain(11)
    expect(f).not.toContain(8)
  })

  it('控件含小控件档 26px（图标钮/chip，归 40px 会撑破紧凑排布）', () => {
    const c = TOKEN_DEFS.filter((d) => d.group === 'control').map((d) => d.default)
    expect(c).toContain(40)
    expect(c).toContain(26)
  })

  it('图标含行内微标档 14px（行内小图标，归 16px 会撑破紧凑行）', () => {
    const i = TOKEN_DEFS.filter((d) => d.group === 'icon').map((d) => d.default)
    expect(i).toContain(14)
    expect(i).toContain(16)
    expect(i).toContain(32)
  })
})

describe('设计令牌 · 三层合并', () => {
  it('全局层生效', () => {
    const s = makeState()
    s.global['--hf-r-md'] = 14
    const v = effectiveVars(s)
    expect(v['--hf-r-md']).toBe('14px')
  })

  it('分组层覆盖全局层', () => {
    const s = makeState()
    s.global['--hf-r-md'] = 14
    s.groups = [{ id: 'g1', name: '组1', rooms: ['room-a'], overrides: { '--hf-r-md': 20 } }]
    const v = effectiveVars(s, { groupIds: ['g1'], roomId: 'room-a' })
    expect(v['--hf-r-md']).toBe('20px')
  })

  it('房间层覆盖分组层与全局层（优先级：全局 < 分组 < 房间）', () => {
    const s = makeState()
    s.global['--hf-f-base'] = 14
    s.groups = [{ id: 'g1', name: '组1', rooms: ['room-a'], overrides: { '--hf-f-base': 16 } }]
    s.rooms['room-a'] = { '--hf-f-base': 18 }
    const v = effectiveVars(s, { groupIds: ['g1'], roomId: 'room-a' })
    expect(v['--hf-f-base']).toBe('calc(18px * var(--hf-font-scale, 1))')
  })

  it('未设置覆盖时回落全局', () => {
    const s = makeState()
    s.global['--hf-s-md'] = 12
    s.groups = [{ id: 'g1', name: '组1', rooms: ['room-a'], overrides: { '--hf-s-lg': 20 } }]
    const v = effectiveVars(s, { groupIds: ['g1'], roomId: 'room-a' })
    expect(v['--hf-s-md']).toBe('12px')
    expect(v['--hf-s-lg']).toBe('20px')
  })

  it('多个分组时后者覆盖前者', () => {
    const s = makeState()
    s.groups = [
      { id: 'g1', name: 'A', rooms: ['r'], overrides: { '--hf-s-sm': 6 } },
      { id: 'g2', name: 'B', rooms: ['r'], overrides: { '--hf-s-sm': 10 } },
    ]
    const v = effectiveVars(s, { groupIds: ['g1', 'g2'], roomId: 'r' })
    expect(v['--hf-s-sm']).toBe('10px')
  })

  it('不同房间互不干扰（房间层只作用于本房间）', () => {
    const s = makeState()
    s.rooms['room-a'] = { '--hf-r-lg': 24 }
    expect(effectiveVars(s, { roomId: 'room-a' })['--hf-r-lg']).toBe('24px')
    expect(effectiveVars(s, { roomId: 'room-b' })['--hf-r-lg']).toBe('16px')
  })
})

describe('设计令牌 · CSS 变量输出', () => {
  it('覆盖表转 CSS 变量（px 单位）', () => {
    const out = toCssVars({ '--hf-r-sm': 8, '--hf-f-base': 14 })
    expect(out).toEqual({ '--hf-r-sm': '8px', '--hf-f-base': 'calc(14px * var(--hf-font-scale, 1))' })
  })

  it('非法值（NaN / 非数字）被忽略', () => {
    const out = toCssVars({ '--hf-r-sm': Number.NaN, '--hf-f-base': 14 } as Record<string, number>)
    expect(out['--hf-r-sm']).toBeUndefined()
    expect(out['--hf-f-base']).toBe('calc(14px * var(--hf-font-scale, 1))')
  })

  it('默认全局层覆盖全部令牌', () => {
    const g = defaultGlobalTokens()
    expect(Object.keys(g).length).toBe(TOKEN_DEFS.length)
  })
})

describe('设计令牌 · 离群值映射', () => {
  it('已在刻度上的值不重映射', () => {
    expect(isOnScale('radius', 8)).toBe(true)
    expect(isOnScale('fontsize', 14)).toBe(true)
    expect(isOnScale('spacing', 12)).toBe(true)
    expect(mapOffScaleToToken('radius', 8)).toBeNull()
  })

  it('离群值就近归位到最近刻度', () => {
    // 9 距 8 与 10 均为 1，取刻度表中先出现者（8）
    expect(mapOffScaleToToken('radius', 9)?.varName).toBe('--hf-r-sm')
    // 15 距 14 与 16 均为 1，取刻度表中先出现者（14）
    expect(mapOffScaleToToken('fontsize', 15)?.varName).toBe('--hf-f-base')
    // 14 距 12 与 16 均为 2，取刻度表中先出现者（12）
    expect(mapOffScaleToToken('spacing', 14)?.varName).toBe('--hf-s-md')
  })

  it('布局级尺寸不映射（超区间）', () => {
    expect(mapOffScaleToToken('spacing', 100)).toBeNull() // 页面级避让留白
    expect(mapOffScaleToToken('fontsize', 72)).toBeNull()
  })

  it('语义档在刻度上、不会被强行归位（映射时原样指向自身）', () => {
    // 20/32/999/11 都已列入刻度 ⇒ isOnScale 为真、mapOffScaleToToken 返回 null（不重映射）
    expect(isOnScale('radius', 20)).toBe(true)
    expect(isOnScale('radius', 32)).toBe(true)
    expect(isOnScale('radius', 999)).toBe(true)
    expect(isOnScale('fontsize', 11)).toBe(true)
    expect(mapOffScaleToToken('radius', 20)).toBeNull()
    expect(mapOffScaleToToken('radius', 999)).toBeNull()
    expect(mapOffScaleToToken('fontsize', 11)).toBeNull()
    // 而它们各自的令牌名确实是语义档
    expect(nearestTokenVar('radius', 20).varName).toBe('--hf-r-badge')
    expect(nearestTokenVar('radius', 32).varName).toBe('--hf-r-device')
    expect(nearestTokenVar('radius', 999).varName).toBe('--hf-r-pill')
    expect(nearestTokenVar('fontsize', 11).varName).toBe('--hf-f-micro')
  })

  it('最近刻度可求', () => {
    expect(nearestTokenVar('radius', 15).varName).toBe('--hf-r-lg')
  })
})

describe('设计令牌 · 自定义档（默认关闭 / 不覆盖内置）', () => {
  it('默认状态关闭且无令牌，零行为变化', () => {
    const state = makeState()
    expect(state.custom.enabled).toBe(false)
    expect(state.custom.tokens).toEqual([])
    expect(customVars(state.custom)).toEqual({})
  })

  it('校验拒绝内置前缀、非法名和注入字符', () => {
    expect(validateCustomToken('--hf-my-token', '#fff')).toContain('内置')
    expect(validateCustomToken('--accent', '#fff')).toContain('内置')
    expect(validateCustomToken('my-color', '#fff')).toContain('变量名')
    expect(validateCustomToken('--my-color', 'red; background:url(x)')).toContain('不允许')
    expect(validateCustomToken('--my-color', '#d4a574')).toBeNull()
  })

  it('恢复坏数据 fail-soft：丢弃非法/重复项，保留 enabled 开关', () => {
    const state = normalizeCustomTokenState({
      enabled: true,
      tokens: [
        { varName: '--my-color', value: '#d4a574' },
        { varName: '--my-color', value: 'red' },
        { varName: '--hf-r-md', value: '2px' },
        { varName: 'bad', value: 'x' },
      ],
    })
    expect(state.enabled).toBe(true)
    expect(state.tokens).toEqual([{ varName: '--my-color', value: '#d4a574' }])
    expect(customVars(state)).toEqual({ '--my-color': '#d4a574' })
  })
})
