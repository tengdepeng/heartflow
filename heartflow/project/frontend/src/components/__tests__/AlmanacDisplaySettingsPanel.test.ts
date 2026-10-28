// ============================================================
// 超级自定义 · 岁时阁/黄历显示项统一开关（宪法第2条）
// ------------------------------------------------------------
// 靶心：这些显示项原本散落在各组件（AlmanacCalendar 值宿/纸纹/印章/金书体、
//   AlmanacGlossaryPanel 术语词典、SolarTermPanel 节气知识）各自一个 checkbox，
//   彼此不同步且难找 ⇒ 与宪法第2条「可自定、默认开、可关、持久化、零强制」有缺口。
//   本面板只写既有 KV 键、不改任何房组件 ⇒ 消费组件下次挂载即生效（零撞车）。
//
// 攻击面：
//  A 键名契约：面板写的键必须**逐字等于**消费组件 getKV 用的键（漂移即失效）
//  B 默认开：初始 6 项全为 true（零行为变化）
//  C 可关 + 持久化：取消勾选 ⇒ 共享 ref 与 KV 同时落 false
//  D 项数契约：6 项齐全（漏接一项即报红）
// ============================================================
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { getKV, setKV } from '../../engine/storage/kv'
import {
  ALMANAC_DISPLAY_KEYS,
  useAlmanacDisplayPrefs,
  setAlmanacDisplayPref,
} from '../../modules/almanac/use-almanac-prefs'
import AlmanacDisplaySettingsPanel from '../AlmanacDisplaySettingsPanel.vue'

// A. 消费组件各自 getKV 用的字面量键（独立抄录，不复用常量 ⇒ 能抓漂移）
const CONSUMER_KEYS = {
  mansion: 'hf:almanac:mansion', // AlmanacCalendar.vue
  texture: 'hf:almanac:trad-texture', // AlmanacCalendar.vue
  seal: 'hf:almanac:trad-seal', // AlmanacCalendar.vue
  gold: 'hf:almanac:trad-gold', // AlmanacCalendar.vue
  glossary: 'hf:almanac:gloss-on', // AlmanacGlossaryPanel.vue
  solarTerm: 'hf:almanac:term-on', // SolarTermPanel.vue
}

const ALL_KEYS = Object.keys(CONSUMER_KEYS) as (keyof typeof CONSUMER_KEYS)[]

describe('AlmanacDisplaySettingsPanel · 宪法第2条 统一开关', () => {
  beforeEach(() => {
    for (const k of ALL_KEYS) setKV(CONSUMER_KEYS[k], true)
  })
  afterEach(() => {
    for (const k of ALL_KEYS) setKV(CONSUMER_KEYS[k], true)
  })

  it('A 键名契约：面板写的键逐字等于消费组件读的键', () => {
    for (const k of ALL_KEYS) {
      expect(ALMANAC_DISPLAY_KEYS[k]).toBe(CONSUMER_KEYS[k])
    }
  })

  it('D 渲染 6 项开关（项数契约）', () => {
    const w = mount(AlmanacDisplaySettingsPanel)
    expect(w.findAll('input[type="checkbox"]').length).toBe(6)
    for (const k of ALL_KEYS) {
      expect(w.find(`[data-test="almanac-display-toggle-${k}"]`).exists()).toBe(true)
    }
  })

  it('B 默认开：初始 6 项全部勾选（零行为变化）', () => {
    const w = mount(AlmanacDisplaySettingsPanel)
    for (const k of ALL_KEYS) {
      const el = w.find<HTMLInputElement>(`[data-test="almanac-display-toggle-${k}"]`)
      expect(el.element.checked).toBe(true)
    }
  })

  it('C 可关 + 持久化：取消勾选 ⇒ ref 与 KV 同时落 false', async () => {
    const w = mount(AlmanacDisplaySettingsPanel)
    const el = w.find<HTMLInputElement>('[data-test="almanac-display-toggle-mansion"]')
    await el.setValue(false)

    // 共享 ref 立即反映
    expect(useAlmanacDisplayPrefs().mansion.value).toBe(false)
    // KV 已落盘（消费者下次挂载即读到 false）
    expect(getKV<boolean>(CONSUMER_KEYS.mansion, true)).toBe(false)
  })

  it('C2 直接调用 setter 同样落 KV（面板与模块两条路径一致）', () => {
    setAlmanacDisplayPref('glossary', false)
    expect(useAlmanacDisplayPrefs().glossary.value).toBe(false)
    expect(getKV<boolean>(CONSUMER_KEYS.glossary, true)).toBe(false)
  })
})
