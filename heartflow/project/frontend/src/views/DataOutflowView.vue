<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance data-outflow-room">
    <!-- 氛围背景（仅辉光，房间根透明，不铺不透明渐变） -->
    <div data-enter class="dov-atmos">
      <div class="dov-warm-glow"></div>
    </div>

    <RoomLayout :headless="shellProps.embedded"
      data-enter
      align="center"
      title="数据流出日志"
      subtitle="守护室 · 记录每一次数据离开本设备的去向"
      :ornament="true"
    >
      <template #ornament>
        <span class="dov-orn-line"></span>
        <span class="dov-orn-diamond">🚪</span>
        <span class="dov-orn-line"></span>
      </template>

      <section class="dov-body">
        <div class="dov-toolbar">
          <span class="dov-count">共 {{ logs.length }} 条记录</span>
          <button
            class="dov-clear"
            type="button"
            :disabled="logs.length === 0"
            @click="onClearAll"
          >清空全部</button>
        </div>

        <p class="dov-note">
          仅记录 时间 / 渠道 / 净化后的去向 / 摘要 —— 绝不含任何数据内容，写入失败亦不会阻塞主流程。
        </p>

        <EmptyState v-if="logs.length === 0" icon="🌿" title="还没有数据离开本设备。" :glow="false" cta-label="" />

        <ul v-else class="dov-list">
          <li v-for="log in logs" :key="log.id" class="dov-item" :data-channel="log.channel">
            <span class="dov-dot" :style="{ background: channelColor(log.channel) }"></span>
            <div class="dov-item-main">
              <div class="dov-item-top">
                <span class="dov-channel">{{ log.channelLabel }}</span>
                <span class="dov-time">{{ formatTime(log.at) }}</span>
              </div>
              <div class="dov-target">去向：{{ log.target }}</div>
              <div class="dov-summary">{{ log.summary }}</div>
            </div>
          </li>
        </ul>
      </section>

      <!-- 外流态势（INCR-287 补挂载孤儿组件 OutflowArchivePanel：总览/渠道分布/近7天节奏/温和洞察，消费 guard/outflow-analytics 纯函数，引擎应用库内唯一） -->
      <section class="dov-archive">
        <OutflowArchivePanel :logs="logs" />
      </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { onMounted } from 'vue'
import RoomLayout from '../components/RoomLayout.vue'
import OutflowArchivePanel from '../components/OutflowArchivePanel.vue'
import EmptyState from '../components/EmptyState.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useDataOutflow, type OutflowChannel } from '../engine/data-outflow'

const { entranceRef, entranceClass } = useViewEntrance()
const { logs, load, clearAllOutflow } = useDataOutflow()

const CHANNEL_COLORS: Record<OutflowChannel, string> = {
  export: '#7a8a9a',
  sync: '#8a7a6a',
  'external-ai': '#c4a0b8',
  share: '#a08ac4',
  backup: '#6a8a7a',
}

function channelColor(ch: OutflowChannel): string {
  return CHANNEL_COLORS[ch] ?? '#888888'
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function onClearAll(): void {
  if (logs.value.length === 0) return
  clearAllOutflow()
}

onMounted(() => {
  load()
})
</script>

<style scoped>
.data-outflow-room {
  /* 房间根透明，仅留主题辉光；视图根用 min-height:100% 避免硬撑 100vh */
  min-height: 100%;
  display: flex;
  flex-direction: column;
  padding: var(--hf-s-5xl) var(--hf-s-xl) 96px;
  position: relative;
  overflow: hidden;
}

/* 统一壳层接入：整壳抬过氛围层（.dov-atmos 为 z-base 的 absolute 辉光）；
   body 沿袭旧根的居中列与 24px 间距，padding 交由根保留（值守恒，不加双层内边距） */
.data-outflow-room :deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}
.data-outflow-room :deep(.room-layout__body) {
  /* 房间模块尺寸统一契约：水平/顶部 padding 从视图根移交 body（根只留底部留白） */
  padding: var(--hf-s-5xl) var(--hf-s-xl) 0;
  gap: var(--hf-s-2xl);
  align-items: center;
}
/* 旧头部为纵向居中堆叠（ornament 在标题上方），列向排布 + 8px 间距守恒 */
.data-outflow-room :deep(.rh-main) {
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
}

/* 氛围辉光（不透明渐变禁止，仅用半透明径向辉光） */
.dov-atmos {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.dov-warm-glow {
  position: absolute;
  top: 10%;
  left: 50%;
  width: min(560px, 84vw);
  height: min(560px, 84vw);
  transform: translateX(-50%);
  background: radial-gradient(circle, rgba(138, 122, 106, 0.10), transparent 68%);
  filter: blur(8px);
}

.dov-body,
.dov-archive {
  position: relative;
  z-index: var(--hf-z-raised);
  width: 100%;
  max-width: 640px;
}

.dov-archive { display: flex; flex-direction: column; gap: 0; }

.dov-orn-line {
  width: 40px;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--text-muted), transparent);
}
.dov-orn-diamond {
  font-size: var(--hf-f-base);
  filter: grayscale(0.1);
}

.dov-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.dov-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.dov-count {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
.dov-clear {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.7);
  background: transparent;
  border: 1px solid var(--border-light);
  border-radius: var(--hf-r-pill);
  padding: var(--hf-s-xs) var(--hf-s-lg);
  cursor: pointer;
  transition: border-color var(--hf-motion-md), color var(--hf-motion-md), opacity var(--hf-motion-md);
}
.dov-clear:hover:not(:disabled) {
  border-color: rgba(196, 160, 184, 0.5);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.dov-clear:disabled {
  opacity: 0.35;
  cursor: default;
}

.dov-note {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--text-low);
}


.dov-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.dov-item {
  display: flex;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--bg-surface);
  border: 1px solid var(--border-light);
}
.dov-dot {
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-top: var(--hf-s-xs);
}
.dov-item-main {
  flex: 1 1 auto;
  min-width: 0;
}
.dov-item-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.dov-channel {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
}
.dov-time {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
  white-space: nowrap;
}
.dov-target {
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.dov-summary {
  margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

/* 移动端：收窄 padding，避免溢出 */
@media (max-width: 639px) {
  .data-outflow-room {
    padding: var(--hf-s-3xl) var(--hf-s-md) 88px;
  }
  .dov-body {
    max-width: 100%;
  }
}
</style>
