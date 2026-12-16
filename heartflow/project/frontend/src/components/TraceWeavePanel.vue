<script setup lang="ts">
/**
 * 迹 · 编织面板（故事束 + 候捕栏）
 * 挂在 /anchor 逐日心锚，PhotoEntry 大本营。
 * 双门控：总开关 ui:trace-mode + 各模块开关；全关零 DOM。
 */
import { computed, ref } from 'vue'
import { useTraceMode } from '../modules/trace/use-trace-mode'
import { useStoryBundle } from '../modules/story-bundle/use-story-bundle'
import { useCaptureQueue } from '../modules/capture-queue/use-capture-queue'
import { createBundle, bundleTimeline, STORY_BUNDLE_STATUS_META } from '../modules/story-bundle/story-bundle'
import { usePhotoDiary } from '../modules/anchor/photo-diary'
import { getLocalDateKey } from '../utils/time'

const trace = useTraceMode()
const story = useStoryBundle()
const capture = useCaptureQueue()
const diary = usePhotoDiary()

const visible = computed(() => trace.enabled.value && (story.enabled.value || capture.enabled.value))
// 只开候捕栏时默认落到 queue，避免用户开了却看到空的故事束视图
const view = ref<'bundles' | 'queue'>(story.enabled.value ? 'bundles' : 'queue')
const newName = ref('')
const selected = ref<string | null>(null)

const atoms = computed(() => diary.entries.value.map(e => ({ id: e.id, date: e.date, caption: e.caption })))
const atomMap = computed(() => new Map(diary.entries.value.map(e => [e.id, e])))

function openBundle(id: string) {
  selected.value = selected.value === id ? null : id
}

function createFromVisible() {
  const name = newName.value.trim()
  if (!name) return
  const picked = atoms.value.filter(a => a.id && a.date.includes(new Date().getFullYear().toString()))
  const b = createBundle(`sb-${Date.now()}`, name, new Date().toISOString(), picked.slice(0, 9).map(a => a.id))
  story.addBundle(b)
  newName.value = ''
  selected.value = b.id
}

function timelineOf(bundleId: string) {
  const b = story.bundles.value.find(x => x.id === bundleId)
  if (!b) return []
  return bundleTimeline(b, atoms.value)
}

function admit(itemId: string) {
  const item = capture.queue.value.find(x => x.id === itemId)
  if (!item) return
  if (item.kind === 'image' && item.payload.startsWith('data:image')) {
    const date = item.suggestedDate || getLocalDateKey()
    const added = diary.addImages(date, [item.payload], item.caption)
    if (!added) return
  }
  capture.consume([itemId])
}

function discard(itemId: string) {
  capture.consume([itemId])
}
</script>

<template>
  <section v-if="visible" class="trace-weave" aria-label="迹 · 编织">
    <div class="hf-panel-head tw-head">
      <div class="hf-panel-title tw-title">
        <span class="tw-seal" aria-hidden="true">迹</span>
        <div>
          <h2>编织</h2>
          <p>把散落的片段，连成你自己的故事</p>
        </div>
      </div>
      <div class="tw-tabs" role="tablist" aria-label="迹视图">
        <button v-if="story.enabled.value" role="tab" :aria-selected="view === 'bundles'"
          :class="['tw-tab', { active: view === 'bundles' }]" @click="view = 'bundles'">故事束</button>
        <button v-if="capture.enabled.value" role="tab" :aria-selected="view === 'queue'"
          :class="['tw-tab', { active: view === 'queue' }]" @click="view = 'queue'">
          候捕栏 <span v-if="capture.queue.value.length" class="tw-count">{{ capture.queue.value.length }}</span>
        </button>
      </div>
    </div>

    <div v-if="view === 'bundles'" class="tw-body">
      <div class="tw-create">
        <input v-model="newName" class="tw-input" placeholder="给这段故事起个名字…"
          aria-label="故事束名称" @keyup.enter="createFromVisible" />
        <button class="hf-btn primary" @click="createFromVisible">编织成束</button>
      </div>
      <p class="tw-hint">故事束是软分组：删掉束不会删除照片；一张照片可同时属于多个束。</p>

      <div v-if="!story.bundles.value.length" class="tw-empty">还没有故事束。写下名字，把今年的片段编成一束。</div>
      <ul v-else class="tw-list">
        <li v-for="b in story.bundles.value" :key="b.id" class="tw-bundle">
          <button class="tw-bundle-head" :aria-expanded="selected === b.id" @click="openBundle(b.id)">
            <span class="tw-bundle-name">{{ b.name }}</span>
            <span class="tw-bundle-meta">{{ b.atomIds.length }} 片 · {{ STORY_BUNDLE_STATUS_META[b.status].label }}</span>
            <span class="tw-chev" aria-hidden="true">{{ selected === b.id ? '−' : '+' }}</span>
          </button>
          <div v-if="selected === b.id" class="tw-bundle-detail">
            <ol v-if="timelineOf(b.id).length" class="tw-timeline">
              <li v-for="a in timelineOf(b.id)" :key="a.id">
                <span class="tw-date">{{ a.date }}</span>
                <span class="tw-caption">{{ a.caption || atomMap.get(a.id)?.date || '一张照片' }}</span>
              </li>
            </ol>
            <p v-else class="tw-hint">这一束还没有片段。</p>
            <div class="tw-bundle-actions">
              <button class="hf-btn subtle" @click="story.updateBundle(b.id, { status: b.status === 'done' ? 'ongoing' : 'done' })">
                {{ b.status === 'done' ? '重新开启' : '标记完结' }}
              </button>
              <button class="hf-btn danger" @click="story.deleteBundle(b.id)">删束（照片保留）</button>
            </div>
          </div>
        </li>
      </ul>
    </div>

    <div v-else class="tw-body">
      <p class="tw-hint">新素材先候捕，不进正式记忆。由你决定入库还是丢弃。</p>
      <div v-if="!capture.queue.value.length" class="tw-empty">候捕栏是空的。捕获的素材会先停在这里。</div>
      <ul v-else class="tw-list">
        <li v-for="item in capture.queue.value" :key="item.id" class="tw-queue-item">
          <img v-if="item.kind === 'image'" :src="item.payload" alt="候捕图片" class="tw-thumb" />
          <span v-else class="tw-kind" aria-hidden="true">{{ item.kind === 'audio' ? '音' : item.kind === 'text' ? '文' : '件' }}</span>
          <div class="tw-qmeta">
            <span class="tw-qcaption">{{ item.caption || (item.kind === 'image' ? '一张照片' : '一段素材') }}</span>
            <span class="tw-qdate">{{ item.suggestedDate || '未定日期' }}</span>
          </div>
          <div class="tw-qactions">
            <button class="hf-btn primary" @click="admit(item.id)">入库</button>
            <button class="hf-btn subtle" @click="discard(item.id)">丢弃</button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.trace-weave { margin: var(--hf-s-lg, 20px) 0; padding: var(--hf-s-lg, 20px); border: 1px solid var(--hf-line, var(--border)); border-radius: 14px; background: var(--hf-surface-1, var(--card)); color: var(--foreground); }
.tw-head { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.tw-title { display: flex; gap: 12px; align-items: center; }
.tw-seal { display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border: 1px solid var(--accent); border-radius: 6px; color: var(--accent); font-family: var(--font-serif); font-size: 17px; }
.tw-title h2 { margin: 0; font-size: 16px; font-weight: 500; }
.tw-title p { margin: 3px 0 0; font-size: 12px; color: var(--muted-foreground); }
.tw-tabs { display: flex; gap: 6px; }
.tw-tab { padding: 6px 12px; border: 1px solid var(--border); border-radius: 8px; background: transparent; color: var(--muted-foreground); font-size: 12px; cursor: pointer; }
.tw-tab.active { border-color: var(--accent); color: var(--accent); }
.tw-count { display: inline-block; margin-left: 4px; padding: 0 5px; border-radius: 8px; background: var(--secondary); color: var(--secondary-foreground); font-size: 11px; }
.tw-body { min-width: 0; }
.tw-create { display: flex; gap: 8px; margin-bottom: 10px; }
.tw-input { flex: 1; min-width: 0; padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--background); color: var(--foreground); font-size: 13px; }
.tw-btn { padding: 7px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--secondary); color: var(--secondary-foreground); font-size: 12px; cursor: pointer; white-space: nowrap; }
.tw-btn.primary { border-color: var(--accent); color: var(--accent); }
.tw-btn.danger { color: var(--status-danger); border-color: var(--status-danger); }
.tw-hint { margin: 6px 0 12px; font-size: 12px; line-height: 1.6; color: var(--muted-foreground); }
.tw-empty { padding: 20px; border: 1px dashed var(--border); border-radius: 10px; text-align: center; font-size: 12px; color: var(--muted-foreground); }
.tw-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.tw-bundle, .tw-queue-item { border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
.tw-bundle-head { width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: none; background: transparent; color: var(--foreground); text-align: left; cursor: pointer; }
.tw-bundle-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
.tw-bundle-meta { font-size: 11px; color: var(--muted-foreground); white-space: nowrap; }
.tw-chev { color: var(--accent); }
.tw-bundle-detail { padding: 10px 12px; border-top: 1px solid var(--border); }
.tw-timeline { list-style: none; margin: 0 0 10px; padding: 0; }
.tw-timeline li { display: flex; gap: 10px; padding: 4px 0; font-size: 12px; }
.tw-date { flex: 0 0 88px; color: var(--muted-foreground); font-variant-numeric: tabular-nums; }
.tw-caption { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tw-bundle-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.tw-queue-item { display: flex; align-items: center; gap: 10px; padding: 8px 10px; }
.tw-thumb { width: 44px; height: 44px; object-fit: cover; border-radius: 6px; flex: 0 0 auto; }
.tw-kind { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border: 1px solid var(--border); border-radius: 6px; font-size: 13px; flex: 0 0 auto; }
.tw-qmeta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.tw-qcaption { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
.tw-qdate { font-size: 11px; color: var(--muted-foreground); }
.tw-qactions { display: flex; gap: 6px; }
@media (prefers-reduced-motion: reduce) { .tw-btn, .tw-tab { transition: none; } }
@media (max-width: 520px) {
  .tw-head { flex-direction: column; align-items: flex-start; }
  .tw-create { flex-direction: column; }
  .tw-queue-item { flex-wrap: wrap; }
  .tw-qactions { width: 100%; }
}
</style>
