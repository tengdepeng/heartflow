<template>
  <div class="cross-device-panel">
    <!-- 开启跨端接续 -->
    <div class="sub-card-section">
      <h5 class="sub-card-section-title">跨端接续</h5>
      <p class="setting-hint">
        在不同设备间安全接管同一份数据。源端生成令牌/二维码，目标端输入令牌配对，
        端到端把数据从一方接续到另一方（本地接管，不经任何服务器）。
      </p>
      <label class="setting-row">
        <span>启用跨端接续</span>
        <label class="toggle">
          <input type="checkbox" v-model="enabled" />
          <span class="toggle-slider" />
        </label>
      </label>
      <label class="setting-row">
        <span>会话有效期（分钟）</span>
        <input
          class="guard-input"
          type="number"
          min="1"
          max="120"
          :value="config.sessionTTLMinutes"
          @change="onTtlChange"
        />
      </label>
    </div>

    <!-- 源端：创建接续会话 -->
    <div class="sub-card-section">
      <h5 class="sub-card-section-title">发起接续（源端）</h5>
      <div class="cd-room-row">
        <label class="cd-field">
          <span>当前房间</span>
          <input class="guard-input" v-model="currentRoom" placeholder="如：home-space" />
        </label>
        <label class="cd-field">
          <span>当前路由</span>
          <input class="guard-input" v-model="currentRoute" placeholder="如：/home-space" />
        </label>
      </div>
      <button class="guard-btn" @click="startSession" :disabled="!enabled">
        {{ activeSession ? '接续进行中…' : '生成接续令牌' }}
      </button>

      <!-- 等待配对 / 传输中 -->
      <div v-if="activeSession" class="cd-active">
        <div class="cd-token-box">
          <span class="cd-token-label">接续令牌</span>
          <span class="cd-token">{{ cd.formatToken(activeSession.token) }}</span>
          <button class="guard-del" @click="cancelActive" title="取消接续"><UiIcon name="close" /></button>
        </div>
        <div class="cd-qr-data">
          <p class="setting-hint">用目标端扫码即可配对（仅含令牌/设备/房间，零外网）：</p>
          <QrCode :value="qrData" :size="168" aria-label="接续二维码" />
        </div>
        <div class="cd-progress">
          <div class="cd-progress-bar" :style="{ width: progress + '%' }"></div>
        </div>
        <p class="cd-status">{{ statusText }}</p>
        <p class="cd-remaining" v-if="remaining > 0">剩余 {{ remainingText }}</p>
      </div>
    </div>

    <!-- 目标端：配对 + 恢复 -->
    <div class="sub-card-section">
      <h5 class="sub-card-section-title">接收接续（目标端）</h5>
      <div class="cd-pair-row">
        <input
          class="guard-input"
          v-model="inputToken"
          placeholder="输入源端令牌"
          :disabled="!enabled"
        />
        <button class="guard-btn" @click="pair" :disabled="!enabled || !inputToken.trim()">
          配对
        </button>
      </div>
      <p v-if="pairError" class="cd-error">{{ pairError }}</p>
    </div>

    <!-- 本地快照（文件接续，零网络） -->
    <div class="sub-card-section">
      <h5 class="sub-card-section-title">本地快照（文件接续）</h5>
      <p class="setting-hint">
        不经令牌配对、也不经任何服务器：把当前设备完整数据导出为一个本地文件，
        在另一台设备导入即完成接续（本地私有，符合宪法第1条）。导入将覆盖本机当前数据。
      </p>
      <div class="cd-room-row">
        <button class="guard-btn" type="button" @click="exportLocal" :disabled="!enabled">
          导出快照文件
        </button>
        <label class="guard-btn guard-btn--file" :class="{ 'is-disabled': !enabled }">
          导入快照文件
          <input
            type="file"
            accept="application/json,.json"
            class="cd-file-input"
            @change="importLocal"
            :disabled="!enabled"
          />
        </label>
      </div>
      <p v-if="localStatus" class="cd-status">{{ localStatus }}</p>
    </div>

    <!-- 局域网接续（同 WiFi / 本机，守宪法第1条本地私有） -->
    <div class="sub-card-section">
      <h5 class="sub-card-section-title">局域网接续</h5>
      <p class="setting-hint">
        经同一局域网（或本机）的直接接续，不经任何服务器、不出本地边界，符合宪法第1条。
        默认关闭；仅在两台设备都开启本功能后使用：接收端填入本机在局域网中的 IP 并「开启接收」，
        发送端填入接收端地址「推送到对端」，最后接收端「从对端拉取」完成接续。
        后端仅在 localhost / 私有网段 / .local/.lan/.home 监听，公网地址一律拒绝。
      </p>
      <label class="setting-row">
        <span>启用局域网接续</span>
        <label class="toggle">
          <input type="checkbox" v-model="lanEnabled" />
          <span class="toggle-slider" />
        </label>
      </label>
      <div class="cd-room-row">
        <label class="cd-field">
          <span>本机接收地址（LAN IP）</span>
          <input
            class="guard-input"
            v-model="localBindHost"
            placeholder="127.0.0.1"
            :disabled="!lanEnabled || lanServing"
          />
        </label>
        <button
          class="guard-btn"
          type="button"
          :disabled="!lanEnabled || !isLanBindReady() || lanServing"
          @click="startLanReceive"
        >
          {{ lanServing ? '接收中…' : '本机开启接收' }}
        </button>
      </div>
      <div class="cd-room-row">
        <label class="cd-field">
          <span>对端地址</span>
          <input
            class="guard-input"
            v-model="peerUrl"
            placeholder="http://192.168.1.20:54321"
            :disabled="!lanEnabled"
          />
        </label>
        <button
          class="guard-btn"
          type="button"
          :disabled="!lanEnabled || !isLanPeerReady()"
          @click="exportLan"
        >
          推送到对端
        </button>
      </div>
      <div class="cd-room-row">
        <button
          class="guard-btn"
          type="button"
          :disabled="!lanEnabled || !lanServing"
          @click="importLan"
        >
          从对端拉取
        </button>
      </div>
      <p v-if="lanStatus" class="cd-status">{{ lanStatus }}</p>
    </div>

    <!-- 扫码即配对（局域网，免手动填 IP） -->
    <div class="sub-card-section">
      <h5 class="sub-card-section-title">扫码即配对（局域网）</h5>
      <p class="setting-hint">
        源端（生成码的一方）把本机局域网端点编码进二维码，目标端（扫码的一方）扫码即自动连接并拉取快照，
        全程零手动填 IP。需两台设备在同一局域网，且源端已填写本机 LAN 地址。
        守宪法第1条：二维码仅携带本地边界地址。
      </p>
      <label class="setting-row">
        <span>源端本机局域网 IP</span>
        <input
          class="guard-input"
          v-model="localBindHost"
          placeholder="192.168.1.30"
          :disabled="lanServing"
        />
      </label>
      <p class="setting-hint lqs-addr-note">即本机在局域网中的 IP，与上方「局域网接续」共用同一地址</p>
      <div class="cd-room-row">
        <button
          class="guard-btn"
          type="button"
          :disabled="!isLanSourceReady()"
          @click="generateLanQr"
        >
          {{ lanQrData ? '重新生成二维码' : '生成接续二维码' }}
        </button>
        <button
          class="guard-btn"
          type="button"
          :disabled="!lanQrData"
          @click="showScanner = true"
        >
          扫码接收
        </button>
      </div>
      <div v-if="lanQrData" class="cd-qr-data">
        <p class="setting-hint">将此二维码展示给目标设备，目标端点「扫码接收」扫描即可接续本机数据：</p>
        <QrCode :value="lanQrData" :size="168" aria-label="局域网接续二维码" />
        <p class="cd-status">源端已发布快照，等待目标端扫码拉取（{{ localBindHost }}:{{ LAN_PORT }}）</p>
      </div>
      <p v-if="lanQrStatus" class="cd-status">{{ lanQrStatus }}</p>

      <LanQrScanner v-if="showScanner" @detected="onScanDetected" @close="showScanner = false" />
    </div>

    <!-- 信任设备 -->
    <div class="sub-card-section" v-if="trustedDevices.length">
      <h5 class="sub-card-section-title">信任设备 ({{ trustedDevices.length }})</h5>
      <div class="cd-device-list">
        <div v-for="d in trustedDevices" :key="d.id" class="cd-device-row">
          <span class="cd-device-icon">📱</span>
          <span class="cd-device-name">{{ d.name }}</span>
          <span class="cd-device-os">{{ d.os }}</span>
          <button class="guard-del" @click="removeDevice(d.id)" title="移除信任"><UiIcon name="close" /></button>
        </div>
      </div>
    </div>

    <!-- 历史会话 -->
    <div class="sub-card-section" v-if="historySessions.length">
      <h5 class="sub-card-section-title">历史接续 ({{ historySessions.length }})</h5>
      <div class="cd-history-list">
        <div
          v-for="s in historySessions"
          :key="s.sessionId"
          class="cd-history-row"
        >
          <span class="cd-history-icon">{{ statusIcon(s.status) }}</span>
          <div class="cd-history-info">
            <span class="cd-history-room">{{ s.currentRoom }}</span>
            <span class="cd-history-time">{{ formatTime(s.createdAt) }}</span>
          </div>
          <!-- 目标端：会话已完成且有数据，可恢复 -->
          <button
            v-if="s.status === 'completed' && s.payload"
            class="guard-btn cd-recover-btn"
            @click="recover(s.sessionId)"
          >
            恢复数据
          </button>
          <span v-else class="cd-history-status">{{ statusLabel(s.status) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../ui/UiIcon.vue'
import { ref, computed, onUnmounted } from 'vue'
import { useCrossDevice } from '../../modules/data-sovereignty/composables/useCrossDevice'
import type { ContinuitySession } from '../../modules/data-sovereignty/types'
import { formatDateTime as formatTime } from '../../utils/time'
import QrCode from './QrCode.vue'
import LanQrScanner from './LanQrScanner.vue'
import { useCrossDeviceLan } from '../../modules/data-sovereignty/composables/use-cross-device-lan'
import { useLocalSnapshot } from '../../modules/data-sovereignty/composables/use-local-snapshot'

const cd = useCrossDevice()
const LAN_PORT = 54321
const enabled = computed({ get: () => cd.isEnabled.value, set: (v: boolean) => (cd.isEnabled.value = v) })
const config = cd.config
const activeSession = cd.activeSession
const trustedDevices = cd.trustedDevices
const historySessions = cd.historySessions
const progress = computed(() => cd.continuityProgress.value)
const statusText = computed(() => cd.continuityStatus.value)

const currentRoom = ref('home-space')
const currentRoute = ref('/home-space')
const inputToken = ref('')
const pairError = ref('')

// 会话计时器
const remaining = ref(0)
let timer: number | null = null
function tickRemaining() {
  if (!activeSession.value) { remaining.value = 0; return }
  remaining.value = cd.getSessionRemaining(activeSession.value.sessionId)
}
const remainingText = computed(() => cd.formatRemaining(remaining.value))
function ensureActiveSessionToken(): string {
  if (!activeSession.value) {
    cd.createSession(currentRoom.value.trim() || 'home-space', currentRoute.value.trim() || '/home-space')
    pairError.value = ''
    tickRemaining()
    if (timer) clearInterval(timer)
    timer = window.setInterval(tickRemaining, 1000)
  }
  return activeSession.value?.token ?? ''
}

// LAN 接续簇（注入会话/计时回调）
const lan = useCrossDeviceLan({
  cd, activeSession: activeSession as never,
  ensureSessionToken: ensureActiveSessionToken,
})
const {
  lanEnabled, peerUrl, localBindHost, lanStatus, lanServing, lanQrData, lanQrStatus, showScanner,
  isLanSourceReady, isLanPeerReady, isLanBindReady,
  startLanReceive, exportLan, importLan, generateLanQr, onScanDetected,
} = lan
const local = useLocalSnapshot()
const { localStatus, exportLocal, importLocal } = local

function startSession() {
  cd.createSession(currentRoom.value.trim() || 'home-space', currentRoute.value.trim() || '/home-space')
  pairError.value = ''
  tickRemaining()
  if (timer) clearInterval(timer)
  timer = window.setInterval(tickRemaining, 1000)
}
function cancelActive() {
  if (activeSession.value) cd.cancelSession(activeSession.value.sessionId)
  if (timer) clearInterval(timer)
  timer = null
  remaining.value = 0
}
function onTtlChange(e: Event) {
  const v = parseInt((e.target as HTMLInputElement).value, 10)
  if (!isNaN(v) && v > 0) cd.updateConfig({ sessionTTLMinutes: Math.min(120, v) })
}
const qrData = computed(() => activeSession.value ? cd.getQRCodeData(activeSession.value.sessionId) : '')
async function pair() {
  pairError.value = ''
  const session = cd.pairSession(inputToken.value)
  if (!session) { pairError.value = '令牌无效或已过期'; return }
  inputToken.value = ''
  await cd.executeContinuity(session.sessionId)
}
function recover(sessionId: string) {
  const counts = cd.recoverContinuity(sessionId)
  if (!counts) pairError.value = '恢复失败：数据无效'
}
function removeDevice(id: string) { cd.removeDevice(id) }
function statusIcon(status: ContinuitySession['status']): string {
  const map: Record<ContinuitySession['status'], string> = {
    waiting: '⏳', paired: '🔗', transferring: '📡', completed: '✅', expired: '⌛', cancelled: '✖',
  }
  return map[status]
}
function statusLabel(status: ContinuitySession['status']): string {
  const map: Record<ContinuitySession['status'], string> = {
    waiting: '等待中', paired: '已配对', transferring: '传输中', completed: '已完成', expired: '已过期', cancelled: '已取消',
  }
  return map[status]
}

onUnmounted(() => {
  if (timer) clearInterval(timer)
  lan.stopServer()
})
</script>



<style scoped>
.cd-room-row,
.cd-pair-row {
  display: flex;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.cd-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  flex: 1;
  min-width: 140px;
  font-size: var(--hf-f-sm);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.guard-input {
  background: var(--hf-overlay-white-4);
  border: 1px solid var(--hf-overlay-white-8);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  color: inherit;
  font-size: var(--hf-f-base);
}
.cd-active {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--hf-overlay-white-7);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.cd-token-box {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.cd-token-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cd-token {
  font-family: ui-monospace, monospace;
  font-size: var(--hf-f-xl);
  letter-spacing: 2px;
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text, var(--accent));
}
.cd-qr-data {
  margin-top: var(--hf-s-sm);
}
.lqs-addr-note {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  margin-top: -2px;
}
.cd-progress {
  margin-top: var(--hf-s-md);
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-6);
  overflow: hidden;
}
.cd-progress-bar {
  height: 100%;
  background: linear-gradient(90deg, #8fd3c0, #a8d5ba);
  transition: width var(--hf-motion-md) var(--hf-ease-base);
}
.cd-status {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cd-remaining {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
}
.cd-error {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: #e88;
}
.cd-device-list,
.cd-history-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}
.cd-device-row,
.cd-history-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.cd-device-name,
.cd-history-room {
  flex: 1;
  font-size: var(--hf-f-base);
}
.cd-device-os,
.cd-history-time {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.cd-history-info {
  display: flex;
  flex-direction: column;
  flex: 1;
}
.cd-recover-btn {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-sm);
}
.cd-history-status {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.guard-btn--file {
  position: relative;
  overflow: hidden;
  cursor: pointer;
}
.guard-btn--file.is-disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.cd-file-input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.cd-file-input:disabled {
  cursor: not-allowed;
}
</style>
