<template>
  <section class="rrl-panel" aria-label="恢复闭环">
    <div class="hf-panel-head rrl-head">
      <div class="rrl-head-left">
        <span class="hf-panel-title rrl-title">恢复闭环</span>
        <span class="hf-panel-sub rrl-sub">更漏 · 情绪 · 睡眠 · 数字节奏，四房联动</span>
      </div>
      <button
        class="rrl-toggle"
        :class="{ 'rrl-toggle--on': loop.enabled.value }"
        role="switch"
        :aria-checked="loop.enabled.value ? 'true' : 'false'"
        @click="onToggle"
      >{{ loop.enabled.value ? '已开启' : '已关闭' }}</button>
    </div>

    <p v-if="!loop.enabled.value" class="rrl-off-hint">
      开启后聚合工作日志、情绪、睡眠与本地数字健康样本，生成恢复建议。默认关闭，不影响原有功能。
    </p>

    <template v-else>
      <div class="rrl-action">
        <button class="hf-btn" @click="onRefresh">重新分析</button>
        <button
          class="hf-btn hf-btn--primary"
          :disabled="!loop.summary.value || cardBusy"
          @click="onShareCard"
        >{{ cardBusy ? '生成中…' : '生成分享长图' }}</button>
        <span class="rrl-tip">仅呈现本地数据的关联提示，不构成医疗建议</span>
      </div>

      <template v-if="loop.summary.value">
        <div class="rrl-overall">
          <span class="rrl-overall-value">{{ loop.summary.value.overall }}</span>
          <span class="rrl-overall-label">综合恢复度</span>
          <span class="rrl-overall-sum">{{ loop.summary.value.summary }}</span>
        </div>

        <div class="rrl-dims">
          <div
            v-for="d in loop.summary.value.dimensions"
            :key="d.key"
            class="rrl-dim"
            :class="'rrl-dim--' + d.level"
          >
            <div class="rrl-dim-top">
              <span class="rrl-dim-label">{{ d.label }}</span>
              <span class="rrl-dim-score">{{ d.score }}</span>
            </div>
            <div class="rrl-dim-bar"><span class="rrl-dim-fill" :style="{ width: d.score + '%' }"></span></div>
            <p class="rrl-dim-detail">{{ d.detail }}</p>
          </div>
        </div>

        <div class="rrl-suggestions">
          <h3 class="rrl-block-title">恢复建议</h3>
          <div v-for="s in loop.summary.value.suggestions" :key="s.id" class="rrl-sug">
            <span class="rrl-sug-icon">{{ kindIcon(s.kind) }}</span>
            <div class="rrl-sug-body">
              <span class="rrl-sug-title">{{ s.title }}</span>
              <p class="rrl-sug-reason">{{ s.reason }}</p>
              <router-link :to="s.to" class="rrl-sug-link">前往房间 →</router-link>
            </div>
          </div>
        </div>
      </template>
      <p v-else class="rrl-empty">暂无分析结果，点「重新分析」生成。</p>
    </template>

    <Teleport to="body">
      <div v-if="cardDataUrl" class="rrl-card-overlay" @click.self="closeCard">
        <div class="rrl-card-dialog" role="dialog" aria-modal="true" aria-label="恢复建议长图">
          <div class="rrl-card-head">
            <span class="rrl-card-title">恢复建议长图</span>
            <button ref="closeBtnRef" class="rrl-card-close hf-touch-target" aria-label="关闭长图预览" @click="closeCard"><UiIcon name="close" /></button>
          </div>
          <img class="rrl-card-preview" :src="cardDataUrl" alt="恢复建议长图，可长按保存或分享" />
          <p class="rrl-card-hint">手机端长按图片可保存到相册或直接发给朋友</p>
          <p v-if="cardMessage" class="rrl-card-msg" role="status">{{ cardMessage }}</p>
          <div class="rrl-card-actions">
            <button class="hf-btn" @click="onSaveCard">保存到设备</button>
            <button v-if="canSystemShare" class="hf-btn hf-btn--primary" @click="onSystemShare">系统分享</button>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRecoveryLoop, type SuggestionKind } from '../modules/rest/recovery-loop'
import { renderRecoveryCard, dataUrlToBytes } from '../modules/rest/recovery-share-card'
import { getLocalDateKey } from '../utils/time'
import { readLocalBlob } from '../utils/local-blob'
import { grantFsPath } from '../utils/platform'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'

import { useBodyScrollLock } from '../composables/useBodyScrollLock'
const loop = useRecoveryLoop()
const cardBusy = ref(false)
const cardDataUrl = ref<string | null>(null)
const cardMessage = ref('')
const closeBtnRef = ref<HTMLButtonElement | null>(null)
let lastFocus: HTMLElement | null = null

const canSystemShare = computed(() =>
  typeof navigator !== 'undefined'
  && typeof navigator.share === 'function'
  && typeof navigator.canShare === 'function',
)

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

function onToggle(): void {
  loop.toggleEnabled()
  if (loop.enabled.value) loop.refresh()
}

function onRefresh(): void {
  loop.refresh()
}

function kindIcon(kind: SuggestionKind): string {
  const map: Record<SuggestionKind, string> = {
    rest: '🌿', move: '🚶', quiet: '🌙', connect: '💛', digital: '📵',
  }
  return map[kind] || '✦'
}

async function onShareCard(): Promise<void> {
  if (!loop.summary.value || cardBusy.value) return
  lastFocus = document.activeElement as HTMLElement | null
  cardBusy.value = true
  cardMessage.value = ''
  try {
    cardDataUrl.value = renderRecoveryCard(loop.summary.value)
    await nextTick()
    closeBtnRef.value?.focus()
  } catch (e) {
    cardMessage.value = e instanceof Error ? e.message : '长图生成失败'
  } finally {
    cardBusy.value = false
  }
}

function browserDownload(): void {
  if (!cardDataUrl.value) return
  const a = document.createElement('a')
  a.href = cardDataUrl.value
  a.download = `heartflow-recovery-${getLocalDateKey()}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
}

async function onSaveCard(): Promise<void> {
  if (!cardDataUrl.value) return
  if (!isTauri()) {
    browserDownload()
    cardMessage.value = '已开始下载，可在相册/下载目录查看'
    return
  }
  try {
    const { save } = await import('@tauri-apps/plugin-dialog')
    const { writeFile } = await import('@tauri-apps/plugin-fs')
    const filePath = await save({
      defaultPath: `heartflow-recovery-${getLocalDateKey()}.png`,
      filters: [{ name: 'PNG 图片', extensions: ['png'] }],
    })
    if (!filePath) return
    await grantFsPath(filePath)
    await writeFile(filePath, dataUrlToBytes(cardDataUrl.value))
    cardMessage.value = '已保存到所选位置'
  } catch (e) {
    browserDownload()
    cardMessage.value = '直接保存未成功，已改为浏览器下载；也可长按图片保存'
  }
}

async function onSystemShare(): Promise<void> {
  if (!cardDataUrl.value || !canSystemShare.value) return
  try {
    const blob = await readLocalBlob(cardDataUrl.value)
    const file = new File([blob], `heartflow-recovery-${getLocalDateKey()}.png`, { type: 'image/png' })
    if (!navigator.canShare({ files: [file] })) {
      cardMessage.value = '当前系统不支持分享图片，请长按图片保存后再发送'
      return
    }
    await navigator.share({ files: [file], title: '我的恢复状态', text: '来自 Heartflow · 息壤' })
  } catch (e) {
    // 用户主动取消分享不算错误
    if (!(e instanceof DOMException && e.name === 'AbortError')) {
      cardMessage.value = '分享未完成，可长按图片保存后再发送'
    }
  }
}

function closeCard(): void {
  cardDataUrl.value = null
  cardMessage.value = ''
  lastFocus?.focus()
  lastFocus = null
}

useEscapeDismiss(() => !!cardDataUrl.value, closeCard)
useBodyScrollLock(() => !!cardDataUrl.value)

onMounted(() => {
  if (loop.enabled.value) loop.refresh()
})
</script>

<style scoped>
.rrl-panel {
  border: 1px solid var(--color-border-tertiary);
  border-radius: var(--border-radius-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin: 20px 0;
  background: var(--color-background-secondary);
}
.rrl-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.rrl-head-left { display: flex; flex-direction: column; gap: 3px; }
.rrl-title { font-size: 15px; font-weight: 500; color: var(--color-text-primary); }
.rrl-sub { font-size: 12px; color: var(--color-text-secondary); }
.rrl-toggle {
  border: 1px solid var(--color-border-secondary);
  border-radius: 999px;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 12px;
  padding: 5px 14px;
  cursor: pointer;
  white-space: nowrap;
}
.rrl-toggle--on { border-color: var(--color-text-success); color: var(--color-text-success); }
.rrl-off-hint { font-size: 13px; color: var(--color-text-secondary); line-height: 1.6; margin: 14px 0 0; }
.rrl-action { display: flex; align-items: center; gap: 12px; margin: 16px 0; flex-wrap: wrap; }
.rrl-btn {
  border: 1px solid var(--color-border-secondary);
  border-radius: var(--border-radius-md);
  background: transparent;
  color: var(--color-text-primary);
  font-size: 13px;
  padding: 6px 16px;
  cursor: pointer;
}
.rrl-btn--primary { border-color: var(--color-text-success); color: var(--color-text-success); }
.rrl-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.rrl-tip { font-size: 11px; color: var(--color-text-tertiary); }
.rrl-overall { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; padding: 12px 0; border-top: 1px solid var(--color-border-tertiary); }
.rrl-overall-value { font-size: 28px; font-weight: 500; color: var(--color-text-primary); line-height: 1; }
.rrl-overall-label { font-size: 12px; color: var(--color-text-secondary); }
.rrl-overall-sum { font-size: 13px; color: var(--color-text-primary); margin-left: auto; }
.rrl-dims { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 8px 0 18px; }
.rrl-dim { border: 1px solid var(--color-border-tertiary); border-radius: var(--border-radius-md); padding: 12px; }
.rrl-dim-top { display: flex; justify-content: space-between; align-items: center; }
.rrl-dim-label { font-size: 13px; color: var(--color-text-primary); }
.rrl-dim-score { font-size: 15px; font-weight: 500; color: var(--color-text-secondary); }
.rrl-dim--low .rrl-dim-score { color: var(--color-text-danger); }
.rrl-dim-bar { height: 5px; border-radius: 3px; background: var(--color-background-tertiary); margin: 8px 0; overflow: hidden; }
.rrl-dim-fill { display: block; height: 100%; border-radius: 3px; background: var(--color-text-success); }
.rrl-dim--low .rrl-dim-fill { background: var(--color-text-danger); }
.rrl-dim--medium .rrl-dim-fill { background: var(--color-text-warning); }
.rrl-dim-detail { font-size: 12px; color: var(--color-text-secondary); line-height: 1.5; margin: 0; }
.rrl-block-title { font-size: 14px; font-weight: 500; color: var(--color-text-primary); margin: 0 0 10px; }
.rrl-sug { display: flex; gap: 12px; padding: 12px 0; border-top: 1px solid var(--color-border-tertiary); }
.rrl-sug-icon { font-size: 20px; line-height: 1.2; }
.rrl-sug-body { flex: 1; display: flex; flex-direction: column; gap: 4px; }
.rrl-sug-title { font-size: 13px; font-weight: 500; color: var(--color-text-primary); }
.rrl-sug-reason { font-size: 12px; color: var(--color-text-secondary); margin: 0; line-height: 1.5; }
.rrl-sug-link { font-size: 12px; color: var(--color-text-info); text-decoration: none; }
.rrl-sug-link:hover { text-decoration: underline; }
.rrl-empty { font-size: 13px; color: var(--color-text-secondary); margin: 16px 0 0; }
.rrl-card-overlay {
  position: fixed; inset: 0; z-index: var(--hf-z-dialog, 9999);
  background: rgba(0, 0, 0, 0.82);
  display: flex; align-items: center; justify-content: center; padding: 16px;
}
.rrl-card-dialog {
  width: min(420px, 100%); max-height: 92vh;
  display: flex; flex-direction: column;
  background: #111b13; border: 1px solid rgba(122, 184, 122, 0.28);
  border-radius: 16px; overflow: hidden;
}
.rrl-card-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 16px; border-bottom: 1px solid rgba(122, 184, 122, 0.18);
}
.rrl-card-title { font-size: 14px; color: #e8f3e8; }
.rrl-card-close {
  border: none; background: transparent; color: #cfe0cf;
  font-size: 16px; cursor: pointer; padding: 6px 10px;
}
.rrl-card-preview {
  display: block; width: 100%; flex: 1; min-height: 0;
  object-fit: contain; background: #0b120d;
}
.rrl-card-hint { margin: 8px 16px 0; font-size: 12px; color: rgba(232, 243, 232, 0.62); }
.rrl-card-msg { margin: 6px 16px 0; font-size: 12px; color: #8fd08f; }
.rrl-card-actions { display: flex; gap: 10px; padding: 12px 16px 16px; }
@media (max-width: 900px) {
  .rrl-dims { grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 640px) {
  .rrl-dims { grid-template-columns: 1fr; }
  .rrl-overall-sum { margin-left: 0; width: 100%; }
}
</style>
