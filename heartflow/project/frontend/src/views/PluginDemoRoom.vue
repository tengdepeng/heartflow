<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance plugin-demo-room">
    <RoomLayout
      title="示例插件房"
      kicker="插件贡献点 · 最小可行演示"
      subtitle="这个房间不是蓝图里的 84 个静态房间之一——它由「插件贡献点」在运行时注册：manifest 声明 contributes.rooms，注册器把它写进房间图与路由表，于是它出现在侧栏、星盘与邻接导航里，可直达访问，也可在插件管理器中一键停用。"
      data-enter
    >
      <div class="pdr-meta" data-enter>
        <div class="pdr-meta-card">
          <span class="pdr-meta-icon">🧩</span>
          <span class="pdr-meta-label">来源插件</span>
          <span class="pdr-meta-value">demo-room · 示例插件房</span>
        </div>
        <div class="pdr-meta-card">
          <span class="pdr-meta-icon">🏠</span>
          <span class="pdr-meta-label">注册方式</span>
          <span class="pdr-meta-value">room-graph 覆盖层 + router.addRoute</span>
        </div>
        <div class="pdr-meta-card">
          <span class="pdr-meta-icon">🗺</span>
          <span class="pdr-meta-label">默认邻接</span>
          <span class="pdr-meta-value">家 · 心流</span>
        </div>
      </div>

      <div class="pdr-note" data-enter>
        停用此插件（插件管理器 → 示例插件房 → 停用）后，本房间会从导航与路由中消失。
      </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'

defineOptions({ name: 'PluginDemoRoom' })

const { entranceRef, entranceClass } = useViewEntrance()
</script>

<style scoped>
.plugin-demo-room {
  max-width: 680px;
  margin: 0 auto;
  min-height: 100%;
  color: var(--text-primary, #e8e0d8);
}

.pdr-meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-2xl);
}
.pdr-meta-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-5);
}
.pdr-meta-icon {
  font-size: var(--hf-icon-md);
}
.pdr-meta-label {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.14em;
  color: rgba(var(--hf-ink-warm-232-224-208-rgb), 0.5);
}
.pdr-meta-value {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-224-208-rgb), 0.85);
  text-align: center;
}

.pdr-note {
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: rgba(var(--hf-ink-warm-232-224-208-rgb), 0.55);
  text-align: center;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px dashed rgba(var(--accent-rgb), 0.25);
}
</style>
