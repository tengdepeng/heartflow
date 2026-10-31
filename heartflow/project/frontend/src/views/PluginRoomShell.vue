<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance prs">
    <!-- 装饰性顶部 -->
    <div class="header-ornament" data-enter>
      <span class="orn-line"></span>
      <span class="orn-diamond">✦</span>
      <span class="orn-line"></span>
    </div>
    <div class="header-kicker" data-enter>插件贡献房间</div>

    <div class="prs-title-row" data-enter>
      <RoomGlyph class="prs-icon" :room-id="room?.id" :fallback="room?.icon ?? '🧩'" />
      <h1 class="prs-title">{{ room?.name ?? '插件房间' }}</h1>
    </div>

    <p class="prs-desc" data-enter>
      {{ room?.description ?? '该房间由插件在运行时贡献，可直达访问、出现在侧栏与星盘导航中。' }}
    </p>

    <div class="prs-meta" data-enter>
      <div class="prs-meta-card">
        <span class="prs-meta-icon">🔌</span>
        <span class="prs-meta-label">来源插件</span>
        <span class="prs-meta-value">{{ pluginName ?? '未知插件' }}</span>
      </div>
      <div class="prs-meta-card">
        <span class="prs-meta-icon">🗺</span>
        <span class="prs-meta-label">所属组</span>
        <span class="prs-meta-value">{{ groupLabel }}</span>
      </div>
      <div class="prs-meta-card">
        <span class="prs-meta-icon">🧭</span>
        <span class="prs-meta-label">注册方式</span>
        <span class="prs-meta-value">room-graph 覆盖层 + router.addRoute</span>
      </div>
    </div>

    <div class="prs-adj" data-enter>
      <div class="prs-adj-title">邻接房间</div>
      <div v-if="adjacent.length" class="prs-adj-list">
        <button
          v-for="r in adjacent"
          :key="r.id"
          class="prs-adj-link"
          type="button"
          role="link"
          @click="go(r.path)"
        >
          <RoomGlyph class="prs-adj-icon" :room-id="r.id" :fallback="r.icon" />
          <span>{{ r.name }}</span>
        </button>
      </div>
      <EmptyState v-else icon="" title="暂无邻接房间" :glow="false" cta-label="" />
    </div>

    <div class="prs-note" data-enter>
      在插件管理器中停用或卸载来源插件后，本房间会从导航与路由中消失。
    </div>
  </div>
</template>

<script setup lang="ts">
import RoomGlyph from '../components/RoomGlyph.vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getRoom, getAdjacentRooms } from '../engine/room-graph'
import { safePush } from '@/utils/router-safe'
import { useViewEntrance } from '../composables/useViewEntrance'
import EmptyState from '../components/EmptyState.vue'

defineOptions({ name: 'PluginRoomShell' })

const { entranceRef, entranceClass } = useViewEntrance()

const route = useRoute()
const router = useRouter()

const roomId = computed(() => route.meta.roomId as string | undefined)
const pluginName = computed(() => route.meta.pluginName as string | undefined)
const room = computed(() => (roomId.value ? getRoom(roomId.value) : undefined))
const adjacent = computed(() => (roomId.value ? getAdjacentRooms(roomId.value) : []))

const GROUP_LABELS: Record<string, string> = {
  gravity: '引力场',
  'main-path': '主链路',
  work: '工作',
  world: '世界',
  system: '系统',
  tool: '工具',
  supplement: '补充',
}

const groupLabel = computed(() => {
  const g = room.value?.group
  return g ? (GROUP_LABELS[g] ?? g) : '世界'
})

function go(path: string): void {
  safePush(router, path)
}
</script>

<style scoped>
.prs {
  max-width: 680px;
  margin: 0 auto;
  padding: var(--hf-s-5xl) var(--hf-s-xl) var(--hf-s-6xl);
  color: var(--text-primary, #e8e0d8);
}

.header-ornament {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.orn-line {
  width: 56px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(var(--accent-rgb), 0.6), transparent);
}
.orn-diamond {
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
}

.header-kicker {
  text-align: center;
  font-size: var(--hf-f-xs);
  letter-spacing: 0.18em;
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-bottom: var(--hf-s-sm);
}

.prs-title-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-lg);
}
.prs-icon {
  font-size: var(--hf-icon-xl);
}
.prs-title {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.06em;
  color: var(--text-primary, #e8e0d8);
  margin: 0;
}

.prs-desc {
  font-size: var(--hf-f-base);
  line-height: 1.8;
  color: rgba(var(--hf-ink-warm-232-224-208-rgb), 0.72);
  text-align: center;
  max-width: 520px;
  margin: 0 auto var(--hf-s-2xl);
}

.prs-meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-2xl);
}
.prs-meta-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-5);
}
.prs-meta-icon {
  font-size: var(--hf-icon-md);
}
.prs-meta-label {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.14em;
  color: rgba(var(--hf-ink-warm-232-224-208-rgb), 0.5);
}
.prs-meta-value {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-224-208-rgb), 0.85);
  text-align: center;
}

.prs-adj {
  margin-bottom: var(--hf-s-2xl);
}
.prs-adj-title {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.14em;
  color: rgba(var(--hf-ink-warm-232-224-208-rgb), 0.5);
  margin-bottom: var(--hf-s-sm);
  text-align: center;
}
.prs-adj-list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--hf-s-sm);
}
.prs-adj-link {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  min-height: 36px;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.22);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--hf-ink-warm-232-224-208-rgb), 0.82);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.prs-adj-link:hover {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--hf-white);
}
.prs-adj-icon {
  font-size: var(--hf-icon-micro);
}

.prs-note {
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
