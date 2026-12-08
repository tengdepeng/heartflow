// ============================================================
// 动机图谱 · 视图设置面板测试（宪法第 2 条 · 超级自定义）
// 纯 UI：验证 patch 发出正确，不碰 storage / query。
// ============================================================

import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import MotivationViewPrefs from '../MotivationViewPrefs.vue'
import {
  DEFAULT_MOTIVATION_VIEW_PREFS,
  sanitizeMotivationViewPrefs,
  type MotivationViewPrefsState,
} from '../../modules/motivation/view-prefs'

function mountPanel(prefs: MotivationViewPrefsState = DEFAULT_MOTIVATION_VIEW_PREFS) {
  return mount(MotivationViewPrefs, {
    props: { prefs: sanitizeMotivationViewPrefs(prefs) },
  })
}

/** 挂载并展开面板体（默认折叠）。 */
async function mountExpanded(prefs?: MotivationViewPrefsState) {
  const w = mountPanel(prefs)
  await w.find('.mvp-toggle').trigger('click')
  return w
}

describe('MotivationViewPrefs · 顺序', () => {
  it('上移/下移发出新 order；边界按钮禁用', async () => {
    const w = await mountExpanded()
    const moves = w.findAll('.mvp-mini')
    // 第一行上移禁用、末行下移禁用
    expect((moves[0].element as HTMLButtonElement).disabled).toBe(true)
    expect((moves[moves.length - 1].element as HTMLButtonElement).disabled).toBe(true)
    // 下移第一行（value）→ order 变为 plan,value,growth,conflict
    await moves[1].trigger('click')
    const emitted = w.emitted('update')!
    expect(emitted).toHaveLength(1)
    expect((emitted[0][0] as Partial<MotivationViewPrefsState>).order).toEqual([
      'plan', 'value', 'growth', 'conflict',
    ])
  })

  it('默认视图的显隐按钮禁用（不可隐藏）', async () => {
    const w = await mountExpanded()
    const eyes = w.findAll('.mvp-eye')
    // 默认 value 是第一行，其显隐按钮禁用
    expect((eyes[0].element as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('MotivationViewPrefs · 显隐与默认视图', () => {
  it('点非默认视图的显隐钮发出 hidden patch', async () => {
    const w = await mountExpanded()
    const eyes = w.findAll('.mvp-eye')
    await eyes[1].trigger('click') // plan
    const patch = w.emitted('update')![0][0] as Partial<MotivationViewPrefsState>
    expect(patch.hidden).toEqual(['plan'])
  })

  it('可见时再点显隐钮发出取消隐藏 patch', async () => {
    const prefs = sanitizeMotivationViewPrefs({ hidden: ['plan'] })
    const w = await mountExpanded(prefs)
    const eyes = w.findAll('.mvp-eye')
    // plan 在 hidden 中，其显示按钮点击 → 从 hidden 移除
    await eyes[1].trigger('click')
    const patch = w.emitted('update')![0][0] as Partial<MotivationViewPrefsState>
    expect(patch.hidden).toEqual([])
  })

  it('默认视图下拉只列可见视图', async () => {
    const prefs = sanitizeMotivationViewPrefs({ hidden: ['growth'] })
    const w = await mountExpanded(prefs)
    const opts = w.findAll('.mvp-select option')
    expect(opts.map((o) => o.text())).not.toContain('成长')
    expect(opts.map((o) => o.text())).toContain('价值')
  })
})

describe('MotivationViewPrefs · 密度 / 强调色 / 恢复', () => {
  it('密度与强调色选择发出对应 patch', async () => {
    const w = await mountExpanded()
    const segs = w.findAll('.mvp-seg')
    const densityBtns = segs[0].findAll('.mvp-seg-btn')
    await densityBtns[1].trigger('click') // 紧凑
    expect((w.emitted('update')![0][0] as Partial<MotivationViewPrefsState>).density).toBe('compact')
    const accentBtns = segs[1].findAll('.mvp-seg-btn')
    await accentBtns[2].trigger('click') // rose
    expect((w.emitted('update')![1][0] as Partial<MotivationViewPrefsState>).accent).toBe('rose')
  })

  it('恢复默认发出 null', async () => {
    const w = await mountExpanded()
    await w.find('.mvp-reset').trigger('click')
    expect(w.emitted('update')![0][0]).toBe(null)
  })

  it('折叠时面板体不渲染，展开后渲染', async () => {
    const w = mountPanel()
    expect(w.find('.mvp-body').exists()).toBe(false)
    await w.find('.mvp-toggle').trigger('click')
    expect(w.find('.mvp-body').exists()).toBe(true)
    expect(w.find('.mvp-toggle').text()).toContain('收起')
  })
})
