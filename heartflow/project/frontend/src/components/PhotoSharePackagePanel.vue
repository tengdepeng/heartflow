<template>
  <div class="sh" data-test="sh-panel">
    <label class="sh-toggle">
      <input type="checkbox" data-test="sh-toggle" :checked="enabled" @change="onToggle" />
      离线加密共享包（默认关）
    </label>

    <p v-if="!enabled" class="sh-hint" data-test="sh-off-hint">
      默认关闭。开启前不写配置、不生成文件、不改变相册里的任何照片。
    </p>

    <template v-else>
      <p class="sh-hint" data-test="sh-privacy">
        AES-GCM-256 加密、零联网、照片不离开设备。口令仅在本次会话内使用，绝不写入本地存储。
      </p>

      <!-- 导出：只读 entries，不改 diary、不写 KV -->
      <div class="sh-section">
        <span class="sh-label">导出加密共享包</span>
        <div class="sh-row">
          <input v-model="title" class="sh-input" data-test="sh-title" placeholder="共享包标题" />
          <input v-model="passphrase" class="sh-input" type="password" data-test="sh-passphrase" placeholder="加密口令" />
        </div>

        <div class="sh-row">
          <span class="sh-label">接收方权限</span>
          <label class="sh-perm"><input v-model="permView" type="checkbox" data-test="sh-perm-view" /> 可见</label>
          <label class="sh-perm"><input v-model="permEdit" type="checkbox" data-test="sh-perm-edit" /> 可编辑</label>
          <label class="sh-perm"><input v-model="permDownload" type="checkbox" data-test="sh-perm-download" /> 可下载</label>
        </div>

        <div class="sh-row">
          <button v-for="d in dates" :key="d" class="hf-btn sh-btn-mini" :data-test="`sh-select-all-date-${d}`"
            @click="addKeys(flat.filter(x => x.date === d).map(x => x.key))">{{ d }} 全选</button>
          <button v-for="a in albums" :key="a.id" class="hf-btn sh-btn-mini" :data-test="`sh-select-album-${a.id}`"
            @click="addKeys(flat.filter(x => x.albumId === a.id).map(x => x.key))">相册：{{ a.name }}</button>
        </div>

        <label v-for="x in flat" :key="x.key" class="sh-pick-row">
          <input type="checkbox" :data-test="`sh-pick-${x.key}`"
            :checked="selectedKeys.indexOf(x.key) >= 0" @change="togglePick(x.key)" />
          <span>{{ x.date }} #{{ x.index + 1 }}{{ x.caption ? ` · ${x.caption}` : '' }}</span>
        </label>

        <div class="sh-row sh-actions">
          <button class="pd-btn" data-test="sh-build" :disabled="busy" @click="onBuild">
            {{ busy ? '处理中…' : '生成并下载加密 zip' }}
          </button>
          <span class="sh-hint">已选 {{ selectedKeys.length }} 张</span>
        </div>
        <p v-if="status" class="hf-panel-status sh-status" data-test="sh-status">{{ status }}</p>
        <p v-if="error" class="sh-error" data-test="sh-error">{{ error }}</p>
      </div>

      <!-- 导入：追加进 photo_diary，photo_share 只做去重账本 -->
      <div class="sh-section">
        <span class="sh-label">导入加密共享包</span>
        <div class="sh-row">
          <input ref="fileInput" type="file" accept=".zip" class="sh-file"
            data-test="sh-import-file" @change="onFileChange" />
          <input v-model="importPassphrase" class="sh-input" type="password"
            data-test="sh-import-passphrase" placeholder="解密口令" />
          <input v-model="importDate" type="date" class="sh-input"
            data-test="sh-import-date" aria-label="导入日期" />
        </div>
        <div class="sh-row sh-actions">
          <button class="pd-btn" data-test="sh-import-apply" :disabled="busy" @click="onImportApply">
            {{ busy ? '处理中…' : '解密并追加导入' }}
          </button>
        </div>
        <p v-if="importStatus" class="hf-panel-status sh-status" data-test="sh-import-status">{{ importStatus }}</p>
        <p v-if="importError" class="sh-error" data-test="sh-import-error">{{ importError }}</p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PhotoEntry, PhotoAlbum } from '../modules/anchor/photo-diary'
import {
  photoDiaryError,
  photoDiaryNotice,
  todayKey,
  usePhotoDiary,
} from '../modules/anchor/photo-diary'
import { downloadBlob } from '../modules/anchor/photo-diary-export'
import {
  buildSharePackage,
  DEFAULT_SHARE_PERMISSIONS,
  describeSharePermissions,
  fingerprintOf,
  loadSharePackage,
  mergeSharePackage,
  parseSharePackage,
  saveSharePackage,
  type ShareFailReason,
} from '../modules/anchor/photo-share-package'

const props = defineProps<{ entries: PhotoEntry[]; albums: PhotoAlbum[] }>()
const diary = usePhotoDiary()

// 开关跟随 KV 的 enabled；关闭时只有开关与提示，零新增体、零写入
const enabled = ref(loadSharePackage().enabled)
// 选图、标题、口令、导入日期全是会话态，绝不写 KV
const title = ref('')
const passphrase = ref('')
const permView = ref(DEFAULT_SHARE_PERMISSIONS.view)
const permEdit = ref(DEFAULT_SHARE_PERMISSIONS.edit)
const permDownload = ref(DEFAULT_SHARE_PERMISSIONS.download)
const selectedKeys = ref<string[]>([])
const importPassphrase = ref('')
const importDate = ref(todayKey())
const importFile = ref<File | null>(null)
const busy = ref(false)
const status = ref('')
const error = ref('')
const importStatus = ref('')
const importError = ref('')

function onToggle(e: Event): void {
  enabled.value = (e.target as HTMLInputElement).checked
  saveSharePackage({ ...loadSharePackage(), enabled: enabled.value })
  status.value = ''
  error.value = ''
  importStatus.value = ''
  importError.value = ''
}

interface FlatPhoto {
  key: string
  date: string
  index: number
  image: string
  caption: string
  albumId: string
}

const flat = computed<FlatPhoto[]>(() => {
  const out: FlatPhoto[] = []
  for (const entry of props.entries ?? []) {
    entry.images.forEach((image, index) => {
      out.push({
        key: `${entry.date}#${index}`,
        date: entry.date,
        index,
        image,
        caption: entry.captions?.[index] ?? '',
        albumId: entry.albumId ?? '',
      })
    })
  }
  return out
})
const dates = computed(() => [...new Set(flat.value.map(x => x.date))].sort((a, b) => b.localeCompare(a)))
const selectedImages = computed(() => {
  const byKey = new Map(flat.value.map(x => [x.key, x]))
  return selectedKeys.value.map(key => byKey.get(key)).filter((x): x is FlatPhoto => !!x)
})

function addKeys(keys: readonly string[]): void {
  const next = [...selectedKeys.value]
  for (const key of keys) if (next.indexOf(key) < 0) next.push(key)
  selectedKeys.value = next
  error.value = ''
}

function togglePick(key: string): void {
  const i = selectedKeys.value.indexOf(key)
  selectedKeys.value = i >= 0 ? selectedKeys.value.filter(k => k !== key) : [...selectedKeys.value, key]
  error.value = ''
}

async function onBuild(): Promise<void> {
  if (busy.value) return
  status.value = ''
  error.value = ''
  const cleanTitle = title.value.trim()
  if (!cleanTitle) {
    error.value = '请填写共享包标题。'
    return
  }
  if (!passphrase.value) {
    error.value = '请填写加密口令。'
    return
  }
  const picked = selectedImages.value
  if (!picked.length) {
    error.value = '请至少选择一张照片。'
    return
  }

  busy.value = true
  try {
    const blob = await buildSharePackage({
      title: cleanTitle,
      passphrase: passphrase.value,
      images: picked.map(x => x.image),
      captions: picked.map(x => x.caption),
      permissions: {
        view: permView.value,
        edit: permEdit.value,
        download: permDownload.value,
      },
    })
    downloadBlob(blob, `heartflow-share-${todayKey()}.zip`)
    status.value = `已生成 AES-GCM-256 加密共享包（${picked.length} 张）并下载。口令请另行告知接收方。`
  } catch (e) {
    error.value = e instanceof Error ? e.message : '生成失败，请重试。'
  } finally {
    busy.value = false
  }
}

function onFileChange(e: Event): void {
  const input = e.target as HTMLInputElement
  importFile.value = input.files?.[0] ?? null
  importStatus.value = ''
  importError.value = ''
}

function reasonText(reason: string): string {
  if (reason === ('BAD_PASSPHRASE_OR_TAMPERED' satisfies ShareFailReason)) {
    return '口令错误或文件已被篡改，未写入任何数据。'
  }
  if (reason === ('BAD_FORMAT' satisfies ShareFailReason)) {
    return '共享包格式不匹配，未写入任何数据。'
  }
  return '无法解包，未写入任何数据。'
}

async function onImportApply(): Promise<void> {
  if (busy.value) return
  importStatus.value = ''
  importError.value = ''
  if (!importFile.value) {
    importError.value = '请先选择加密共享包 zip 文件。'
    return
  }
  if (!importPassphrase.value) {
    importError.value = '请填写解密口令。'
    return
  }

  busy.value = true
  try {
    const parsed = await parseSharePackage(importFile.value, importPassphrase.value)
    if (!parsed.ok) {
      importError.value = reasonText(parsed.reason)
      return
    }

    // 指纹去重：账本已有的跳过；只有 fresh 图才进入 addImages
    const current = loadSharePackage()
    const seen = new Set<string>()
    for (const record of current.imports) {
      for (const fp of record.fingerprints) seen.add(fp)
    }
    const freshImages: string[] = []
    const freshCaptions: string[] = []
    for (let i = 0; i < parsed.images.length; i++) {
      const image = parsed.images[i]
      const fp = fingerprintOf(image)
      if (seen.has(fp)) continue
      seen.add(fp)
      freshImages.push(image)
      freshCaptions.push(typeof parsed.captions[i] === 'string' ? parsed.captions[i] : '')
    }
    if (!freshImages.length) {
      importStatus.value = `包内 ${parsed.images.length} 张均已导入（指纹去重），本次零写入。`
      return
    }

    const date = importDate.value || todayKey()
    const before = diary.getByDate(date)?.images.length ?? 0
    const entry = diary.addImages(
      date,
      freshImages,
      '',
      freshImages.map(() => ''),
      freshCaptions,
    )
    if (!entry) {
      importError.value = photoDiaryError.value ?? '照片未能写入相册，未记账。'
      return
    }
    const written = (diary.getByDate(date)?.images.length ?? before) - before
    if (written <= 0) {
      importError.value = photoDiaryError.value ?? '没有照片写入相册，未记账。'
      return
    }

    // 账本只记真正写进相册的图；未写入的图不标记，允许下次重试
    const writtenImages = freshImages.slice(0, written)
    const packageTitle = typeof parsed.manifest.title === 'string' && parsed.manifest.title.trim()
      ? parsed.manifest.title.trim()
      : '导入的照片'
    saveSharePackage(mergeSharePackage(current, {
      images: writtenImages,
      title: packageTitle,
      permissions: parsed.permissions,
    }))

    const notice = photoDiaryNotice.value
    const truncated = freshImages.length - written
    importStatus.value =
      `已追加 ${written} 张到 ${date}（授权：${describeSharePermissions(parsed.permissions)}）` +
      (truncated > 0 ? `；另有 ${truncated} 张因单日上限未写入` : '') +
      `${notice ? `。${notice}` : '。'}`
  } catch {
    importError.value = '解包失败：文件损坏或格式不受支持，未写入任何数据。'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.sh { margin-bottom: var(--hf-s-md); }
.sh-toggle { font-size: var(--hf-f-sm); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); cursor: pointer; }
.sh-hint { font-size: var(--hf-f-xs); color: var(--text-secondary, #8a97ad); margin: 4px 0; }
.sh-section { margin-top: var(--hf-s-sm); display: flex; flex-direction: column; gap: 4px; }
.sh-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.sh-row { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); align-items: center; }
.sh-input {
  padding: 3px 6px; border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: rgba(20, 28, 42, 0.55); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); font-size: var(--hf-f-xs);
}
.sh-file { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); max-width: 100%; }
.sh-btn-mini {
  padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent; color: rgb(var(--hf-ink-azure-170-182-201-rgb)); font-size: var(--hf-f-xs); cursor: pointer;
}
.sh-btn-mini:hover { background: rgba(var(--accent-rgb), .18); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.sh-pick-row { display: flex; gap: 6px; align-items: center; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.sh-perm { display: inline-flex; gap: 4px; align-items: center; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); cursor: pointer; }
.sh-actions { margin-top: var(--hf-s-xs); }
.sh-status { font-size: var(--hf-f-xs); color: #8fd3a0; margin: 4px 0; }
.sh-error { font-size: var(--hf-f-xs); color: #e08a8a; margin: 4px 0; }
</style>
