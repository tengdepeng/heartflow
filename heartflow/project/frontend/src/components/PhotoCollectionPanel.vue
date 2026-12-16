<template>
  <div class="cl" data-test="collect-panel">
    <label class="cl-toggle">
      <input type="checkbox" data-test="cl-toggle" :checked="settings.enabled" @change="onToggle" />
      活动照片收集包（离线文件交换）
    </label>
    <p v-if="!settings.enabled" class="cl-hint">
      默认关闭。房主生成收集码二维码，参与者导出 zip 文件自行交回；全程零联网、零账号。
    </p>

    <div v-else class="cl-body">
      <div class="cl-tabs">
        <button
          type="button"
          class="hf-btn pd-mini"
          :class="{ active: role === 'host' }"
          data-test="cl-role-host"
          @click="role = 'host'"
        >房主</button>
        <button
          type="button"
          class="hf-btn pd-mini"
          :class="{ active: role === 'guest' }"
          data-test="cl-role-guest"
          @click="role = 'guest'"
        >参与者</button>
      </div>

      <template v-if="role === 'host'">
        <div class="cl-form">
          <label>
            活动标题
            <input v-model="title" type="text" data-test="cl-title" placeholder="如：春日团建" />
          </label>
          <label>
            归属日期
            <input v-model="date" type="date" data-test="cl-date" />
          </label>
          <button type="button" class="hf-btn pd-mini" data-test="cl-create" @click="onCreate">生成收集码</button>
        </div>

        <div v-if="settings.active" class="cl-active">
          <div class="cl-qr" data-test="cl-qr" v-html="qrSvg"></div>
          <div class="cl-codes">
            <span>收集码 <strong data-test="cl-code">{{ settings.active.code }}</strong></span>
            <span>参与者口令 <strong data-test="cl-pass">{{ settings.active.passphrase }}</strong></span>
          </div>
        </div>

        <div class="cl-import">
          <label>
            导入参与者交回的 zip
            <input type="file" accept=".zip,application/zip" data-test="cl-import" @change="onImport" />
          </label>
        </div>

        <div v-if="settings.submissions.length" class="cl-submissions">
          <div v-for="sub in settings.submissions" :key="sub.id" class="cl-submission" data-test="cl-submission">
            <strong>{{ sub.device || '未署名设备' }}</strong>
            <span>{{ sub.submittedAt }} · {{ sub.count }} 张</span>
          </div>
        </div>
        <p v-else class="cl-hint">还没有收到收集包。</p>
      </template>

      <template v-else>
        <div class="cl-form">
          <label>
            收集码
            <input v-model="guestCode" type="text" data-test="cl-guest-code" placeholder="6 位收集码" />
          </label>
          <label>
            参与者口令
            <input v-model="guestPass" type="text" data-test="cl-guest-pass" placeholder="8 位口令" />
          </label>
          <label>
            照片
            <input type="file" multiple accept="image/*" data-test="cl-guest-file" @change="onGuestFiles" />
          </label>
          <button type="button" class="hf-btn pd-mini" data-test="cl-export" @click="onExport">导出参与包</button>
        </div>
        <p class="cl-hint">导出的 zip 由你自行交给房主；本软件不会上传任何文件。</p>
      </template>

      <p v-if="error" class="cl-hint cl-error" data-test="cl-error">{{ error }}</p>
      <p v-if="report" class="cl-hint cl-report" data-test="cl-report">{{ report }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import { todayKey, usePhotoDiary } from '../modules/anchor/photo-diary'
import { qrToSvg } from '../modules/data-sovereignty/qrcode'
import {
  buildCollectionPayload,
  buildSubmissionZip,
  createCollection,
  loadPhotoCollection,
  mergeSubmissions,
  parseSubmissionZip,
  setPhotoCollectionEnabled,
  type ActiveCollection,
} from '../modules/anchor/photo-collection'

defineProps<{
  entries: PhotoEntry[]
}>()

const diary = usePhotoDiary()
const settings = ref(loadPhotoCollection())
const role = ref<'host' | 'guest'>('host')
const title = ref('')
const date = ref(todayKey())
const guestCode = ref('')
const guestPass = ref('')
const guestFiles = ref<File[]>([])
const error = ref('')
const report = ref('')

const qrSvg = computed(() => settings.value.active ? qrToSvg(buildCollectionPayload(settings.value.active), 168) : '')

function onToggle(e: Event): void {
  settings.value = setPhotoCollectionEnabled((e.target as HTMLInputElement).checked)
}

function onCreate(): void {
  error.value = ''
  report.value = ''
  createCollection(title.value, date.value)
  settings.value = loadPhotoCollection()
  report.value = '收集码已生成。把二维码给参与者扫码；参与者交回 zip 后再导入。'
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(new Error('读取失败'))
    reader.readAsDataURL(file)
  })
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

async function onImport(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  error.value = ''
  report.value = ''
  try {
    const parsed = await parseSubmissionZip(file)
    const before = settings.value.submissions.length
    const merged = mergeSubmissions(settings.value, parsed)
    settings.value = merged
    if (merged.submissions.length === before) {
      error.value = '收集码 / 口令不匹配，或该收集包已导入过。'
      return
    }
    const targetDate = merged.active?.date
    if (!targetDate) {
      error.value = '当前没有进行中的活动，无法归入日期。'
      return
    }
    const submission = merged.submissions[0]
    const entry = diary.addImages(targetDate, submission.images, undefined, undefined, submission.captions)
    const warnings = parsed.failures.length ? `（${parsed.failures.length} 张图损坏已跳过）` : ''
    report.value = entry
      ? `已归入 ${targetDate}：${submission.count} 张${warnings}`
      : `收集包已登记，但写入失败：${targetDate} 当天照片已满${warnings}`
  } catch (err) {
    error.value = err instanceof Error ? err.message : '收集包读取失败'
  }
}

function onGuestFiles(e: Event): void {
  const input = e.target as HTMLInputElement
  guestFiles.value = Array.from(input.files ?? [])
}

async function onExport(): Promise<void> {
  error.value = ''
  report.value = ''
  const code = guestCode.value.trim().toUpperCase()
  const passphrase = guestPass.value.trim()
  if (!/^[A-Z0-9]{6}$/.test(code) || passphrase.length !== 8) {
    error.value = '请填写 6 位收集码与 8 位参与者口令。'
    return
  }
  if (!guestFiles.value.length) {
    error.value = '请先选择要提交的图片。'
    return
  }
  const images: string[] = []
  const captions: string[] = []
  for (const file of guestFiles.value) {
    try {
      images.push(await fileToDataUrl(file))
      captions.push('')
    } catch {
      // 单张读取失败不影响其它图片，导出包会如实记录数量
    }
  }
  if (!images.length) {
    error.value = '没有可导出的图片。'
    return
  }
  const active: ActiveCollection = {
    code,
    title: '',
    passphrase,
    date: '',
    createdAt: '',
  }
  try {
    const blob = await buildSubmissionZip(active, images, captions, navigator.userAgent || 'local-device')
    downloadBlob(blob, `hf-photo-collection-${code}.zip`)
    report.value = `已导出 ${images.length} 张的地方收集包，请自行交给房主。`
  } catch (err) {
    error.value = err instanceof Error ? err.message : '导出失败'
  }
}
</script>

<style scoped>
.cl { margin-top: 14px; }
.cl-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.cl-toggle input { accent-color: var(--accent, #7dd3c0); }
.cl-hint { margin: 6px 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.cl-error { color: var(--danger, #ff8f8f); }
.cl-report { color: var(--accent-text, var(--accent, #7dd3c0)); }
.cl-body { margin-top: 10px; }
.cl-tabs { display: inline-flex; gap: 8px; margin-bottom: 10px; }
.cl-tabs .active { border-color: var(--accent, #7dd3c0); }
.cl-form { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; }
.cl-form label { display: inline-flex; flex-direction: column; gap: 4px; font-size: 0.72rem; color: var(--text-secondary, #8b8d9a); }
.cl-form input {
  min-width: 130px;
  padding: 4px 6px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.3));
  border-radius: 6px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.06));
  color: var(--text-primary, inherit);
  font-size: 0.76rem;
}
.cl-active { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-top: 12px; }
.cl-qr { width: 168px; height: 168px; }
.cl-qr :deep(svg) { width: 100%; height: 100%; display: block; }
.cl-codes { display: flex; flex-direction: column; gap: 4px; font-size: 0.76rem; }
.cl-import { margin-top: 12px; }
.cl-submissions { display: grid; gap: 6px; margin-top: 10px; }
.cl-submission {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.24));
  border-radius: 8px;
  font-size: 0.72rem;
}
</style>
