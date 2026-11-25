// ============================================================
// 性能自适应 · 质量档组合式（M2）
// ============================================================
// 自动探测设备档 → 推导质量档（Canvas DPR 上限 / 粒子缩放 / 动画 / 特效）；
// 支持用户覆盖并持久化（KV）。视图层消费 profile 实现降级，不触碰渲染细节。

import { ref, computed } from 'vue'
import { detectDeviceTier, type DeviceTier } from './device-tier'
import { storage } from '@/engine/storage'
import { useBreakpoint } from '@/composables/useBreakpoint'

export interface QualityProfile {
  /** 生效档（自动或用户覆盖） */
  tier: DeviceTier
  /** Canvas 设备像素比上限（省 GPU 带宽） */
  dprCap: number
  /** 粒子密度缩放（1=不变，<1=降密度） */
  particleScale: number
  /** 非必要动画是否启用 */
  animationEnabled: boolean
  /** 辉光/模糊等特效强度缩放 */
  effectScale: number
}

const PROFILES: Record<DeviceTier, Omit<QualityProfile, 'tier'>> = {
  low: { dprCap: 1, particleScale: 0.4, animationEnabled: false, effectScale: 0.5 },
  mid: { dprCap: 1.5, particleScale: 0.75, animationEnabled: true, effectScale: 0.85 },
  high: { dprCap: 2, particleScale: 1, animationEnabled: true, effectScale: 1 },
}

const OVERRIDE_KEY = 'hf:adaptive-tier'

export function useAdaptiveQuality() {
  const override = ref<DeviceTier | null>(storage.getKV<DeviceTier | null>(OVERRIDE_KEY, null))

  // 手机（窄屏）强制 low 档以保证流畅（T7.2）；用户显式覆盖仍优先（宪法第2条：超级自定义）
  const bp = useBreakpoint()
  const effectiveTier = computed<DeviceTier>(() => {
    // ⚡ 手机端**不触碰** detectedTier ⇒ detectDeviceTier() 永不被调用 ⇒ 不创建 WebGL 上下文。
    //   实测创建 WebGL 上下文在软件渲染环境可达 ~1.1s，且恰好落在首屏长任务里
    //   （start=131ms dur=2069ms）⇒ 这是「一打开就卡」的主要来源。
    //   而此处手机端结果恒为 'low'，探测值被完全丢弃 ⇒ 跳过是零行为变化、零收益损失。
    //   （探测结果本身仍有价值：它用于识别软件渲染并降档，故桌面端保留，
    //     且 GPU 探测已记忆化 —— 全进程只建一次上下文，而本组合式有 3 处调用点。）
    if (!override.value && bp.isPhone.value) return 'low'
    return override.value ?? detectDeviceTier()
  })
  const profile = computed<QualityProfile>(() => ({ tier: effectiveTier.value, ...PROFILES[effectiveTier.value] }))

  /** 设置用户覆盖（null = 跟随自动探测） */
  function setOverride(tier: DeviceTier | null): void {
    override.value = tier
    storage.setKV(OVERRIDE_KEY, tier)
  }

  return {
    /**
     * 探测到的设备档（惰性求值）。
     * 用 getter 而非普通值：保留「读它就拿到值」的公开 API 形状不变，
     * 但把探测推迟到真正被读取的时刻 —— 手机端关键路径不读它 ⇒ 不创建 WebGL 上下文。
     */
    get detectedTier(): DeviceTier { return detectDeviceTier() },
    override,
    effectiveTier,
    profile,
    setOverride,
  }
}
