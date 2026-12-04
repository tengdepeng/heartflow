<template>
  <div class="ptv" data-test="travel-panel">
    <label class="ptv-toggle">
      <input type="checkbox" data-test="ptv-toggle" :checked="settings.enabled" @change="onToggle" />
      按地点整理旅行相册
    </label>
    <p v-if="!settings.enabled" class="ptv-hint">
      默认关闭。开启后可给每天的日记指派地图地点或自定义坐标，按地点聚成旅行相册（不复制照片、不联网）。
    </p>

    <div v-else class="ptv-body">
      <div class="ptv-form">
        <label>
          日记日期
          <select v-model="selectedDate" data-test="ptv-date">
            <option value="">选择有照片的日期</option>
            <option v-for="d in dates" :key="d" :value="d">{{ d }}</option>
          </select>
        </label>
        <label>
          地图地点
          <select v-model="selectedPlace" data-test="ptv-place">
            <option value="">自定义坐标</option>
            <option v-for="p in places" :key="p.id" :value="p.id">{{ p.name }}{{ p.city ? ' · ' + p.city : '' }}</option>
          </select>
        </label>
        <template v-if="!selectedPlace">
          <label>
            地点名
            <input v-model="customName" type="text" data-test="ptv-name" placeholder="如：西湖" />
          </label>
          <label>
            经度
            <input v-model="customLng" type="number" step="0.0001" data-test="ptv-lng" placeholder="120.15" />
          </label>
          <label>
            纬度
            <input v-model="customLat" type="number" step="0.0001" data-test="ptv-lat" placeholder="30.25" />
          </label>
        </template>
        <div class="ptv-actions">
          <button class="pd-btn pd-mini" data-test="ptv-assign" @click="onAssign">指派地点</button>
          <button class="pd-btn pd-mini pd-ghost" data-test="ptv-clear" @click="onClear">清除地点</button>
          <span class="ptv-report" data-test="ptv-report">{{ report }}</span>
        </div>
      </div>

      <div v-if="albums.length" class="ptv-albums">
        <div v-for="album in albums" :key="album.key" class="ptv-album" data-test="ptv-album">
          <div class="ptv-album-head">
            <strong data-test="ptv-album-name">{{ album.name }}</strong>
            <span class="ptv-album-meta">{{ album.entries.length }} 天 · {{ album.photoCount }} 张</span>
          </div>
          <div class="ptv-cover-row" v-if="album.cover">
            <button
              class="ptv-cover"
              type="button"
              :data-test="`ptv-open-${album.cover.date}`"
              :aria-label="`查看 ${album.name} ${album.cover.date} 的照片`"
              @click="emit('open', { date: album.cover.date, index: album.cover.index })"
            >
              <img :src="album.cover.thumb" alt="" />
            </button>
            <span class="ptv-dates">{{ album.entries.map(e => e.date).join('、') }}</span>
          </div>
        </div>
      </div>
      <p v-else class="ptv-hint" data-test="ptv-empty">还没有带地点的照片。指派后这里会自动聚成旅行相册。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import { usePhotoDiary } from '../modules/anchor/photo-diary'
import { useMap } from '../modules/map/map'
import {
  loadPhotoTravel,
  setPhotoTravelEnabled,
  groupTravelAlbums,
  syncTravelLocationToIndex,
  type PhotoTravelData,
} from '../modules/anchor/photo-travel'
import { normalizePhotoLocation } from '../modules/anchor/photo-location'

const props = defineProps<{
  entries: PhotoEntry[]
}>()

const emit = defineEmits<{
  (e: 'open', payload: { date: string; index: number }): void
}>()

const diary = usePhotoDiary()
const { places, load: loadPlaces } = useMap()
loadPlaces()

const settings = ref<PhotoTravelData>(loadPhotoTravel())
const selectedDate = ref('')
const selectedPlace = ref('')
const customName = ref('')
const customLng = ref('')
const customLat = ref('')
const report = ref('')

const dates = computed(() => props.entries.map(e => e.date).sort((a, b) => b.localeCompare(a)))
const albums = computed(() => groupTravelAlbums(props.entries, places.value))

function onToggle(e: Event): void {
  settings.value = setPhotoTravelEnabled((e.target as HTMLInputElement).checked)
  report.value = ''
}

function onAssign(): void {
  report.value = ''
  if (!selectedDate.value) {
    report.value = '请先选择日期。'
    return
  }
  const place = places.value.find(p => p.id === selectedPlace.value)
  const patch = place
    ? {
      locationId: place.id,
      locationName: place.name,
      latlng: typeof place.lng === 'number' && typeof place.lat === 'number'
        ? { lng: place.lng, lat: place.lat }
        : undefined,
    }
    : {
      locationName: customName.value,
      latlng: {
        lng: Number(customLng.value),
        lat: Number(customLat.value),
      },
    }
  const normalized = normalizePhotoLocation(patch)
  if (!normalized) {
    report.value = place ? '地图地点缺少可用字段。' : '自定义地点需填写名称与合法经纬度。'
    return
  }
  if (!place && (!customLng.value.trim() || !customLat.value.trim())) {
    report.value = '自定义地点需填写名称与合法经纬度。'
    return
  }
  const entry = props.entries.find(e => e.date === selectedDate.value)
  if (!entry) {
    report.value = '当天没有照片。'
    return
  }
  if (!diary.assignPhotoLocation(selectedDate.value, normalized)) {
    report.value = '保存失败，请检查本地存储空间。'
    return
  }
  syncTravelLocationToIndex(entry, places.value, normalized)
  report.value = `已指派：${selectedPlace.value ? (place?.name ?? selectedPlace.value) : customName.value}`
}

function onClear(): void {
  report.value = ''
  if (!selectedDate.value) {
    report.value = '请先选择日期。'
    return
  }
  const entry = props.entries.find(e => e.date === selectedDate.value)
  if (!entry || !diary.assignPhotoLocation(selectedDate.value, {})) {
    report.value = '清除失败，当天没有可修改的照片。'
    return
  }
  syncTravelLocationToIndex(entry, places.value, undefined)
  report.value = '已清除地点。'
}
</script>

<style scoped>
.ptv { margin-top: 14px; }
.ptv-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.ptv-toggle input { accent-color: var(--accent, #7dd3c0); }
.ptv-hint { margin: 6px 0 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.ptv-body { margin-top: 10px; }
.ptv-form { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; }
.ptv-form label { display: inline-flex; flex-direction: column; gap: 4px; font-size: 0.72rem; color: var(--text-secondary, #8b8d9a); }
.ptv-form select, .ptv-form input {
  min-width: 118px;
  padding: 4px 6px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.3));
  border-radius: 6px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.06));
  color: var(--text-primary, inherit);
  font-size: 0.76rem;
}
.ptv-actions { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ptv-report { font-size: 0.72rem; color: var(--accent-text, var(--accent, #7dd3c0)); }
.ptv-albums { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; margin-top: 14px; }
.ptv-album {
  padding: 10px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.24));
  border-radius: 10px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.05));
}
.ptv-album-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.ptv-album-head strong { font-size: 0.82rem; }
.ptv-album-meta { font-size: 0.7rem; color: var(--text-secondary, #8b8d9a); }
.ptv-cover-row { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
.ptv-cover {
  width: 64px; height: 64px; padding: 0;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.3));
  border-radius: 8px; overflow: hidden; cursor: pointer; background: transparent;
}
.ptv-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ptv-dates { font-size: 0.7rem; line-height: 1.5; color: var(--text-secondary, #8b8d9a); word-break: break-all; }
</style>
