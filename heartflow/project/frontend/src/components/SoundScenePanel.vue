<template>
  <section class="ssp" aria-label="专注声场">
    <div class="hf-panel-head ssp-head">
      <span class="hf-panel-title ssp-title">🎧 专注声场</span>
      <span class="hf-panel-sub ssp-sub">白噪音 / 自然声素材库 · 按场景推荐 · 音量与淡入配置</span>
    </div>
    <!-- 场景切换 -->
    <div class="ssp-scenes">
      <button
        v-for="s in sceneTabs"
        :key="s.key"
        type="button"
        class="ssp-scene"
        :class="{ active: scene === s.key }"
        @click="scene = s.key"
      >
        {{ s.icon }} {{ s.label }}
      </button>
    </div>
    <!-- 当前播放 -->
    <div class="ssp-block">
      <span class="ssp-block-label">当前声场</span>
      <div v-if="active" class="ssp-active">
        <span class="ssp-active-icon">{{ active.icon }}</span>
        <div class="ssp-active-body">
          <strong class="ssp-active-name">{{ active.name }}</strong>
          <span class="ssp-active-note">{{ active.note }}</span>
        </div>
        <span class="ssp-active-gain">增益 {{ Math.round(activeGain * 100) }}%</span>
      </div>
      <p v-else class="ssp-empty">尚未选择声场，从下方素材库挑选一个开始。</p>
    </div>
    <!-- 素材库 -->
    <div class="ssp-block">
      <div class="ssp-toolbar">
        <span class="ssp-block-label">素材库 · {{ sceneLabel }}</span>
        <input v-model="keyword" class="ssp-input" placeholder="搜索声场…" />
      </div>
      <div class="ssp-cats">
        <button
          v-for="c in catTabs"
          :key="c.key"
          type="button"
          class="ssp-cat"
          :class="{ active: category === c.key }"
          @click="category = c.key"
        >
          {{ c.icon }} {{ c.label }}
        </button>
      </div>
      <div class="ssp-list">
        <button
          v-for="s in filtered"
          :key="s.id"
          type="button"
          class="ssp-item"
          :class="{ active: pref.soundId === s.id }"
          @click="select(s.id)"
        >
          <span class="ssp-item-icon">{{ s.icon }}</span>
          <div class="ssp-item-body">
            <strong class="ssp-item-name">{{ s.name }}</strong>
            <span class="ssp-item-note">{{ s.note }}</span>
          </div>
          <span class="ssp-item-scenes">
            <span v-for="sc in s.scenes" :key="sc" class="ssp-item-scene">{{ sceneLabelOf(sc) }}</span>
          </span>
        </button>
        <p v-if="!filtered.length" class="ssp-empty">没有匹配的声场。</p>
      </div>
    </div>
    <!-- 播放配置 -->
    <div class="ssp-block">
      <span class="ssp-block-label">播放配置</span>
      <div class="ssp-config">
        <label class="ssp-config-row">
          <span class="ssp-config-name">音量</span>
          <input v-model.number="volume" type="range" min="0" max="100" class="ssp-range" />
          <span class="ssp-config-val">{{ volume }}%</span>
        </label>
        <label class="ssp-config-row">
          <span class="ssp-config-name">淡入（秒）</span>
          <input v-model.number="fadeIn" type="range" min="0" max="10" class="ssp-range" />
          <span class="ssp-config-val">{{ fadeIn }}s</span>
        </label>
        <label class="ssp-config-row ssp-config-row--toggle">
          <span class="ssp-config-name">循环播放</span>
          <input v-model="loop" type="checkbox" class="ssp-toggle" />
        </label>
      </div>
    </div>
    <!-- R3: 定时 ASMR/白噪音调度 -->
    <div class="ssp-block">
      <span class="ssp-block-label">定时白噪音</span>
      <p class="ssp-desc">对标天天静听 BIND_JOB_SERVICE。到点自动弹桌面通知并切换到默认声场。纯本地 setInterval，宪法门控默认通知关闭时静默播放不弹窗。</p>
      <div class="ssp-config">
        <label class="ssp-config-row ssp-config-row--toggle">
          <span class="ssp-config-name">启用定时</span>
          <input
            type="checkbox"
            class="ssp-toggle"
            :checked="scheduler.config.value.enabled"
            @change="scheduler.update({ enabled: ($event.target as HTMLInputElement).checked })"
          />
        </label>
        <label class="ssp-config-row">
          <span class="ssp-config-name">间隔（分钟）</span>
          <select
            class="ssp-select"
            :value="scheduler.config.value.intervalMin"
            @change="scheduler.update({ intervalMin: Number(($event.target as HTMLSelectElement).value) })"
          >
            <option v-for="n in [25, 45, 55, 60, 90, 120]" :key="n" :value="n">{{ n }}</option>
          </select>
        </label>
        <label class="ssp-config-row">
          <span class="ssp-config-name">场景</span>
          <select
            class="ssp-select"
            :value="scheduler.config.value.scene"
            @change="scheduler.update({ scene: ($event.target as HTMLSelectElement).value as SoundScene })"
          >
            <option value="focus">专注</option>
            <option value="rest">休息</option>
            <option value="sleep">睡眠</option>
          </select>
        </label>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  useSoundScene,
  SOUND_CATEGORY_META,
  type SoundScene,
  type SoundCategory,
} from '../modules/sound-scene'
// R3: 定时 ASMR/白噪音调度器 toggle UI
import { useSoundScheduler } from '../modules/sound-scene/useSoundScheduler'

const store = useSoundScene()
const scheduler = useSoundScheduler()

const scene = ref<SoundScene>('focus')
const category = ref<SoundCategory | 'all'>('all')
const keyword = ref('')

const sceneTabs: { key: SoundScene; icon: string; label: string }[] = [
  { key: 'focus', icon: '🎯', label: '专注' },
  { key: 'rest', icon: '🍵', label: '休息' },
  { key: 'sleep', icon: '🌙', label: '睡眠' },
]

const catTabs = computed(() => [
  { key: 'all' as const, icon: '🗂️', label: '全部' },
  ...Object.entries(SOUND_CATEGORY_META).map(([k, m]) => ({
    key: k as SoundCategory,
    icon: m.icon,
    label: m.label,
  })),
])

const pref = computed(() => store.pref.value)
const active = computed(() => store.active.value)
const activeGain = computed(() => store.activeGain())

const sceneLabel = computed(() => sceneTabs.find(s => s.key === scene.value)?.label ?? scene.value)

const filtered = computed(() => {
  const byScene = store.pickForScene(store.library.value, scene.value)
  const byCat = category.value === 'all' ? byScene : store.byCategory(byScene, category.value)
  return store.searchSounds(byCat, keyword.value)
})

function select(id: string) {
  store.select(store.pref.value.soundId === id ? null : id)
}

function sceneLabelOf(sc: SoundScene): string {
  return sceneTabs.find(s => s.key === sc)?.label ?? sc
}

const volume = computed({
  get: () => pref.value.volume,
  set: (v: number) => store.patch({ volume: v }),
})
const fadeIn = computed({
  get: () => pref.value.fadeIn,
  set: (v: number) => store.patch({ fadeIn: v }),
})
const loop = computed({
  get: () => pref.value.loop,
  set: (v: boolean) => store.patch({ loop: v }),
})

watch(scene, () => {
  category.value = 'all'
  keyword.value = ''
})
</script>

<style scoped>
.ssp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.ssp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.ssp-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
}
.ssp-sub {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.ssp-scenes {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.ssp-scene {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.35);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.ssp-scene.active {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: var(--accent);
}
.ssp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.05);
}
.ssp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  opacity: 0.7;
}
.ssp-active {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ssp-active-icon {
  font-size: var(--hf-icon-lg);
}
.ssp-active-body {
  display: flex;
  flex-direction: column;
  flex: 1;
}
.ssp-active-name {
  font-size: var(--hf-f-base);
}
.ssp-active-note {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.ssp-active-gain {
  font-size: var(--hf-f-xs);
  opacity: 0.7;
}
.ssp-empty {
  font-size: var(--hf-f-xs);
  opacity: 0.55;
  margin: 0;
}
.ssp-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.ssp-input {
  flex: 0 1 180px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
}
.ssp-cats {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.ssp-cat {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.ssp-cat.active {
  background: rgba(var(--accent-rgb), 0.15);
}
.ssp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ssp-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.ssp-item.active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
}
.ssp-item-icon {
  font-size: var(--hf-icon-md);
}
.ssp-item-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}
.ssp-item-name {
  font-size: var(--hf-f-sm);
}
.ssp-item-note {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.ssp-item-scenes {
  display: flex;
  gap: var(--hf-s-xs);
}
.ssp-item-scene {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.12);
}
.ssp-config {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ssp-config-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ssp-config-name {
  flex: 0 0 72px;
  font-size: var(--hf-f-xs);
}
.ssp-range {
  flex: 1;
  accent-color: var(--accent);
}
.ssp-config-val {
  flex: 0 0 44px;
  font-size: var(--hf-f-xs);
  text-align: right;
  opacity: 0.8;
}
.ssp-config-row--toggle {
  gap: 0;
}
.ssp-toggle {
  accent-color: var(--accent);
}

/* W2 guard 路由浅底对比度收编：这三类靠 opacity:0.6 稀释，换色无效，浅底须提 opacity。 */
[data-bg="light"] .ssp-sub,
[data-bg="light"] .ssp-active-note,
[data-bg="light"] .ssp-item-note {
  color: rgba(var(--hf-ink-warm-36-31-24-rgb), 1);
  opacity: 0.85;
}
</style>
