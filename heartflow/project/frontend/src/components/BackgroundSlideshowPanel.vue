<template>
  <section class="bss" aria-label="背景随机轮播">
    <div class="bss-head">
      <div class="bss-title-wrap">
        <span class="bss-title">🎞️ 背景随机轮播</span>
        <span class="bss-badge" :class="slideshow.active.value ? 'bss-badge-on' : ''">
          {{ slideshow.active.value ? '轮播中' : `${slideshow.count.value} 项` }}
        </span>
      </div>
      <button
        type="button"
        class="bss-toggle"
        :class="{ 'bss-toggle--on': slideshow.config.value.enabled }"
        :disabled="!slideshow.count.value"
        :aria-pressed="slideshow.config.value.enabled"
        @click="slideshow.setEnabled(!slideshow.config.value.enabled)"
      >
        {{ slideshow.config.value.enabled ? '开启' : '关闭' }}
      </button>
    </div>

    <p class="bss-desc">导入多张图片 / 视频，随机顺序轮播作首页背景。媒体只存本机，不上传。</p>

    <!-- 缩略图清单 -->
    <div v-if="slideshow.count.value" class="bss-list">
      <div v-for="(s, i) in slideshow.config.value.slides" :key="`${s.ref}-${i}`" class="bss-item">
        <span class="bss-item-icon" :class="`bss-item-icon--${s.type}`">{{ s.type === 'video' ? '▶' : '▣' }}</span>
        <span class="bss-item-name" :title="s.fileName">{{ s.fileName }}</span>
        <button type="button" class="bss-item-del" :aria-label="`移除 ${s.fileName}`" @click="slideshow.removeAt(i)">✕</button>
      </div>
    </div>
    <p v-else class="bss-empty">还没有媒体。导入几张，让首页自己慢慢放映。</p>

    <!-- 控制 -->
    <div class="bss-controls">
      <button type="button" class="bss-btn bss-btn--primary" :disabled="busy" @click="pickFiles">
        {{ busy ? '导入中…' : '＋ 导入图片 / 视频' }}
      </button>
      <button v-if="slideshow.count.value" type="button" class="bss-btn" @click="slideshow.clear()">清空</button>
    </div>

    <div class="bss-options">
      <label class="bss-opt">
        <input type="checkbox" :checked="slideshow.config.value.shuffle" @change="slideshow.setShuffle(!slideshow.config.value.shuffle)" />
        随机顺序
      </label>
      <label class="bss-opt">
        <input type="checkbox" :checked="slideshow.config.value.muted" @change="slideshow.setMuted(!slideshow.config.value.muted)" />
        视频静音
      </label>
      <label class="bss-opt bss-opt--range">
        停留
        <input
          type="range" min="3" max="60" step="1"
          :value="Math.round(slideshow.config.value.intervalMs / 1000)"
          @input="slideshow.setInterval(Number(($event.target as HTMLInputElement).value) * 1000)"
        />
        {{ Math.round(slideshow.config.value.intervalMs / 1000) }}s
      </label>
    </div>

    <p v-if="message" class="bss-msg">{{ message }}</p>
    <input
      ref="fileInputRef"
      class="sr-only"
      type="file"
      accept="image/*,video/*"
      multiple
      aria-label="导入轮播背景媒体"
      @change="onFiles"
    />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useBackgroundSlideshow } from '../modules/background'

const slideshow = useBackgroundSlideshow()
const fileInputRef = ref<HTMLInputElement | null>(null)
const busy = ref(false)
const message = ref('')

function pickFiles() { fileInputRef.value?.click() }

async function onFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length) return
  busy.value = true
  message.value = ''
  try {
    const added = await slideshow.addFiles(files)
    message.value = added
      ? `已加入 ${added} 项${added < files.length ? '（部分格式不支持已跳过）' : ''}。`
      : '没有可用的图片或视频文件。'
    if (added && !slideshow.config.value.enabled) slideshow.setEnabled(true)
  } catch {
    message.value = '导入失败，请换个文件再试。'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.bss {
  padding: 14px 16px 16px;
  border-radius: 14px;
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: linear-gradient(160deg, rgba(var(--accent-rgb), 0.06), rgba(0, 0, 0, 0.12));
}
.bss-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.bss-title-wrap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.bss-title { font-size: 14px; font-weight: 600; color: var(--text-primary, #e8e0d8); }
.bss-badge {
  font-size: 11px; padding: 2px 8px; border-radius: 999px;
  color: rgba(var(--accent-text-rgb), 0.72);
  background: rgba(var(--accent-rgb), 0.12);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
}
.bss-badge-on { color: #0e0b08; background: var(--accent, #d4a574); }
.bss-toggle {
  min-width: 56px; padding: 5px 12px; border-radius: 999px; cursor: pointer;
  border: 1px solid rgba(var(--accent-rgb), 0.32);
  background: transparent; color: rgba(var(--accent-text-rgb), 0.8); font-size: 12px;
}
.bss-toggle--on { background: rgba(var(--accent-rgb), 0.2); }
.bss-toggle:disabled { opacity: 0.4; cursor: not-allowed; }
.bss-desc { margin: 8px 0 12px; font-size: 12px; line-height: 1.6; color: rgba(var(--text-muted-rgb, 180, 175, 165), 0.8); }
.bss-list { display: grid; gap: 6px; max-height: 168px; overflow-y: auto; margin-bottom: 12px; }
.bss-item {
  display: flex; align-items: center; gap: 8px; min-height: 36px;
  padding: 5px 8px; border-radius: 9px;
  background: rgba(0, 0, 0, 0.24); border: 1px solid rgba(var(--accent-rgb), 0.1);
}
.bss-item-icon {
  flex: none; width: 24px; height: 24px; border-radius: 7px;
  display: flex; align-items: center; justify-content: center; font-size: 12px;
  background: rgba(var(--accent-rgb), 0.18); color: var(--accent-text, #e8d0a6);
}
.bss-item-icon--video { background: rgba(127, 212, 255, 0.16); color: #8fe3ff; }
.bss-item-name {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 12px; color: var(--text-primary, #e8e0d8);
}
.bss-item-del {
  flex: none; width: 28px; height: 28px; border: 0; border-radius: 7px; cursor: pointer;
  background: transparent; color: rgba(var(--accent-text-rgb), 0.55); font-size: 12px;
}
.bss-item-del:hover { background: rgba(255, 90, 90, 0.14); color: #ff8a8a; }
.bss-empty { margin: 0 0 12px; font-size: 12px; color: rgba(var(--text-muted-rgb, 180, 175, 165), 0.7); }
.bss-controls { display: flex; gap: 8px; flex-wrap: wrap; }
.bss-btn {
  min-height: 36px; padding: 8px 14px; border-radius: 10px; cursor: pointer;
  border: 1px solid rgba(var(--accent-rgb), 0.28);
  background: transparent; color: var(--accent-text, #e8d0a6); font-size: 12px;
}
.bss-btn--primary { background: rgba(var(--accent-rgb), 0.18); }
.bss-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.28); }
.bss-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.bss-options { display: flex; gap: 16px; flex-wrap: wrap; margin-top: 12px; }
.bss-opt { display: flex; align-items: center; gap: 6px; font-size: 12px; color: rgba(var(--accent-text-rgb), 0.85); }
.bss-opt--range input { width: 96px; }
.bss-msg { margin: 10px 0 0; font-size: 12px; color: var(--accent, #d4a574); }
</style>
