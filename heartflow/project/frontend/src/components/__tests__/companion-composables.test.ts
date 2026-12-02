// MirrorSelf 拆分契约测试：注入式 composable 的输入输出与边界
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import {
  METEOR_FUNCS,
  METEOR_R,
  meteorItemsOf,
  meteorStyleOf,
} from '../companion/companion-meteor-geometry'
import { useCompanionCarrier } from '../companion/use-companion-carrier'
import { useCompanionWidget } from '../companion/use-companion-widget'
import { useCompanionStatus } from '../companion/use-companion-status'
import { useMeteorMenu } from '../companion/use-meteor-menu'

const kv = new Map<string, unknown>()

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (key: string, fallback: unknown) => (kv.has(key) ? kv.get(key) : fallback),
    setKV: (key: string, value: unknown) => { kv.set(key, value) },
    getSessions: () => [],
    getNotes: () => [],
  },
}))

vi.mock('../../resonance/bridges/advisor', () => ({
  useAdvisor: () => ({
    onTap: vi.fn(),
    getQuickStats: () => ({ focusCount: 2, pendingAnchors: 1, emotionCount: 3, noteCount: 4 }),
    getAllDingyinProgress: () => ({
      focus_complete: { current: 1, next: 5, progress: 0.2 },
      emotion_logged: { current: 2, next: 10, progress: 0.2 },
      note_created: { current: 3, next: 5, progress: 0.6 },
    }),
    advisors: [],
  }),
}))

function advisorStub() {
  return {
    onTap: vi.fn(),
    getQuickStats: () => ({ focusCount: 2, pendingAnchors: 1, emotionCount: 3, noteCount: 4 }),
    getAllDingyinProgress: () => ({
      focus_complete: { current: 1, next: 5, progress: 0.2 },
      emotion_logged: { current: 2, next: 10, progress: 0.2 },
      note_created: { current: 3, next: 5, progress: 0.6 },
    }),
    advisors: [] as unknown[],
  } as never
}

describe('companion meteor geometry', () => {
  it('八项菜单与半径固定，几何量逐项齐备', () => {
    expect(METEOR_FUNCS.length).toBe(8)
    expect(METEOR_R).toBe(88)
    const items = meteorItemsOf()
    expect(items.length).toBe(8)
    for (const m of items) {
      expect(Math.hypot(m.cx, m.cy)).toBeCloseTo(METEOR_R, 5)
      expect(m.key).toBeTruthy()
      expect(m.bobDur.endsWith('s')).toBe(true)
      expect(m.bobX.endsWith('px')).toBe(true)
    }
  })

  it('样式映射输出带单位的 CSS 变量', () => {
    const m = meteorItemsOf()[0]
    const style = meteorStyleOf(m)
    expect(style['--cx']).toMatch(/px$/)
    expect(style['--i']).toBe('0')
    expect(style['--bobrot']).toMatch(/deg$/)
  })
})

describe('useCompanionCarrier', () => {
  it('无幕僚档案时回落 orb 与默认视觉值', () => {
    const c = useCompanionCarrier({ advisors: () => [] })
    expect(c.form.value).toBe('orb')
    expect(c.carrierImage.value).toBeNull()
    expect(c.displayName).toBe('幕僚')
    expect(c.orbStyle.value['--orb-size']).toBe('1')
    expect(c.orbStyle.value['--orb-glass']).toBe('1')
    expect(c.orbStyle.value['--orb-tint-opacity']).toBe('0')
  })

  it('自定义色调同时写入 tint 与 opacity', () => {
    const c = useCompanionCarrier({
      advisors: () => [{
        id: 'preset-jingwo',
        carrier: { kind: 'orb', geometry: 'jade', tint: '#123456', glass: 0.5, glow: 0.8, size: 1.3 },
      }] as never,
    })
    expect(c.form.value).toBe('jade')
    expect(c.orbStyle.value['--orb-tint']).toBe('#123456')
    expect(c.orbStyle.value['--orb-tint-opacity']).toBe('0.55')
    expect(c.orbStyle.value['--orb-size']).toBe('1.3')
  })
})

describe('useCompanionWidget', () => {
  it('旧绝对坐标迁移为相对 FloatPos 并隐藏态落盘', () => {
    kv.clear()
    kv.set('companion-widget', { x: 200, y: 150, hidden: true })
    const w = useCompanionWidget({ embedded: () => false, clearPanels: vi.fn(), onDragEnd: vi.fn() })
    expect(w.hidden.value).toBe(true)
    expect(w.widget.value.rx).toBeGreaterThanOrEqual(0)
    w.restoreBead()
    expect(w.hidden.value).toBe(false)
    expect((kv.get('companion-widget') as { hidden: boolean }).hidden).toBe(false)
  })

  it('wrapperStyle 优先级：拖拽 > homeCentered > centered > hallAnchor > 默认右下', () => {
    kv.clear()
    const w = useCompanionWidget({ embedded: () => false, clearPanels: vi.fn(), onDragEnd: vi.fn() })
    expect(w.wrapperStyle.value.bottom).toBe('80px')
    const centered = useCompanionWidget({
      embedded: () => false, clearPanels: vi.fn(), onDragEnd: vi.fn(),
      homeCentered: () => true, centered: () => true,
      hallAnchor: () => ({ x: 11, y: 22 }),
    })
    expect(centered.wrapperStyle.value.left).toBe('50%')
    expect(centered.wrapperStyle.value.transform).toContain('column-offset')
    const anchored = useCompanionWidget({
      embedded: () => false, clearPanels: vi.fn(), onDragEnd: vi.fn(),
      hallAnchor: () => ({ x: 11, y: 22 }),
    })
    expect(anchored.wrapperStyle.value.left).toBe('11px')
    const embedded = useCompanionWidget({ embedded: () => true, clearPanels: vi.fn(), onDragEnd: vi.fn() })
    expect(embedded.wrapperStyle.value).toEqual({})
  })
})

describe('useCompanionStatus', () => {
  it('时段色彩与定音锤进度按注入 advisor 计算', () => {
    const s = useCompanionStatus({
      advisor: advisorStub(),
      activeRoomId: () => '',
      emit: vi.fn(),
    })
    expect(s.stats.value.focusCount).toBe(2)
    expect(s.dingyinProgressList.value.map((d) => d.label)).toEqual(['专注', '情绪', '笔记'])
    expect(s.orbState.value).toMatch(/^orb-(dawn|day|dusk|night)$/)
  })

  it('切房在首页房间列表内循环并向上抛出 id', () => {
    const emit = vi.fn()
    const s = useCompanionStatus({ advisor: advisorStub(), activeRoomId: () => '', emit })
    s.switchRoom(1)
    expect(emit).toHaveBeenCalledTimes(1)
    expect(typeof emit.mock.calls[0][1]).toBe('string')
  })
})

describe('useMeteorMenu', () => {
  it('展开设置中心并带出八项，关闭清理 firedKey', () => {
    const el = { getBoundingClientRect: () => ({ left: 10, top: 20, width: 40, height: 40 }) } as HTMLElement
    const m = useMeteorMenu({
      orbBtn: ref(el),
      showInfoSheet: ref(false),
      showDialogue: ref(false),
      toggleDialogue: vi.fn(),
      toggleInfoSheet: vi.fn(),
      hideBead: vi.fn(),
      router: { push: vi.fn() } as never,
    })
    expect(m.meteorItems.value.length).toBe(8)
    m.closeMeteors()
    expect(m.meteorOpen.value).toBe(false)
    expect(m.firedKey.value).toBeNull()
  })
})
