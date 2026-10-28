<template>
  <div class="pd-storage" data-test="pd-storage">
    <div class="pd-storage-head">
      <div>
        <p class="pd-storage-title">存储用量</p>
        <p class="pd-storage-sub">本地计量 · 数据只在本机</p>
      </div>
      <div class="pd-storage-head-right">
        <span class="pd-storage-backend" data-test="pd-storage-backend">
          {{ detail.backend === 'localStorage' ? '浏览器存储' : '本地文件' }}
        </span>
        <button class="pd-btn pd-mini" data-test="pd-storage-refresh" @click="emit('refresh')">↻ 刷新</button>
      </div>
    </div>

    <!-- 总览进度条 -->
    <div class="pd-storage-overview" :class="levelClass" data-test="pd-storage-overview">
      <div class="pd-storage-usage-row">
        <span class="pd-storage-used" data-test="pd-storage-used">{{ formatPhotoBytes(usedChars) }}</span>
        <span class="pd-storage-sep">/</span>
        <span class="pd-storage-budget-label" data-test="pd-storage-budget">预算 {{ formatPhotoBytes(budgetChars) }}</span>
        <span class="pd-storage-pct" data-test="pd-storage-pct">{{ Math.round(pct * 100) }}%</span>
      </div>
      <div class="pd-storage-bar" data-test="pd-storage-bar">
        <div class="pd-storage-fill" :style="{ width: barWidth, background: barColor }" data-test="pd-storage-fill" />
      </div>
      <p class="pd-storage-level" data-test="pd-storage-level">
        {{ levelLabel }}
      </p>
    </div>

    <!-- 分项拆解 -->
    <div class="pd-storage-breakdown" data-test="pd-storage-breakdown">
      <div class="pd-storage-segments">
        <div class="pd-storage-seg" :style="{ width: segWidth('images') }" :title="`原图 ${formatPhotoBytes(partChars('images'))}`" />
        <div class="pd-storage-seg thumb" :style="{ width: segWidth('thumbs') }" :title="`缩略图 ${formatPhotoBytes(partChars('thumbs'))}`" />
        <div class="pd-storage-seg meta" :style="{ width: segWidth('meta') }" :title="`其它 ${formatPhotoBytes(partChars('meta'))}`" />
      </div>
      <ul class="pd-storage-legend">
        <li><span class="pd-storage-dot" />原图 {{ formatPhotoBytes(partChars('images')) }} · {{ pctOf('images') }}%</li>
        <li><span class="pd-storage-dot thumb" />缩略图 {{ formatPhotoBytes(partChars('thumbs')) }} · {{ pctOf('thumbs') }}%</li>
        <li><span class="pd-storage-dot meta" />其它 {{ formatPhotoBytes(partChars('meta')) }} · {{ pctOf('meta') }}%</li>
      </ul>
    </div>

    <!-- 背景信息 -->
    <p class="pd-storage-foot" data-test="pd-storage-foot">
      本地存储总计
      <b>{{ detail.totalChars ? formatPhotoBytes(detail.totalChars) : '—' }}</b>
      · 回收站占用
      <b>{{ trashCount ? formatPhotoBytes(detail.trashChars) : '—' }}</b>
      （{{ trashCount }} 项）。
      <template v-if="detail.backend === 'localStorage'">浏览器存储约 5MB 上限，需留意。</template>
      <template v-else>桌面端走本地文件，无此上限。</template>
    </p>

    <!-- 预算设置 -->
    <div class="pd-storage-budget-row">
      <label class="pd-hint">
        预算上限（MB）
        <input
          v-model.number="budgetMB"
          type="number"
          min="0.0001"
          step="0.0001"
          class="pd-input pd-caption"
          data-test="pd-storage-budget-input"
        />
      </label>
      <button class="pd-btn pd-mini" data-test="pd-storage-budget-save" @click="saveBudget">保存</button>
      <span v-if="budgetSaved" class="pd-storage-budget-ok" data-test="pd-storage-budget-ok">已保存</span>
    </div>

    <!-- 备份引导 -->
    <div class="pd-storage-guide" :class="{ 'is-urgent': level !== 'safe' }" data-test="pd-storage-guide">
      <p class="pd-storage-guide-text">
        超出预算后将无法继续添加照片。先导出备份，再清理回收站释放空间。
      </p>
      <div class="pd-storage-guide-actions">
        <button class="pd-btn pd-btn-primary" data-test="pd-storage-backup" @click="emit('backup')">⬇ 导出 zip 备份</button>
        <button
          class="pd-btn"
          data-test="pd-storage-empty-trash"
          :disabled="trashCount === 0"
          @click="emit('empty-trash')"
        >
          🗑 清理回收站
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  photoUsageLevel,
  formatPhotoBytes,
  type IPhotoUsageBreakdown,
} from '../modules/anchor/photo-diary-analytics'
import {
  PHOTO_SOFT_LIMIT_CHARS,
  estimateEnvelopeLen,
  type IPhotoStorageDetail,
} from '../modules/anchor/photo-diary'
import { encryptionActive } from '../engine/storage/unlock-state'

const props = defineProps<{
  usage: IPhotoUsageBreakdown
  detail: IPhotoStorageDetail
  trashCount: number
}>()

const emit = defineEmits<{
  (e: 'backup'): void
  (e: 'empty-trash'): void
  (e: 'refresh'): void
}>()

const BUDGET_KEY = 'hf:anchor:photo_budget'
/** MB 定义与 formatPhotoBytes 同为 1024 进制，保证「输入框数字 == 预算展示数字」可对账 */
const MB = 1_048_576
/**
 * 默认预算锚定硬拦截点：= PHOTO_SOFT_LIMIT_CHARS（4.2M 字符），1024 进制下 ≈4.0054 MB。
 * ⚠️ 用户拍板：宁可显示 4.0 MB，也不要显示成 4.2 MB —— 后者会让预算条变红晚于底层
 *    （photo-diary.ts L424 `<= PHOTO_SOFT_LIMIT_CHARS`）拒绝新增照片，预警晚于拦截。
 * 圆整到 step 精度（0.0001）只为输入框好看；代价约 34 字符，仍严格 < 4.2M，不改变拦截语义。
 */
const DEFAULT_BUDGET_MB = Math.round((PHOTO_SOFT_LIMIT_CHARS / MB) * 10000) / 10000 // 4.0054

function readBudget(): number {
  try {
    const raw = localStorage.getItem(BUDGET_KEY)
    const v = raw ? Number(raw) : DEFAULT_BUDGET_MB
    // ⚠️ 下限须与 saveBudget 的 `v < 0.0001` 及 input min 对齐，
    //    否则 0.0001 ≤ v < 1「能存不能读」，重载后静默回退默认值（QA D3）
    return Number.isFinite(v) && v >= 0.0001 ? v : DEFAULT_BUDGET_MB
  } catch {
    return DEFAULT_BUDGET_MB
  }
}
function writeBudget(mb: number) {
  try {
    localStorage.setItem(BUDGET_KEY, String(mb))
  } catch {
    /* 忽略写入失败（如隐私模式） */
  }
}

const budgetMB = ref(readBudget())
const budgetSaved = ref(false)

const budgetChars = computed(() => Math.round(budgetMB.value * MB))

/**
 * 加密态 UI 容量口径对齐（P2-1 + P3-1）。
 * usage.totalChars 是**明文**字符数；但 localStorage 后端加密用户的 `heartflow:storage`
 * 落盘的是密文信封，实测膨胀 ≈2.69×。若进度条直接拿明文比预算，加密用户会在磁盘
 * 已 ~95% 时仍显示 ~34%，与底层 canWrite 在 ~37% 拒写自相矛盾（QA 实测）。
 * 故加密态 UI 展示与比例一律用「密文投影」口径（estimateEnvelopeLen(明文 UTF-8 字节)），
 * 与底层拦截点（CIPHERTEXT_SOFT_LIMIT_CHARS，同量级密文字符）对齐。
 * 非加密态沿用明文字符数（零行为变化）；中文等内容用 UTF-8 字节口径，不再低估（P3-1）。
 */
const usedChars = computed(() =>
  encryptionActive.value ? estimateEnvelopeLen(props.usage.totalBytes) : props.usage.totalChars,
)
/** 明→密 线性缩放因子，加密态用于分项拆解精确求和回 usedChars；非加密态恒为 1 */
const cipherFactor = computed(() =>
  encryptionActive.value
    ? props.usage.totalBytes > 0
      ? usedChars.value / props.usage.totalBytes
      : 1
    : 1,
)
const pct = computed(() => (budgetChars.value > 0 ? usedChars.value / budgetChars.value : 1))
const barWidth = computed(() => `${Math.min(100, pct.value * 100)}%`)

const level = computed(() => photoUsageLevel(usedChars.value, budgetChars.value))
const levelLabel = computed(() => {
  switch (level.value) {
    case 'safe':
      return '安全'
    case 'notice':
      return '接近上限'
    case 'warning':
      return '即将写满'
    default:
      return '已超预算'
  }
})
const levelClass = computed(() => `is-${level.value}`)
const barColor = computed(() => {
  switch (level.value) {
    case 'safe':
      return 'rgba(var(--accent-rgb), 0.85)'
    case 'notice':
      return 'rgba(212, 165, 116, 0.9)'
    case 'warning':
      return 'rgba(199, 140, 74, 0.95)'
    default:
      return 'rgba(199, 91, 74, 0.95)'
  }
})

/** 分项口径映射：加密态用 UTF-8 字节（随密文投影），非加密态用明文字符（零行为变化） */
function usageParts(): { images: number; thumbs: number; meta: number; total: number } {
  if (encryptionActive.value) {
    return {
      images: props.usage.imagesBytes,
      thumbs: props.usage.thumbsBytes,
      meta: props.usage.metaBytes,
      total: props.usage.totalBytes,
    }
  }
  return {
    images: props.usage.imagesChars,
    thumbs: props.usage.thumbsChars,
    meta: props.usage.metaChars,
    total: props.usage.totalChars,
  }
}
function segWidth(part: 'images' | 'thumbs' | 'meta'): string {
  const { total } = usageParts()
  if (total <= 0) return '0%'
  const map = usageParts()
  return `${(map[part] / total) * 100}%`
}
function pctOf(part: 'images' | 'thumbs' | 'meta'): string {
  const { total } = usageParts()
  if (total <= 0) return '0'
  const map = usageParts()
  return Math.round((map[part] / total) * 100).toString()
}
/** 分项绝对字节：加密态随密文投影口径缩放，使明细求和与总览 usedChars 一致；非加密态原样 */
function partChars(part: 'images' | 'thumbs' | 'meta'): number {
  const map = usageParts()
  return Math.round(map[part] * cipherFactor.value)
}

function saveBudget() {
  const v = budgetMB.value
  if (!Number.isFinite(v) || v < 0.0001) {
    budgetMB.value = DEFAULT_BUDGET_MB
  }
  writeBudget(budgetMB.value)
  budgetSaved.value = true
  setTimeout(() => (budgetSaved.value = false), 2000)
}
</script>

<style scoped>
.pd-storage {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.pd-storage-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pd-storage-title {
  margin: 0;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
}
.pd-storage-sub {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #9a958e);
}
.pd-storage-head-right {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}
.pd-storage-backend {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  background: var(--hf-overlay-white-4);
  border-radius: var(--hf-r-badge);
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #9a958e);
  white-space: nowrap;
}
.pd-storage-overview {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  background: var(--hf-overlay-white-2);
  border-radius: var(--hf-r-md);
}
.pd-storage-usage-row {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.pd-storage-used {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-semibold);
}
.pd-storage-sep {
  color: var(--hf-text-muted, #9a958e);
}
.pd-storage-budget-label {
  font-size: var(--hf-f-sm);
  color: var(--hf-text-muted, #9a958e);
}
.pd-storage-pct {
  margin-left: auto;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
}
.pd-storage-bar {
  height: calc(var(--hf-s-md) * 0.9);
  background: var(--hf-overlay-white-6);
  border-radius: var(--hf-r-badge);
  overflow: hidden;
}
.pd-storage-fill {
  height: 100%;
  border-radius: var(--hf-r-badge);
  transition: width var(--hf-duration-md) var(--hf-ease-base), background var(--hf-duration-sm) var(--hf-ease-base);
}
.pd-storage-level {
  margin: 0;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
}
.pd-storage-overview.is-safe .pd-storage-level {
  color: rgba(var(--accent-text-rgb), 0.95);
}
.pd-storage-overview.is-notice .pd-storage-level {
  color: rgba(212, 165, 116, 0.95);
}
.pd-storage-overview.is-warning .pd-storage-level {
  color: rgba(199, 140, 74, 0.95);
}
.pd-storage-overview.is-critical .pd-storage-level {
  color: rgba(199, 91, 74, 0.95);
}
.pd-storage-breakdown {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pd-storage-segments {
  display: flex;
  height: calc(var(--hf-s-md) * 0.9);
  border-radius: var(--hf-r-badge);
  overflow: hidden;
}
.pd-storage-seg {
  height: 100%;
  background: rgba(var(--accent-rgb), 0.85);
}
.pd-storage-seg.thumb {
  background: rgba(255, 255, 255, 0.35);
}
.pd-storage-seg.meta {
  background: var(--hf-overlay-white-9);
}
.pd-storage-legend {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #9a958e);
}
.pd-storage-legend li {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
}
.pd-storage-dot {
  width: var(--hf-s-xs);
  height: var(--hf-s-xs);
  border-radius: 50%;
  background: rgba(var(--accent-rgb), 0.85);
}
.pd-storage-dot.thumb {
  background: rgba(255, 255, 255, 0.35);
}
.pd-storage-dot.meta {
  background: var(--hf-overlay-white-9);
}
.pd-storage-foot {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #9a958e);
}
.pd-storage-foot b {
  color: var(--hf-text, inherit);
}
.pd-storage-budget-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pd-storage-budget-ok {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.95);
}
.pd-storage-guide {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--hf-overlay-white-4);
  border-radius: var(--hf-r-md);
}
.pd-storage-guide.is-urgent {
  background: rgba(199, 91, 74, 0.1);
  border-color: rgba(199, 91, 74, 0.4);
}
.pd-storage-guide-text {
  margin: 0;
  font-size: var(--hf-f-sm);
  color: var(--hf-text-muted, #9a958e);
}
.pd-storage-guide-actions {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
</style>
