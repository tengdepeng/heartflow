// ============================================================
// 手机 P2 + 浮岛回归（2026-12-16）：摘要双卡消除 / 冥想组长卷 / 浮岛留白 / 小按钮热区达标
// 真机证据：peek 44 + overview 125 双卡叠占；冥想组展开 4936px；
// 海报首页浮岛 y724-786 压决策台按钮；小按钮静态 22-28px 但真机被全局 44px 兜底。
// 静态断言锁定契约（行为断言见 LightPavilion.mobile-fold / PosterStatsCard.p2）。
// ============================================================
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(__dirname, '../../..')
const light = readFileSync(resolve(root, 'src/views/LightPavilion.vue'), 'utf-8')
const poster = readFileSync(resolve(root, 'src/components/PosterStatsCard.vue'), 'utf-8')
const app = readFileSync(resolve(root, 'src/App.vue'), 'utf-8')
const tokens = readFileSync(resolve(root, 'src/assets/design-tokens.css'), 'utf-8')

describe('手机 P2 布局', () => {
  it('P2-1 留光阁：展开态摘要条 v-if 让位、收起行内联进网格头部', () => {
    expect(light).toMatch(/v-if="isPhone && !statsExpanded"[\s\S]{0,120}lp-stats-peek/)
    expect(light).toMatch(/v-if="isPhone && statsExpanded"[\s\S]{0,160}lp-stats-head/)
    // 收起行独占 2×2 网格整行，避免错位
    expect(light).toMatch(/\.stats-peek--head\s*\{[^}]*grid-column:\s*1 \/ -1/)
    // 四格定位改用 nth-of-type，避开 button 首行干扰
    expect(light).toMatch(/\.stat-item:nth-of-type\(2\)/)
  })

  it('P2-1 首页：poster 展开态摘要让位、收起行占满首行', () => {
    expect(poster).toMatch(/v-if="isPhone && !expanded"[\s\S]{0,120}poster-stats-peek/)
    expect(poster).toMatch(/v-if="isPhone && expanded"[\s\S]{0,160}poster-stats-head/)
    expect(poster).toMatch(/\.poster-stats\.is-expanded\s*\{[^}]*flex-wrap:\s*wrap/)
  })

  it('P2-2 冥想组后 5 面板受控收起，桌面端恒显', () => {
    expect(light).toMatch(/v-show="!isPhone \|\| meditationMoreOpen"/)
    expect(light).toMatch(/const meditationMoreOpen = ref\(false\)/)
  })

  it('浮岛：海报首页补底部留白，末尾交互区滚到浮岛上方', () => {
    const mq = app.slice(app.indexOf('@media (max-width: 639px) {\n  html.hf-garden-poster .poster-brand'))
    expect(mq).toMatch(/html\.hf-garden-poster \.home\.garden-poster\s*\{[^}]*padding-bottom:\s*calc\(var\(--nav-safe-bottom/)
  })

  it('P2-3 小按钮热区：全局 ≤639px 强制 44px，静态 22-28px 声明不再构成缺陷', () => {
    // 真机实测 .act-btn/.lp-del/.btn-add-sm/.ms-add-btn 计算热区均 44×44。
    // 锁定这条全局兜底规则存在，防止未来误改回小热区。
    const mq = tokens.slice(tokens.indexOf('@media (max-width: 639px)'))
    expect(mq).toMatch(/min-height:\s*44px\s*!important/)
    expect(mq).toMatch(/min-width:\s*44px\s*!important/)
  })
})
