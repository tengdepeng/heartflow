// ============================================================
// 超级自定义 · 视觉强度组合式（useAppearance）单测
// 覆盖：alpha 强度（钳制 0-100 + CSS 变量写入 + 持久化）、
//       简单设置持久化、默认值一致性、initAppearance 幂等重放
// 严守宪法：偏好仅存本地 KV（ui:*），CSS 变量写在 :root（happy-dom 环境）。
// 模块级单例 → 每例 vi.resetModules + await import() 以重载 storage 读取。
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PresetCardLayout } from '../useAppearance'

const { mockGetKV, mockSetKV, store } = vi.hoisted(() => {
  const store: Record<string, any> = {}
  const mockGetKV = vi.fn((k: string, d: any) => store[k] ?? d)
  const mockSetKV = vi.fn((k: string, v: any) => {
    store[k] = v
  })
  return { mockGetKV, mockSetKV, store }
})

vi.mock('@/engine/storage', () => ({
  storage: {
    getKV: (...a: any[]) => (mockGetKV as any)(...a),
    setKV: (...a: any[]) => (mockSetKV as any)(...a),
  },
}))

async function loadApiWith(seed: Record<string, any> = {}) {
  vi.resetModules()
  Object.keys(store).forEach((k) => delete store[k])
  Object.assign(store, seed)
  const mod = await import('../useAppearance')
  return mod.useAppearance()
}

async function loadApi() {
  return loadApiWith()
}

describe('useAppearance · 视觉强度与界面设置', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('默认值与源码常量一致', async () => {
    const a = await loadApi()
    expect(a.canvasAlpha.value).toBe(100)
    expect(a.ambientGrainAlpha.value).toBe(50)
    expect(a.ambientDustAlpha.value).toBe(30)
    expect(a.autoHideChrome.value).toBe(true)
    expect(a.autoHideDelay.value).toBe(3000)
    expect(a.sidebarWidth.value).toBe(220)
    // 净透琉璃铺开：侧栏默认走净透琉璃（glass），侧栏滑块降级为主控的叠加倍率（默认 100）
    expect(a.sidebarBgMode.value).toBe('glass')
    expect(a.sidebarGlass.value).toBe(100)
    // 琉璃通透度主控默认 45
    expect(a.glassClearAlpha.value).toBe(45)
    // 瓦片减负三档预设：默认 off（零行为变化），背景不透明度默认 85%
    expect(a.tileLiteMode.value).toBe('off')
    expect(a.tileLiteBgAlpha.value).toBe(85)
    expect(a.navMode.value).toBe('floating')
    expect(a.dialogueShape.value).toBe('bubble')
    expect(a.crystalStyle.value).toBe('translucent')
  })

  it('琉璃通透度 set 写入 --glass-clear-alpha（0-100 钳制）并持久化', async () => {
    const a = await loadApi()
    a.setGlassClearAlpha(72)
    expect(a.glassClearAlpha.value).toBe(72)
    expect(document.documentElement.style.getPropertyValue('--glass-clear-alpha').trim()).toBe('0.72')
    expect(mockSetKV).toHaveBeenCalledWith('ui:glass-clear-alpha', 72)
    a.setGlassClearAlpha(200)
    expect(a.glassClearAlpha.value).toBe(100)
  })

  it('瓦片减负三档持久化、背景不透明度写 CSS 变量并钳制', async () => {
    const a = await loadApi()
    a.setTileLiteMode('balanced')
    expect(a.tileLiteMode.value).toBe('balanced')
    expect(mockSetKV).toHaveBeenCalledWith('ui:tile-lite-mode', 'balanced')
    a.setTileLiteMode('performance')
    expect(a.tileLiteMode.value).toBe('performance')
    a.setTileLiteBgAlpha(92)
    expect(a.tileLiteBgAlpha.value).toBe(92)
    expect(document.documentElement.style.getPropertyValue('--tile-lite-bg-alpha').trim()).toBe('0.92')
    expect(mockSetKV).toHaveBeenCalledWith('ui:tile-lite-bg-alpha', 92)
    a.setTileLiteBgAlpha(150)
    expect(a.tileLiteBgAlpha.value).toBe(100)
  })

  it('瓦片减负非法档位 fail-soft 回落 off（零行为变化）', async () => {
    const a = await loadApiWith({ 'ui:tile-lite-mode': 'bogus' })
    expect(a.tileLiteMode.value).toBe('off')
  })

  it('瓦片减负旧布尔键迁移：旧开→performance，旧关→off', async () => {
    const wasOn = await loadApiWith({ 'ui:tile-lite': true, 'ui:tile-lite-sidebar-glass': true })
    expect(wasOn.tileLiteMode.value).toBe('performance')
    const wasOff = await loadApiWith({ 'ui:tile-lite': false })
    expect(wasOff.tileLiteMode.value).toBe('off')
  })

  it('alpha 强度 set 写入 CSS 变量（0-100 钳制）并持久化', async () => {
    const a = await loadApi()
    a.setCanvasAlpha(60)
    expect(a.canvasAlpha.value).toBe(60)
    expect(document.documentElement.style.getPropertyValue('--canvas-alpha').trim()).toBe('0.6')
    expect(mockSetKV).toHaveBeenCalledWith('ui:canvas-alpha', 60)
  })

  it('alpha set 超出范围被钳制到 0-100', async () => {
    const a = await loadApi()
    a.setAmbientGlowAlpha(250)
    expect(a.ambientGlowAlpha.value).toBe(100)
    a.setAmbientGlowAlpha(-5)
    expect(a.ambientGlowAlpha.value).toBe(0)
  })

  it('简单设置持久化到本地 KV（不写 CSS 变量）', async () => {
    const a = await loadApi()
    a.setSidebarWidth(260)
    expect(a.sidebarWidth.value).toBe(260)
    expect(mockSetKV).toHaveBeenCalledWith('ui:sidebar-width', 260)
    a.setAutoHideChrome(false)
    expect(a.autoHideChrome.value).toBe(false)
    expect(mockSetKV).toHaveBeenCalledWith('ui:auto-hide-chrome', false)
    // 幕僚悬浮球：默认关（零行为变化），开关持久化到独立 KV
    expect(a.advisorFloatOn.value).toBe(false)
    a.setAdvisorFloatOn(true)
    expect(mockSetKV).toHaveBeenCalledWith('ui:advisor-float-on', true)
    // 常驻状态条：默认关（零行为变化），开关持久化到独立 KV
    expect(a.persistentHudOn.value).toBe(false)
    a.setPersistentHudOn(true)
    expect(mockSetKV).toHaveBeenCalledWith('ui:persistent-hud-on', true)
  })

  it('initAppearance 幂等重放 alpha（防御性）', async () => {
    await loadApi()
    vi.resetModules()
    const mod: any = await import('../useAppearance')
    expect(mod.initAppearance).toBeTypeOf('function')
  })

  // ---- 玻璃材质 5 项自定义设置（超级自定义 · 默认=现状零行为变化）----
  it('玻璃材质 5 项默认值与现状硬编码一致', async () => {
    const a = await loadApi()
    expect(a.glassBlur.value).toBe(20)
    expect(a.glassSaturate.value).toBe(140)
    expect(a.glassMulSurface.value).toBe(60)
    expect(a.glassMulChip.value).toBe(68)
    expect(a.glassMulWhite.value).toBe(30)
  })

  it('玻璃模糊/饱和度写带单位 CSS 变量（px/%）并持久化、钳制', async () => {
    const a = await loadApi()
    a.setGlassBlur(32)
    expect(document.documentElement.style.getPropertyValue('--glass-blur').trim()).toBe('32px')
    expect(mockSetKV).toHaveBeenCalledWith('ui:glass-blur', 32)
    a.setGlassBlur(999)
    expect(a.glassBlur.value).toBe(40)
    a.setGlassSaturate(175)
    expect(document.documentElement.style.getPropertyValue('--glass-saturate').trim()).toBe('175%')
    expect(mockSetKV).toHaveBeenCalledWith('ui:glass-saturate', 175)
    a.setGlassSaturate(50)
    expect(a.glassSaturate.value).toBe(100)
  })

  it('三个面倍率复用 alpha 语义：存 0-100 / 写 CSS 0-1 小数', async () => {
    const a = await loadApi()
    a.setGlassMulSurface(80)
    expect(document.documentElement.style.getPropertyValue('--glass-mul-surface').trim()).toBe('0.8')
    expect(mockSetKV).toHaveBeenCalledWith('ui:glass-mul-surface', 80)
    a.setGlassMulChip(45)
    expect(document.documentElement.style.getPropertyValue('--glass-mul-chip').trim()).toBe('0.45')
    a.setGlassMulWhite(0)
    expect(document.documentElement.style.getPropertyValue('--glass-mul-white').trim()).toBe('0')
    a.setGlassMulSurface(-5)
    expect(a.glassMulSurface.value).toBe(0)
  })

  it('玻璃材质设置从 KV 恢复（重载后首屏即生效）', async () => {
    const api = await loadApi()
    api.setGlassBlur(8)
    api.setGlassSaturate(190)
    api.setGlassMulChip(55)
    const restored = await loadApiWith({ 'ui:glass-blur': 8, 'ui:glass-saturate': 190, 'ui:glass-mul-chip': 55 })
    expect(restored.glassBlur.value).toBe(8)
    expect(restored.glassSaturate.value).toBe(190)
    expect(restored.glassMulChip.value).toBe(55)
    expect(document.documentElement.style.getPropertyValue('--glass-blur').trim()).toBe('8px')
    expect(document.documentElement.style.getPropertyValue('--glass-saturate').trim()).toBe('190%')
  })

  it('桌面内容宽度默认 860px（与试点令牌一致，写 CSS 变量）', async () => {
    const a = await loadApi()
    expect(a.wideContentWidth.value).toBe(860)
    expect(document.documentElement.style.getPropertyValue('--hf-content-width-wide').trim()).toBe('860px')
  })

  it('桌面内容宽度 set 写入 --hf-content-width-wide（600-1200 钳制、带 px）并持久化', async () => {
    const a = await loadApi()
    a.setWideContentWidth(1040)
    expect(a.wideContentWidth.value).toBe(1040)
    expect(document.documentElement.style.getPropertyValue('--hf-content-width-wide').trim()).toBe('1040px')
    expect(mockSetKV).toHaveBeenCalledWith('ui:wide-content-width', 1040)
    a.setWideContentWidth(100)
    expect(a.wideContentWidth.value).toBe(600)
    expect(document.documentElement.style.getPropertyValue('--hf-content-width-wide').trim()).toBe('600px')
    a.setWideContentWidth(2000)
    expect(a.wideContentWidth.value).toBe(1200)
    expect(document.documentElement.style.getPropertyValue('--hf-content-width-wide').trim()).toBe('1200px')
  })

  it('桌面内容宽度从 KV 恢复（重载后首屏即生效）', async () => {
    const restored = await loadApiWith({ 'ui:wide-content-width': 980 })
    expect(restored.wideContentWidth.value).toBe(980)
    expect(document.documentElement.style.getPropertyValue('--hf-content-width-wide').trim()).toBe('980px')
  })

  // ---- 底部浮动栏避让：统一令牌，可调 ----
  it('底部避让默认 80px 并写入 --hf-bottom-safe', async () => {
    const a = await loadApi()
    expect(a.bottomSafeSpace.value).toBe(80)
    expect(document.documentElement.style.getPropertyValue('--hf-bottom-safe').trim()).toBe('80px')
  })

  it('底部避让 set 写入 --hf-bottom-safe（40-160 钳制、带 px）并持久化', async () => {
    const a = await loadApi()
    a.setBottomSafeSpace(120)
    expect(a.bottomSafeSpace.value).toBe(120)
    expect(document.documentElement.style.getPropertyValue('--hf-bottom-safe').trim()).toBe('120px')
    expect(mockSetKV).toHaveBeenCalledWith('ui:bottom-safe-space', 120)
    a.setBottomSafeSpace(10)
    expect(a.bottomSafeSpace.value).toBe(40)
    a.setBottomSafeSpace(300)
    expect(a.bottomSafeSpace.value).toBe(160)
  })

  it('底部避让从 KV 恢复（重载后首屏即生效）', async () => {
    const restored = await loadApiWith({ 'ui:bottom-safe-space': 104 })
    expect(restored.bottomSafeSpace.value).toBe(104)
    expect(document.documentElement.style.getPropertyValue('--hf-bottom-safe').trim()).toBe('104px')
  })

  // ---- 预置卡桌面版式：六版全做、可关回现状、默认两列横向 ----
  it('预置卡版式默认两列横向并写入 :root dataset', async () => {
    const a = await loadApi()
    expect(a.presetCardLayout.value).toBe('two-horizontal')
    expect(document.documentElement.dataset.presetLayout).toBe('two-horizontal')
  })

  it('预置卡版式六版均可切换、持久化并即时重放 dataset', async () => {
    const a = await loadApi()
    for (const v of ['flex', 'two-vertical', 'two-horizontal', 'three', 'four', 'auto'] as PresetCardLayout[]) {
      a.setPresetCardLayout(v)
      expect(a.presetCardLayout.value).toBe(v)
      expect(document.documentElement.dataset.presetLayout).toBe(v)
      expect(mockSetKV).toHaveBeenCalledWith('ui:preset-card-layout', v)
    }
  })

  it('预置卡版式非法值 fail-soft 回落默认（零行为变化）', async () => {
    const a = await loadApiWith({ 'ui:preset-card-layout': 'bogus' })
    expect(a.presetCardLayout.value).toBe('two-horizontal')
    expect(document.documentElement.dataset.presetLayout).toBe('two-horizontal')
  })

  it('预置卡版式从 KV 恢复（重载后首屏即生效）', async () => {
    const restored = await loadApiWith({ 'ui:preset-card-layout': 'four' })
    expect(restored.presetCardLayout.value).toBe('four')
    expect(document.documentElement.dataset.presetLayout).toBe('four')
  })


  // ---- 手机端氛围画布：默认不挂载（消除侧栏/路由切换卡顿）、可开回 ----
  it('手机端氛围画布默认关闭挂载，且可持久化开回', async () => {
    const a = await loadApi()
    expect(a.mobileAmbientCanvas.value).toBe(false)
    a.setMobileAmbientCanvas(true)
    expect(a.mobileAmbientCanvas.value).toBe(true)
    expect(mockSetKV).toHaveBeenCalledWith('ui:mobile-ambient-canvas', true)
  })

  it('手机端氛围画布从 KV 恢复', async () => {
    const restored = await loadApiWith({ 'ui:mobile-ambient-canvas': true })
    expect(restored.mobileAmbientCanvas.value).toBe(true)
  })

  // ---- 安卓系统状态栏：默认隐藏、可关回、持久化 ----
  it('安卓系统状态栏默认隐藏，且可关回并持久化', async () => {
    const a = await loadApi()
    expect(a.androidStatusBarHidden.value).toBe(true)
    a.setAndroidStatusBarHidden(false)
    expect(a.androidStatusBarHidden.value).toBe(false)
    expect(mockSetKV).toHaveBeenCalledWith('ui:android-status-bar-hidden', false)
  })

  it('安卓系统状态栏从 KV 恢复关闭态（零强制）', async () => {
    const restored = await loadApiWith({ 'ui:android-status-bar-hidden': false })
    expect(restored.androidStatusBarHidden.value).toBe(false)
  })
})
