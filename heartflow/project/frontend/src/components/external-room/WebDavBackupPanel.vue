<script setup lang="ts">
// ============================================================
// 外链房 · WebDAV 可选备份面板（P3，默认关）
// 用户主动把「加密快照」PUT 到自建 WebDAV，零后端、无自动同步。
// 复用 CloudSync 的 AES-GCM 快照格式；本面板只负责配置与手动触发。
// 开关默认 false；不开或不点 = 零出网。
// ============================================================
import { ref, computed, onUnmounted } from 'vue'
import {
  getWebDavConfig,
  setWebDavEnabled,
  saveWebDavConfig,
  hasRequiredConfig,
  uploadEncryptedBackup,
  type WebDavConfig,
} from '../../modules/data-sovereignty/webdav-backup'

const cfg = ref<WebDavConfig>(getWebDavConfig())
const enabled = computed({
  get: () => cfg.value.enabled,
  set: (v: boolean) => { setWebDavEnabled(v); cfg.value = getWebDavConfig() },
})
const url = ref(cfg.value.url)
const username = ref(cfg.value.username)
const password = ref(cfg.value.password)
const syncPassphrase = ref(cfg.value.syncPassphrase)
const ready = computed(() => hasRequiredConfig(cfg.value))
const busy = ref(false)
const notice = ref<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null)

function flash(kind: 'ok' | 'warn' | 'err', text: string): void {
  notice.value = { kind, text }
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = null), 4600)
}
let noticeTimer: ReturnType<typeof setTimeout> | undefined
onUnmounted(() => { if (noticeTimer) clearTimeout(noticeTimer) })

function refresh(): void { cfg.value = getWebDavConfig() }

function save(): void {
  saveWebDavConfig({ url: url.value, username: username.value, password: password.value, syncPassphrase: syncPassphrase.value })
  refresh()
  flash('ok', '配置已保存到本地（仅存本机，不上传）')
}

function fmt(iso: string | null): string {
  if (!iso) return '—'
  try { return new Date(iso).toLocaleString('zh-CN') } catch { return iso }
}

async function backupNow(): Promise<void> {
  if (!enabled.value) { flash('warn', '请先开启 WebDAV 备份'); return }
  if (!ready.value) { flash('warn', '请先保存完整的地址、账号、密码与加密口令'); return }
  busy.value = true
  try {
    const r = await uploadEncryptedBackup('webdav-panel')
    if (r.ok) {
      flash('ok', `已上传加密快照（HTTP ${r.status} · ${(r.bytes / 1024).toFixed(1)} KB）`)
    } else if (r.reason === 'disabled') {
      flash('warn', r.message)
    } else {
      flash('err', r.message)
    }
  } finally {
    busy.value = false
    refresh()
  }
}
</script>

<template>
  <div class="wd">
    <!-- 安全须知 -->
    <div class="wd-banner">
      <span class="wd-banner-title">WebDAV 可选备份 · 默认关闭</span>
      <p class="wd-hint">
        这是一条<strong>用户主动</strong>的出网通道：只有你点「立即备份」才会把<strong>加密快照</strong>发到你自建的 WebDAV。
        没有定时任务、没有自动同步。服务器拿到的是 AES-GCM 密文，看不到你的笔记与情绪原文。
        所有配置只存本机。
      </p>
    </div>

    <!-- 开关 -->
    <div class="wd-block wd-block--switch">
      <div class="wd-switch-meta">
        <span class="hf-panel-title wd-title">① 启用 WebDAV 备份</span>
        <span class="wd-switch-state" :class="enabled ? 'is-on' : 'is-off'">{{ enabled ? '已开启' : '已关闭（默认）' }}</span>
      </div>
      <button
        class="wd-switch"
        :class="{ 'is-on': enabled }"
        role="switch"
        :aria-checked="enabled"
        aria-label="启用 WebDAV 备份"
        @click="enabled = !enabled"
      ><span class="wd-switch-knob"></span></button>
    </div>

    <template v-if="enabled">
      <!-- 配置 -->
      <div class="wd-block">
        <span class="hf-panel-title wd-title">② 自建 WebDAV 配置</span>
        <p class="wd-hint">填你自己的 WebDAV 目录地址（如 <code>https://dav.example.com/heartflow/</code>），应用会把快照 PUT 进去。</p>
        <div class="wd-fields">
          <label class="wd-field">
            <span>服务地址</span>
            <input v-model="url" class="wd-input" type="text" placeholder="https://dav.example.com/heartflow/" />
          </label>
          <label class="wd-field">
            <span>账号</span>
            <input v-model="username" class="wd-input" type="text" autocomplete="off" placeholder="WebDAV 用户名" />
          </label>
          <label class="wd-field">
            <span>密码</span>
            <input v-model="password" class="wd-input" type="password" autocomplete="off" placeholder="WebDAV 密码" />
          </label>
          <label class="wd-field">
            <span>快照加密口令</span>
            <input v-model="syncPassphrase" class="wd-input" type="password" autocomplete="off" placeholder="用于加密快照（忘了无法恢复）" />
          </label>
        </div>
        <button class="hf-btn hf-btn--ghost" @click="save">保存配置到本地</button>
      </div>

      <!-- 操作 -->
      <div class="wd-block">
        <span class="hf-panel-title wd-title">③ 手动备份</span>
        <div class="wd-actions">
          <button class="hf-btn hf-btn--primary" :disabled="busy || !ready" @click="backupNow">
            {{ busy ? '上传中…' : '⬆ 立即备份（加密）' }}
          </button>
        </div>
        <p v-if="!ready" class="wd-hint wd-hint--warn">配置未填全，无法备份。快照加密口令不可为空。</p>
      </div>

      <!-- 状态 -->
      <div class="hf-panel-status wd-status">
        <div class="wd-stat"><span>最近备份</span><b>{{ fmt(cfg.lastAt) }}</b></div>
        <div v-if="cfg.lastError" class="wd-stat wd-stat--err"><span>上次错误</span><b>{{ cfg.lastError }}</b></div>
      </div>
    </template>

    <Transition name="wd-fade">
      <span v-if="notice" class="wd-notice" :class="`wd-notice--${notice.kind}`">{{ notice.text }}</span>
    </Transition>
  </div>
</template>

<style scoped>
.wd { display: flex; flex-direction: column; gap: var(--hf-s-xl); color: var(--text-primary); }
.wd-banner {
  display: flex; flex-direction: column; gap: var(--hf-s-sm);
  padding: var(--hf-s-md); border-radius: var(--hf-r-md);
  background: rgba(var(--hf-accent-rgb, 212,165,116), 0.05);
  border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.22);
}
.wd-banner-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: var(--accent); }
.wd-hint { margin: 0; font-size: var(--hf-f-xs); opacity: 0.55; line-height: 1.7; }
.wd-hint--warn { color: #e0a06a; opacity: 0.9; }
.wd-hint code { opacity: 0.8; }
.wd-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.wd-block--switch { flex-direction: row; align-items: center; justify-content: space-between; }
.wd-switch-meta { display: flex; flex-direction: column; gap: 2px; }
.wd-title { font-size: var(--hf-f-xs); letter-spacing: 1px; opacity: 0.55; }
.wd-switch-state { font-size: var(--hf-f-xs); }
.wd-switch-state.is-on { color: #7fd0bb; }
.wd-switch-state.is-off { opacity: 0.6; }
.wd-switch {
  width: 46px; height: 26px; flex: none; border-radius: var(--hf-r-pill); cursor: pointer;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.18);
  position: relative; transition: background var(--hf-motion-md) var(--hf-ease-base);
}
.wd-switch.is-on { background: rgba(var(--hf-accent-rgb, 212,165,116), 0.55); }
.wd-switch-knob {
  position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 50%;
  background: var(--text-primary); transition: transform var(--hf-motion-md) var(--hf-ease-base);
}
.wd-switch.is-on .wd-switch-knob { transform: translateX(20px); }
.wd-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--hf-s-sm); }
.wd-field { display: flex; flex-direction: column; gap: 4px; }
.wd-field > span { font-size: var(--hf-f-xs); opacity: 0.6; }
.wd-input {
  width: 100%; box-sizing: border-box; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-sm); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); color: var(--text-primary); font-family: inherit;
}
.wd-input::placeholder { opacity: 0.4; }
.wd-actions { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.wd-status {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: var(--hf-s-sm); padding: var(--hf-s-md); border-radius: var(--hf-r-md);
  background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
}
.wd-stat { display: flex; flex-direction: column; gap: 2px; font-size: var(--hf-f-xs); }
.wd-stat > span { opacity: 0.5; }
.wd-stat > b { font-weight: var(--hf-fw-medium); font-size: var(--hf-f-sm); }
.wd-stat--err > b { color: #e08a7a; opacity: 0.9; word-break: break-all; }
.wd-notice {
  position: fixed; left: 50%; bottom: 64px; transform: translateX(-50%);
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-pill); font-size: var(--hf-f-sm);
  z-index: calc(var(--hf-z-panel) + 110); background: #1f1b16; border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.35);
  max-width: 80vw; text-align: center;
}
.wd-notice--ok { color: #7fd0bb; }
.wd-notice--warn { color: #e0a06a; }
.wd-notice--err { color: #e08a7a; }
.wd-fade-enter-active, .wd-fade-leave-active { transition: opacity var(--hf-motion-md) var(--hf-ease-base); }
.wd-fade-enter-from, .wd-fade-leave-to { opacity: 0; }
</style>
