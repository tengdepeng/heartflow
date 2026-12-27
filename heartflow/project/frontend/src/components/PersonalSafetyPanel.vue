<template>
  <section class="ps-panel" aria-label="人身安全守护">
    <div class="hf-panel-head ps-panel-head">
      <span class="hf-panel-title ps-panel-title">🛡️ 人身安全</span>
      <span class="hf-panel-sub ps-panel-sub">SOS · 跌倒检测 · 紧急联系人</span>
    </div>

    <!-- SOS -->
    <div class="ps-block">
      <div class="ps-block-head">
        <span class="ps-block-label">🚨 SOS 紧急求助</span>
        <span class="hf-panel-status ps-status" :class="`ps-status-${sosStatus}`">{{ sosStatusLabel }}</span>
      </div>
      <div class="ps-row">
        <input v-model="sosLocation" class="ps-input" placeholder="当前位置（可选）" />
        <button v-if="sosStatus === 'idle' || sosStatus === 'cancelled'" class="hf-btn ps-btn-sos" @click="onTriggerSOS">触发 SOS</button>
        <button v-else-if="sosStatus === 'counting'" class="hf-btn ps-btn-cancel" @click="cancelSOS">取消</button>
        <button v-else class="hf-btn" @click="resetSOS">重置</button>
      </div>
      <div class="ps-config">
        <label class="ps-cfg-item">倒计时 <input v-model.number="sosConfig.countdownSeconds" type="number" min="0" class="ps-input ps-input-xs" /></label>
        <label class="ps-cfg-item"><input v-model="sosConfig.autoSendLocation" type="checkbox" /> 自动发位置</label>
        <label class="ps-cfg-item"><input v-model="sosConfig.playAlarm" type="checkbox" /> 警报音</label>
        <label class="ps-cfg-item"><input v-model="sosConfig.autoDial" type="checkbox" /> 自动拨号</label>
      </div>
      <ul v-if="sosEvents.length" class="ps-list">
        <li v-for="e in sosEvents.slice(0, 5)" :key="e.id" class="ps-item">
          <span class="ps-item-icon">🆘</span>
          <span class="ps-item-text">{{ fmtTime(e.timestamp) }} · {{ e.status }}<template v-if="e.location"> · {{ e.location }}</template></span>
        </li>
      </ul>
    </div>

    <!-- 紧急联系人 -->
    <div class="ps-block">
      <span class="ps-block-label">📞 紧急联系人 · {{ contacts.length }}</span>
      <div class="ps-row">
        <input v-model="contactForm.name" class="ps-input" placeholder="姓名" />
        <input v-model="contactForm.phone" class="ps-input" placeholder="电话" />
        <select v-model="contactForm.priority" class="ps-select">
          <option value="primary">主要</option>
          <option value="secondary">次要</option>
        </select>
        <button class="hf-btn hf-btn--primary" @click="addContact">添加</button>
      </div>
      <ul v-if="contacts.length" class="ps-list">
        <li v-for="c in contacts" :key="c.id" class="ps-item">
          <span class="ps-item-icon">{{ c.priority === 'primary' ? '⭐' : '👤' }}</span>
          <span class="ps-item-text">{{ c.name }} · {{ c.phone }}</span>
          <span class="ps-item-relation">{{ c.priority === 'primary' ? '主要联系人' : '次要联系人' }}</span>
          <button class="hf-btn hf-btn--sm" @click="removeContact(c.id)">移除</button>
        </li>
      </ul>
    </div>

    <!-- 跌倒检测 -->
    <div class="ps-block">
      <div class="ps-block-head">
        <span class="ps-block-label">🦵 跌倒检测 · {{ fallStats.total }} 次</span>
        <label class="ps-cfg-item"><input v-model="fallConfig.enabled" type="checkbox" /> 启用</label>
      </div>
      <div class="ps-row">
        <span class="ps-hint">灵敏度 {{ Math.round(fallConfig.sensitivity * 100) }}%</span>
        <input v-model.number="fallConfig.sensitivity" type="range" min="0" max="1" step="0.05" class="ps-range" />
        <button class="hf-btn" @click="simulateFall">模拟跌倒</button>
      </div>
      <div class="ps-ov">
        <span>24h内 {{ fallStats.recent24h }}</span>
        <span>误报 {{ fallStats.falseAlarms }}</span>
        <span>触发SOS {{ fallStats.triggeredSOS }}</span>
      </div>
      <ul v-if="fallEvents.length" class="ps-list">
        <li v-for="f in fallEvents.slice(0, 5)" :key="f.id" class="ps-item">
          <span class="ps-item-icon">⚠️</span>
          <span class="ps-item-text">{{ fmtTime(f.timestamp) }} · 置信度 {{ Math.round(f.confidence * 100) }}%{{ f.falseAlarm ? ' · 已误报' : '' }}</span>
          <button v-if="!f.falseAlarm" class="hf-btn hf-btn--sm" @click="markFalse(f.id)">误报</button>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { usePersonalSafety } from '../modules/safety/composables/usePersonalSafety'
import type { EmergencyContact } from '../modules/safety/types'

const safety = usePersonalSafety()

const contacts = safety.contacts
const sosStatus = safety.sosStatus
const sosEvents = safety.sosEvents
const sosConfig = safety.sosConfig
const fallEvents = safety.fallEvents
const fallConfig = safety.fallConfig
const fallStats = safety.fallStats

const sosLocation = ref('')
const contactForm = ref({ name: '', phone: '', priority: 'primary' as EmergencyContact['priority'] })

const sosStatusLabel = computed(() => {
  const map: Record<string, string> = {
    idle: '待命', counting: '倒计时中', triggered: '已触发', cancelled: '已取消', sent: '已发送',
  }
  return map[sosStatus.value] ?? sosStatus.value
})

function onTriggerSOS() {
  safety.triggerSOS(sosLocation.value.trim() || undefined)
  sosLocation.value = ''
}

function cancelSOS() {
  safety.cancelSOS()
}

function resetSOS() {
  safety.resetSOS()
}

function addContact() {
  const name = contactForm.value.name.trim()
  const phone = contactForm.value.phone.trim()
  if (!name || !phone) return
  safety.addContact({
    name,
    phone,
    priority: contactForm.value.priority,
  })
  contactForm.value = { name: '', phone: '', priority: 'primary' as EmergencyContact['priority'] }
}

function removeContact(id: string) {
  safety.removeContact(id)
}

function simulateFall() {
  safety.detectFall({ x: 0.8, y: 12.5, z: 0.9 })
}

function markFalse(id: string) {
  safety.markFalseAlarm(id)
}

function fmtTime(ts: number) {
  const d = new Date(ts)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<style scoped>
.ps-panel {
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
.ps-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.ps-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(240, 242, 255, 0.92);
}
.ps-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
.ps-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
}
.ps-block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.ps-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.ps-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.ps-select,
.ps-input {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  color: rgba(240, 242, 255, 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.ps-input { width: 130px; }
.ps-input-xs { width: 56px; }
.ps-select option { background: #14161d; color: rgba(240, 242, 255, 0.85); }
.ps-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
  color: rgba(240, 242, 255, 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-md) var(--hf-ease-base);
}
.ps-btn:hover { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.09); }
.ps-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  color: var(--success);
}
.ps-btn-sos {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.22);
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
  color: var(--accent-text);
}
.ps-btn-cancel {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.16);
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3);
  color: var(--warning);
}
.ps-btn-sm { padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); }
.ps-status {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  color: var(--text-medium);
}
.ps-status-sent { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2); color: #e0a08a; }
.ps-status-counting { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.18); color: var(--warning); }
.ps-config {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
}
.ps-cfg-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.ps-range { flex: 1; min-width: 120px; accent-color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ps-ov {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.ps-hint { font-size: var(--hf-f-xs); color: var(--text-low); }
.ps-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ps-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.025);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  font-size: var(--hf-f-xs);
}
.ps-item-icon { flex: none; }
.ps-item-text { flex: 1; color: rgba(240, 242, 255, 0.85); }
.ps-item-relation { font-size: var(--hf-f-xs); color: var(--text-low); }
/* 第69批 A4 浅底中灰卡：.ps-panel 硬深卡在浅底叠成 rgb(148)，标题暖白 2.55。
   浅底翻浅面 + 标题走深墨通道；ps-btn 彩色原色属 A5/GENERIC，登记下批不动。 */
[data-bg="light"] .ps-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .ps-panel-title { color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92); }
/* W2 guard 路由：上批登记的 ps-btn 彩色原色本批实测真失败，深底 base 照旧不动。 */
[data-bg="light"] .ps-btn { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .ps-btn-primary { color: #144a2d; }
[data-bg="light"] .ps-btn-sos { color: #991515; }
</style>
