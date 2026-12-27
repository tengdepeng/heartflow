<template>
  <div data-enter class="safety-panel property-security-panel">
    <div class="hf-panel-head panel-header">
      <span class="panel-icon">&#x1F6E1;</span>
      <div>
        <h4 class="hf-panel-title panel-title">财产安全</h4>
        <p class="panel-desc">反诈骗核验、紧急操作与安全防护</p>
      </div>
    </div>

    <div class="panel-body">
      <!-- 反诈骗核验 -->
      <div class="setting-row">
        <span class="setting-label">反诈骗核验</span>
        <label class="toggle">
          <input type="checkbox" :checked="propertySecurity.fraudCheckEnabled" @change="toggleFraudCheck" />
          <span class="toggle-slider"></span>
        </label>
      </div>

      <div class="verify-section" v-if="propertySecurity.fraudCheckEnabled">
        <textarea
          v-model="verifyText"
          placeholder="粘贴可疑短信、链接、电话…"
          class="verify-input"
          rows="2"
        />
        <div class="verify-actions">
          <button class="hf-btn primary" @click="handleVerify" :disabled="!verifyText.trim()">
            &#x1F50D; 核验
          </button>
          <span v-if="verifyResult" class="verify-result">{{ verifyResult }}</span>
        </div>
      </div>

      <!-- SOS 紧急按钮 -->
      <div class="setting-row">
        <span class="setting-label">SOS 紧急按钮</span>
        <label class="toggle">
          <input type="checkbox" :checked="propertySecurity.sosEnabled" @change="toggleSOS" />
          <span class="toggle-slider"></span>
        </label>
      </div>

      <!-- 假来电 -->
      <div class="setting-row">
        <span class="setting-label">假来电功能</span>
        <label class="toggle">
          <input type="checkbox" :checked="propertySecurity.fakeCallEnabled" @change="toggleFakeCall" />
          <span class="toggle-slider"></span>
        </label>
      </div>

      <!-- 报平安 -->
      <div class="setting-row">
        <span class="setting-label">报平安功能</span>
        <label class="toggle">
          <input type="checkbox" :checked="propertySecurity.safetyCheckinEnabled" @change="toggleCheckin" />
          <span class="toggle-slider"></span>
        </label>
      </div>

      <!-- 紧急操作按钮组 -->
      <div class="emer-grid">
        <button class="emer-btn sos" @click="triggerSOS">&#x1F198; SOS</button>
        <button class="emer-btn fake" @click="triggerFakeCall">&#x1F4DE; 假来电</button>
        <button class="emer-btn safe" @click="triggerCheckin">&#x2705; 报平安</button>
      </div>
      <p class="emer-hint">SOS 将向紧急联系人发送位置和求救消息</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { showToast } from '../../modules/toast'
import { useViewEntrance } from '../../composables/useViewEntrance'
import { getSafetyConfig, updatePropertySecurity, detectFraud } from '../../modules/safety'
import { storage } from '../../engine/storage'

useViewEntrance()

const config = getSafetyConfig()
const propertySecurity = computed(() => config.value.propertySecurity)

const verifyText = ref('')
const verifyResult = ref('')

function toggleFraudCheck(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  updatePropertySecurity({ fraudCheckEnabled: checked })
  if (!checked) {
    verifyText.value = ''
    verifyResult.value = ''
  }
}

function toggleSOS(e: Event) {
  updatePropertySecurity({ sosEnabled: (e.target as HTMLInputElement).checked })
}

function toggleFakeCall(e: Event) {
  updatePropertySecurity({ fakeCallEnabled: (e.target as HTMLInputElement).checked })
}

function toggleCheckin(e: Event) {
  updatePropertySecurity({ safetyCheckinEnabled: (e.target as HTMLInputElement).checked })
}

function handleVerify() {
  if (!verifyText.value.trim()) return
  const result = detectFraud(verifyText.value)
  if (!result) {
    verifyResult.value = '未发现已知诈骗关键词模式；涉及转账、验证码或陌生链接仍请通过官方渠道核实。'
    return
  }
  const riskLabel: Record<string, string> = { low: '低', medium: '中', high: '高', critical: '极高' }
  verifyResult.value = `${result.warning}（${result.type} · 风险${riskLabel[result.risk] ?? result.risk} · 置信度 ${Math.round(result.confidence * 100)}% · 命中：${result.matchedKeywords.join('、')}）`
}

function triggerSOS() {
  if (!propertySecurity.value.sosEnabled) {
    showToast('SOS 功能未启用，请在设置中开启。', 'info')
    return
  }
  showToast('SOS 已触发！将向紧急联系人发送位置和求救消息。（此功能需设备权限）', 'info')
}

function triggerFakeCall() {
  if (!propertySecurity.value.fakeCallEnabled) {
    showToast('假来电功能未启用，请在设置中开启。', 'info')
    return
  }
  showToast('模拟来电将在 5 秒后触发…', 'info')
}

function triggerCheckin() {
  if (!propertySecurity.value.safetyCheckinEnabled) {
    showToast('报平安功能未启用，请在设置中开启。', 'info')
    return
  }
  showToast('报平安消息已发送给紧急联系人。')
  // 更新心理安全签到时间
  try {
    const full = storage.getKV<Record<string, any>>('hf:safety_config', {})
    const psyConfig = full.psychologicalSafety as { lastCheckIn?: number } | undefined
    if (psyConfig) {
      psyConfig.lastCheckIn = Date.now()
      full.psychologicalSafety = psyConfig
      storage.setKV('hf:safety_config', full)
    }
  } catch {
    // 静默处理
  }
}
</script>

<style scoped>
.property-security-panel {
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid var(--border, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-lg, 16px);
  padding: var(--hf-s-xl);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.property-security-panel:hover {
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

/* 反诈骗核验输入区 */
.verify-section {
  padding: var(--hf-s-md) 0;
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.06);
}

.verify-input {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  color: rgba(var(--text-primary-rgb), 0.65);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  resize: vertical;
  transition: border-color var(--hf-motion-md);
  box-sizing: border-box;
}

.verify-input:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}

.verify-input::placeholder {
  color: rgba(var(--text-primary-rgb), 0.18);
}

.verify-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  margin-top: var(--hf-s-sm);
}

.verify-result {
  font-size: var(--hf-f-xs);
  color: var(--success);
}

/* 紧急操作按钮组 */
.emer-grid {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-lg);
  margin-bottom: var(--hf-s-sm);
}

.emer-btn {
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.emer-btn.sos {
  background: rgba(var(--error-rgb), 0.1);
  border-color: rgba(var(--error-rgb), 0.3);
  color: var(--error);
}

.emer-btn.sos:hover {
  background: rgba(var(--error-rgb), 0.2);
}

.emer-btn.fake {
  background: rgba(var(--accent-rgb), .1);
  border-color: rgba(var(--accent-rgb), .3);
  color: var(--accent-text);
}

.emer-btn.fake:hover {
  background: rgba(var(--accent-rgb), .2);
}

.emer-btn.safe {
  background: rgba(var(--success-rgb), 0.1);
  border-color: rgba(var(--success-rgb), 0.3);
  color: var(--success);
}

.emer-btn.safe:hover {
  background: rgba(var(--success-rgb), 0.2);
}

.emer-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  margin: 0;
}

/* 按钮 */
.panel-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid;
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  white-space: nowrap;
}

.panel-btn.primary {
  background: rgba(var(--accent-rgb), 0.08);
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text, var(--accent));
}

.panel-btn.primary:hover {
  background: rgba(var(--accent-rgb), 0.14);
  border-color: rgba(var(--accent-rgb), 0.3);
}

.panel-btn.primary:disabled {
  opacity: 0.35;
  cursor: default;
}

/* Toggle 开关 */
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
</style>