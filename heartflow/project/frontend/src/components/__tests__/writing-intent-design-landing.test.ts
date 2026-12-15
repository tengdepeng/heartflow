// 设计稿 → 真码落地契约（源码级断言）
// jsdom 不计算媒体查询，故对三项 CSS 改进做源码存在性断言：
//   P1-1 触摸目标 44px / P2 陈述句 sticky / reduced-motion 降级。
// 行为层（焦点连续性）在 WritingIntentChooser.test.ts 用真实 document 覆盖。
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const COMPONENTS = path.resolve(process.cwd(), 'src/components')
const VIEWS = path.resolve(process.cwd(), 'src/views')
const MODULES = path.resolve(process.cwd(), 'src/modules/writing-intent')
const chooserSrc = readFileSync(path.join(COMPONENTS, 'WritingIntentChooser.vue'), 'utf-8')
const hintSrc = readFileSync(path.join(COMPONENTS, 'IntentBoundaryHint.vue'), 'utf-8')
const sanctuarySrc = readFileSync(path.join(VIEWS, 'Sanctuary.vue'), 'utf-8')
const intentsSrc = readFileSync(path.join(MODULES, 'writing-intents.ts'), 'utf-8')

describe('四路分流器 · 设计稿落地契约', () => {
  it('P1-1 粗指针/窄屏触摸目标 44px 覆盖所有交互控件（含展开说明钮）', () => {
    expect(chooserSrc).toMatch(/@media\s*\(pointer:\s*coarse\),\s*\(max-width:\s*639px\)/)
    const coarseBlock = chooserSrc.slice(chooserSrc.indexOf('(pointer: coarse)'))
    for (const cls of ['.wi-close', '.wi-more', '.wi-back', '.wi-soft', '.wi-choose']) {
      expect(coarseBlock).toContain(cls)
    }
    expect(coarseBlock).toMatch(/min-height:\s*44px/)
    expect(hintSrc).toMatch(/@media\s*\(pointer:\s*coarse\),\s*\(max-width:\s*639px\)/)
    expect(hintSrc).toMatch(/\.ibh-close\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/)
  })

  it('P2 底部陈述句 sticky 底驻，展开态不被滚动区裁切', () => {
    expect(chooserSrc).toMatch(/\.wi-foot\s*\{[^}]*position:\s*sticky[^}]*bottom:\s*0/)
    expect(chooserSrc).toMatch(/\.wi-foot\s*\{[^}]*background:\s*var\(--bg-elevated\)/)
  })

  it('reduced-motion：对话框淡入淡出即时完成', () => {
    expect(chooserSrc).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/)
    const rmBlock = chooserSrc.slice(chooserSrc.indexOf('(prefers-reduced-motion: reduce)'))
    expect(rmBlock).toMatch(/\.wi-fade-enter-active[\s\S]*transition:\s*none/)
  })

  it('D 释放便签：reduced-motion 下立即销毁并 role=status 播报', () => {
    expect(sanctuarySrc).toMatch(/matchMedia\?\.\('\(prefers-reduced-motion: reduce\)'\)/)
    // 终稿 P2-6：立即销毁用「已立即销毁」，正常淡出用「已销毁」，两条文案分路径。
    expect(sanctuarySrc).toContain('已放下，内容已立即销毁，未保存。')
    expect(sanctuarySrc).toContain('已放下，内容已销毁，未保存。')
    expect(sanctuarySrc).toMatch(/role="status"[^>]*data-test="release-announce"/)
  })

  it('四卡仍同权：单一 .wi-card 类循环渲染，零按 id 的样式分支', () => {
    expect(chooserSrc).toMatch(/v-for="intent in intents"/)
    expect(chooserSrc).not.toMatch(/\.wi-card\[data-id/)
    expect(chooserSrc).not.toMatch(/#(record|receive|inquire|release)/)
    expect(chooserSrc).not.toMatch(/wi-card--selected/)
  })

  // ── 复审 P2 落地契约 ──
  it('P2-1 四卡恢复英文意图标签（A/RECORD · B/RECEIVE · C/INQUIRE · D/RELEASE）', () => {
    for (const label of ['A / RECORD', 'B / RECEIVE', 'C / INQUIRE', 'D / RELEASE']) {
      expect(intentsSrc).toContain(label)
    }
  })

  it('P2-2 卡片间距用 --hf-s-lg(16px) 而非 --hf-s-md(12px)', () => {
    const gridBlock = chooserSrc.slice(chooserSrc.indexOf('.wi-grid {'), chooserSrc.indexOf('.wi-card {'))
    expect(gridBlock).toMatch(/gap:\s*var\(--hf-s-lg\)/)
  })

  it('P2-3 焦点环在 outline 之外附加柔光晕 box-shadow（令牌 rgba，无裸色值）', () => {
    const focusBlock = chooserSrc.slice(chooserSrc.indexOf('.wi-choose:focus-visible'))
    expect(focusBlock).toMatch(/box-shadow:\s*0 0 0 6px rgba\(var\(--accent-rgb\),\s*0\.35\)/)
  })

  it('P2-4 展开钮 aria-controls 关联到 detail 的 id', () => {
    expect(chooserSrc).toMatch(/:aria-controls="`exp-\$\{intent\.id\}`"/)
    expect(chooserSrc).toMatch(/:id="`exp-\$\{intent\.id\}`" class="wi-detail"/)
  })

  it('P2-5 dialog 内有 aria-live 通道，且陈述「没有默认也没有推荐」', () => {
    expect(chooserSrc).toMatch(/role="status" aria-live="polite" data-test="chooser-live"/)
    expect(chooserSrc).toContain('没有默认，也没有推荐')
  })
})
