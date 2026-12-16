<!--
  INCR-658 · 睡前放松引导 + 睡眠故事 面板

  宪法红线：
    - 全本地 · 零网络 · 零外部音频
    - 朗读走 reading/tts（useReadingTts 复用，本地 speechSynthesis）
    - 被动显示，不主动推送（ADR-5），不过 checkTouchGuard
    - 温和文案，无命令式语言
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  SLEEP_STORIES,
  PRE_SLEEP_PROMPTS,
  recommendStory,
  isLocalTtsSupported,
} from '../modules/light/light-sleep'
import { useReadingTts } from '../modules/reading/tts'

// ---- 本地 TTS 能力 ----
const tts = useReadingTts()
const ttsSupported = computed(() => isLocalTtsSupported() && tts.supported.value)

// ---- 状态 ----
const selectedId = ref(recommendStory().id)
const selected = computed(() => SLEEP_STORIES.find(s => s.id === selectedId.value) ?? SLEEP_STORIES[0])

/** 当前显示引导词（随机但稳定：按故事 id hash 选一个） */
const prePrompt = computed(() => {
  const id = selected.value.id
  const hash = [...id].reduce((acc, c) => acc + c.charCodeAt(0), 0)
  return PRE_SLEEP_PROMPTS[hash % PRE_SLEEP_PROMPTS.length]
})

// ---- 朗读控制 ----
const isPlaying = computed(() => tts.state.value === 'playing')
const isPaused = computed(() => tts.state.value === 'paused')

function playStory() {
  if (!ttsSupported.value) return
  tts.speak(selected.value.text, {
    rateScale: selected.value.suggestedRate,
  })
}

function pauseStory() {
  tts.pause()
}

function resumeStory() {
  tts.resume()
}

function stopStory() {
  tts.stop()
}

function playPrompt() {
  if (!ttsSupported.value) return
  tts.speak(prePrompt.value, { rateScale: 0.8 })
}
</script>

<template>
  <section data-enter class="panel sleep-panel">
    <header class="hf-panel-head panel-header">
      <h3 class="hf-panel-title panel-title">🌙 睡前故事</h3>
      <p class="hf-panel-sub panel-sub">轻轻读一段，让呼吸慢下来</p>
    </header>

    <!-- 环境不支持：温和降级提示 -->
    <div v-if="!ttsSupported" class="tts-unavailable">
      <p>你的浏览器暂时不支持本地朗读，故事文本依然可以慢慢读。</p>
    </div>

    <!-- 故事列表（横向滚动卡片） -->
    <div class="story-list">
      <button
        v-for="s in SLEEP_STORIES"
        :key="s.id"
        class="story-card"
        :class="{ active: s.id === selectedId }"
        @click="selectedId = s.id"
      >
        <span class="story-icon">{{ s.icon }}</span>
        <span class="story-title">{{ s.title }}</span>
        <span class="story-blurb">{{ s.blurb }}</span>
      </button>
    </div>

    <!-- 当前故事预览 -->
    <article class="story-preview">
      <h4 class="preview-title">{{ selected.icon }} {{ selected.title }}</h4>
      <p class="preview-blurb">{{ selected.blurb }}</p>

      <div class="preview-text">
        {{ selected.text }}
      </div>
    </article>

    <!-- 控制区 -->
    <div class="controls">
      <button
        class="hf-btn ghost"
        :disabled="!ttsSupported"
        @click="playPrompt"
      >
        💭 先听一句引导
      </button>

      <div class="ctrl-group">
        <button
          v-if="!isPlaying && !isPaused"
          class="hf-btn primary"
          :disabled="!ttsSupported"
          @click="playStory"
        >▶ 开始朗读</button>

        <button v-else-if="isPlaying" class="hf-btn warning" @click="pauseStory">
          ⏸ 暂停
        </button>

        <button v-else-if="isPaused" class="hf-btn primary" @click="resumeStory">
          ▶ 继续
        </button>

        <button v-if="isPlaying || isPaused" class="hf-btn ghost" @click="stopStory">
          ■ 停止
        </button>
      </div>
    </div>

    <p class="gentle-note">
      故事都是本地文本，朗读也走你的浏览器本地声音——不需要网络。
    </p>
  </section>
</template>

<style scoped>
.sleep-panel {
  padding: var(--hf-s-lg) var(--hf-s-lg);
}

.panel-header { margin-bottom: var(--hf-s-md); }
.panel-title {
  font-size: 1.05rem;
  font-weight: var(--hf-fw-semibold);
  margin: 0 0 var(--hf-s-xxs);
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}
.panel-sub {
  font-size: 0.78rem;
  color: var(--text-muted);
  margin: 0;
}

.tts-unavailable {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  font-size: 0.82rem;
  color: var(--text-muted);
  margin-bottom: var(--hf-s-md);
}

.story-list {
  display: flex;
  gap: var(--hf-s-sm);
  overflow-x: auto;
  padding: var(--hf-s-xs) var(--hf-s-xxs) var(--hf-s-sm);
  scrollbar-width: thin;
}

.story-card {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-md);
  min-width: 100px;
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  color: var(--text-primary);
  cursor: pointer;
  transition: transform var(--hf-motion-sm), border-color var(--hf-motion-sm), background var(--hf-motion-sm);
  font-family: inherit;
}

.story-card:hover {
  border-color: rgba(200, 200, 255, 0.25);
  background: var(--hf-overlay-white-4);
  transform: translateY(-1px);
}

.story-card.active {
  border-color: rgba(200, 200, 255, 0.5);
  background: rgba(180, 180, 255, 0.1);
  box-shadow: 0 0 14px rgba(180, 180, 255, 0.12);
}

.story-icon { font-size: 1.4rem; }
.story-title { font-size: 0.85rem; font-weight: var(--hf-fw-medium); }
.story-blurb {
  font-size: 0.7rem;
  color: var(--text-muted);
  text-align: center;
  line-height: 1.35;
}

.story-preview {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-5);
}

.preview-title {
  font-size: 0.92rem;
  font-weight: var(--hf-fw-semibold);
  margin: 0 0 var(--hf-s-xs);
}

.preview-blurb {
  font-size: 0.78rem;
  color: var(--text-muted);
  margin: 0 0 var(--hf-s-sm);
}

.preview-text {
  font-size: 0.85rem;
  line-height: 1.9;
  color: var(--text-secondary);
  white-space: pre-wrap;
}

.controls {
  margin-top: var(--hf-s-md);
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  align-items: center;
  justify-content: center;
}

.ctrl-group { display: flex; gap: var(--hf-s-sm); }

.ctrl-btn {
  font-family: inherit;
  font-size: 0.85rem;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-badge);
  border: 1px solid rgba(var(--hf-white-rgb), 0.15);
  cursor: pointer;
  transition: background var(--hf-motion-sm), border-color var(--hf-motion-sm), transform var(--hf-motion-xs);
}
.ctrl-btn:disabled { opacity: 0.45; cursor: not-allowed; }

.ctrl-btn.primary {
  background: rgba(180, 180, 255, 0.18);
  border-color: rgba(200, 200, 255, 0.35);
  color: var(--text-primary);
}
.ctrl-btn.primary:hover:not(:disabled) {
  background: rgba(180, 180, 255, 0.28);
  transform: translateY(-1px);
}

.ctrl-btn.warning {
  background: rgba(255, 200, 120, 0.12);
  border-color: rgba(255, 200, 120, 0.3);
  color: var(--text-primary);
}
.ctrl-btn.warning:hover:not(:disabled) { background: rgba(255, 200, 120, 0.2); }

.ctrl-btn.ghost {
  background: transparent;
  color: var(--text-secondary);
}
.ctrl-btn.ghost:hover:not(:disabled) { border-color: rgba(var(--hf-white-rgb), 0.25); color: var(--text-primary); }

.gentle-note {
  text-align: center;
  font-size: 0.72rem;
  color: var(--text-muted);
  margin: var(--hf-s-md) 0 0;
}
</style>
