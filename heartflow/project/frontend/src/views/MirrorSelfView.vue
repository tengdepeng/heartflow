<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance mirror-self-room">
    <!-- 氛围背景（仅辉光，房间根透明，不铺不透明渐变） -->
    <div data-enter class="msr-atmos">
      <div class="msr-warm-glow"></div>
    </div>

    <!-- 统一房间壳层 -->
    <RoomLayout
      title="镜我"
      subtitle="陈列而非叙事 · 你的年度对话面"
      data-enter
    >
      <!-- 镜我载体：复用全局组件，内嵌于页面中央作为房间焦点 -->
      <section data-enter class="msr-stage">
        <MirrorSelf :embedded="true" />
        <p class="msr-hint">点玉珠开始对话 · 长按看今日状态 · 左右滑动切换房间</p>
      </section>

    <!-- 跨房间共鸣态势：镜我既消费也参与 6 房联动 -->
    <section data-enter class="msr-climate" aria-label="跨房间共鸣态势">
      <h2 class="msr-section-title">跨房间共鸣态势</h2>
      <EmptyState v-if="otherRoomFeed.length === 0" icon="" title="各房间尚在静默，去其他房间留一道光痕吧。" :glow="false" cta-label="" />
      <ul v-else class="msr-climate-list">
        <li v-for="s in otherRoomFeed" :key="s.room + '-' + s.ts" class="msr-climate-item">
          <span class="msr-climate-room">{{ roomLabel(s.room) }}</span>
          <span class="msr-climate-signal">{{ s.label }}</span>
        </li>
      </ul>
    </section>

    <!-- 近期反思：镜我房间的连续性叙事表面（玉珠 tooltip 未呈现） -->
    <section data-enter class="msr-reflections" aria-label="近期反思">
      <h2 class="msr-section-title">近期反思</h2>
      <EmptyState v-if="recentReflections.length === 0" icon="" title="与镜我对话，沉淀你自己的倒影。" :glow="false" cta-label="" />
      <ul v-else class="msr-reflect-list">
        <li v-for="r in recentReflections" :key="r.id" class="msr-reflect-item">
          <span class="msr-reflect-role" :class="r.role">{{ r.role === 'mirror' ? '镜我' : '你' }}</span>
          <p class="msr-reflect-text">{{ r.text }}</p>
          <span class="msr-reflect-time">{{ relTime(r.ts) }}</span>
        </li>
      </ul>
    </section>

    <!-- 对话模板：晨昏签到/周回顾/专注准备/情绪检查/决策辅助 预设引导（INCR-297 补挂载孤儿组件 DialogueTemplatesPanel：消费 useDialogueTemplates 引擎的推荐/列表/热门/使用记录，引擎应用库内唯一，零 props 自持读桥） -->
    <section data-enter class="msr-templates" aria-label="对话模板">
      <h2 class="msr-section-title">对话模板</h2>
      <DialogueTemplatesPanel />
    </section>

    <!-- 自我认知档案：P4 已并入下方「人格画像」统一面板（概览/风格/价值观/成长阶段/洞察同源，不再单列） -->

    <!-- 人格建模（P3 合并：统一 PersonalityModelPanel 覆盖原 PersonalityPortraitPanel 全部实时画像内容，并保留交互式分析/预测） -->
    <section data-enter class="msr-portrait" aria-label="人格画像">
      <h2 class="msr-section-title">人格画像</h2>
      <PersonalityModelPanel :dialogues="dialogues" />
    </section>

    <!-- 自体镜像：四柱画像 / 自体镜像 / 十二宫格 / 自体星盘（原已实现但未挂载的 self-mirror 面板） -->
    <section data-enter class="msr-selfmirror" aria-label="自体镜像">
      <h2 class="msr-section-title">自体镜像</h2>
      <FourPillarsPanel />
      <SelfMirrorPanel />
      <TwelveHousesGrid />
      <SelfAstrolabeChart />
    </section>

    <!-- 镜我深处：年度对话 / 幕僚调度 / 任务拆解 深度能力（INCR-301 补挂载孤儿组件 MirrorDeepPanel：消费 annual-review/dispatch/decomposer 引擎，零 props 自持读桥） -->
    <section data-enter class="msr-deep" aria-label="镜我深处">
      <h2 class="msr-section-title">镜我深处</h2>
      <MirrorDeepPanel />
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import MirrorSelf from '../components/MirrorSelf.vue'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import FourPillarsPanel from '../components/FourPillarsPanel.vue'
import SelfMirrorPanel from '../components/SelfMirrorPanel.vue'
import TwelveHousesGrid from '../components/TwelveHousesGrid.vue'
import SelfAstrolabeChart from '../components/SelfAstrolabeChart.vue'
import PersonalityModelPanel from '../components/PersonalityModelPanel.vue'
import DialogueTemplatesPanel from '../components/DialogueTemplatesPanel.vue'
import MirrorDeepPanel from '../components/MirrorDeepPanel.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useRoomResonance, ROOM_LABELS } from '../modules/room-resonance'
import { getDialogueSessions } from '../modules/mirror/dialogue-persistence'
import type { DialogueSession } from '../modules/mirror/dialogue-persistence'

const { entranceRef, entranceClass } = useViewEntrance()

// ---- 跨房间共鸣联动（任务①：让镜我既消费也参与 6 房联动） ----
const { crossRoomFeed, emitRoomSignal } = useRoomResonance()

// 消费其他房间的信号（过滤本房，避免自家信号回声）
const otherRoomFeed = computed(() =>
  crossRoomFeed.value.filter((s) => s.room !== 'mirror-self'),
)

function roomLabel(room: string): string {
  return ROOM_LABELS[room as keyof typeof ROOM_LABELS] ?? room
}

// ---- 近期反思：房间级连续性叙事（取自镜面对话引擎，玉珠 tooltip 未呈现） ----
function lastEntryTs(s: DialogueSession): number {
  return s.entries.length ? s.entries[s.entries.length - 1].timestamp : 0
}

const recentReflections = computed(() => {
  const sessions = getDialogueSessions()
    .slice()
    .sort((a, b) => lastEntryTs(b) - lastEntryTs(a))
    .slice(0, 3)
  const items: { id: string; role: 'user' | 'mirror'; text: string; ts: number }[] = []
  for (const s of sessions) {
    if (!s.entries.length) continue
    const last = s.entries[s.entries.length - 1]
    items.push({ id: `${s.id}-${last.id}`, role: last.role, text: last.text, ts: last.timestamp })
  }
  return items
})

function relTime(ts: number): string {
  const diff = Date.now() - ts
  const m = Math.floor(diff / 60000)
  if (m < 1) return '刚刚'
  if (m < 60) return `${m} 分钟前`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} 小时前`
  const d = Math.floor(h / 24)
  if (d === 1) return '昨天'
  if (d < 7) return `${d} 天前`
  return new Date(ts).toLocaleDateString()
}

// ---- 人格画像：全部镜面对话条目（喂给 PersonalityModelPanel） ----
const dialogues = computed(() => getDialogueSessions().flatMap((s) => s.entries))

// 进入房间即向跨房间态势注入一道镜我信号（双向联动）
onMounted(() => {
  const count = getDialogueSessions().length
  emitRoomSignal({
    room: 'mirror-self',
    kind: 'mirror',
    label: count > 0 ? `已沉淀 ${count} 次镜面对话` : '镜我静候',
    ts: Date.now(),
  })
})
</script>

<style scoped>
.mirror-self-room {
  /* 房间根透明，仅留主题辉光；视图根用 min-height:100% 避免硬撑 100vh */
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: var(--hf-s-2xl);
  position: relative;
  overflow: hidden;
}

/* 统一房间壳层置于氛围辉光之上，并居中内容列（维持原 520px 视觉列宽） */
.mirror-self-room :deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}
.mirror-self-room :deep(.room-layout__body) {
  align-items: center;
}

/* 氛围辉光（不透明渐变禁止，仅用半透明径向辉光） */
.msr-atmos {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.msr-warm-glow {
  position: absolute;
  top: 12%;
  left: 50%;
  width: min(520px, 80vw);
  height: min(520px, 80vw);
  transform: translateX(-50%);
  background: radial-gradient(circle, rgba(196, 160, 184, 0.10), transparent 68%);
  filter: blur(8px);
}

.msr-stage,
.msr-climate,
.msr-reflections,
.msr-templates,
.msr-portrait,
.msr-selfmirror,
.msr-deep {
  position: relative;
  z-index: var(--hf-z-raised);
  width: 100%;
  max-width: 520px;
}

.msr-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-lg);
  margin-top: var(--hf-s-md);
}
.msr-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  color: var(--text-low);
  text-align: center;
}

/* 通用小节标题 */
.msr-section-title {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 2px;
  color: var(--text-medium);
  text-align: center;
}

/* ========== 跨房间共鸣态势 ========== */
.msr-climate {
  padding: var(--hf-s-lg) var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.msr-climate-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.msr-climate-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.msr-climate-room {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--accent-text-rgb), 0.85);
  flex-shrink: 0;
}
.msr-climate-signal {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.7);
  text-align: right;
}

/* ========== 近期反思 ========== */
.msr-reflections {
  padding: var(--hf-s-lg) var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.msr-reflect-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.msr-reflect-item {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.msr-reflect-role {
  display: inline-block;
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  margin-bottom: var(--hf-s-xs);
}
.msr-reflect-role.mirror {
  color: rgba(var(--hf-ink-rose-196-160-184-rgb), 0.85);
  background: rgba(196, 160, 184, 0.12);
}
.msr-reflect-role.user {
  color: rgba(var(--accent-text-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.1);
}
.msr-reflect-text {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82);
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.msr-reflect-time {
  display: block;
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: var(--text-low);
  text-align: right;
}

/* 移动端：收窄 padding，避免溢出 */
@media (max-width: 640px) {
  .mirror-self-room {
    gap: var(--hf-s-xl);
  }
  .msr-climate,
  .msr-reflections {
    padding: var(--hf-s-lg) var(--hf-s-md) var(--hf-s-lg);
  }
}
</style>
