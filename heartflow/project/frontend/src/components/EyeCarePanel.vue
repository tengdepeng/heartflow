<template>
  <section class="ec-panel" aria-label="护眼模式">
    <div class="hf-panel-head ec-panel-head">
      <span class="hf-panel-title ec-panel-title">👁 护眼模式</span>
      <span class="hf-panel-sub ec-panel-sub">蓝光过滤 · 灰度 · 亮度遮罩</span>
      <span class="hf-panel-status ec-status" :class="{ on: enabled }">{{ enabled ? '已开启' : '已关闭' }}</span>
    </div>

    <div class="ec-block">
      <span class="ec-block-label">预设组合</span>
      <div class="ec-row ec-wrap">
        <button
          v-for="p in EYE_PRESETS"
          :key="p.id"
          class="ec-chip"
          @click="applyPreset(p.id)"
        >
          <span class="ec-chip-icon">{{ p.icon }}</span>{{ p.label }}
        </button>
      </div>
      <div class="ec-row">
        <button class="hf-btn hf-btn--primary" @click="toggleEnabled()">
          {{ enabled ? '关闭护眼' : '开启护眼' }}
        </button>
        <button class="hf-btn" @click="reset()">重置</button>
      </div>
    </div>

    <div class="ec-block">
      <span class="ec-block-label">微调</span>
      <div class="ec-slider-row">
        <span class="ec-slider-label">蓝光过滤</span>
        <input type="range" min="0" max="100" :value="blueLight" @input="onBlueLight" />
        <span class="ec-slider-val">{{ blueLight }}</span>
      </div>
      <div class="ec-slider-row">
        <span class="ec-slider-label">灰度</span>
        <input type="range" min="0" max="100" :value="grayscale" @input="onGrayscale" />
        <span class="ec-slider-val">{{ grayscale }}</span>
      </div>
      <div class="ec-slider-row">
        <span class="ec-slider-label">亮度遮罩</span>
        <input type="range" min="0" max="80" :value="brightness" @input="onBrightness" />
        <span class="ec-slider-val">{{ brightness }}</span>
      </div>
    </div>

    <div class="ec-block">
      <span class="ec-block-label">定时启停（自定义时间窗口）</span>
      <div class="ec-row ec-wrap">
        <label class="ec-check">
          <input type="checkbox" :checked="scheduleEnabled" @change="onSchedEnabled" />
          启用定时
        </label>
        <span class="ec-slider-label">起</span>
        <input type="time" :value="scheduleStart" @input="onSchedStart" />
        <span class="ec-slider-label">止</span>
        <input type="time" :value="scheduleEnd" @input="onSchedEnd" />
      </div>
      <p class="ec-hint">
        窗口内自动开启护眼（本地计算，不联网，守宪法第1条本地私有）。例如 22:00–07:00
        覆盖夜间；跨午夜窗口自动识别。护眼强度由上方微调决定。
      </p>
    </div>

    <div class="ec-block">
      <span class="ec-block-label">临时暂停与排除房间</span>
      <div class="ec-row ec-wrap">
        <button
          v-for="m in PAUSE_OPTIONS"
          :key="m"
          type="button"
          class="ec-chip"
          :data-test="'ec-pause-' + m"
          @click="pauseEyeCare(m)"
        >暂停 {{ m }} 分钟</button>
        <button
          v-if="pausedUntil > Date.now()"
          type="button"
          class="ec-chip"
          data-test="ec-resume"
          @click="resumeEyeCare()"
        >立即恢复</button>
        <span v-if="pausedUntil > Date.now()" class="ec-status" data-test="ec-paused">暂停中</span>
      </div>
      <div class="ec-row ec-wrap ec-pause-add">
        <select v-model="roomToExclude" class="ec-room-select" data-test="ec-room-select" aria-label="选择排除护眼的房间">
          <option value="">选择要排除的房间…</option>
          <option v-for="r in allRooms" :key="r.id" :value="r.id">{{ r.name }}（{{ r.id }}）</option>
        </select>
        <button
          type="button"
          class="hf-btn hf-btn--sm"
          data-test="ec-exclude-add"
          :disabled="!roomToExclude || excludeRooms.includes(roomToExclude)"
          @click="addExcludedRoom"
        >加入排除</button>
      </div>
      <div v-if="excludeRooms.length" class="ec-row ec-wrap ec-exclude-list">
        <button
          v-for="id in excludeRooms"
          :key="id"
          type="button"
          class="ec-chip"
          :data-test="'ec-exclude-' + id"
          :title="'点击移出排除清单：' + roomName(id)"
          @click="toggleExcludedRoom(id)"
        >{{ roomName(id) }} ✕</button>
      </div>
      <p class="ec-hint">
        暂停期间定时调度不会覆盖状态，到期自动恢复；排除房间内不叠加护眼层。
        这是应用内场景等价，不是系统级色温或应用白名单（需 Android 权限，不触碰）。
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useEyeCare, EYE_PRESETS } from '../modules/guard/eye-care'
import { getAllRooms } from '../engine/room-graph'

const PAUSE_OPTIONS = [15, 30, 60]
const allRooms = getAllRooms()

const {
  enabled,
  blueLight,
  grayscale,
  brightness,
  scheduleEnabled,
  scheduleStart,
  scheduleEnd,
  pausedUntil,
  excludeRooms,
  load,
  toggleEnabled,
  setBlueLight,
  setGrayscale,
  setBrightness,
  applyPreset,
  reset,
  setScheduleEnabled,
  setScheduleStart,
  setScheduleEnd,
  pauseEyeCare,
  resumeEyeCare,
  toggleExcludedRoom,
} = useEyeCare()

const roomToExclude = ref('')

onMounted(() => load())

function roomName(id: string): string {
  return allRooms.find(r => r.id === id)?.name ?? id
}
function addExcludedRoom() {
  if (!roomToExclude.value) return
  toggleExcludedRoom(roomToExclude.value)
  roomToExclude.value = ''
}

function onBlueLight(e: Event) {
  setBlueLight(Number((e.target as HTMLInputElement).value))
}
function onGrayscale(e: Event) {
  setGrayscale(Number((e.target as HTMLInputElement).value))
}
function onBrightness(e: Event) {
  setBrightness(Number((e.target as HTMLInputElement).value))
}
function onSchedEnabled(e: Event) {
  setScheduleEnabled((e.target as HTMLInputElement).checked)
}
function onSchedStart(e: Event) {
  setScheduleStart((e.target as HTMLInputElement).value)
}
function onSchedEnd(e: Event) {
  setScheduleEnd((e.target as HTMLInputElement).value)
}
</script>

<style scoped>
.ec-panel {
  margin: var(--hf-s-xl) auto 0;
  max-width: 720px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid var(--border);
}
.ec-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.ec-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-high);
}
.ec-panel-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.ec-status {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--text-primary-rgb), 0.08);
  color: var(--text-dim);
}
.ec-status.on {
  background: rgba(var(--success-rgb), 0.15);
  color: var(--success);
}
.ec-block {
  padding: var(--hf-s-md) 0;
  border-top: 1px dashed var(--border);
}
.ec-block:first-of-type {
  border-top: none;
}
.ec-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--text-medium);
  margin-bottom: var(--hf-s-sm);
}
.ec-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ec-wrap {
  flex-wrap: wrap;
}
.ec-chip {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.ec-chip:hover {
  border-color: var(--accent);
  color: var(--text-high);
}
.ec-chip-icon {
  margin-right: var(--hf-s-xs);
}
.ec-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.ec-btn:hover {
  border-color: var(--accent);
  color: var(--text-high);
}
.ec-btn-primary {
  background: var(--w2-ec-primary-bg, rgba(var(--accent-rgb), 0.6));
  border-color: var(--accent);
  color: var(--hf-white);
  font-weight: var(--hf-fw-semibold);
}
.ec-btn-primary:hover {
  color: var(--bg);
  opacity: 0.9;
}
.ec-slider-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-xs) 0;
}
.ec-slider-label {
  flex: 0 0 88px;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.ec-slider-row input[type='range'] {
  flex: 1;
  accent-color: var(--accent);
}
.ec-slider-val {
  flex: 0 0 34px;
  text-align: right;
  font-size: var(--hf-f-sm);
  color: var(--text-high);
  font-variant-numeric: tabular-nums;
}
/* 定时启停块样式 */
.ec-check {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  cursor: pointer;
}
.ec-check input[type='checkbox'] {
  accent-color: var(--accent);
  width: 16px;
  height: 16px;
  margin: 0;
  cursor: pointer;
}
.ec-row input[type='time'] {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--text-high);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.ec-pause-add, .ec-exclude-list { margin-top: var(--hf-s-sm); }
.ec-room-select {
  flex: 1;
  min-width: 160px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--text-high);
  font-size: var(--hf-f-xs);
}
.ec-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xxs);
  line-height: 1.6;
  color: var(--text-dim);
}
@media (prefers-reduced-motion: reduce) {
  .ec-chip,
  .ec-btn {
    transition: none;
  }
}

/* W2 guard 路由浅底对比度收编：浅底主按钮实为深靛底，文字须翻浅；深底 base 不动。 */
[data-bg="light"] .ec-btn-primary { --w2-ec-primary-bg: var(--accent); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.95); }
</style>
