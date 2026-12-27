<template>
  <section class="si-panel" aria-label="传感器感知">
    <div class="hf-panel-head si-panel-head">
      <span class="hf-panel-title si-panel-title">📡 传感器感知</span>
      <span class="hf-panel-sub si-panel-sub">设备感知 · 异常预警</span>
    </div>

    <!-- 检测 -->
    <div class="si-block">
      <div class="si-row">
        <button class="hf-btn hf-btn--primary" @click="runDetect" :disabled="detecting">
          {{ detecting ? '检测中…' : '检测设备传感器' }}
        </button>
        <span class="si-hint">{{ availableCount }} / {{ sensorStatuses.length }} 项可用</span>
      </div>
    </div>

    <!-- 传感器状态 -->
    <div class="si-block">
      <span class="si-block-label">传感器状态</span>
      <ul class="si-list">
        <li v-for="s in sensorStatuses" :key="s.sensorType" class="si-item" :class="{ on: s.available }">
          <span class="si-icon">{{ sensorIcon(s.sensorType) }}</span>
          <span class="si-name">{{ sensorLabel(s.sensorType) }}</span>
          <span class="si-state">{{ s.available ? '可用' : '不可用' }}</span>
          <span class="si-count">{{ s.readingCount }} 次读数</span>
        </li>
      </ul>
    </div>

    <!-- 实时姿态（AR 姿态闭环）：借鉴 AR星座 GPS+陀螺仪朝向，纯本地读取 -->
    <div class="si-block">
      <span class="si-block-label">实时姿态（朝向 / 俯仰 / 横滚）</span>
      <div class="si-row">
        <button class="hf-btn" @click="toggleOrientation">
          {{ orientationOn ? '停止姿态感知' : '开启姿态感知' }}
        </button>
        <span class="si-hint">{{ orientationHint }}</span>
      </div>
      <div v-if="pose" class="si-pose-grid" aria-live="polite">
        <div class="si-pose-cell">
          <span class="si-pose-k">朝向</span>
          <span class="si-pose-v">{{ pose.heading.toFixed(0) }}° {{ headingLabel(pose.heading) }}</span>
        </div>
        <div class="si-pose-cell">
          <span class="si-pose-k">俯仰</span>
          <span class="si-pose-v">{{ pose.pitch.toFixed(0) }}°</span>
        </div>
        <div class="si-pose-cell">
          <span class="si-pose-k">横滚</span>
          <span class="si-pose-v">{{ pose.roll.toFixed(0) }}°</span>
        </div>
      </div>
    </div>

    <!-- 读数录入 -->
    <div class="si-block">
      <span class="si-block-label">录入读数（异常自动预警）</span>
      <div class="si-row">
        <select v-model="readType" class="si-select">
          <option v-for="t in SENSOR_TYPES" :key="t" :value="t">{{ sensorLabel(t) }}</option>
        </select>
        <input v-model="readValue" type="number" class="si-input" placeholder="数值" />
        <input v-model="readUnit" class="si-input si-input-sm" placeholder="单位" />
        <button class="hf-btn" @click="submitReading">录入</button>
      </div>
      <p class="si-hint">心率 40–180 外、电量低于 10%、加速度超 20 将触发安全警报</p>
    </div>

    <!-- 安全警报 -->
    <div class="si-block">
      <span class="si-block-label">安全警报 · {{ activeAlerts.length }}</span>
      <ul v-if="activeAlerts.length" class="si-alerts">
        <li v-for="a in activeAlerts" :key="a.id" class="si-alert" :class="`si-lv-${a.severity}`">
          <div class="si-alert-head">
            <strong>{{ a.title }}</strong>
            <span class="si-alert-sev">{{ severityLabel(a.severity) }}</span>
          </div>
          <p class="si-alert-desc">{{ a.description }}</p>
          <button class="hf-btn hf-btn--sm" @click="resolve(a.id)">标记已处理</button>
        </li>
      </ul>
      <p v-else class="si-empty">暂无待处理警报</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue'
import { useSensorIntegration } from '../modules/safety'
import { subscribeDevicePose, headingLabel } from '../modules/safety/device-orientation'
import type { SensorType, SafetyAlert, IDevicePose } from '../modules/safety'

const s = useSensorIntegration()

const SENSOR_TYPES: SensorType[] = ['accelerometer', 'gyroscope', 'heart_rate', 'location', 'battery', 'network']

const SENSOR_META: Record<SensorType, { icon: string; label: string }> = {
  accelerometer: { icon: '🏃', label: '加速度计' },
  gyroscope: { icon: '🧭', label: '陀螺仪' },
  heart_rate: { icon: '💗', label: '心率' },
  location: { icon: '📍', label: '定位' },
  battery: { icon: '🔋', label: '电量' },
  network: { icon: '📶', label: '网络' },
}

const SEVERITY_META: Record<SafetyAlert['severity'], { label: string }> = {
  critical: { label: '严重' },
  high: { label: '高危' },
  medium: { label: '中危' },
  low: { label: '低危' },
}

const detecting = ref(false)
const readType = ref<SensorType>('heart_rate')
const readValue = ref('')
const readUnit = ref('bpm')

const sensorStatuses = computed(() => s.sensorStatuses.value)
const activeAlerts = computed(() => s.activeAlerts.value)
const availableCount = computed(() => s.availableSensors.value.length)

// 实时姿态：用户手动开启才订阅，停止/卸载即移除监听（零常驻、零联网）
const pose = ref<IDevicePose | null>(null)
const orientationOn = ref(false)
const orientationHint = ref('纯本地读取，不上传、不写库')
let stopOrientation: (() => void) | null = null

function toggleOrientation() {
  if (orientationOn.value) {
    stopOrientation?.()
    stopOrientation = null
    orientationOn.value = false
    pose.value = null
    orientationHint.value = '已停止姿态感知'
    return
  }
  stopOrientation = subscribeDevicePose(
    (p) => {
      pose.value = p
      orientationHint.value = '感应中…（纯本地）'
    },
    {
      onUnsupported: () => {
        orientationOn.value = false
        orientationHint.value = '当前设备/环境不支持方向传感器'
      },
    },
  )
  orientationOn.value = true
  orientationHint.value = '等待方向传感器数据…（纯本地）'
}

onUnmounted(() => {
  stopOrientation?.()
  stopOrientation = null
})

async function runDetect() {
  detecting.value = true
  try {
    await s.detectSensors()
  } finally {
    detecting.value = false
  }
}

function submitReading() {
  const v = Number(readValue.value)
  if (!Number.isFinite(v)) return
  s.recordReading({
    sensorType: readType.value,
    timestamp: new Date().toISOString(),
    value: v,
    unit: readUnit.value.trim() || '-',
    accuracy: 1,
  })
  readValue.value = ''
}

function resolve(id: string) {
  s.resolveAlert(id, '用户确认已处理')
}

function sensorIcon(t: SensorType) {
  return SENSOR_META[t]?.icon ?? '📟'
}

function sensorLabel(t: SensorType) {
  return SENSOR_META[t]?.label ?? t
}

function severityLabel(sev: SafetyAlert['severity']) {
  return SEVERITY_META[sev]?.label ?? sev
}
</script>

<style scoped>
.si-panel {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  backdrop-filter: blur(10px);
}
.si-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.si-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(240, 242, 255, 0.92);
}
.si-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
.si-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
}
.si-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.si-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.si-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
  color: rgba(240, 242, 255, 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: transform calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base);
}
.si-btn:hover {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.09);
}
.si-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.si-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  color: var(--success);
}
.si-btn-sm {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);

  min-height: var(--hf-ctrl-mini);
}
.si-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.si-select,
.si-input {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  color: rgba(240, 242, 255, 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.si-input {
  width: 110px;
}
.si-input-sm {
  width: 64px;
}
.si-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.si-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.025);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  font-size: var(--hf-f-xs);
}
.si-icon {
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
  flex: none;
}
.si-name {
  flex: 1;
  color: rgba(240, 242, 255, 0.85);
}
.si-state {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.si-item.on .si-state {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.si-count {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.si-alerts {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.si-alert {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.025);
}
.si-alert-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: rgba(240, 242, 255, 0.9);
}
.si-alert-sev {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
}
.si-lv-critical .si-alert-sev { background: rgba(224, 122, 106, 0.22); color: #e07a6a; }
.si-lv-high .si-alert-sev { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.18); color: var(--warning); }
.si-lv-medium .si-alert-sev { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18); color: #b8c4a0; }
.si-lv-low .si-alert-sev { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08); color: var(--text-low); }
.si-alert-desc {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.si-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}

/* 实时姿态读数（朝向 / 俯仰 / 横滚） */
.si-pose-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--hf-s-sm);
}
.si-pose-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
}
.si-pose-k {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
  letter-spacing: 1px;
}
.si-pose-v {
  font-size: var(--hf-f-sm);
  color: rgba(240, 242, 255, 0.92);
  font-variant-numeric: tabular-nums;
}
[data-bg="light"] .si-pose-v { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }

/* W2 guard 路由浅底对比度收编：深底 base 逐字节不动，仅加浅底后代覆写。 */
[data-bg="light"] .si-btn,
[data-bg="light"] .si-name,
[data-bg="light"] .si-item.on .si-state { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
</style>
