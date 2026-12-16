<template>
  <div data-enter class="safety-panel data-security-panel">
    <div class="hf-panel-head panel-header">
      <span class="panel-icon">&#x1F512;</span>
      <div>
        <h4 class="hf-panel-title panel-title">数据安全</h4>
        <p class="panel-desc">本地存储加密和备份状态管理</p>
      </div>
    </div>

    <div class="panel-body">
      <!-- 数据加密开关（B0：主存储加密，schema v10） -->
      <div class="setting-row">
        <span class="setting-label">数据加密（本地存储）</span>
        <label class="toggle">
          <input type="checkbox" :checked="encryptionOn" @change="toggleEncryption" />
          <span class="toggle-slider"></span>
        </label>
      </div>

      <p v-if="encryptionOn" class="enc-hint">
        已启用：主存储（schema v10）AES-GCM-256 加密落盘。书架正文、订阅与 SQLite 结构化表不在加密范围。本机已开启设备兜底解锁——即使忘记口令，也能在本机恢复数据。
      </p>

      <div v-if="encryptionOn" class="panel-actions inline">
        <button class="hf-btn" @click="openChange">修改口令</button>
        <button class="hf-btn danger" @click="disableConfirmOpen = true">关闭加密</button>
      </div>

      <!-- 方案 B：SQLite 单键信封主存储（实验性，默认关闭，需重启生效） -->
      <div class="setting-row">
        <span class="setting-label">SQLite 信封主存储（实验）</span>
        <label class="toggle">
          <input
            type="checkbox"
            :checked="sqliteEnvelopeOn"
            :disabled="sqliteBusy"
            @change="toggleSqliteEnvelope"
          />
          <span class="toggle-slider"></span>
        </label>
      </div>
      <p class="enc-hint">
        默认关闭。该模式把加密信封存进 SQLite kv_store 单键，开启时会先迁移旧数据并搬运当前存储，完成后需重启应用生效。
      </p>
      <p v-if="sqliteNotice" class="enc-hint">{{ sqliteNotice }}</p>
      <p v-if="sqliteError" class="modal-err">{{ sqliteError }}</p>

      <!-- 自动备份 -->
      <div class="setting-row">
        <span class="setting-label">自动备份</span>
        <label class="toggle">
          <input type="checkbox" :checked="dataSecurity.backupEnabled" @change="toggleBackup" />
          <span class="toggle-slider"></span>
        </label>
      </div>

      <!-- 备份间隔 -->
      <div class="setting-row" v-if="dataSecurity.backupEnabled">
        <span class="setting-label">备份间隔</span>
        <select
          class="panel-select"
          :value="dataSecurity.autoBackupInterval"
          @change="updateBackupInterval"
        >
          <option :value="6">每 6 小时</option>
          <option :value="12">每 12 小时</option>
          <option :value="24">每 24 小时</option>
          <option :value="48">每 48 小时</option>
          <option :value="72">每 72 小时</option>
        </select>
      </div>

      <!-- 自毁计时器 -->
      <div class="setting-row">
        <span class="setting-label">自毁计时器</span>
        <select
          class="panel-select"
          :value="dataSecurity.selfDestructTimer"
          @change="updateSelfDestruct"
        >
          <option :value="0">禁用</option>
          <option :value="7">7 天</option>
          <option :value="14">14 天</option>
          <option :value="30">30 天</option>
          <option :value="60">60 天</option>
          <option :value="90">90 天</option>
        </select>
      </div>

      <!-- 上次备份时间 -->
      <div class="setting-row">
        <span class="setting-label">上次备份</span>
        <span class="setting-value backup-time">{{ formatBackupTime(dataSecurity.lastBackupTime) }}</span>
      </div>

      <!-- 备份统计 -->
      <div class="backup-stats">
        <div class="stat-item">
          <span class="stat-num">{{ backupStatus.backupCount }}</span>
          <span class="stat-desc">备份次数</span>
        </div>
        <div class="stat-item">
          <span class="stat-num">{{ backupStatus.totalSize > 1024 ? (backupStatus.totalSize / 1024).toFixed(1) + 'KB' : backupStatus.totalSize + 'B' }}</span>
          <span class="stat-desc">备份大小</span>
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="panel-actions">
        <button class="hf-btn primary" @click="handleBackup">&#x1F4BE; 手动备份</button>
        <button class="hf-btn danger" @click="handleClear">&#x1F5D1; 清除数据</button>
      </div>
    </div>

    <!-- 启用加密：设口令模态 -->
    <div v-if="setModalOpen" class="modal-mask" @click.self="setModalOpen = false">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="启用本地存储加密">
        <h4 class="modal-title">启用本地存储加密</h4>
        <p class="modal-warn">
          ⚠ 口令将用于加密全部本地数据。忘记口令将无法恢复（本机可用设备兜底解锁）。
          建议启用前先手动备份。
        </p>
        <input type="password" v-model="setPw" class="modal-input" placeholder="设口令（≥4 位）" />
        <input type="password" v-model="setConfirm" class="modal-input" placeholder="确认口令" />
        <input type="text" v-model="setHint" class="modal-input" placeholder="口令提示（可选）" />
        <p v-if="setError" class="modal-err">{{ setError }}</p>
        <div class="modal-actions">
          <button class="hf-btn" @click="setModalOpen = false">取消</button>
          <button class="hf-btn primary" :disabled="busy" @click="confirmEnable">启用加密</button>
        </div>
      </div>
    </div>

    <!-- 修改口令模态 -->
    <div v-if="changeModalOpen" class="modal-mask" @click.self="changeModalOpen = false">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="修改存储口令">
        <h4 class="modal-title">修改存储口令</h4>
        <input type="password" v-model="changeOld" class="modal-input" placeholder="当前口令" />
        <input type="password" v-model="changeNew" class="modal-input" placeholder="新口令（≥4 位）" />
        <input type="password" v-model="changeConfirm" class="modal-input" placeholder="确认新口令" />
        <p v-if="changeError" class="modal-err">{{ changeError }}</p>
        <div class="modal-actions">
          <button class="hf-btn" @click="changeModalOpen = false">取消</button>
          <button class="hf-btn primary" :disabled="busy" @click="confirmChange">修改口令</button>
        </div>
      </div>
    </div>

    <!-- 关闭加密确认 -->
    <div v-if="disableConfirmOpen" class="modal-mask" @click.self="disableConfirmOpen = false">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="关闭本地存储加密">
        <h4 class="modal-title">关闭本地存储加密</h4>
        <p class="modal-warn">关闭后主存储将以明文 JSON 落盘，任何能访问本机文件者均可读取。确定继续？</p>
        <div class="modal-actions">
          <button class="hf-btn" @click="disableConfirmOpen = false">取消</button>
          <button class="hf-btn danger" :disabled="busy" @click="confirmDisable">关闭加密</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../../composables/useBodyScrollLock'
import { useViewEntrance } from '../../composables/useViewEntrance'
import { useDataSecurity } from '../../modules/safety/composables/useDataSecurity'
import { getSafetyConfig, updateDataSecurity } from '../../modules/safety'
import { useUnlockStore } from '../../stores/unlock'
import {
  isSqliteEnvelopeMode,
  enableSqliteEnvelopeMode,
  setSqliteEnvelopeMode,
  flushStorage,
} from '../../engine/storage/core'

useViewEntrance()

const { backupStatus, formatBackupTime, backupData, clearData } = useDataSecurity()

const config = getSafetyConfig()
const dataSecurity = computed(() => config.value.dataSecurity)
const unlockStore = useUnlockStore()
const encryptionOn = computed(() => unlockStore.isEncryptionActive)

const busy = ref(false)

// 方案 B 显式开关（实验性）：迁移成功才打开；任何失败都不打开
const sqliteEnvelopeOn = ref(isSqliteEnvelopeMode())
const sqliteBusy = ref(false)
const sqliteError = ref('')
const sqliteNotice = ref('')

async function toggleSqliteEnvelope(e: Event) {
  const input = e.target as HTMLInputElement
  const checked = input.checked
  sqliteError.value = ''
  sqliteNotice.value = ''
  if (!checked) {
    // 关闭后重启会切回旧后端；先把防抖窗口内的写入落盘，避免旧后端读到过期磁盘态。
    // fail-soft：flush 失败不阻止关闭（开关本身只是重启生效的开关，无数据搬运）。
    try {
      await flushStorage()
    } catch { /* 关闭路径无搬运，落盘失败仅记录、不阻断 */ }
    setSqliteEnvelopeMode(false)
    sqliteEnvelopeOn.value = false
    sqliteNotice.value = '已关闭 SQLite 信封主存储，请重启应用后生效。'
    return
  }
  sqliteBusy.value = true
  try {
    const result = await enableSqliteEnvelopeMode()
    if (!result.ok) {
      input.checked = false
      sqliteEnvelopeOn.value = false
      sqliteError.value = `开启失败：${result.error ?? '未知错误'}`
      return
    }
    // enableSqliteEnvelopeMode 内部已打开开关（仅在搬运/迁移全部成功后）
    sqliteEnvelopeOn.value = true
    sqliteNotice.value = `数据搬运完成（${result.status ?? 'ok'}），请重启应用后生效。`
  } catch (err) {
    input.checked = false
    sqliteEnvelopeOn.value = false
    sqliteError.value = `开启失败：${err instanceof Error ? err.message : String(err)}`
  } finally {
    sqliteBusy.value = false
  }
}

// 启用加密模态
const setModalOpen = ref(false)
const setPw = ref('')
const setConfirm = ref('')
const setHint = ref('')
const setError = ref('')

// 修改口令模态
const changeModalOpen = ref(false)
const changeOld = ref('')
const changeNew = ref('')
const changeConfirm = ref('')
const changeError = ref('')

// 关闭加密确认
const disableConfirmOpen = ref(false)

// Esc 关闭契约：三个模态互斥，Esc 一律按「取消」处理（不落任何破坏性操作）
useEscapeDismiss(() => setModalOpen.value, () => { setModalOpen.value = false })
useBodyScrollLock(() => setModalOpen.value)
useEscapeDismiss(() => changeModalOpen.value, () => { changeModalOpen.value = false })
useBodyScrollLock(() => changeModalOpen.value)
useEscapeDismiss(() => disableConfirmOpen.value, () => { disableConfirmOpen.value = false })
useBodyScrollLock(() => disableConfirmOpen.value)

function toggleEncryption(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  if (checked) {
    resetSet()
    setModalOpen.value = true
  } else {
    disableConfirmOpen.value = true
  }
}

function openChange() {
  changeOld.value = ''
  changeNew.value = ''
  changeConfirm.value = ''
  changeError.value = ''
  changeModalOpen.value = true
}

function resetSet() {
  setPw.value = ''
  setConfirm.value = ''
  setHint.value = ''
  setError.value = ''
}

async function confirmEnable() {
  if (setPw.value.length < 4) { setError.value = '口令至少 4 位'; return }
  if (setPw.value !== setConfirm.value) { setError.value = '两次输入不一致'; return }
  busy.value = true
  setError.value = ''
  try {
    await unlockStore.enable(setPw.value)
    updateDataSecurity({ encryptionEnabled: true })
    setModalOpen.value = false
  } catch {
    setError.value = '启用失败，请重试'
  } finally {
    busy.value = false
    resetSet()
  }
}

async function confirmChange() {
  if (changeNew.value.length < 4) { changeError.value = '口令至少 4 位'; return }
  if (changeNew.value !== changeConfirm.value) { changeError.value = '两次输入不一致'; return }
  busy.value = true
  changeError.value = ''
  const ok = await unlockStore.change(changeOld.value, changeNew.value)
  busy.value = false
  if (!ok) { changeError.value = '当前口令错误'; return }
  changeModalOpen.value = false
}

async function confirmDisable() {
  busy.value = true
  try {
    await unlockStore.disable()
    updateDataSecurity({ encryptionEnabled: false })
    disableConfirmOpen.value = false
  } finally {
    busy.value = false
  }
}

function toggleBackup(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  updateDataSecurity({ backupEnabled: checked })
}

function updateBackupInterval(e: Event) {
  const value = Number((e.target as HTMLSelectElement).value)
  updateDataSecurity({ autoBackupInterval: value })
}

function updateSelfDestruct(e: Event) {
  const value = Number((e.target as HTMLSelectElement).value)
  updateDataSecurity({ selfDestructTimer: value })
}

function handleBackup() {
  backupData()
  updateDataSecurity({ lastBackupTime: Date.now() })
}

async function handleClear() {
  const cleared = await clearData()
  if (cleared) {
    updateDataSecurity({
      encryptionEnabled: false,
      backupEnabled: false,
      lastBackupTime: null,
    })
  }
}
</script>

<style scoped>
/* 复用 GuardRoom.vue 中的子卡片样式，仅做面板级扩展 */
.data-security-panel {
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid var(--border, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-lg, 16px);
  padding: var(--hf-s-xl);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.data-security-panel:hover {
  background: var(--bg-card-hover, rgba(var(--bg-card-hover-rgb), 0.7));
  border-color: rgba(var(--accent-rgb), 0.18);
}

.panel-header {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-lg);
  padding-bottom: var(--hf-s-md);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.06);
}

.panel-icon {
  font-size: var(--hf-icon-lg);
  line-height: 1;
  flex-shrink: 0;
}

.panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.75);
  margin: 0 0 var(--hf-s-xs);
}

.panel-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  margin: 0;
}

.panel-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--hf-s-md) 0;
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.06);
  font-size: var(--hf-f-sm);
  color: rgba(var(--text-primary-rgb), 0.65);
}

.setting-label {
  flex: 1;
}

.setting-value {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.45);
}

.backup-time {
  color: var(--accent-text);
}

.enc-hint {
  margin: 0;
  padding: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: rgba(var(--accent-text-rgb), 0.85);
}

.backup-stats {
  display: flex;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) 0;
}

.stat-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.35);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.stat-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.8);
}

.stat-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}

.panel-actions {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}

.panel-actions.inline {
  margin-top: var(--hf-s-sm);
}

.panel-btn {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid;
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  text-align: center;
}

.panel-btn.primary {
  background: rgba(var(--accent-rgb), 0.08);
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--accent);
}

.panel-btn.primary:hover {
  background: rgba(var(--accent-rgb), 0.14);
  border-color: rgba(var(--accent-rgb), 0.3);
}

.panel-btn.danger {
  background: rgba(var(--error-rgb), 0.08);
  border-color: rgba(var(--error-rgb), 0.3);
  color: rgb(239, 90, 90); /* W2: --error #ef4444 only 4.34 on dark card; lifted G/B to 90 => 4.89. light theme keeps #991515 override. */
}

.panel-btn.danger:hover {
  background: rgba(var(--error-rgb), 0.15);
  border-color: rgba(var(--error-rgb), 0.4);
}

.panel-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.panel-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  color: rgba(var(--text-primary-rgb), 0.65);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md);
  cursor: pointer;
}

.panel-select:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}

/* Toggle 开关 — 复用 GuardRoom 风格 */
.toggle {
  position: relative;
  display: inline-block;
  width: 40px;
  height: 22px;
  flex-shrink: 0;
}

.toggle input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: absolute;
  inset: 0;
  background: var(--hf-overlay-white-6);
  border-radius: var(--hf-r-md);
  transition: var(--hf-motion-xl);
  cursor: pointer;
}

.toggle input:checked + .toggle-slider {
  background: var(--accent, #d4a574);
}

.toggle-slider::before {
  content: '';
  position: absolute;
  width: 16px;
  height: 16px;
  left: 3px;
  bottom: 3px;
  background: var(--hf-white);
  border-radius: 50%;
  transition: var(--hf-motion-xl);
}

.toggle input:checked + .toggle-slider::before {
  transform: translateX(18px);
}

/* 模态 */
.modal-mask {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-panel) + 100);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--hf-overlay-black-12);
  backdrop-filter: blur(6px);
}

.modal-card {
  width: min(360px, 88vw);
  padding: var(--hf-s-2xl);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  background: rgba(var(--bg-card-rgb), 0.96);
  border: 1px solid rgba(var(--accent-rgb), 0.22);
  border-radius: var(--hf-r-lg);
  box-shadow: var(--hf-shadow-2xl);
}

.modal-title {
  margin: 0;
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-warm-245-232-210-rgb), 0.9);
}

.modal-warn {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--hf-ink-warm-245-232-210-rgb), 0.55);
}

.modal-input {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.22);
  background: rgba(20, 16, 14, 0.5);
  color: rgba(var(--hf-ink-warm-245-232-210-rgb), 0.9);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md);
}

.modal-input:focus {
  border-color: rgba(var(--accent-rgb), 0.85);
}

.modal-err {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: #ee8888;
}

.modal-actions {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xs);
}

/* W2 guard 路由浅底对比度收编：深底 base 逐字节不动，仅加浅底后代覆写。 */
[data-bg="light"] .panel-btn.danger { color: #991515; }
</style>
