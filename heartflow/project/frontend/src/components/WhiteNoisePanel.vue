<template>
  <section class="wn-panel" aria-label="白噪音">
    <div class="hf-panel-head wn-panel-head">
      <span class="hf-panel-title wn-panel-title">🎧 白噪音</span>
      <span class="hf-panel-sub wn-panel-sub">Web Audio 本地合成 · 不联网</span>
      <span class="hf-panel-status wn-status" :class="{ on: playing }">{{ playing ? '播放中' : '已停止' }}</span>
    </div>

    <div class="wn-block">
      <span class="wn-block-label">选择声景</span>
      <div class="wn-scenes">
        <button
          v-for="s in NOISE_SCENES"
          :key="s.id"
          class="wn-scene"
          :class="{ active: currentSceneId === s.id, playing: playing && currentSceneId === s.id }"
          @click="toggleScene(s.id)"
        >
          <span class="wn-scene-icon" :style="{ '--w2-wn-scene-icon-src': s.color }">{{ s.icon }}</span>
          <span class="wn-scene-label">{{ s.label }}</span>
          <span class="wn-scene-desc">{{ s.desc }}</span>
          <span v-if="playing && currentSceneId === s.id" class="wn-now-playing">停止</span>
        </button>
      </div>
      <div class="wn-row">
        <button class="hf-btn" @click="stopAll()">全部停止</button>
      </div>
    </div>

    <div class="wn-block">
      <span class="wn-block-label">音量</span>
      <div class="wn-row">
        <input type="range" min="0" max="1" step="0.05" :value="volume" @input="onVolume" />
        <span class="wn-vol">{{ Math.round(volume * 100) }}%</span>
      </div>
    </div>

    <div class="wn-block">
      <span class="wn-block-label">定时关闭（分钟）</span>
      <div class="wn-row">
        <button v-for="m in SLEEP_OPTIONS" :key="m" class="wn-chip" :class="{ on: sleepMinutes === m }" @click="setSleepTimer(m)">
          {{ m }} 分钟
        </button>
        <button class="wn-chip" :class="{ on: sleepMinutes === 0 }" @click="setSleepTimer(0)">取消</button>
      </div>
      <p v-if="sleepMinutes > 0" class="wn-hint">将在 {{ sleepMinutes }} 分钟后自动停止</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useWhiteNoise, NOISE_SCENES } from '../modules/guard/white-noise'

const SLEEP_OPTIONS = [15, 30, 60]

const {
  playing,
  currentSceneId,
  volume,
  sleepMinutes,
  load,
  toggleScene,
  stopAll,
  setVolume,
  setSleepTimer,
} = useWhiteNoise()

onMounted(() => {
  load()
  // R3: 定时 ASMR/白噪音调度器 → 到点自动切换场景
  // 对标天天静听 BIND_JOB_SERVICE
  window.addEventListener('hf://sound-scheduler', onSchedulerTick)
})
onUnmounted(() => {
  window.removeEventListener('hf://sound-scheduler', onSchedulerTick)
})
function onSchedulerTick(e: Event) {
  const custom = e as CustomEvent
  const soundId = (custom.detail as { soundId: string | null })?.soundId
  if (!soundId) return
  // 映射：scheduler soundId (white/pink/brown/rain...) → white-noise sceneId
  const sceneId = NOISE_SCENES.find(s => s.id === soundId)?.id ?? 'pink'
  // 如果已经在播这个场景，不要 toggle off
  if (playing.value && currentSceneId.value === sceneId) return
  toggleScene(sceneId)
}

function onVolume(e: Event) {
  setVolume(Number((e.target as HTMLInputElement).value))
}
</script>

<style scoped>
.wn-panel {
  margin: var(--hf-s-xl) auto 0;
  max-width: 720px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid var(--border);
}
.wn-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.wn-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-high);
}
.wn-panel-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.wn-status {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--text-primary-rgb), 0.08);
  color: var(--text-dim);
}
.wn-status.on {
  background: rgba(165, 180, 252, 0.18);
  color: #a5b4fc;
}
.wn-block {
  padding: var(--hf-s-md) 0;
  border-top: 1px dashed var(--border);
}
.wn-block:first-of-type {
  border-top: none;
}
.wn-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--text-medium);
  margin-bottom: var(--hf-s-sm);
}
.wn-scenes {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.wn-scene {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-medium);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.wn-scene:hover {
  border-color: var(--accent);
}
.wn-scene.active {
  border-color: var(--accent);
  background: rgba(165, 180, 252, 0.08);
}
.wn-scene.playing {
  box-shadow: 0 0 12px rgba(165, 180, 252, 0.25);
}
.wn-scene-icon {
  font-size: var(--hf-icon-md);
  /* W2 内联色守卫：深底取模板传入的 scene.color，浅底由下方覆写变量压深。 */
  color: var(--w2-wn-scene-icon-fg, var(--w2-wn-scene-icon-src, inherit));
}
.wn-scene-label {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
}
.wn-scene-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.wn-now-playing {
  margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: #a5b4fc;
}
.wn-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
  flex-wrap: wrap;
}
.wn-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.wn-btn:hover {
  border-color: var(--accent);
  color: var(--text-high);
}
.wn-row input[type='range'] {
  flex: 1;
  accent-color: var(--accent);
}
.wn-vol {
  flex: 0 0 44px;
  text-align: right;
  font-size: var(--hf-f-sm);
  color: var(--text-high);
  font-variant-numeric: tabular-nums;
}
.wn-chip {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.wn-chip.on {
  border-color: var(--accent);
  color: var(--text-high);
  background: rgba(165, 180, 252, 0.1);
}
.wn-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}

/* W2 guard 路由浅底对比度收编：字形保色相压明度，深底 base 逐字节不动。 */
[data-bg="light"] .wn-scene-icon { --w2-wn-scene-icon-fg: rgba(32, 20, 123, 0.9); }
</style>
