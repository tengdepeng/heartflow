<template>
  <section class="dscp">
    <header class="hf-panel-head dscp-header">
      <h2 class="hf-panel-title dscp-title">🔌 数据源连接器</h2>
      <p class="hf-panel-sub dscp-sub">多源适配 · 连接管理 · 缓存 · 错误恢复</p>
    </header>

    <div class="dscp-stats">
      <span class="dscp-stat"><b>{{ connector.connectedSources.value.length }}</b> 已连接</span>
      <span class="dscp-stat"><b>{{ connector.sources.value.length }}</b> 源总数</span>
      <span class="dscp-stat"><b>{{ cacheStats.total }}</b> 缓存条目</span>
      <span class="dscp-stat"><b>{{ cacheStats.totalHits }}</b> 命中</span>
      <span class="dscp-stat"><b>{{ connector.errors.value.length }}</b> 错误</span>
    </div>

    <div class="dscp-body">
      <!-- 左列：数据源列表 + 注册 -->
      <div class="dscp-col">
        <div class="dscp-list">
          <div
            v-for="s in connector.sources.value"
            :key="s.id"
            class="dscp-src"
            :class="{ 'is-error': statusOf(s) === 'error' }"
            :data-testid="`dscp-src-${s.id}`"
          >
            <div class="dscp-src-top">
              <span class="dscp-src-name">{{ s.name }}</span>
              <span class="hf-panel-status dscp-badge" :class="'dscp-badge--' + statusOf(s)">{{ statusLabel(statusOf(s)) }}</span>
            </div>
            <div class="dscp-src-meta">
              <span class="dscp-chip">{{ typeLabel(s.type) }}</span>
              <span class="dscp-chip">{{ s.format.toUpperCase() }}</span>
              <span class="dscp-src-url" :title="s.source">{{ s.source }}</span>
            </div>
            <div class="dscp-src-sub">{{ subMeta(s) }}</div>
            <div class="dscp-src-actions">
              <button
                type="button"
                class="hf-btn dscp-btn--connect"
                :disabled="isConnectingOrConnected(s)"
                @click="connect(s.id)"
              >连接</button>
              <button
                type="button"
                class="hf-btn"
                :disabled="statusOf(s) === 'idle' || statusOf(s) === 'disconnected'"
                @click="disconnect(s.id)"
              >断开</button>
              <button
                type="button"
                class="hf-btn"
                :disabled="statusOf(s) !== 'error'"
                @click="reconnect(s.id)"
              >重连</button>
              <button
                type="button"
                class="hf-btn hf-btn--danger"
                @click="unregister(s.id)"
              >注销</button>
            </div>
          </div>
          <p v-if="connector.sources.value.length === 0" class="dscp-empty" data-testid="dscp-empty">
            尚未注册数据源，可在下方注册或一键添加示例
          </p>
        </div>

        <!-- 注册表单 -->
        <div class="dscp-form">
          <span class="dscp-form-label">注册数据源</span>
          <div class="dscp-form-row">
            <input v-model="form.name" class="dscp-input" placeholder="名称" data-testid="dscp-name" />
            <select v-model="form.type" class="dscp-input dscp-select">
              <option v-for="t in TYPE_ORDER" :key="t" :value="t">{{ typeLabel(t) }}</option>
            </select>
            <select v-model="form.format" class="dscp-input dscp-select">
              <option value="json">JSON</option>
              <option value="csv">CSV</option>
              <option value="xml">XML</option>
            </select>
          </div>
          <div class="dscp-form-row">
            <input v-model="form.source" class="dscp-input" placeholder="数据地址（https://… 或标识）" data-testid="dscp-source" />
          </div>
          <div class="dscp-form-row dscp-form-row--options">
            <label class="dscp-opt"><input v-model="form.autoConnect" type="checkbox" /> 自动连接</label>
            <label class="dscp-opt"><input v-model="form.enableCache" type="checkbox" /> 启用缓存</label>
            <label v-if="form.type === 'polling'" class="dscp-opt">
              轮询间隔 <input v-model.number="form.pollingInterval" type="number" min="1000" step="1000" class="dscp-num" /> ms
            </label>
          </div>
          <div class="dscp-form-actions">
            <button type="button" class="hf-btn hf-btn--primary" @click="register" data-testid="dscp-register">
              注册
            </button>
            <button
              v-for="p in PRESETS"
              :key="p.name"
              type="button"
              class="hf-btn"
              @click="registerPreset(p)"
            >{{ p.name }}</button>
          </div>
        </div>
      </div>

      <!-- 右列：缓存 + 错误 + 订阅 -->
      <div class="dscp-col">
        <div class="dscp-block">
          <div class="dscp-block-head">
            <span class="dscp-block-label">缓存</span>
            <button type="button" class="hf-btn hf-btn--sm" data-testid="dscp-clear-cache" @click="clearAllCache">清空</button>
            <button type="button" class="hf-btn hf-btn--sm" @click="clearExpiredCache">清过期</button>
          </div>
          <p class="dscp-block-body">
            条目 {{ cacheStats.total }} · 命中 {{ cacheStats.totalHits }} · 过期 {{ cacheStats.expired }}
          </p>
        </div>

        <div class="dscp-block">
          <div class="dscp-block-head">
            <span class="dscp-block-label">错误</span>
            <button type="button" class="hf-btn hf-btn--sm" data-testid="dscp-clear-errors" @click="clearErrors">清空</button>
          </div>
          <div v-if="connector.errors.value.length === 0" class="dscp-block-body dscp-muted">无错误记录</div>
          <ul v-else class="dscp-errors">
            <li v-for="e in connector.errors.value" :key="e.code" class="dscp-error">
              <span class="dscp-error-code">{{ e.code }}</span>
              <span class="dscp-error-msg">{{ e.message }}</span>
              <span class="dscp-error-time">{{ fmtTime(e.timestamp) }}</span>
            </li>
          </ul>
        </div>

        <div class="dscp-block">
          <span class="dscp-block-label">订阅</span>
          <p class="dscp-block-body">活动订阅 {{ activeSubscriptions }} 个</p>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import {
  useDataSourceConnector,
  type DataSourceConfig,
  type DataSourceType,
  type ConnectionRecord,
} from '../modules/visualization/datasource-connector'

const connector = useDataSourceConnector()

const TYPE_ORDER: DataSourceType[] = ['static', 'polling', 'streaming', 'websocket', 'rest-api']

const TYPE_LABELS: Record<DataSourceType, string> = {
  static: '静态',
  polling: '轮询',
  streaming: '流式',
  websocket: 'WebSocket',
  'rest-api': 'REST API',
}

const STATUS_LABELS: Record<string, string> = {
  idle: '空闲',
  connecting: '连接中',
  connected: '已连接',
  disconnected: '已断开',
  error: '错误',
  reconnecting: '重连中',
}

const PRESETS: Array<{ name: string; config: Omit<DataSourceConfig, 'id'> }> = [
  { name: '静态示例', config: { name: '静态示例', type: 'static', source: '/data/sample.json', format: 'json' } },
  { name: '轮询示例', config: { name: '轮询示例', type: 'polling', source: '/api/feed', format: 'json', pollingInterval: 5000 } },
  { name: 'REST 示例', config: { name: 'REST 示例', type: 'rest-api', source: 'https://example.com/api/data', format: 'json', timeout: 8000 } },
]

const form = reactive({
  name: '',
  type: 'static' as DataSourceType,
  format: 'json' as 'json' | 'csv' | 'xml',
  source: '',
  autoConnect: false,
  enableCache: true,
  pollingInterval: 5000,
})

const cacheStats = computed(() => connector.getCacheStats())

const activeSubscriptions = computed(
  () => connector.subscriptions.value.filter((s) => s.active).length,
)

function statusOf(s: DataSourceConfig): string {
  return connector.connections.value[s.id]?.status ?? 'idle'
}

function recordOf(s: DataSourceConfig): ConnectionRecord | undefined {
  return connector.connections.value[s.id]
}

function typeLabel(t: DataSourceType): string {
  return TYPE_LABELS[t]
}

function statusLabel(st: string): string {
  return STATUS_LABELS[st] ?? st
}

function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString('zh-CN', { hour12: false })
}

function subMeta(s: DataSourceConfig): string {
  const r = recordOf(s)
  const parts: string[] = [`连接 ${fmtTime(r?.connectedAt)}`]
  if (r?.latency != null) parts.push(`延迟 ${Math.round(r.latency)}ms`)
  if (r?.errorCount) parts.push(`错误 ${r.errorCount} 次`)
  if (r?.lastError) parts.push(r.lastError)
  return parts.join(' · ')
}

function isConnectingOrConnected(s: DataSourceConfig): boolean {
  const st = statusOf(s)
  return st === 'connected' || st === 'connecting' || st === 'reconnecting'
}

function register(): void {
  if (!form.name.trim() || !form.source.trim()) return
  const cfg: Omit<DataSourceConfig, 'id'> = {
    name: form.name.trim(),
    type: form.type,
    format: form.format,
    source: form.source.trim(),
    autoConnect: form.autoConnect,
    enableCache: form.enableCache,
    pollingInterval: form.type === 'polling' ? form.pollingInterval : undefined,
  }
  connector.registerSource(cfg as DataSourceConfig)
  form.name = ''
  form.source = ''
  form.autoConnect = false
}

function registerPreset(p: { name: string; config: Omit<DataSourceConfig, 'id'> }): void {
  const cfg: Omit<DataSourceConfig, 'id'> = { ...p.config, name: `${p.name}${suffixSeq(p.name)}` }
  connector.registerSource(cfg as DataSourceConfig)
}

let presetSeq = 0
function suffixSeq(name: string): string {
  const existing = connector.sources.value.some((s) => s.name === name)
  if (!existing) return ''
  presetSeq += 1
  return ` ${presetSeq}`
}

function connect(id: string): void {
  void connector.connectSource(id).catch(() => undefined)
}

function disconnect(id: string): void {
  connector.disconnectSource(id)
}

function reconnect(id: string): void {
  void connector.reconnectSource(id).catch(() => undefined)
}

function unregister(id: string): void {
  connector.unregisterSource(id)
}

function clearAllCache(): void {
  connector.clearAllCache()
}

function clearExpiredCache(): void {
  connector.clearExpiredCache()
}

function clearErrors(): void {
  connector.clearErrors()
}
</script>

<style scoped>
.dscp {
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin-top: var(--hf-s-lg);
}

.dscp-header {
  margin-bottom: var(--hf-s-md);
}

.dscp-title {
  margin: 0;
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.02em;
}

.dscp-sub {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  opacity: 0.55;
}

.dscp-stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm) var(--hf-s-lg);
  padding: var(--hf-s-sm) var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-6);
  font-size: var(--hf-f-xs);
  opacity: 0.8;
}

.dscp-stat b {
  color: var(--warning);
  font-variant-numeric: tabular-nums;
  margin-right: var(--hf-s-xs);
}

.dscp-body {
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: var(--hf-s-lg);
}

.dscp-col {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  min-width: 0;
}

.dscp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.dscp-src {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid transparent;
}

.dscp-src.is-error {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.5);
}

.dscp-src-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.dscp-src-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
}

.dscp-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  white-space: nowrap;
}

.dscp-badge--idle,
.dscp-badge--disconnected {
  background: var(--hf-overlay-white-6);
  opacity: 0.75;
}

.dscp-badge--connecting,
.dscp-badge--reconnecting {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.18);
  color: var(--warning);
}

.dscp-badge--connected {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  color: #b9c9a6;
}

.dscp-badge--error {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.25);
  color: #e0a08a;
}

.dscp-src-meta {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  min-width: 0;
}

.dscp-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-4);
  white-space: nowrap;
}

.dscp-src-url {
  font-size: var(--hf-f-xs);
  opacity: 0.55;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  font-family: ui-monospace, monospace;
}

.dscp-src-sub {
  font-size: var(--hf-f-xs);
  opacity: 0.5;
  font-variant-numeric: tabular-nums;
}

.dscp-src-actions {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.dscp-empty {
  margin: var(--hf-s-xs) 0;
  font-size: var(--hf-f-xs);
  /* W2 deep: inherited warm white at 0.5 -> 4.34; 0.6 lifts above 4.5 (light override stays 0.9). */
  opacity: 0.6;
  text-align: center;
  padding: var(--hf-s-sm) 0;
}

.dscp-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-6);
}

.dscp-form-label {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}

.dscp-form-row {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: center;
}

.dscp-form-row--options {
  flex-wrap: wrap;
  gap: var(--hf-s-xs) var(--hf-s-md);
}

.dscp-input {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-xs);
}

.dscp-input:focus {
  outline: none;
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.5);
}

.dscp-select {
  flex: 0 0 auto;
}

.dscp-num {
  width: 80px;
  padding: var(--hf-s-xs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-xs);
}

.dscp-opt {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  opacity: 0.8;
}

.dscp-form-actions {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.dscp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-9);
  background: var(--hf-overlay-white-4);
  color: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: background var(--hf-motion-md), opacity var(--hf-motion-md);
}

.dscp-btn:hover:not(:disabled) {
  background: var(--hf-overlay-white-8);
}

.dscp-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.dscp-btn--primary {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.5);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.16);
  color: var(--warning);
}

.dscp-btn--connect {
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.45);
  color: var(--success);
}

.dscp-btn--danger {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.45);
  color: var(--danger);
}

.dscp-btn--sm {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.dscp-block {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-6);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.dscp-block-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.dscp-block-label {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
  flex: 1;
}

.dscp-block-body {
  margin: 0;
  font-size: var(--hf-f-xs);
  opacity: 0.75;
  font-variant-numeric: tabular-nums;
}

.dscp-muted {
  opacity: 0.65;
}

/* W2 visualization-studio 浅底对比度：稀释型提 opacity，深底 base 不动。
   .dscp-muted 覆盖 .dscp-block-body 的 0.75 ⇒ 须用复合选择器提到 0.9。
   金 var(--warning) 压中灰 rgb(201,192,168) 仅 1.06 → 深棕金 #5c410c（5.33）。 */
[data-bg="light"] .dscp-sub,
[data-bg="light"] .dscp-empty,
[data-bg="light"] .dscp-form-label,
[data-bg="light"] .dscp-block-label,
[data-bg="light"] .dscp-block-body.dscp-muted { opacity: 0.9; }
[data-bg="light"] .dscp-btn--primary { color: #5c410c; }

.dscp-errors {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.dscp-error {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.1);
}

.dscp-error-code {
  color: #e0a08a;
  font-family: ui-monospace, monospace;
  white-space: nowrap;
}

.dscp-error-msg {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dscp-error-time {
  opacity: 0.5;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 720px) {
  .dscp-body {
    grid-template-columns: 1fr;
  }
}
</style>
