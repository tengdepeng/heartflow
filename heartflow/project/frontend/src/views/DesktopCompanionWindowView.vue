<!-- 幕僚球独立置顶窗：只渲染她本人，不加载 SPA 壳 -->
<template>
  <!-- 拖拽交给窗口层：角色在窗内位移会被 180×270 边界截断 -->
  <div class="dcw-shell" data-tauri-drag-region>
    <CompanionSprite
      :width="160"
      :mood="mood"
      :attention="true"
      :line="`${name}，我在呢。`"
      @tap="onTap"
    />
    <button class="dcw-close" data-tauri-drag-region="false" title="隐藏幕僚球" aria-label="隐藏幕僚球" @click="hideDesktopCompanion">✕</button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import CompanionSprite from '../components/companion/CompanionSprite.vue'
import { useDesktopCompanion } from '../modules/desktop-companion'
import { moodFromCare } from '../components/companion/companion-moods'
import { useAdvisorStore } from '../stores/advisor'
import { hideDesktopCompanion } from '../modules/desktop-companion/window'

const companion = useDesktopCompanion()
const name = computed(() => companion.state.value.name || '镜我')
const mood = computed(() => companion.state.value.temperament ?? moodFromCare(companion.mood.value.key))

function onTap() {
  try { useAdvisorStore().onTap?.() } catch { /* 幕僚子系统不可用时静默跳过 */ }
}
</script>

<style scoped>
.dcw-shell {
  position: relative;
  width: 100vw;
  height: 100vh;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  overflow: hidden;
  user-select: none;
}
.dcw-close {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid rgba(212, 165, 116, .3);
  background: rgba(20, 16, 12, .7);
  color: #d4a574;
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  transition: opacity var(--hf-motion-sm);
}
.dcw-shell:hover .dcw-close { opacity: 1; }
</style>
