<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance crystal">
    <!-- 氛围背景 -->
    <div data-enter class="crystal-atmosphere">
      <div class="crystal-atmos-glow"></div>
      <div class="crystal-atmos-violet"></div>
      <div class="crystal-facets" aria-hidden="true">
        <span class="crystal-facet"></span>
        <span class="crystal-facet"></span>
        <span class="crystal-facet"></span>
        <span class="crystal-facet"></span>
        <span class="crystal-facet"></span>
        <span class="crystal-facet"></span>
      </div>
    </div>

    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 副标题 / 眉标） -->
    <RoomLayout :headless="shellProps.embedded"
      title="结晶阁"
      kicker="Crystal Pavilion"
      subtitle="时间结晶 · 心流的凝固与珍藏"
      size="hero"
      data-enter
    >

    <!-- 结晶画廊 -->
    <CrystalGalleryPanel />

    <!-- 基因谱系 -->
    <CrystalGenePanel />

    <!-- 结晶相性图鉴 -->
    <CrystalArchivePanel />

    <!-- 基因育种工坊 · 基因可杂交繁衍变异（crystal/gene-seed 育种接口，INCR-408 面板集成） -->
    <GeneBreedingPanel />

    <!-- 星盘档案 · 星座/落点/引力（canvas/canvas-gravity 引擎，INCR-271 补挂载孤儿组件，薄委托化：组件自包含） -->
    <section data-enter class="cga-section">
      <CanvasGravityArchivePanel />
    </section>

    <!-- 页脚 -->
    <footer class="crystal-colophon" data-enter>
      <div class="crystal-header-ornament">
        <span class="crystal-orn-line"></span>
        <span class="crystal-orn-diamond">✧</span>
        <span class="crystal-orn-line"></span>
      </div>
      <p class="crystal-colophon-text">聚沙成塔 · 凝时成晶</p>
    </footer>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { useViewEntrance } from '../composables/useViewEntrance'
import CrystalGalleryPanel from '../components/crystal/CrystalGalleryPanel.vue'
import CrystalGenePanel from '../components/crystal/CrystalGenePanel.vue'
import CrystalArchivePanel from '../components/crystal/CrystalArchivePanel.vue'
import GeneBreedingPanel from '../components/crystal/GeneBreedingPanel.vue'
import CanvasGravityArchivePanel from '../components/CanvasGravityArchivePanel.vue'
import RoomLayout from '../components/RoomLayout.vue'

const { entranceRef, entranceClass } = useViewEntrance()
</script>

<style scoped>
/* ============================================================
   结晶阁视图 — 入场动画
   ============================================================ */

.view-entrance.enter-from [data-enter] {
  opacity: 0;
  transform: translateY(16px);
}

.view-entrance.enter-to [data-enter] {
  opacity: 1;
  transform: translateY(0);
  transition: opacity calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base), transform calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

.view-entrance.enter-to [data-enter]:nth-child(1) { transition-delay: 0s; }
.view-entrance.enter-to [data-enter]:nth-child(2) { transition-delay: calc(var(--hf-motion-xs) - 20ms); }
.view-entrance.enter-to [data-enter]:nth-child(3) { transition-delay: calc(var(--hf-motion-sm) + 10ms); }
.view-entrance.enter-to [data-enter]:nth-child(4) { transition-delay: calc(var(--hf-motion-md) + 40ms); }

/* ---- 氛围 ---- */
.crystal-atmosphere {
  position: fixed;
  inset: 0;
  z-index: var(--hf-z-base);
  pointer-events: none;
  overflow: hidden;
}

.crystal-atmos-glow {
  position: absolute;
  top: -20%;
  left: 50%;
  transform: translateX(-50%);
  width: 70vw;
  height: 70vw;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(160, 124, 140, 0.12), transparent 60%);
}

.crystal-atmos-violet {
  position: absolute;
  bottom: -30%;
  right: -10%;
  width: 60vw;
  height: 60vw;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(176, 112, 122, 0.1), transparent 60%);
}

.crystal-facets {
  position: absolute;
  inset: 0;
  display: flex;
  justify-content: space-around;
  align-items: center;
  opacity: 0.05;
}

.crystal-facet {
  width: 2px;
  height: 120px;
  background: linear-gradient(transparent, #c4a0b8, transparent);
  transform: rotate(30deg);
}

/* ---- 标题（已迁移至 RoomLayout 统一头部，结晶阁视觉由壳层 #ornament/#title 插槽或全局外观接管）---- */

/* 页脚装饰（与统一头部同款菱形，保留房间辨识度） */
.crystal-header-ornament {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.crystal-orn-line {
  width: 56px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(var(--accent-rgb), 0.4), transparent);
}

.crystal-orn-diamond { font-size: var(--hf-f-micro); }

/* ---- 页脚 ---- */
.crystal-colophon {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-2xl) var(--hf-s-2xl) var(--hf-s-5xl);
  text-align: center;
}

.crystal-colophon-text {
  font-size: var(--hf-f-xs);
  letter-spacing: 4px;
  color: rgba(var(--accent-text-rgb), 0.85);
  margin: 0;
}
</style>
