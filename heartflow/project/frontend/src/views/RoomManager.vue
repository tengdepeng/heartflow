<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance rm-room-manager">
    <!-- Ambient background -->
    <div data-enter class="rm-ambient" aria-hidden="true">
      <div class="rm-ambient-grid"></div>
      <div class="rm-ambient-glow"></div>
    </div>

    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 副标题 / 眉标） -->
    <RoomLayout :headless="shellProps.embedded"
      title="房间管理器"
      kicker="ROOM CONFIGURATION"
      subtitle="管理所有房间的可见性和自定义"
      :ornament="true"
      data-enter
    >
      <!-- 复用聚合面板（与殿堂设置内的「房间设置」同源，单一实现、两处入口） -->
      <RoomSettingsPanel />

      <!-- 空间健康（INCR-237 补挂载孤儿组件 SpaceHealthPanel：报告/问题/告警/趋势，引擎唯一、零 props 直驱） -->
      <SpaceHealthPanel />

      <!-- 房间模板（INCR-238 补挂载孤儿组件 RoomTemplatesPanel：模板/布局/场景，引擎唯一、零 props 直驱） -->
      <RoomTemplatesPanel />

      <!-- 空间编排（INCR-245 补挂载孤儿组件 SpaceOrchestrationPanel：总览/转换/依赖/快照，引擎 useSpaceOrchestrator 自初始化房间图、零 props 直驱） -->
      <SpaceOrchestrationPanel />

      <!-- 空间路线谱（INCR-262 补挂载孤儿组件 SpaceRouteArchivePanel：路由构成与访问分析，引擎 useDynamicRoutes 自初始化静态路由、零 props 直驱） -->
      <SpaceRouteArchivePanel />
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import RoomSettingsPanel from '../components/RoomSettingsPanel.vue'
import SpaceHealthPanel from '../components/SpaceHealthPanel.vue'
import RoomTemplatesPanel from '../components/RoomTemplatesPanel.vue'
import SpaceOrchestrationPanel from '../components/SpaceOrchestrationPanel.vue'
import SpaceRouteArchivePanel from '../components/SpaceRouteArchivePanel.vue'

const { entranceRef, entranceClass } = useViewEntrance()
</script>

<style scoped>
/* =============================================
   CSS Variables — Room Manager Theme
   Accent color: var(--accent) (warm)
   ============================================= */
.rm-room-manager {
  --rm-accent: var(--accent);
  --rm-accent-rgb: 212, 165, 116;
  --rm-bg: #0a0a0a;

  position: relative;
  max-width: 720px;
  margin: 0 auto;
  padding: 0;
  background: transparent;
  min-height: 100%;
  overflow: hidden;
}

/* Desktop content width customization: narrow screens keep original 720px, wide screens follow user setting */
@media (min-width: 1024px) {
  .rm-room-manager { max-width: var(--hf-content-width-wide, 860px); }
}

/* =============================================
   Ambient Background Layer
   ============================================= */
.rm-ambient {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.rm-ambient-grid {
  position: absolute;
  inset: 0;
  opacity: 0.035;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='60' viewBox='0 0 60 60'%3E%3Cpath d='M30 0v60M0 30h60' stroke='%23d4a574' stroke-width='0.5' fill='none'/%3E%3Ccircle cx='30' cy='30' r='2' fill='%23d4a574' opacity='0.4'/%3E%3Ccircle cx='0' cy='0' r='1.5' fill='%23d4a574' opacity='0.25'/%3E%3Ccircle cx='60' cy='0' r='1.5' fill='%23d4a574' opacity='0.25'/%3E%3Ccircle cx='0' cy='60' r='1.5' fill='%23d4a574' opacity='0.25'/%3E%3Ccircle cx='60' cy='60' r='1.5' fill='%23d4a574' opacity='0.25'/%3E%3C/svg%3E");
  background-size: 60px 60px;
}

.rm-ambient-glow {
  position: absolute;
  top: -20%;
  left: 50%;
  transform: translateX(-50%);
  width: 600px;
  height: 400px;
  background: radial-gradient(ellipse at center, rgba(var(--rm-accent-rgb), 0.06) 0%, transparent 70%);
  animation: rm-ambient-pulse 6s var(--hf-ease-in-out) infinite alternate;
}

@keyframes rm-ambient-pulse {
  0% { opacity: 0.5; transform: translateX(-50%) scale(1); }
  100% { opacity: 1; transform: translateX(-50%) scale(1.08); }
}

/* ---- 浅底适配（W1 第四批）----
   组件私有色板不随全局令牌翻转 ⇒ 浅底上仍是深底/浅字。
   本块按语义给出浅底档：深底面板底→浅色面板底、浅色文字→深墨、
   强调色→保色相深色、装饰辉光→减弱、边框→深墨弱边框。
   ⚠️ 必须用**后代选择器**（[data-bg="light"] .root）：
      scoped 会给选择器末尾加 [data-v-xxx]，写成裸 [data-bg="light"] {…}
      会编译成 [data-bg="light"][data-v-xxx] ⇒ 永不匹配（<html> 无 data-v）。
   值守恒：仅新增浅底覆写块，深底态取值完全不变。 */
[data-bg="light"] .rm-room-manager {
  --rm-bg: rgba(255, 255, 255, 0.55);
}
</style>
