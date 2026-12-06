// 房间手机首屏 IA 批量接线守卫（14 房）：contentFirst + 0 值降档，桌面零变化。
// 同时守护 CSS 结构：block 紧邻 </style> 前、CSS 括号平衡，防 codemod 插错位置回归。
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

type TViewRoom = { name: string; file: string; dataExpr?: string; hasContentFirst: boolean }

const rooms: TViewRoom[] = [
  { name: '思绪书房', file: 'Study.vue', dataExpr: 'study.notes.value.length', hasContentFirst: true },
  { name: '梦乡小筑', file: 'DreamNook.vue', dataExpr: 'store.dreams.length', hasContentFirst: true },
  { name: '未完成花园', file: 'UnfinishedGarden.vue', dataExpr: 'items.value.length', hasContentFirst: true },
  { name: '殿堂辞典', file: 'Dictionary.vue', dataExpr: 'store.entries.length', hasContentFirst: true },
  { name: '自律工坊', file: 'DisciplineWorkshop.vue', dataExpr: 'stats.value?.activeHabits', hasContentFirst: true },
  { name: '经略阁', file: 'KnowledgeTower.vue', dataExpr: 'nodes.value.length', hasContentFirst: true },
  { name: '输出管理', file: 'Output.vue', dataExpr: 'allRecords.value.length', hasContentFirst: true },
  { name: '众生象', file: 'AllSelvesMirror.vue', dataExpr: 'stats.value?.sessions', hasContentFirst: true },
  { name: '自动化工坊', file: 'AutomationWorkshop.vue', dataExpr: 'savedFlows.value.length', hasContentFirst: true },
  { name: '殿堂装修工坊', file: 'DecorationWorkshop.vue', dataExpr: 'toolCount.value', hasContentFirst: true },
  { name: '本地插件目录', file: 'PluginMarket.vue', dataExpr: 'plugins.value.length', hasContentFirst: true },
  { name: '岁时阁', file: 'SeasonalRituals.vue', dataExpr: 'srStats.value?.total', hasContentFirst: true },
  { name: '殿堂触角', file: 'Touchpoints.vue', hasContentFirst: true }, // 状态展示卡，无 0 值概念
  { name: '交互配置', file: 'InteractionConfig.vue', dataExpr: 'configs.value.length', hasContentFirst: false }, // 无 RoomLayout
]

const srcOf = (file: string) => readFileSync(`src/views/${file}`, 'utf8')

describe.each(rooms)('%s 手机首屏 IA', (room) => {
  const src = srcOf(room.file)

  it('CSS 结构无损：块紧邻 </style> 前、括号平衡、style 标签唯一', () => {
    const lines = src.split(/\r?\n/)
    const bi = lines.findIndex((l) => l.includes('手机首屏 IA：零值统计降为一行引导'))
    expect(bi).toBeGreaterThan(0)
    expect(lines.filter((l) => l.trim() === '</style>').length).toBe(1)
    expect(bi).toBeLessThan(lines.findIndex((l) => l.trim() === '</style>'))
    const css = src.slice(src.indexOf('<style'), src.lastIndexOf('</style>'))
    expect((css.match(/{/g) ?? []).length).toBe((css.match(/}/g) ?? []).length)
  })

  if (room.hasContentFirst) {
    it('显式开启 content-first（默认关，仅目标房间生效）', () => {
      expect(src).toMatch(/<RoomLayout[\s\S]{0,200}content-first/)
    })
  }

  if (room.dataExpr) {
    it('0 值统计降为一行引导，数据口径取自真实数据源', () => {
      expect(src).toMatch(/hasAnyStats/)
      expect(src).toMatch(/const hasAnyStats = computed/)
      expect(src).toContain(room.dataExpr!)
      expect(src).toMatch(/<span v-if="!hasAnyStats" class="overview-empty">/)
    })

    it('空态文案只在手机端显示，桌面默认隐藏', () => {
      expect(src).toMatch(/\.overview-empty \{ display: none; \}/)
      const media = src.slice(src.indexOf('@media (max-width: 639px)'))
      expect(media).toMatch(/\.overview-empty \{[\s\S]{0,160}display: block/)
    })
  } else {
    it('状态展示卡房间：仅加 content-first，不引入 0 值统计逻辑', () => {
      expect(src).not.toContain('hasAnyStats')
    })
  }
})
