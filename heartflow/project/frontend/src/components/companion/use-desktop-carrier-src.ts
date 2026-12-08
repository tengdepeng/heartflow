// 桌面宠物「形态无边界」最后一公里：把 AdvisorHub 里用户导入的载体图
// （profile.carrier.imageData，真源）接到桌面立绘槽，让自定义形态在桌面端即刻生效。
//
// 设计约束：
// - 只在用户确实导入了图片形态（kind=user-image 且有 imageData）时覆盖，
//   否则回落默认林晓满立绘 —— 官方几何/无载体不受影响，零行为回归。
// - 不新建形态真源：只读 useCompanionCarrier（它读 profile.carrier），不写回。
import { computed, type Ref } from 'vue'
import { useCompanionCarrier } from './use-companion-carrier'
import type { AdvisorProfile } from '../../types/advisor'

export interface DesktopCarrierDeps {
  advisors: () => AdvisorProfile[]
  /** 没有自定义载体图时的默认立绘 */
  fallbackSrc?: string
}

export const DEFAULT_COMPANION_SRC = '/companion/linxiaoman.png'

/**
 * 派生桌面立绘地址：用户导入了图片载体就用它，否则回落默认立绘。
 * 返回 Ref<string> 以直接绑定 <CompanionSprite :src>。
 */
export function useDesktopCarrierSrc(deps: DesktopCarrierDeps): Ref<string> {
  const { carrierImage } = useCompanionCarrier({ advisors: deps.advisors })
  const fallback = deps.fallbackSrc ?? DEFAULT_COMPANION_SRC
  return computed(() => carrierImage.value || fallback)
}
