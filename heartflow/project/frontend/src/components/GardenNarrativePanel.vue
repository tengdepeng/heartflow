<!-- ============================================================
  情绪花房 · 花园叙事面板
  接线孤儿引擎 garden-narrative(useGardenNarrative)：
  花语故事 / 成长日记 / 季节相册 / 花园分享 / 访客留言
  ============================================================ -->
<template>
  <section class="gnp" data-enter aria-label="花园叙事">
    <header class="gnp-head">
      <div class="gnp-head-titles">
        <span class="gnp-title">🌻 花园叙事</span>
        <span class="gnp-sub">花语故事 · 成长日记 · 季节相册 · 花园分享</span>
      </div>
      <button v-if="records.length && mode === 'narrative'" class="gnp-refresh" @click="regenerate">重新生成</button>
      <div class="gnp-tabs">
        <button class="gnp-tab" :class="{ active: mode === 'narrative' }" @click="mode = 'narrative'">🌻 叙事</button>
        <button class="gnp-tab" :class="{ active: mode === 'handbook' }" @click="mode = 'handbook'">📔 手帐画布</button>
      </div>
    </header>

    <template v-if="mode === 'narrative'">
    <div v-if="!records.length" class="gnp-empty-hero">
      记录第一份情绪，花园会为它长出一朵花，也为你写下一段花语故事。
    </div>

    <template v-else>
      <div class="gnp-row">
        <!-- 花语故事 -->
        <div class="gnp-block" data-test="stories">
          <div class="gnp-block-head">
            <h4 class="gnp-block-title">花语故事 <em v-if="stories.length">({{ stories.length }})</em></h4>
            <button class="gnp-mini" @click="generateMoreStories">续写故事</button>
          </div>
          <ul v-if="stories.length" class="gnp-stories">
            <li
              v-for="s in stories"
              :key="s.id"
              class="gnp-story"
              :class="{ 'gnp-story--milestone': s.isMilestone }"
            >
              <span class="gnp-badge" :style="{ background: emotionColor(s.emotionType) }">
                {{ emotionLabel(s.emotionType) }}
              </span>
              <div class="gnp-story-body">
                <div class="gnp-story-line">
                  <strong>{{ s.title }}</strong>
                  <span v-if="s.isMilestone" class="gnp-milestone">★ 里程碑</span>
                </div>
                <p>{{ s.content }}</p>
                <time>{{ s.date }}</time>
              </div>
            </li>
          </ul>
          <p v-else class="gnp-empty">花园还很安静，点「续写故事」让花朵开口。</p>
        </div>

        <!-- 成长日记 -->
        <div class="gnp-block" data-test="diary">
          <h4 class="gnp-block-title">成长日记</h4>
          <ul v-if="diaryEntries.length" class="gnp-diary">
            <li v-for="e in diaryEntries" :key="e.id" class="gnp-diary-item">
              <div class="gnp-diary-head">
                <strong>{{ e.title }}</strong>
                <span class="gnp-mood" :class="moodClass(e.mood)">{{ moodLabel(e.mood) }}</span>
                <span v-if="e.isPrivate" class="gnp-private">🔒 私密</span>
              </div>
              <p>{{ e.content }}</p>
              <em v-if="e.newFlowers > 0">新开 {{ e.newFlowers }} 朵 · 健康 {{ e.healthScore }}</em>
            </li>
          </ul>
          <p v-else class="gnp-empty">还没有日记，花园会把每一天的开花悄悄记下来。</p>
        </div>
      </div>

      <div class="gnp-row">
        <!-- 季节相册 -->
        <div class="gnp-block gnp-block--albums" data-test="albums">
          <h4 class="gnp-block-title">季节相册</h4>
          <div v-if="seasonAlbums.length" class="gnp-albums">
            <article
              v-for="a in seasonAlbums"
              :key="a.id"
              class="gnp-album"
              :style="{ borderColor: a.coverColor }"
            >
              <span class="gnp-album-season" :style="{ color: a.coverColor }">
                {{ seasonLabel(a.season) }} · {{ a.year }}
              </span>
              <p>{{ a.story }}</p>
              <em>{{ a.snapshot.totalFlowers }} 朵花 · 健康 {{ a.snapshot.healthScore }}</em>
            </article>
          </div>
          <p v-else class="gnp-empty">季节更替时，花园会为自己拍下一张相册。</p>
        </div>

        <!-- 花园分享 + 访客留言 -->
        <div class="gnp-block gnp-block--share" data-test="share">
          <h4 class="gnp-block-title">花园分享</h4>
          <div class="gnp-share-actions">
            <button class="gnp-mini" @click="createShare">生成分享链接</button>
          </div>
          <ul v-if="shareLinks.length" class="gnp-shares">
            <li v-for="l in shareLinks" :key="l.id" class="gnp-share" :class="{ 'gnp-share--off': !l.active }">
              <code>{{ l.code }}</code>
              <span>{{ shareStatus(l) }}</span>
              <button v-if="l.active" @click="deactivateShare(l.id)">停用</button>
            </li>
          </ul>

          <h4 class="gnp-block-title gnp-block-title--sm">访客留言</h4>
          <div v-if="selectedShareId" class="gnp-msg-form">
            <input v-model="msgName" placeholder="访客昵称" />
            <input v-model="msgContent" placeholder="写一句留言…" @keyup.enter="addMessage" />
            <button @click="addMessage" :disabled="!msgContent.trim()">留言</button>
          </div>
          <ul v-if="visitorMessages.length" class="gnp-messages">
            <li v-for="m in visitorMessages" :key="m.id" class="gnp-message">
              <div class="gnp-message-head">
                <strong>{{ m.visitorName }}</strong>
                <span v-if="m.reaction" class="gnp-reaction">{{ m.reaction }}</span>
              </div>
              <p>{{ m.content }}</p>
            </li>
          </ul>
          <p v-else class="gnp-empty">生成链接后，朋友就能在花园里为你留下祝福。</p>
        </div>
      </div>
    </template>
    </template>

    <template v-else>
      <div class="gnp-handbook">
        <div class="gnp-hb-toolbar">
          <button class="gnp-mini" @click="hb.addText()">＋ 文字</button>
          <div class="gnp-hb-stickers">
            <button
              v-for="s in hb.HANDBOOK_STICKERS"
              :key="s"
              class="gnp-hb-sticker"
              @click="hb.addSticker(s)"
            >{{ s }}</button>
          </div>
          <button v-if="hb.elements.value.length" class="gnp-mini" @click="hb.clearAll()">清空画布</button>
        </div>

        <div ref="hbCanvas" class="gnp-hb-canvas">
          <div
            v-for="el in hb.elements.value"
            :key="el.id"
            class="gnp-hb-el"
            :class="`gnp-hb-el--${el.type}`"
            :style="elStyle(el)"
            @pointerdown.stop="startDrag($event, el)"
          >
            <span v-if="el.type === 'sticker'" class="gnp-hb-sticker-el">{{ el.sticker }}</span>
            <div
              v-else
              class="gnp-hb-text"
              contenteditable="true"
              :style="{ color: el.color, fontSize: `${el.fontSize ?? 15}px` }"
              @blur="onTextBlur(el, $event)"
              @pointerdown.stop="startDrag($event, el)"
            >{{ el.text }}</div>
            <button aria-label="删除习惯记录" class="gnp-hb-del" @pointerdown.stop @click.stop="hb.remove(el.id)"><UiIcon name="close" /></button>
          </div>
          <p v-if="!hb.elements.value.length" class="gnp-hb-placeholder">
            点「＋ 文字」落一句心情，或挑一枚贴纸摆进画布。每朵心事都值得被慢慢排布。
          </p>
        </div>
        <p class="gnp-hb-hint">自由排版、独立图层、本地保存，不上云（宪法第1条·本地私有）。</p>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed, onMounted, watch } from 'vue'
import { useEmotionGarden, useGardenNarrative, EMOTION_FLOWERS } from '../modules/emotion'
import {
  computeEnvironment,
  generateFlowerLayout,
  calculateGardenHealth,
  getFlowerClusters,
} from '../modules/emotion/garden-environment'
import type { EmotionType } from '../modules/emotion/types'
import type { ShareLink } from '../modules/emotion/garden-narrative'
import { useGardenHandbook } from '../modules/emotion/garden-handbook'
import type { HandbookElement } from '../modules/emotion/garden-handbook'

const garden = useEmotionGarden()
const narrative = useGardenNarrative()
/** 手帐画布引擎（独立图层 + 本地存储） */
const hb = useGardenHandbook()
/** 面板子模式：叙事 / 手帐画布（反哺爱鸭手帐，不新建房间） */
const mode = ref<'narrative' | 'handbook'>('narrative')
const hbCanvas = ref<HTMLElement | null>(null)

// 数据源：与宿主 EmotionGarden 同源(useEmotionGarden 共享模块级 records，宿主增删即响应)
const records = computed(() => garden.records.value)

const flowers = computed(() => generateFlowerLayout(records.value))
const health = computed(() => calculateGardenHealth(flowers.value, records.value))
const environment = computed(() => computeEnvironment(garden.getAmbientMood()))
const clusters = computed(() => getFlowerClusters(flowers.value))

// 叙述读值（解包 ref）
const stories = computed(() => narrative.stories.value)
const diaryEntries = computed(() => narrative.diaryEntries.value)
const seasonAlbums = computed(() => narrative.seasonAlbums.value)
const shareLinks = computed(() => narrative.shareLinks.value)
const visitorMessages = computed(() => narrative.visitorMessages.value)

// ---- 交互状态 ----
const selectedShareId = ref<string | null>(null)
const msgName = ref('')
const msgContent = ref('')

// ---- 生成 ----
function regenerate() {
  narrative.generateFullNarrative(
    records.value,
    flowers.value,
    health.value,
    environment.value,
    clusters.value,
  )
}

function generateMoreStories() {
  narrative.generateStories(records.value, flowers.value)
}

// ---- 分享 / 留言 ----
function createShare() {
  const link = narrative.createShareLink()
  selectedShareId.value = link.id
}

function deactivateShare(id: string) {
  narrative.deactivateShare(id)
}

function addMessage() {
  if (!selectedShareId.value) return
  const content = msgContent.value.trim()
  if (!content) return
  narrative.addVisitorMessage(selectedShareId.value, msgName.value.trim(), content)
  msgContent.value = ''
  msgName.value = ''
}

function shareStatus(l: ShareLink): string {
  return l.active ? (l.expiresAt ? '分享中' : '分享中 · 永久') : '已停用'
}

// ---- 文案映射 ----
const MOOD_LABELS: Record<string, string> = {
  sunny: '阳光灿烂',
  cloudy: '多云转晴',
  rainy: '细雨绵绵',
  stormy: '风雨交加',
  peaceful: '宁静致远',
}
const MOOD_CLASSES: Record<string, string> = {
  sunny: 'gnp-mood--sunny',
  cloudy: 'gnp-mood--cloudy',
  rainy: 'gnp-mood--rainy',
  stormy: 'gnp-mood--stormy',
  peaceful: 'gnp-mood--peaceful',
}
const SEASON_ICONS: Record<string, string> = {
  spring: '春',
  summer: '夏',
  autumn: '秋',
  winter: '冬',
}

function emotionLabel(type: string): string {
  return EMOTION_FLOWERS[type as EmotionType]?.label ?? type
}
function emotionColor(type: string): string {
  return EMOTION_FLOWERS[type as EmotionType]?.color ?? '#7c8a7a'
}
function moodLabel(mood: string): string {
  return MOOD_LABELS[mood] ?? mood
}
function moodClass(mood: string): string {
  return MOOD_CLASSES[mood] ?? 'gnp-mood--peaceful'
}
function seasonLabel(season: string): string {
  return SEASON_ICONS[season] ?? season
}

// ---- 手帐画布：拖拽 + 编辑 ----
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

function elStyle(el: HandbookElement): Record<string, string> {
  return { left: `${el.x}%`, top: `${el.y}%`, zIndex: String(el.z) }
}

/** 拖拽元素（百分比坐标，适配自适应画布；独立图层，拖起即置顶） */
function startDrag(e: Event, el: HandbookElement) {
  const pe = e as PointerEvent
  const maxZ = hb.elements.value.reduce((m, x) => Math.max(m, x.z), 0) + 1
  hb.update(el.id, { z: maxZ })
  const state = { id: el.id, startX: pe.clientX, startY: pe.clientY, origX: el.x, origY: el.y }
  function move(ev: PointerEvent) {
    const canvas = hbCanvas.value
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const dx = ((ev.clientX - state.startX) / rect.width) * 100
    const dy = ((ev.clientY - state.startY) / rect.height) * 100
    hb.update(state.id, {
      x: clamp(state.origX + dx, 0, 100),
      y: clamp(state.origY + dy, 0, 100),
    })
  }
  function end() {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', end)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', end)
}

/** 文字元素失焦即存（本地） */
function onTextBlur(el: HandbookElement, e: Event) {
  const text = (e.target as HTMLElement).innerText.trim()
  hb.update(el.id, { text: text || '轻触编辑…' })
}

onMounted(() => {
  garden.load()
  regenerate()
  hb.load()
})

// 外部新增情绪记录时，重新纳入叙述（生成/更新当日日记，自动补快照与相册）
watch(() => records.value.length, () => regenerate())
</script>

<style scoped>
.gnp {
  --gnp-bg: rgba(var(--panel-rgb, 18 18 18), 0.5);
  background: var(--gnp-bg);
  border: 1px solid rgba(var(--border-rgb, 255 255 255), 0.08);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin: var(--hf-s-md) 0;
}

.gnp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}
.gnp-head-titles {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.gnp-title {
  font-size: var(--hf-f-md);
  font-weight: 650;
  color: var(--text-primary);
}
.gnp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
}
.gnp-refresh,
.gnp-mini {
  border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.45);
  background: transparent;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.gnp-refresh:hover,
.gnp-mini:hover {
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.14);
}

.gnp-empty-hero {
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
  font-size: var(--hf-f-sm);
  text-align: center;
  padding: var(--hf-s-2xl) var(--hf-s-md);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.06);
  border-radius: var(--hf-r-md);
}

.gnp-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}
.gnp-row:last-child {
  margin-bottom: 0;
}
@media (max-width: 760px) {
  .gnp-row {
    grid-template-columns: 1fr;
  }
}

.gnp-block {
  background: rgba(var(--panel-rgb, 18 18 18), 0.35);
  border: 1px solid rgba(var(--border-rgb, 255 255 255), 0.06);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md) var(--hf-s-md);
}
.gnp-block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.gnp-block-title {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  margin: 0 0 var(--hf-s-sm);
}
.gnp-block-title em {
  font-style: normal;
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-regular);
}
.gnp-block-title--sm {
  margin-top: var(--hf-s-md);
}

.gnp-empty {
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
  font-size: var(--hf-f-xs);
  margin: 0;
  padding: var(--hf-s-sm) 0;
}

.gnp-stories,
.gnp-diary,
.gnp-shares,
.gnp-messages {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.gnp-story {
  display: flex;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--panel-rgb, 18 18 18), 0.35);
  border-left: 3px solid transparent;
}
.gnp-story--milestone {
  border-left-color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.gnp-badge {
  flex: 0 0 auto;
  align-self: flex-start;
  color: #1b1712;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-badge);
  white-space: nowrap;
}
.gnp-story-body {
  flex: 1;
  min-width: 0;
}
.gnp-story-line {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.gnp-story-line strong {
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
}
.gnp-story-body p {
  margin: var(--hf-s-xxs) 0 var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  line-height: 1.55;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.gnp-story-body time {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
}
.gnp-milestone {
  color: var(--warning);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
}

.gnp-diary-item {
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--panel-rgb, 18 18 18), 0.35);
}
.gnp-diary-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.gnp-diary-head strong {
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
}
.gnp-mood {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-badge);
}
.gnp-mood--sunny { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2); color: var(--warning); }
.gnp-mood--cloudy { background: rgba(140, 150, 165, 0.2); color: #aab4c2; }
.gnp-mood--rainy { background: rgba(144, 128, 184, 0.2); color: #a89ac8; }
.gnp-mood--stormy { background: rgba(232, 112, 48, 0.2); color: #e8a070; }
.gnp-mood--peaceful { background: rgba(128, 184, 208, 0.2); color: #80b8d0; }
.gnp-private {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
}
.gnp-diary-item p {
  margin: var(--hf-s-xs) 0 var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  line-height: 1.55;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.gnp-diary-item em {
  font-style: normal;
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
}

.gnp-albums {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.gnp-album {
  border: 1px solid;
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  background: rgba(var(--panel-rgb, 18 18 18), 0.3);
}
.gnp-album-season {
  font-size: var(--hf-f-sm);
  font-weight: 650;
}
.gnp-album p {
  margin: var(--hf-s-xs) 0 var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  line-height: 1.55;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.gnp-album em {
  font-style: normal;
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
}

.gnp-share-actions {
  margin-bottom: var(--hf-s-sm);
}
.gnp-share {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.1);
}
.gnp-share--off {
  background: rgba(var(--danger-rgb, 196 106 90), 0.1);
}
.gnp-share code {
  font-family: monospace;
  letter-spacing: 1px;
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
}
.gnp-share span {
  margin-left: auto;
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
  font-size: var(--hf-f-xs);
}
.gnp-share button {
  border: none;
  background: transparent;
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.gnp-share button:hover {
  color: var(--danger, #ff6b6b);
}

.gnp-msg-form {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-sm);
}
.gnp-msg-form input {
  flex: 1 1 100px;
  min-width: 0;
  background: rgba(var(--panel-rgb, 18 18 18), 0.5);
  border: 1px solid rgba(var(--border-rgb, 255 255 255), 0.1);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
}
.gnp-msg-form button {
  flex: 0 0 auto;
  border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.45);
  background: transparent;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.gnp-msg-form button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.gnp-message {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--panel-rgb, 18 18 18), 0.3);
}
.gnp-message-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.gnp-message-head strong {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.gnp-message p {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-primary);
}

/* 子模式 Tab */
.gnp-tabs {
  display: flex;
  gap: var(--hf-s-xs);
}
.gnp-tab {
  border: 1px solid rgba(var(--border-rgb, 255 255 255), 0.12);
  background: transparent;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.gnp-tab.active {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.1);
}

/* 手帐画布 */
.gnp-handbook {
  display: flex;
  flex-direction: column;
}
.gnp-hb-toolbar {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-md);
}
.gnp-hb-stickers {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.gnp-hb-sticker {
  border: 1px solid rgba(var(--border-rgb, 255 255 255), 0.12);
  background: transparent;
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-md);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.gnp-hb-sticker:hover {
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.12);
}
.gnp-hb-canvas {
  position: relative;
  min-height: 300px;
  border: 1px dashed rgba(var(--border-rgb, 255 255 255), 0.14);
  border-radius: var(--hf-r-md);
  background: rgba(var(--panel-rgb, 18 18 18), 0.25);
  overflow: hidden;
  touch-action: none;
}
.gnp-hb-el {
  position: absolute;
  transform: translate(-50%, -50%);
  padding: var(--hf-s-xs);
  cursor: grab;
  user-select: none;
}
.gnp-hb-el:active {
  cursor: grabbing;
}
.gnp-hb-text {
  outline: none;
  min-width: 40px;
  max-width: 240px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
.gnp-hb-sticker-el {
  font-size: var(--hf-f-3xl);
  line-height: 1;
  display: block;
}
.gnp-hb-del {
  position: absolute;
  top: -8px;
  right: -8px;
  width: 18px;
  height: 18px;
  line-height: 16px;
  text-align: center;
  border-radius: 50%;
  border: none;
  background: rgba(var(--danger-rgb, 196 106 90), 0.85);
  color: rgb(var(--hf-ink-gray-255-255-255-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  opacity: 0;
  transition: opacity var(--hf-motion-sm);
}
.gnp-hb-el:hover .gnp-hb-del {
  opacity: 1;
}
.gnp-hb-placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: var(--hf-s-2xl);
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
  font-size: var(--hf-f-sm);
  pointer-events: none;
}
.gnp-hb-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.44));
}
</style>