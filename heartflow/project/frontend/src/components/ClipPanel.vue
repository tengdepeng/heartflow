<template>
  <section class="cl-panel" aria-label="网页剪藏">
    <div class="hf-panel-head cl-panel-head">
      <span class="hf-panel-title cl-panel-title">✂️ 网页剪藏</span>
      <span class="hf-panel-sub cl-panel-sub">粘贴 URL · 抓取元信息 · 存入书签</span>
    </div>

    <!-- 抓取 -->
    <div class="cl-block">
      <div class="cl-row">
        <input v-model="urlInput" class="cl-input" placeholder="https://example.com/article" @keydown.enter="doFetch" />
        <button class="hf-btn hf-btn--primary" @click="doFetch" :disabled="fetching || !urlInput.trim()">
          {{ fetching ? '抓取中…' : '抓取元信息' }}
        </button>
      </div>
      <div v-if="pendingOrigin" class="cl-confirm" role="alert">
        <span class="cl-confirm-text">将向非本机地址 <strong>{{ pendingOrigin }}</strong> 发起请求，确认抓取该网页元信息？</span>
        <div class="cl-row cl-confirm-actions">
          <button class="hf-btn hf-btn--primary" @click="confirmFetch">确认抓取</button>
          <button class="hf-btn" @click="cancelFetch">取消</button>
        </div>
      </div>
      <p v-if="fetchMsg" class="cl-msg">{{ fetchMsg }}</p>
    </div>

    <!-- 预览 -->
    <div v-if="clip" class="cl-block cl-preview">
      <div class="cl-preview-head">
        <span v-if="favicon" class="cl-favicon" :style="{ backgroundImage: `url(${favicon})` }"></span>
        <span v-else class="cl-favicon cl-favicon-fallback">📎</span>
        <div class="cl-preview-info">
          <span class="cl-preview-title">{{ clip.title || '（无标题）' }}</span>
          <span class="cl-preview-url">{{ normalizedUrl }}</span>
        </div>
        <span class="hf-panel-status cl-badge">{{ typeLabel(clip.contentType) }}</span>
      </div>
      <p v-if="clip.description" class="cl-desc">{{ clip.description }}</p>
      <p v-if="clip.excerpt" class="cl-excerpt">{{ clip.excerpt }}</p>
      <div class="cl-row cl-actions">
        <span class="cl-hint">{{ clip.readingTime ? `约 ${clip.readingTime} 分钟阅读` : '未知阅读时长' }}</span>
        <button class="hf-btn" @click="saveClip" :disabled="!normalizedUrl">存入书签架</button>
      </div>
    </div>

    <p class="cl-note">站点禁止跨域读取时自动降级，可手动在书签架填写标题与描述</p>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { fetchClipMeta, faviconUrl, normalizeUrl, isExternalClipAllowed, clipTargetOrigin } from '../modules/bookmarks/clip'
import { isLocalBoundaryUrl } from '../modules/sync/transport'
import { useBookmarks } from '../modules/bookmarks'
import type { Bookmark } from '../modules/bookmarks'
import type { ClipMeta } from '../modules/bookmarks/clip'

const { bookmarks, add } = useBookmarks()

const urlInput = ref('')
const fetching = ref(false)
const fetchMsg = ref('')
const clip = ref<ClipMeta | null>(null)

const normalizedUrl = computed(() => normalizeUrl(urlInput.value))
const favicon = computed(() => (clip.value ? faviconUrl(normalizedUrl.value) : ''))

/** 待用户确认的非本机目标 origin（'' = 无待确认） */
const pendingOrigin = ref('')
/** 用户已确认过的非本机目标 origin（同 origin 后续抓取不再重复询问；换 origin 须重新确认） */
const confirmedOrigin = ref('')

// 输入变化即作废待确认横幅，避免横幅显示的是上一次输入的旧目标
watch(urlInput, () => {
  pendingOrigin.value = ''
})

const TYPE_LABEL: Record<ClipMeta['contentType'], string> = {
  article: '文章',
  video: '视频',
  image: '图片',
  audio: '音频',
  other: '其他',
}

function typeLabel(t: ClipMeta['contentType']) {
  return TYPE_LABEL[t] ?? '其他'
}

async function doFetch() {
  const url = normalizeUrl(urlInput.value)
  if (!url || fetching.value) return
  // 第1条·本地私有：显式同意闸关闭 ⇒ 零请求
  if (!isExternalClipAllowed()) {
    fetchMsg.value = '外部网页剪藏已关闭（宪法·本地私有设置）'
    return
  }
  const origin = clipTargetOrigin(url)
  // 非本机地址：请求前先明示目标 origin，取得用户确认后再发（不硬拒、保留功能）
  // ⚠️ 判据用 confirmedOrigin（已确认过的目标），不是 pendingOrigin（待确认目标）：
  //    用 pendingOrigin 会导致「确认」动作清空它后又走进本分支 → 死循环、永不发起。
  // ⚠️ 粒度必须是 origin（scheme+host+port），不能只到 host：
  //    否则 https→http 明文降级、跨越端口到另一服务都会被上一次确认免掉。
  if (origin && !isLocalBoundaryUrl(url) && confirmedOrigin.value !== origin) {
    pendingOrigin.value = origin
    return
  }
  pendingOrigin.value = ''
  fetching.value = true
  fetchMsg.value = ''
  try {
    clip.value = await fetchClipMeta(url)
    if (!clip.value.title && !clip.value.description) {
      fetchMsg.value = '未能读取到元信息（可能被站点跨域限制），可手动存入书签'
    }
  } finally {
    fetching.value = false
  }
}

/** 用户在明示横幅上确认：向该非本机 origin 发起抓取 */
function confirmFetch() {
  const origin = pendingOrigin.value
  if (!origin) return
  confirmedOrigin.value = origin
  pendingOrigin.value = ''
  doFetch()
}

/** 用户取消：放弃本次抓取 */
function cancelFetch() {
  pendingOrigin.value = ''
}

function saveClip() {
  const url = normalizedUrl.value
  if (!url) return
  const now = new Date().toISOString()
  const item: Bookmark = {
    bookmark_id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    url,
    title: clip.value?.title?.trim() || url,
    description: clip.value?.description?.trim() || '',
    folder: '',
    folder_color: '',
    favicon: clip.value?.previewImage || '📎',
    tags: [],
    created_at: now,
    last_visited_at: '',
    visit_count: 0,
    related_room_ids: [],
    related_note_ids: [],
    note: '',
    status: 'active',
    excerpt: clip.value?.excerpt || '',
    preview_image: clip.value?.previewImage || '',
    content_type: clip.value?.contentType || 'other',
    reading_time: clip.value?.readingTime || 0,
    is_read: false,
    clipped_at: now,
  }
  add(item)
  fetchMsg.value = `已存入书签架（现有 ${bookmarks.value.length} 条）`
}
</script>

<style scoped>
.cl-panel {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.cl-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.cl-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.cl-panel-sub {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--text-low);
}
.cl-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.cl-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.cl-input {
  flex: 1;
  min-width: 180px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.cl-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-6);
  background: var(--hf-overlay-white-3);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: transform calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base);
}
.cl-btn:hover {
  background: rgba(var(--hf-white-rgb), 0.09);
}
.cl-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.cl-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  color: var(--success);
}
.cl-msg {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: #b8c4a0;
}
.cl-note {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.cl-preview-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.cl-favicon {
  width: 30px;
  height: 30px;
  border-radius: var(--hf-r-sm);
  background-size: cover;
  background-position: center;
  background-color: var(--hf-overlay-white-4);
  flex: none;
}
.cl-favicon-fallback {
  display: grid;
  place-items: center;
  font-size: var(--hf-f-md);
}
.cl-preview-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.cl-preview-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cl-preview-url {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cl-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.16);
  color: #b8c4a0;
  flex: none;
}
.cl-desc {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.cl-excerpt {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-low);
}
.cl-actions {
  justify-content: space-between;
}
.cl-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.cl-confirm {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-8);
  background: rgba(180, 120, 90, 0.10);
}
.cl-confirm-text {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-medium);
}
.cl-confirm-text strong {
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.95);
}
.cl-confirm-actions {
  justify-content: flex-end;
}

/* W2 A4 尾部：.cl-panel-title 深靛 α0.92 压浅底中灰卡 rgb(148,148,148) 4.39 擦线。
   浅底提 α 到 1.0 ⇒ 深墨不透明达标；深底 base 不动（值守恒）。 */
[data-bg="light"] .cl-panel-title { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }
</style>
