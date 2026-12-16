<template>
  <div data-enter class="safety-panel personal-safety-config-panel">
    <div class="hf-panel-head panel-header">
      <span class="panel-icon">&#x1F6E1;</span>
      <div>
        <h4 class="hf-panel-title panel-title">人身安全</h4>
        <p class="panel-desc">位置共享与健康数据的隐私开关（守护室配置）</p>
      </div>
    </div>

    <div class="panel-body">
      <!-- 位置信息共享 -->
      <div class="setting-row">
        <span class="setting-label">位置信息共享</span>
        <label class="toggle">
          <input type="checkbox" :checked="personalSafety.locationSharingEnabled" @change="setLocationSharing" data-test="location-toggle" />
          <span class="toggle-slider"></span>
        </label>
      </div>

      <!-- 健康数据启用 -->
      <div class="setting-row">
        <span class="setting-label">健康数据记录</span>
        <label class="toggle">
          <input type="checkbox" :checked="personalSafety.healthDataEnabled" @change="setHealthData" data-test="health-toggle" />
          <span class="toggle-slider"></span>
        </label>
      </div>

      <!-- 紧急联系人（联系人与 SOS 在「人身安全」面板维护） -->
      <div class="setting-row">
        <span class="setting-label">已设紧急联系人</span>
        <span class="setting-value backup-time" data-test="contacts-count">{{ contactsCount }} 位</span>
      </div>
      <p class="enc-hint" v-if="contactsCount === 0">
        尚未设置紧急联系人。请到「人身安全」面板添加联系人并维护 SOS/跌倒检测。
      </p>

      <!-- 重载配置 -->
      <div class="panel-actions">
        <button class="hf-btn primary" @click="doReload" data-test="reload-btn">&#x21BB; 从存储重载配置</button>
      </div>
      <p v-if="reloadMsg" class="enc-hint" data-test="reload-msg">{{ reloadMsg }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { getSafetyConfig, updatePersonalSafety, reloadSafetyConfig } from '../../modules/safety'

const config = getSafetyConfig()
const personalSafety = computed(() => config.value.personalSafety)
const contactsCount = computed(() => personalSafety.value.emergencyContacts.length)

const reloadMsg = ref('')
let reloadTimer: ReturnType<typeof setTimeout> | null = null

function setLocationSharing(e: Event) {
  updatePersonalSafety({ locationSharingEnabled: (e.target as HTMLInputElement).checked })
}

function setHealthData(e: Event) {
  updatePersonalSafety({ healthDataEnabled: (e.target as HTMLInputElement).checked })
}

function doReload() {
  reloadSafetyConfig()
  reloadMsg.value = '已从存储重新载入配置'
  if (reloadTimer) clearTimeout(reloadTimer)
  reloadTimer = setTimeout(() => { reloadMsg.value = '' }, 1600)
}
</script>

<style scoped>
.personal-safety-config-panel {
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid var(--border, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-lg, 16px);
  padding: var(--hf-s-xl);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.personal-safety-config-panel:hover {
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

.panel-icon { font-size: var(--hf-icon-lg); line-height: 1; flex-shrink: 0; }
.panel-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: rgba(var(--text-primary-rgb), 0.75); margin: 0 0 var(--hf-s-xs); }
.panel-desc { font-size: var(--hf-f-xs); color: var(--text-low); margin: 0; }

.panel-body { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--hf-s-md) 0;
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.06);
  font-size: var(--hf-f-sm);
  color: rgba(var(--text-primary-rgb), 0.65);
}
.setting-label { flex: 1; }
.setting-value { font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.45); }
.backup-time { color: var(--accent-text); }

.enc-hint {
  margin: 0;
  padding: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: rgba(var(--accent-text-rgb), 0.85);
}

.panel-actions { display: flex; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); }
.panel-btn { flex: 1; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); border: 1px solid; font-size: var(--hf-f-sm); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); text-align: center; }
.panel-btn.primary {
  background: rgba(var(--accent-rgb), 0.08);
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text);
}
.panel-btn.primary:hover { background: rgba(var(--accent-rgb), 0.14); border-color: rgba(var(--accent-rgb), 0.3); }
.panel-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.toggle { position: relative; display: inline-block; width: 40px; height: 22px; flex-shrink: 0; }
.toggle input { opacity: 0; width: 0; height: 0; }
.toggle-slider { position: absolute; inset: 0; background: var(--hf-overlay-white-6); border-radius: var(--hf-r-md); transition: var(--hf-motion-xl); cursor: pointer; }
.toggle input:checked + .toggle-slider { background: var(--accent, #d4a574); }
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
.toggle input:checked + .toggle-slider::before { transform: translateX(18px); }
</style>