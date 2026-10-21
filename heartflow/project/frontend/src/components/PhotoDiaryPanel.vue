<template>
  <section class="pd-panel" aria-label="照片日记">
    <div class="pd-panel-head">
      <span class="pd-panel-title">📷 照片日记</span>
      <span class="pd-panel-sub">本地私有 · 图片降采样后不离开设备</span>
    </div>

    <!-- 概览 -->
    <div class="pd-block">
      <div class="pd-stats">
        <div class="pd-stat">
          <span class="pd-stat-num">{{ photoCount }}</span>
          <span class="pd-stat-label">照片</span>
        </div>
        <div class="pd-stat">
          <span class="pd-stat-num">{{ diary.entries.value.length }}</span>
          <span class="pd-stat-label">日期</span>
        </div>
        <div class="pd-stat">
          <span class="pd-stat-num">{{ voiceCount }}</span>
          <span class="pd-stat-label">语音</span>
        </div>
        <div class="pd-stat">
          <span class="pd-stat-num">{{ remaining }}</span>
          <span class="pd-stat-label">本日余量</span>
        </div>
      </div>
    </div>

    <!-- 上传 -->
    <div class="pd-block">
      <span class="pd-block-label">记录此刻</span>
      <div class="pd-upload-row">
        <input v-model="date" type="date" class="pd-input pd-date" />
        <button class="pd-btn pd-today" @click="date = todayKey()">今天</button>
        <input ref="fileInput" type="file" accept="image/*" multiple class="pd-file" @change="onFiles" />
        <button class="pd-btn pd-btn-primary" :disabled="!pendingFiles.length || uploading" @click="confirmUpload">
          {{ uploading ? '处理中…' : '上传' }}
        </button>
      </div>

      <!-- 录音：本地 MediaRecorder，dataURL 存本地，不上云（对标 Day One 语音日记） -->
      <div class="pd-record-row">
        <button v-if="!recording" class="pd-btn pd-btn-primary" :disabled="!audioSupported" data-test="pd-record" @click="startRecording">🎙 录音</button>
        <button v-else class="pd-btn pd-rec-stop" data-test="pd-stop" @click="stopRecording">⏹ 停止 {{ recLabel }}</button>
        <span v-if="!audioSupported" class="pd-hint">当前环境不支持录音</span>
      </div>

      <!-- 与逐日心锚的日期绑定：所选日期的心锚情况，以及可快速跳转的心锚日期 -->
      <p class="pd-anchor-hint">
        该日心锚：<b>{{ anchorsOnDate }}</b> 项
        <template v-if="recentAnchorDates.length">
          · 跳到
          <button
            v-for="d in recentAnchorDates"
            :key="d"
            class="pd-date-chip"
            :class="{ active: d === date }"
            @click="date = d"
          >{{ d.slice(5) }}</button>
        </template>
      </p>

      <input v-model="caption" class="pd-input pd-caption" placeholder="整条日记说明（可选）" />
      <p v-if="pendingFiles.length" class="pd-pending">
        已选 {{ pendingFiles.length }} 张 · 本日还可放 {{ remaining }} 张 · 压缩至 {{ PHOTO_FULL_DIM }}px 后本地保存
      </p>
      <p v-if="noticeMsg" class="pd-notice">{{ noticeMsg }}</p>
      <p v-if="errorMsg" class="pd-error">{{ errorMsg }}</p>
    </div>

    <!-- 备份 -->
    <div class="pd-block pd-backup">
      <button class="pd-btn" @click="exportBackup">导出备份</button>
      <button class="pd-btn" @click="pickImport">导入备份</button>
      <input ref="importInput" type="file" accept="application/json,.json" class="pd-file" @change="onImport" />
    </div>

    <!-- 画廊：模式切换（长廊 / 按月 / 日历 / 收藏册） -->
    <div v-if="diary.entries.value.length" class="pd-block">
      <div class="pd-mode-bar">
        <button class="pd-mode" :class="{ active: viewMode === 'corridor' }" data-test="pd-mode-corridor" @click="viewMode = 'corridor'">长廊</button>
        <button class="pd-mode" :class="{ active: viewMode === 'month' }" data-test="pd-mode-month" @click="viewMode = 'month'">按月</button>
        <button class="pd-mode" :class="{ active: viewMode === 'calendar' }" data-test="pd-mode-calendar" @click="viewMode = 'calendar'">日历</button>
        <button class="pd-mode" :class="{ active: viewMode === 'map' }" data-test="pd-mode-map" @click="viewMode = 'map'">地图</button>
        <button class="pd-mode" :class="{ active: viewMode === 'album' }" data-test="pd-mode-album" @click="viewMode = 'album'">收藏册</button>
      </div>

      <!-- 长廊：全部照片扁平画廊（相册长廊） -->
      <div v-if="viewMode === 'corridor'" class="pd-corridor">
        <div
          v-for="p in corridorPhotos"
          :key="`${p.date}-${p.index}`"
          class="pd-corridor-item"
          @click="openViewer(p.date, p.index)"
        >
          <PhotoTile class="pd-img" :src="p.thumb" alt="照片" />
        </div>
        <p v-if="!corridorPhotos.length" class="pd-hint">还没有照片。</p>
      </div>

      <!-- 日历：连续记录 + 月历网格 + 近一年热力 + 那年今日（对标 Day One / 一本日记） -->
      <div v-else-if="viewMode === 'calendar'" class="pd-calendar" data-test="pd-calendar">
        <!-- 连续记录统计 -->
        <div class="pd-streak" data-test="pd-streak">
          <div class="pd-streak-item">
            <span class="pd-streak-num" data-test="pd-streak-current">{{ streak.current }}</span>
            <span class="pd-streak-label">当前连续 · 天</span>
          </div>
          <div class="pd-streak-item">
            <span class="pd-streak-num">{{ streak.best }}</span>
            <span class="pd-streak-label">最长连续 · 天</span>
          </div>
          <div class="pd-streak-item">
            <span class="pd-streak-num">{{ streak.totalDays }}</span>
            <span class="pd-streak-label">记录天数</span>
          </div>
          <div class="pd-streak-item">
            <span class="pd-streak-num">{{ photoCount }}</span>
            <span class="pd-streak-label">累计照片</span>
          </div>
        </div>

        <!-- 月历 -->
        <div class="pd-cal-head">
          <button class="pd-btn pd-mini" data-test="pd-cal-prev" @click="shiftMonth(-1)">‹</button>
          <span class="pd-cal-title" data-test="pd-cal-title">{{ monthGrid.label }}</span>
          <button class="pd-btn pd-mini" data-test="pd-cal-next" @click="shiftMonth(1)">›</button>
          <button class="pd-btn pd-mini pd-ghost" data-test="pd-cal-today" @click="gotoThisMonth">本月</button>
        </div>
        <div class="pd-cal-weekdays">
          <span v-for="w in WEEKDAYS" :key="w">{{ w }}</span>
        </div>
        <div class="pd-cal-grid">
          <button
            v-for="cell in monthGrid.cells"
            :key="cell.date"
            class="pd-cal-cell"
            :class="{ 'is-out': !cell.isCurrentMonth, 'is-today': cell.isToday, 'has-photo': cell.count > 0 }"
            :data-test="`pd-cal-cell-${cell.date}`"
            @click="onDayClick(cell)"
          >
            <span class="pd-cal-day">{{ cell.day }}</span>
            <PhotoTile v-if="cell.thumb" class="pd-cal-thumb" :src="cell.thumb" alt="缩略图" />
            <span v-if="cell.count > 0" class="pd-cal-count">{{ cell.count }}</span>
          </button>
        </div>
        <p class="pd-hint pd-cal-tip">点有照片的日期可全屏查看该日照片。</p>

        <!-- 近一年热力 -->
        <div class="pd-heat-block">
          <span class="pd-block-label">近一年记录热力</span>
          <div class="pd-heat-wrap">
            <div class="pd-heat-labels">
              <span
                v-for="l in heatmapLabels"
                :key="l.week"
                class="pd-heat-month"
                :style="{ left: `${l.week * 13}px` }"
              >{{ l.label }}</span>
            </div>
            <div class="pd-heat-grid">
              <div v-for="(wk, wi) in heatmapWeeks" :key="wi" class="pd-heat-col">
                <span
                  v-for="c in wk.cells"
                  :key="c.date"
                  class="pd-heat-cell"
                  :class="[`lv-${c.level}`, { future: c.future }]"
                  :title="`${c.date} · ${c.count} 张`"
                />
              </div>
            </div>
          </div>
          <div class="pd-heat-legend">
            <span>少</span>
            <i class="pd-heat-cell lv-0" />
            <i class="pd-heat-cell lv-1" />
            <i class="pd-heat-cell lv-2" />
            <i class="pd-heat-cell lv-3" />
            <i class="pd-heat-cell lv-4" />
            <span>多</span>
          </div>
        </div>

        <!-- 那年今日 -->
        <div v-if="onThisDay.length" class="pd-otd" data-test="pd-otd">
          <span class="pd-block-label">那年今日</span>
          <div class="pd-otd-list">
            <button
              v-for="o in onThisDay"
              :key="o.date"
              class="pd-otd-card"
              :data-test="`pd-otd-${o.date}`"
              @click="openViewer(o.date, 0)"
            >
              <PhotoTile class="pd-otd-thumb" :src="o.entry.thumbs[0] || o.entry.images[0]" alt="那年今日" />
              <span class="pd-otd-meta">{{ o.yearsAgo }} 年前 · {{ o.date }}</span>
              <span v-if="o.entry.caption" class="pd-otd-cap">{{ o.entry.caption }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 地图：照片按拍摄日期匹配地图室地点，落到本地正射地球（对标 Day One 照片地图） -->
      <div v-else-if="viewMode === 'map'" class="pd-map" data-test="pd-map">
        <div class="pd-streak" data-test="pd-map-stats">
          <div class="pd-streak-item">
            <span class="pd-streak-num" data-test="pd-map-place-count">{{ mapStats.placeCount }}</span>
            <span class="pd-streak-label">落点 · 地点</span>
          </div>
          <div class="pd-streak-item">
            <span class="pd-streak-num">{{ mapStats.cityCount }}</span>
            <span class="pd-streak-label">城市</span>
          </div>
          <div class="pd-streak-item">
            <span class="pd-streak-num">{{ mapStats.photoCount }}</span>
            <span class="pd-streak-label">照片</span>
          </div>
        </div>

        <PhotoGlobe
          v-if="mapPins.length"
          :pins="mapPins"
          :selected-id="selectedPinId"
          @select="onSelectPin"
        />
        <p v-else class="pd-hint" data-test="pd-map-empty">
          还没有可落点的照片 —— 在地图室记录「地点」的到访日期，与照片拍摄日期一致时即可在地球上看到。
        </p>

        <div v-if="selectedPin" class="pd-map-detail" data-test="pd-map-detail">
          <div class="pd-map-detail-head">
            <span class="pd-map-detail-name">{{ selectedPin.name }}</span>
            <span class="pd-map-detail-meta">
              {{ selectedPin.city }} · {{ selectedPin.visitDate }} · {{ selectedPin.photos.length }} 张
            </span>
          </div>
          <div class="pd-map-strip">
            <button
              v-for="(ph, i) in selectedPin.photos"
              :key="`${ph.entryId}-${i}`"
              class="pd-map-thumb"
              @click="openViewer(ph.date, ph.index)"
            >
              <PhotoTile class="pd-img" :src="ph.thumb" alt="照片" />
            </button>
          </div>
        </div>
      </div>

      <!-- 按月 / 选中相册：条目墙 -->
      <template v-else-if="viewMode === 'month' || (viewMode === 'album' && selectedAlbumId)">
        <!-- 选中相册时的管理条 -->
        <div v-if="viewMode === 'album' && selectedAlbumId" class="pd-album-head">
          <button class="pd-btn pd-mini" data-test="pd-album-back" @click="selectedAlbumId = null">‹ 返回</button>
          <span class="pd-album-title">{{ currentAlbumName }}</span>
          <input v-model="renameAlbumName" class="pd-input pd-caption pd-album-rename-input" data-test="pd-album-rename-input" />
          <button class="pd-btn pd-mini" data-test="pd-album-rename" @click="renameCurrentAlbum">改名</button>
          <button class="pd-btn pd-mini pd-danger" data-test="pd-album-del" @click="deleteCurrentAlbum">删除相册</button>
        </div>
        <span class="pd-block-label">照片墙 <small class="pd-tip">拖动缩略图可排序 · 点击可写单图说明</small></span>
        <template v-for="group in visibleGroups" :key="group.key">
          <div class="pd-month">{{ group.label }}</div>
          <div v-for="entry in group.entries" :key="entry.id" class="pd-entry">
          <div class="pd-entry-head">
            <span class="pd-entry-date">{{ entry.date }}</span>
            <span class="pd-entry-count">{{ entry.images.length }} / {{ PHOTO_MAX_PER_ENTRY }} 张</span>
            <select class="pd-album-select" data-test="pd-album-select" :value="entry.albumId || ''" @change="onAssignAlbum(entry, $event)">
              <option value="">未分类</option>
              <option v-for="a in albums" :key="a.id" :value="a.id">{{ a.name }}</option>
            </select>
            <span class="pd-entry-actions">
              <button class="pd-btn pd-mini" data-test="pd-edit-cap" @click="startEditCaption(entry)">编辑说明</button>
              <button class="pd-btn pd-mini pd-danger" data-test="pd-del-day" @click="removeDay(entry)">删除本日</button>
            </span>
          </div>
          <p v-if="entry.audio" class="pd-entry-audio-row" data-test="pd-audio">
            <audio controls :src="entry.audio" class="pd-entry-audio" />
            <button class="pd-btn pd-mini pd-danger" @click="removeAudioDay(entry.date)">移除语音</button>
          </p>
          <p v-if="editingCaptionId === entry.id" class="pd-entry-cap-edit">
            <input v-model="editCaptionText" class="pd-input pd-caption" placeholder="整条日记说明" data-test="pd-cap-input" />
            <button class="pd-btn pd-mini" data-test="pd-cap-save" @click="saveCaption(entry)">保存</button>
            <button class="pd-btn pd-mini pd-ghost" data-test="pd-cap-cancel" @click="cancelEditCaption">取消</button>
          </p>
          <p v-else-if="entry.caption" class="pd-entry-caption">{{ entry.caption }}</p>
          <div class="pd-grid">
            <div
              v-for="(img, i) in entry.images"
              :key="`${entry.id}-${i}`"
              class="pd-img-wrap"
              :class="{
                'is-dragging': drag.date === entry.date && drag.from === i,
                'is-drop-target': drag.date === entry.date && drag.over === i && drag.from !== i,
              }"
              draggable="true"
              @dragstart="onDragStart(entry.date, i)"
              @dragover.prevent="onDragOver(entry.date, i)"
              @drop.prevent="onDrop(entry.date, i)"
              @dragend="onDragEnd"
            >
              <PhotoTile
                class="pd-img"
                :src="entry.thumbs[i] || img"
                alt="照片日记"
                @click="openViewer(entry.date, i)"
              />
              <span class="pd-img-order">{{ i + 1 }}</span>
              <button class="pd-img-remove" @click="removeImage(entry.date, i)">×</button>
              <p v-if="entry.captions[i]" class="pd-img-caption">{{ entry.captions[i] }}</p>
            </div>
          </div>
        </div>
        </template>
        <p v-if="viewMode === 'album' && selectedAlbumId && !visibleGroups.length" class="pd-hint">这个相册还没有照片。在照片上点「归入相册」即可加入。</p>
      </template>

      <!-- 收藏册列表 -->
      <template v-else>
        <div class="pd-album-new">
          <input v-model="newAlbumName" class="pd-input pd-caption" data-test="pd-new-album-input" placeholder="新建相册名称" />
          <button class="pd-btn pd-btn-primary" data-test="pd-new-album" @click="createAlbum">新建</button>
        </div>
        <div v-if="albumList.length" class="pd-album-grid">
          <div
            v-for="a in albumList"
            :key="a.id"
            class="pd-album-card"
            data-test="pd-album-card"
            @click="openAlbum(a.id)"
          >
            <div class="pd-album-cover">
              <PhotoTile v-if="a.cover" class="pd-img" :src="a.cover" alt="封面" rounded="md" />
              <span v-else class="pd-album-cover-empty">📷</span>
            </div>
            <div class="pd-album-meta">
              <span class="pd-album-name">{{ a.name }}</span>
              <span class="pd-album-count">{{ a.count }} 张</span>
            </div>
          </div>
        </div>
        <p v-else class="pd-hint">还没有相册。新建一个，把照片归入收藏吧。</p>
      </template>
    </div>
    <p v-else class="pd-hint">还没有照片日记。选几张图片记录今天吧。</p>

    <!-- 全屏查看（含逐图说明编辑 / 排序 / 删除） -->
    <Teleport to="body">
      <div v-if="viewer.open && viewerEntry" class="pd-viewer" @click="closeViewer">
        <img :src="viewerEntry.images[viewer.index]" class="pd-viewer-img" alt="照片日记全屏" />
        <div class="pd-viewer-bar" @click.stop>
          <span class="pd-viewer-idx">{{ viewer.index + 1 }} / {{ viewerEntry.images.length }}</span>
          <button class="pd-btn" :disabled="viewerEntry.images.length < 2" @click="step(-1)">‹ 上一张</button>
          <button class="pd-btn" :disabled="viewerEntry.images.length < 2" @click="step(1)">下一张 ›</button>
          <button class="pd-btn" :disabled="viewer.index === 0" @click="shift(-1)">前移</button>
          <button class="pd-btn" :disabled="viewer.index >= viewerEntry.images.length - 1" @click="shift(1)">后移</button>
          <button class="pd-btn pd-danger" @click="removeCurrent">删除此图</button>
          <button class="pd-btn pd-journal" data-test="pd-send-journal" @click.stop="sendToJournal(viewer.date, viewer.index)">📔 收入手札</button>
          <button v-if="viewMode === 'album' && selectedAlbumId && !isCurrentCover" class="pd-btn pd-cover" data-test="pd-set-cover" @click.stop="setCurrentAsCover">⭐ 设为封面</button>
          <button v-if="viewMode === 'album' && selectedAlbumId && isCurrentCover" class="pd-btn pd-cover-clear" data-test="pd-clear-cover" @click.stop="clearAlbumCover">取消封面</button>
          <button class="pd-btn" @click="closeViewer">关闭</button>
        </div>
        <div class="pd-viewer-cap-row" @click.stop>
          <input
            :key="`cap-${viewer.date}-${viewer.index}`"
            :value="viewerEntry.captions[viewer.index]"
            class="pd-input pd-viewer-cap-input"
            placeholder="给这张照片写点说明（本地保存）"
            @change="onViewerCaption"
          />
        </div>
      </div>
    </Teleport>
  </section>
</template>

<script setup lang="ts">
import { getLocalMonthKey } from '../utils/time'
import { computed, reactive, ref, onUnmounted } from 'vue'
import {
  usePhotoDiary,
  todayKey,
  photoDiaryError,
  photoDiaryNotice,
  clearPhotoDiaryMessages,
  PHOTO_FULL_DIM,
  PHOTO_MAX_PER_ENTRY,
  PHOTO_THUMB_DIM,
  type PhotoEntry,
} from '../modules/anchor/photo-diary'
import {
  computePhotoStreak,
  buildPhotoMonthGrid,
  buildPhotoHeatmap,
  heatmapMonthLabels,
  findPhotosOnThisDay,
  type PhotoDayCell,
} from '../modules/anchor/photo-diary-analytics'
import { fileToDownscaledDataUrl } from '../utils/image'
import { usePhotoMap, type PhotoMapPin } from '../modules/anchor/photo-map'
import PhotoTile from './PhotoTile.vue'
import PhotoGlobe from './PhotoGlobe.vue'

const props = defineProps<{
  /** 逐日心锚中「有心锚」的日期（YYYY-MM-DD），用于日期强绑定与快速跳转 */
  anchorDates?: string[]
}>()

const emit = defineEmits<{
  /** 把某日某张照片收入手札（由宿主按时写入锚点手札） */
  (e: 'send-to-journal', payload: { date: string; index: number }): void
}>()

const diary = usePhotoDiary()
diary.load()

const date = ref(todayKey())
const caption = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
const importInput = ref<HTMLInputElement | null>(null)
const pendingFiles = ref<File[]>([])
const uploading = ref(false)
const localError = ref<string | null>(null)

const recording = ref(false)
const recSeconds = ref(0)
const recTimer = ref<number | null>(null)
const mediaRecorder = ref<any>(null)
const audioChunks = ref<BlobPart[]>([])

const viewer = reactive({ open: false, date: '', index: 0 })
const drag = reactive({ date: '', from: -1, over: -1 })

const errorMsg = computed(() => localError.value || photoDiaryError.value)
const noticeMsg = computed(() => photoDiaryNotice.value)

const photoCount = computed(() => diary.entries.value.reduce((s, e) => s + e.images.length, 0))
const voiceCount = computed(() => diary.entries.value.filter(e => e.audio).length)
const remaining = computed(() => PHOTO_MAX_PER_ENTRY - (diary.getByDate(date.value)?.images.length ?? 0))

const audioSupported = computed(
  () => typeof window !== 'undefined' && typeof (window as any).MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
)
const recLabel = computed(() => {
  const s = recSeconds.value
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
})

const sortedEntries = computed(() => [...diary.entries.value].sort((a, b) => b.date.localeCompare(a.date)))

// 按月份分组（续13）：抽为可复用 helper，按月模式与选中相册共用
function groupByMonth(list: PhotoEntry[]): { key: string; label: string; entries: PhotoEntry[] }[] {
  const byMonth = new Map<string, PhotoEntry[]>()
  for (const e of list) {
    const ym = getLocalMonthKey(new Date(e.date))
    if (!byMonth.has(ym)) byMonth.set(ym, [])
    byMonth.get(ym)!.push(e)
  }
  return [...byMonth.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, entries]) => ({ key, label: formatMonthLabel(key), entries }))
}
const groupedEntries = computed(() => groupByMonth(sortedEntries.value))

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-')
  return `${y} 年 ${Number(m)} 月`
}

// ---- 相册（收藏册）视图状态 ----
const viewMode = ref<'corridor' | 'month' | 'calendar' | 'map' | 'album'>('month')
const selectedAlbumId = ref<string | null>(null)
const newAlbumName = ref('')
const renameAlbumName = ref('')
const albums = diary.albums

// ---- 地图视图状态（照片按拍摄日期匹配地图室地点，落到本地正射地球）----
const photoMap = usePhotoMap()
photoMap.refresh()
const mapPins = photoMap.pins
const mapStats = photoMap.stats
const selectedPinId = ref<string | null>(null)
const selectedPin = computed<PhotoMapPin | null>(
  () => mapPins.value.find(p => p.placeId === selectedPinId.value) ?? null,
)

function onSelectPin(placeId: string): void {
  selectedPinId.value = selectedPinId.value === placeId ? null : placeId
}

// 长廊：全部照片扁平画廊（相册长廊），点击开灯箱
const corridorPhotos = computed(() => {
  const out: { date: string; index: number; thumb: string; image: string; caption: string }[] = []
  for (const e of sortedEntries.value) {
    for (let i = 0; i < e.images.length; i++) {
      out.push({ date: e.date, index: i, thumb: e.thumbs[i] || e.images[i], image: e.images[i], caption: e.captions[i] || '' })
    }
  }
  return out
})

// 选中相册时的月份分组（否则用全量按月）
const visibleGroups = computed(() =>
  viewMode.value === 'album' && selectedAlbumId.value
    ? groupByMonth(sortedEntries.value.filter(e => e.albumId === selectedAlbumId.value))
    : groupedEntries.value,
)

// 相册卡片列表（封面优先取自定义封面，否则首张缩略图 + 数量）
const albumList = computed(() =>
  albums.value.map(a => {
    const ents = sortedEntries.value.filter(e => e.albumId === a.id)
    const count = ents.reduce((s, e) => s + e.images.length, 0)
    let cover = ''
    // 自定义封面：coverDate + coverIndex 同时有效
    if (a.coverDate && typeof a.coverIndex === 'number') {
      const target = diary.getByDate(a.coverDate)
      const img = target?.images[a.coverIndex]
      if (img) cover = target!.thumbs[a.coverIndex] || img
    }
    // 回退：该相册首张照片
    if (!cover) {
      const first = ents[0]
      if (first) cover = first.thumbs[0] || first.images[0]
    }
    return { ...a, count, cover }
  }),
)

// 当前全屏查看的照片是否为所选相册的封面（用于切换按钮文案）
const isCurrentCover = computed(() => {
  if (viewMode.value !== 'album' || !selectedAlbumId.value) return false
  const a = albums.value.find(x => x.id === selectedAlbumId.value)
  return !!a && !!a.coverDate && typeof a.coverIndex === 'number' && a.coverDate === viewer.date && a.coverIndex === viewer.index
})
function setCurrentAsCover() {
  if (viewMode.value !== 'album' || !selectedAlbumId.value) return
  diary.setAlbumCover(selectedAlbumId.value, viewer.date, viewer.index)
}
function clearAlbumCover() {
  if (selectedAlbumId.value) diary.setAlbumCover(selectedAlbumId.value, null, null)
}
const currentAlbumName = computed(() => albums.value.find(a => a.id === selectedAlbumId.value)?.name ?? '')

function openAlbum(id: string) {
  selectedAlbumId.value = id
  renameAlbumName.value = currentAlbumName.value
}
function createAlbum() {
  const a = diary.addAlbum(newAlbumName.value)
  if (a) {
    newAlbumName.value = ''
    selectedAlbumId.value = a.id
    renameAlbumName.value = a.name
  }
}
function renameCurrentAlbum() {
  if (selectedAlbumId.value) diary.renameAlbum(selectedAlbumId.value, renameAlbumName.value)
}
function deleteCurrentAlbum() {
  if (!selectedAlbumId.value) return
  if (typeof window !== 'undefined' && !window.confirm('删除相册会将其下照片归为「未分类」，确定？')) return
  diary.removeAlbum(selectedAlbumId.value)
  selectedAlbumId.value = null
  renameAlbumName.value = ''
}
function onAssignAlbum(entry: PhotoEntry, e: Event) {
  const val = (e.target as HTMLSelectElement).value
  diary.setEntryAlbum(entry.date, val || null)
}

// ---- 日历视图：连续记录 / 月历 / 近一年热力 / 那年今日 ----
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
const calYear = ref(Number(todayKey().slice(0, 4)))
const calMonth = ref(Number(todayKey().slice(5, 7)) - 1)

const streak = computed(() => computePhotoStreak(diary.entries.value, todayKey()))
const monthGrid = computed(() =>
  buildPhotoMonthGrid(diary.entries.value, calYear.value, calMonth.value, todayKey()),
)
const heatmapWeeks = computed(() => buildPhotoHeatmap(diary.entries.value, todayKey()))
const heatmapLabels = computed(() => heatmapMonthLabels(heatmapWeeks.value))
const onThisDay = computed(() => findPhotosOnThisDay(diary.entries.value, todayKey()))

function shiftMonth(delta: number) {
  const d = new Date(calYear.value, calMonth.value + delta, 1)
  calYear.value = d.getFullYear()
  calMonth.value = d.getMonth()
}
function gotoThisMonth() {
  const t = todayKey()
  calYear.value = Number(t.slice(0, 4))
  calMonth.value = Number(t.slice(5, 7)) - 1
}
function onDayClick(cell: PhotoDayCell) {
  if (cell.count > 0) openViewer(cell.date, 0)
}

const anchorDateSet = computed(() => new Set(props.anchorDates ?? []))
const anchorsOnDate = computed(() => (anchorDateSet.value.has(date.value) ? '有' : 0))
const recentAnchorDates = computed(() =>
  [...new Set(props.anchorDates ?? [])].sort((a, b) => b.localeCompare(a)).slice(0, 4),
)

const viewerEntry = computed(() => (viewer.open ? diary.getByDate(viewer.date) : undefined))

function onFiles(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files) pendingFiles.value = Array.from(input.files)
  localError.value = null
  clearPhotoDiaryMessages()
}

async function confirmUpload() {
  if (pendingFiles.value.length === 0) return
  uploading.value = true
  localError.value = null
  clearPhotoDiaryMessages()

  // 先按剩余额度裁掉多余的，避免白做 canvas 压缩
  const room = Math.max(0, remaining.value)
  const picked = pendingFiles.value.slice(0, room)
  if (picked.length < pendingFiles.value.length) {
    localError.value = `单日上限 ${PHOTO_MAX_PER_ENTRY} 张，本日还可放 ${room} 张，多余已忽略`
  }

  const fulls: string[] = []
  const thumbs: string[] = []
  let skipped = 0
  for (const f of picked) {
    try {
      // 展示图 + 缩略图，均本地 canvas 完成
      fulls.push(await fileToDownscaledDataUrl(f, PHOTO_FULL_DIM, 0.82))
      thumbs.push(await fileToDownscaledDataUrl(f, PHOTO_THUMB_DIM, 0.72))
    } catch {
      skipped++
    }
  }
  if (fulls.length > 0) {
    diary.addImages(date.value, fulls, caption.value.trim() || undefined, thumbs)
  }
  if (skipped > 0) localError.value = `${skipped} 张图片无法读取，已跳过`
  pendingFiles.value = []
  caption.value = ''
  uploading.value = false
  if (fileInput.value) fileInput.value.value = ''
}

// ---- 录音（本地 MediaRecorder，dataURL 存本地，不上云；对标 Day One 语音日记）----
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(new Error('读取录音失败'))
    r.readAsDataURL(blob)
  })
}
function startRecTimer(): void {
  stopRecTimer()
  recTimer.value = window.setInterval(() => { recSeconds.value += 1 }, 1000)
}
function stopRecTimer(): void {
  if (recTimer.value !== null) {
    clearInterval(recTimer.value)
    recTimer.value = null
  }
}
// 卸载兜底：录音进行中离开组件时，计时器本会一直跑到页面关闭。
// 录音函数自身在 stopRecTimer 之外（用户主动停止）已覆盖，此处只补组件级清理。
onUnmounted(stopRecTimer)
async function startRecording(): Promise<void> {
  if (!audioSupported.value) {
    localError.value = '当前环境不支持录音（需在 HTTPS 或桌面端）。'
    return
  }
  try {
    const stream = await navigator.mediaDevices!.getUserMedia({ audio: true })
    const MR = (window as any).MediaRecorder
    const mime = MR.isTypeSupported?.('audio/webm') ? 'audio/webm' : (MR.isTypeSupported?.('audio/mp4') ? 'audio/mp4' : '')
    const rec: any = new MR(mime ? { mimeType: mime } : undefined)
    audioChunks.value = []
    rec.ondataavailable = (e: any) => { if (e.data && e.data.size > 0) audioChunks.value.push(e.data) }
    rec.onstop = async () => {
      const blob = new Blob(audioChunks.value as BlobPart[], { type: mime || 'audio/webm' })
      try {
        const url = await blobToDataUrl(blob)
        diary.addAudio(date.value, url)
      } catch {
        localError.value = '录音保存失败'
      }
      stopRecTimer()
      recording.value = false
      mediaRecorder.value = null
      stream.getTracks().forEach(t => t.stop())
    }
    rec.start()
    mediaRecorder.value = rec
    recording.value = true
    recSeconds.value = 0
    startRecTimer()
  } catch (err: any) {
    recording.value = false
    localError.value = err?.name === 'NotAllowedError' ? '麦克风权限被拒绝，无法录音。' : '无法启动录音。'
  }
}
function stopRecording(): void {
  mediaRecorder.value?.stop()
}
function removeAudioDay(d: string): void {
  diary.removeAudio(d)
}

// ---- 拖拽排序（桌面）；移动端可用全屏浮层的「前移 / 后移」 ----
function onDragStart(d: string, i: number) {
  drag.date = d
  drag.from = i
}
function onDragOver(d: string, i: number) {
  if (drag.date === d) drag.over = i
}
function onDrop(d: string, i: number) {
  if (drag.date === d && drag.from >= 0 && drag.from !== i) diary.moveImage(d, drag.from, i)
  onDragEnd()
}
function onDragEnd() {
  drag.date = ''
  drag.from = -1
  drag.over = -1
}

// ---- 全屏查看 ----
function openViewer(d: string, i: number) {
  viewer.date = d
  viewer.index = i
  viewer.open = true
}
function closeViewer() {
  viewer.open = false
}

/** 把当前查看的照片收入手札（不直接写锚点，交由宿主按时写入） */
function sendToJournal(d: string, i: number) {
  emit('send-to-journal', { date: d, index: i })
}
function step(delta: number) {
  const total = viewerEntry.value?.images.length ?? 0
  if (total < 2) return
  viewer.index = (viewer.index + delta + total) % total
}
function shift(delta: number) {
  const to = viewer.index + delta
  if (diary.moveImage(viewer.date, viewer.index, to)) viewer.index = to
}
function removeCurrent() {
  const total = viewerEntry.value?.images.length ?? 0
  diary.removeImage(viewer.date, viewer.index)
  const left = total - 1
  if (left <= 0) closeViewer()
  else viewer.index = Math.min(viewer.index, left - 1)
}
function onViewerCaption(e: Event) {
  const input = e.target as HTMLInputElement
  diary.setImageCaption(viewer.date, viewer.index, input.value)
}

function removeImage(d: string, index: number) {
  diary.removeImage(d, index)
}

// ---- 整条（按日）日记说明：编辑孤儿 API setEntryCaption ----
const editingCaptionId = ref<string | null>(null)
const editCaptionText = ref('')
function startEditCaption(entry: PhotoEntry) {
  editingCaptionId.value = entry.id
  editCaptionText.value = entry.caption ?? ''
}
function saveCaption(entry: PhotoEntry) {
  diary.setEntryCaption(entry.date, editCaptionText.value)
  editingCaptionId.value = null
  editCaptionText.value = ''
}
function cancelEditCaption() {
  editingCaptionId.value = null
  editCaptionText.value = ''
}

// ---- 整日删除：孤儿 API removeEntry ----
function removeDay(entry: PhotoEntry) {
  diary.removeEntry(entry.id)
}

function exportBackup() {
  const json = diary.exportJson()
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `photo-diary-backup-${todayKey()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function pickImport() {
  importInput.value?.click()
}

async function onImport(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  localError.value = null
  clearPhotoDiaryMessages()
  try {
    const text = await file.text()
    const r = diary.importJson(text)
    if (r.error) localError.value = r.error
    else if (r.added === 0) localError.value = '没有新的条目可导入'
  } catch {
    localError.value = '备份文件读取失败'
  }
  input.value = ''
}
</script>

<style scoped>
.pd-panel {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  margin: var(--hf-s-md) 0;
}
.pd-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.pd-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
}
.pd-panel-sub {
  font-size: var(--hf-f-xs);
  color: #8a97ad;
}
.pd-block { margin-bottom: var(--hf-s-md); }
.pd-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: #8a97ad;
  margin-bottom: var(--hf-s-sm);
}
.pd-tip {
  font-size: var(--hf-f-xs);
  color: #6d7a90;
}
.pd-stats {
  display: flex;
  gap: var(--hf-s-sm);
}
.pd-stat {
  flex: 1;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.07);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm);
  text-align: center;
}
.pd-stat-num {
  display: block;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
}
.pd-stat-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: #8a97ad;
  margin-top: var(--hf-s-xxs);
}
.pd-upload-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pd-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: rgba(20, 26, 38, 0.6);
  color: #c6d0e0;
  font-size: var(--hf-f-sm);
}
.pd-date { width: 150px; }
.pd-caption { width: 100%; margin-bottom: var(--hf-s-sm); box-sizing: border-box; }
.pd-file {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: #8a97ad;
}
.pd-anchor-hint {
  font-size: var(--hf-f-xs);
  color: #8a97ad;
  margin: 0 0 var(--hf-s-sm);
}
.pd-anchor-hint b { color: #9fc4e8; }
.pd-date-chip {
  margin-left: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(140, 170, 220, 0.35);
  background: transparent;
  color: #9fc4e8;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.pd-date-chip.active {
  background: rgba(120, 150, 200, 0.25);
  color: #dce4f0;
}
.pd-backup {
  display: flex;
  gap: var(--hf-s-sm);
}
.pd-backup .pd-file { display: none; }
.pd-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: #aab6c9;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.pd-btn-primary {
  background: rgba(120, 150, 200, 0.2);
  border-color: rgba(140, 170, 220, 0.5);
  color: #dce4f0;
}
.pd-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.pd-danger { color: #ff9b8a; border-color: rgba(255, 155, 138, 0.35); }
.pd-pending {
  font-size: var(--hf-f-xs);
  color: #9fc4e8;
  margin: var(--hf-s-xs) 0 0;
}
.pd-notice {
  font-size: var(--hf-f-xs);
  color: #f0c040;
  margin: var(--hf-s-xs) 0 0;
}
.pd-error {
  font-size: var(--hf-f-xs);
  color: #ff9b8a;
  margin: var(--hf-s-xs) 0 0;
}
.pd-record-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pd-rec-stop {
  background: rgba(196, 106, 90, 0.18);
  border-color: rgba(196, 106, 90, 0.5);
  color: #e89a8a;
}
.pd-entry-audio-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-xs) 0 0;
  flex-wrap: wrap;
}
.pd-entry-audio {
  height: 34px;
  max-width: 260px;
}
.pd-entry {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.07);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
}
.pd-month {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: #9fc4e8;
  margin: var(--hf-s-md) 0 var(--hf-s-xs);
  padding-bottom: var(--hf-s-xs);
  border-bottom: 1px solid rgba(140, 160, 190, 0.12);
  letter-spacing: 0.5px;
}
.pd-month:first-child { margin-top: 0; }
.pd-entry-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-xs);
}
.pd-entry-actions {
  display: flex;
  gap: var(--hf-s-xs);
  margin-left: auto;
}
.pd-mini {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.pd-ghost {
  background: transparent;
  color: #8a97ad;
  border-color: rgba(140, 160, 190, 0.18);
}
.pd-entry-cap-edit {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
  margin: 0 0 var(--hf-s-sm);
}
.pd-entry-cap-edit .pd-caption { margin-bottom: 0; }
.pd-entry-date {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #9fc4e8;
}
.pd-entry-count {
  font-size: var(--hf-f-xs);
  color: #7a879c;
}
.pd-entry-caption {
  font-size: var(--hf-f-xs);
  color: #aab6c9;
  margin: 0 0 var(--hf-s-sm);
}
.pd-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
  gap: var(--hf-s-sm);
}
.pd-img-wrap {
  position: relative;
  border-radius: var(--hf-r-sm);
  overflow: hidden;
  background: rgba(255, 255, 255, 0.03);
  cursor: grab;
}
.pd-img-wrap.is-dragging { opacity: 0.45; }
.pd-img-wrap.is-drop-target { outline: 2px solid rgba(140, 190, 255, 0.8); outline-offset: -2px; }
.pd-img {
  width: 100%;
  height: 90px;
  object-fit: cover;
  display: block;
  cursor: zoom-in;
}
.pd-img-order {
  position: absolute;
  left: 4px;
  bottom: 4px;
  min-width: 16px;
  padding: 0 var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(0, 0, 0, 0.55);
  color: #e6ecf6;
  font-size: var(--hf-f-micro);
  text-align: center;
}
.pd-img-caption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  margin: 0;
  padding: var(--hf-s-xxs) var(--hf-s-xs) var(--hf-s-xxs) var(--hf-s-2xl);
  font-size: var(--hf-f-micro);
  color: #e6ecf6;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.72), transparent);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
}
.pd-img-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;

  position: absolute;
  top: 4px;
  right: 4px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  font-size: var(--hf-f-base);
  line-height: 1;
  cursor: pointer;

  min-height: 24px;
  min-width: 24px;
}
.pd-hint {
  font-size: var(--hf-f-xs);
  color: #7a879c;
  margin: var(--hf-s-sm) 0 0;
}
.pd-viewer {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-overlay) + 1000);
  background: rgba(8, 10, 14, 0.92);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-2xl);
  /* 移动端避让系统栏，桌面 env=0 渲染不变 */
  padding-top: calc(24px + env(safe-area-inset-top, 0px));
  padding-bottom: calc(24px + env(safe-area-inset-bottom, 0px));
}
.pd-viewer-img {
  max-width: min(92vw, 1100px);
  max-height: 68vh;
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(255, 255, 255, 0.16);
  object-fit: contain;
}
.pd-viewer-bar {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  justify-content: center;
  color: #c6d0e0;
  font-size: var(--hf-f-sm);
}
.pd-viewer-idx { color: #7a879c; }
.pd-viewer-cap-row { width: min(92vw, 720px); }
.pd-viewer-cap-input { width: 100%; box-sizing: border-box; }

.pd-mode-bar {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.pd-mode {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: #aab6c9;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.pd-mode.active {
  background: rgba(120, 150, 200, 0.22);
  border-color: rgba(140, 170, 220, 0.5);
  color: #dce4f0;
}
.pd-corridor {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: var(--hf-s-xs);
}
.pd-corridor-item {
  border-radius: var(--hf-r-sm);
  overflow: hidden;
  cursor: zoom-in;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
}
.pd-corridor-item .pd-img {
  height: 84px;
}
.pd-album-select {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: rgba(20, 26, 38, 0.6);
  color: #c6d0e0;
  font-size: var(--hf-f-xs);
  max-width: 120px;
}
.pd-album-new {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.pd-album-new .pd-caption { margin-bottom: 0; }
.pd-album-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: var(--hf-s-sm);
}
.pd-album-card {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.07);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  border-radius: var(--hf-r-md);
  overflow: hidden;
  cursor: pointer;
}
.pd-album-cover {
  position: relative;
  width: 100%;
  height: 96px;
  background: rgba(255, 255, 255, 0.03);
  display: flex;
  align-items: center;
  justify-content: center;
}
.pd-album-cover .pd-img {
  width: 100%;
  height: 96px;
}
.pd-album-cover-empty {
  font-size: var(--hf-f-2xl);
  opacity: 0.5;
}
.pd-album-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--hf-s-sm) var(--hf-s-sm);
}
.pd-album-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pd-album-count {
  font-size: var(--hf-f-xs);
  color: #7a879c;
  margin-left: var(--hf-s-xs);
}
.pd-album-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-sm);
}
.pd-album-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
}
.pd-album-rename-input {
  width: 140px;
  margin-bottom: 0;
}
.pd-cover {
  background: rgba(240, 200, 80, 0.18);
  border-color: rgba(240, 200, 80, 0.5);
  color: #f0d27a;
}
.pd-cover-clear {
  background: rgba(140, 160, 190, 0.16);
  border-color: rgba(140, 160, 190, 0.4);
  color: #aab6c9;
}

/* ---- 日历视图（连续记录 / 月历 / 热力 / 那年今日） ---- */
.pd-streak {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.pd-streak-item {
  flex: 1;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm);
  text-align: center;
}
.pd-streak-num {
  display: block;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: #9fc4e8;
}
.pd-streak-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: #8a97ad;
  margin-top: var(--hf-s-xxs);
}
.pd-cal-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.pd-cal-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
  min-width: 96px;
  text-align: center;
}
.pd-cal-weekdays,
.pd-cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--hf-s-xs);
}
.pd-cal-weekdays { margin-bottom: var(--hf-s-xs); }
.pd-cal-weekdays span {
  text-align: center;
  font-size: var(--hf-f-xs);
  color: #7a879c;
}
.pd-cal-cell {
  position: relative;
  aspect-ratio: 1;
  padding: 0;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.03);
  overflow: hidden;
  cursor: default;
}
.pd-cal-cell.is-out { opacity: 0.35; }
.pd-cal-cell.has-photo { cursor: zoom-in; border-color: rgba(140, 170, 220, 0.35); }
.pd-cal-cell.is-today { outline: 1px solid rgba(159, 196, 232, 0.7); outline-offset: -1px; }
.pd-cal-day {
  position: absolute;
  top: 2px;
  left: 4px;
  z-index: calc(var(--hf-z-raised) + 1);
  font-size: var(--hf-f-micro);
  color: #c6d0e0;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
}
.pd-cal-thumb {
  width: 100%;
  height: 100%;
}
.pd-cal-count {
  position: absolute;
  right: 3px;
  bottom: 3px;
  z-index: calc(var(--hf-z-raised) + 1);
  min-width: 14px;
  padding: 0 var(--hf-s-xxs);
  border-radius: var(--hf-r-xs);
  background: rgba(0, 0, 0, 0.6);
  color: #e6ecf6;
  font-size: var(--hf-f-micro);
  text-align: center;
}
.pd-cal-tip { margin-top: var(--hf-s-sm); }
.pd-heat-block { margin-top: var(--hf-s-md); }
.pd-heat-wrap { overflow-x: auto; padding-bottom: var(--hf-s-xs); }
.pd-heat-labels {
  position: relative;
  height: 14px;
}
.pd-heat-month {
  position: absolute;
  top: 0;
  font-size: var(--hf-f-micro);
  color: #7a879c;
}
.pd-heat-grid {
  display: flex;
  gap: var(--hf-s-xxs);
}
.pd-heat-col {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.pd-heat-cell {
  display: block;
  width: 11px;
  height: 11px;
  border-radius: var(--hf-r-hair);
}
.pd-heat-cell.lv-0 { background: rgba(255, 255, 255, 0.05); }
.pd-heat-cell.lv-1 { background: rgba(120, 150, 200, 0.3); }
.pd-heat-cell.lv-2 { background: rgba(120, 150, 200, 0.5); }
.pd-heat-cell.lv-3 { background: rgba(140, 175, 225, 0.7); }
.pd-heat-cell.lv-4 { background: rgba(159, 196, 232, 0.95); }
.pd-heat-cell.future { opacity: 0.25; }
.pd-heat-legend {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-micro);
  color: #7a879c;
}
.pd-heat-legend .pd-heat-cell { width: 12px; height: 12px; }
.pd-otd { margin-top: var(--hf-s-md); }
.pd-otd-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: var(--hf-s-sm);
}
.pd-otd-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
  color: #aab6c9;
  font-size: var(--hf-f-xs);
  text-align: left;
  cursor: zoom-in;
}
.pd-otd-thumb {
  width: 100%;
  height: 72px;
}
.pd-otd-meta { color: #9fc4e8; }
.pd-otd-cap {
  color: #8a97ad;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pd-map {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.pd-map-detail {
  border: 1px solid rgba(255, 255, 255, 0.07);
  background: rgba(255, 255, 255, 0.03);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm);
}
.pd-map-detail-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.pd-map-detail-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
}
.pd-map-detail-meta {
  font-size: var(--hf-f-xs);
  color: #8a97ad;
}
.pd-map-strip {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}
.pd-map-thumb {
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: var(--hf-r-sm);
  background: none;
  cursor: pointer;
  overflow: hidden;
  width: 72px;
  height: 72px;
}
.pd-map-thumb .pd-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

@media (max-width: 640px) {
  .pd-upload-row { gap: var(--hf-s-xs); }
  .pd-date { width: 130px; }
  .pd-viewer-img { max-height: 52vh; }
  .pd-viewer-bar { gap: var(--hf-s-xs); font-size: var(--hf-f-xs); }
}
</style>
