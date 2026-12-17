<template>
  <section class="awc-wrap" aria-label="数字健康周报">
    <button class="hf-btn" :disabled="busy || !report.hasData" @click="onGenerate">
      {{ busy ? '生成中…' : '生成周报长图' }}
    </button>
    <span v-if="!report.hasData" class="awc-hint">开启感知并积累样本后可生成</span>

    <Teleport to="body">
      <div v-if="dataUrl" class="awc-overlay" @click.self="close">
        <div class="awc-dialog" role="dialog" aria-modal="true" aria-label="数字健康周报长图">
          <div class="hf-panel-head awc-head">
            <span class="hf-panel-title awc-title">数字健康周报</span>
            <button ref="closeRef" class="awc-close hf-touch-target" aria-label="关闭周报长图" @click="close"><UiIcon name="close" /></button>
          </div>
          <img class="awc-img" :src="dataUrl" alt="数字健康周报长图，可长按保存或分享" />
          <p class="awc-note">手机端长按图片可保存到相册或直接发给朋友</p>
          <p v-if="message" class="awc-msg" role="status">{{ message }}</p>
          <div class="awc-actions">
            <button class="hf-btn" @click="onSave">保存到设备</button>
            <button v-if="canShare" class="hf-btn hf-btn--primary" @click="onShare">系统分享</button>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, nextTick, ref } from 'vue'
import type { AttentionWeeklyReport, AttentionTrend } from '../modules/attention/attention-model'
import type { RoomUsageRanking } from '../modules/attention/room-usage'
import { renderAttentionWeeklyCard, weeklyCardBytes } from '../modules/attention/attention-share-card'
import { getLocalDateKey } from '../utils/time'
import { readLocalBlob } from '../utils/local-blob'
import { grantFsPath } from '../utils/platform'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'

import { useBodyScrollLock } from '../composables/useBodyScrollLock'
const props = defineProps<{
  report: AttentionWeeklyReport
  trend: AttentionTrend
  ranking?: RoomUsageRanking
}>()

const busy = ref(false)
const dataUrl = ref<string | null>(null)
const message = ref('')
const closeRef = ref<HTMLButtonElement | null>(null)
let lastFocus: HTMLElement | null = null

const canShare = computed(() =>
  typeof navigator !== 'undefined'
  && typeof navigator.share === 'function'
  && typeof navigator.canShare === 'function',
)

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

async function onGenerate(): Promise<void> {
  if (busy.value || !props.report.hasData) return
  lastFocus = document.activeElement as HTMLElement | null
  busy.value = true
  message.value = ''
  try {
    dataUrl.value = renderAttentionWeeklyCard(props.report, props.trend, undefined, props.ranking)
    await nextTick()
    closeRef.value?.focus()
  } catch (e) {
    message.value = e instanceof Error ? e.message : '周报生成失败'
  } finally {
    busy.value = false
  }
}

function browserDownload(): void {
  if (!dataUrl.value) return
  const a = document.createElement('a')
  a.href = dataUrl.value
  a.download = `heartflow-weekly-${getLocalDateKey()}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
}

async function onSave(): Promise<void> {
  if (!dataUrl.value) return
  if (!isTauri()) {
    browserDownload()
    message.value = '已开始下载，可在相册/下载目录查看'
    return
  }
  try {
    const { save } = await import('@tauri-apps/plugin-dialog')
    const { writeFile } = await import('@tauri-apps/plugin-fs')
    const filePath = await save({
      defaultPath: `heartflow-weekly-${getLocalDateKey()}.png`,
      filters: [{ name: 'PNG 图片', extensions: ['png'] }],
    })
    if (!filePath) return
    await grantFsPath(filePath)
    await writeFile(filePath, weeklyCardBytes(dataUrl.value))
    message.value = '已保存到所选位置'
  } catch (e) {
    browserDownload()
    message.value = '直接保存未成功，已改为浏览器下载；也可长按图片保存'
  }
}

async function onShare(): Promise<void> {
  if (!dataUrl.value || !canShare.value) return
  try {
    const blob = await readLocalBlob(dataUrl.value)
    const file = new File([blob], `heartflow-weekly-${getLocalDateKey()}.png`, { type: 'image/png' })
    if (!navigator.canShare({ files: [file] })) {
      message.value = '当前系统不支持分享图片，请长按图片保存后再发送'
      return
    }
    await navigator.share({ files: [file], title: '我的数字健康周报', text: '来自 Heartflow · 应用空间' })
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'AbortError')) {
      message.value = '分享未完成，可长按图片保存后再发送'
    }
  }
}

function close(): void {
  dataUrl.value = null
  message.value = ''
  lastFocus?.focus()
  lastFocus = null
}

useEscapeDismiss(() => !!dataUrl.value, close)
useBodyScrollLock(() => !!dataUrl.value)
</script>

<style scoped>
.awc-wrap { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 12px 0 4px; }
.awc-btn {
  border: 1px solid var(--color-border-tertiary);
  border-radius: var(--border-radius-md, 8px);
  padding: 7px 14px;
  font-size: 13px;
  color: var(--color-text-primary);
  background: var(--color-background-tertiary);
  cursor: pointer;
}
.awc-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.awc-btn--primary { color: var(--color-text-button-primary, #fff); background: var(--accent); border-color: transparent; }
.awc-hint { font-size: 11px; color: var(--color-text-tertiary); }

.awc-overlay {
  position: fixed; inset: 0; z-index: 3000;
  display: flex; align-items: center; justify-content: center;
  padding: 20px; background: rgba(0, 0, 0, 0.78);
}
.awc-dialog {
  width: min(92vw, 620px); max-height: 92vh;
  display: flex; flex-direction: column;
  border: 1px solid var(--color-border-tertiary);
  border-radius: var(--border-radius-lg, 14px);
  background: var(--color-background-secondary);
  overflow: hidden;
}
.awc-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 18px; }
.awc-title { font-size: 15px; font-weight: 600; color: var(--color-text-primary); }
.awc-close { border: 0; background: none; color: var(--color-text-secondary); font-size: 18px; cursor: pointer; }
.awc-img { width: 100%; max-height: 62vh; object-fit: contain; background: #0a0e17; }
.awc-note, .awc-msg { margin: 10px 18px 0; font-size: 12px; color: var(--color-text-tertiary); }
.awc-msg { color: var(--accent); }
.awc-actions { display: flex; gap: 10px; padding: 12px 18px 18px; }
</style>
