<script setup lang="ts">
import UiIcon from '../ui/UiIcon.vue'
// ============================================================
// 外链房 · AI 模型与接口设置
//
// 背景（实证）：engine/ai 有 3035 行完整实现，config.ts 提供完整 CRUD，
// 但 .vue 侧零消费 —— 用户此前根本无法配置 API Key / baseUrl / 模型。
// 本面板即补上这层：直接调用 engine/ai/config 的既有 API，不另造存储。
//
// 合规：所有非本地端点受 external-gate 出口闸约束（宪法第 1 条 fail-closed），
// 面板只做「状态可见 + 引导去宪法页开启」，不擅自放行。
// ============================================================
import { ref, computed, onUnmounted } from 'vue'
import {
  getAIEngineConfig,
  setProviderConfig,
  removeProviderConfig,
  switchActiveProvider,
  setAIEngineEnabled,
  patchAIEngineConfig,
} from '../../engine/ai/config'
import {
  isLocalAIModelHost,
  useExternalAIConsent,
} from '../../engine/ai/external-gate'
// 注意：aiEngine 走动态 import，不静态引入 engine/ai 的 index。
// index 会拉起 provider / tauri-provider / prompt 一整条重链，把外链房的
// 静态模块图撑大，还会让只 mock 了 useRouter 的测试因缺 createRouter 而崩。
async function pingProvider(providerId: string): Promise<boolean> {
  const mod = await import('../../engine/ai')
  return mod.aiEngine.checkConnection(providerId)
}
import type { AIProviderConfig, AIProviderType } from '../../engine/ai/types'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'

import { useBodyScrollLock } from '../../composables/useBodyScrollLock'
interface ProviderRow {
  id: string
  cfg: AIProviderConfig
}

const cfg = ref(getAIEngineConfig())

/** 记忆配置兜底：存储被外部改脏时不应让整块面板白屏 */
const memory = computed(() => cfg.value.memory ?? { maxRounds: 10, enableSummarization: false })

const showForm = ref(false)
const editingId = ref<string | null>(null)
const testingId = ref<string | null>(null)
const testResult = ref<{ id: string; ok: boolean; text: string } | null>(null)
const notice = ref<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null)

const providers = computed<ProviderRow[]>(() =>
  Object.entries(cfg.value.providers ?? {}).map(([id, p]) => ({ id, cfg: p })),
)

const externalConsented = useExternalAIConsent()

/** 该提供商的端点是否会被出口闸拦截（非本地且未同意） */
function isBlocked(row: ProviderRow): boolean {
  return !isLocalAIModelHost(row.cfg.baseUrl) && !externalConsented.value
}

const TYPE_LABELS: Record<AIProviderType, string> = {
  openai: 'OpenAI 兼容',
  local: '本地推理',
  custom: '自定义',
}

function blankCfg(): AIProviderConfig {
  return {
    type: 'local',
    name: '',
    baseUrl: 'http://localhost:11434/v1',
    apiKey: '',
    model: {
      model: '',
      temperature: 0.7,
      maxTokens: 2048,
      contextWindow: 8192,
      topP: 1,
      frequencyPenalty: 0,
      presencePenalty: 0,
    },
    timeout: 30000,
    maxRetries: 2,
    retryDelay: 1000,
  }
}

const formId = ref('')
const form = ref<AIProviderConfig>(blankCfg())

let noticeTimer: ReturnType<typeof setTimeout> | undefined
function flash(kind: 'ok' | 'warn' | 'err', text: string): void {
  notice.value = { kind, text }
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = null), 4200)
}
onUnmounted(() => {
  if (noticeTimer) clearTimeout(noticeTimer)
})

function reload(): void {
  // getAIEngineConfig() returns the cached config object in place. Assigning
  // that same reference to a ref is a no-op for reactivity, so the providers
  // list stayed stale after save/delete. Snapshot the top level to force it.
  cfg.value = { ...getAIEngineConfig() }
}

function openAdd(): void {
  editingId.value = null
  formId.value = ''
  form.value = blankCfg()
  showForm.value = true
}

function openEdit(row: ProviderRow): void {
  editingId.value = row.id
  formId.value = row.id
  form.value = {
    ...row.cfg,
    model: { ...row.cfg.model },
    fallbackModels: row.cfg.fallbackModels ? [...row.cfg.fallbackModels] : undefined,
  }
  showForm.value = true
}

function save(): void {
  const id = formId.value.trim()
  if (!id) {
    flash('warn', '请填写标识（英文/数字/短横线）')
    return
  }
  if (!/^[A-Za-z0-9_-]+$/.test(id)) {
    flash('warn', '标识只能包含英文、数字、下划线与短横线')
    return
  }
  if (!form.value.baseUrl.trim()) {
    flash('warn', '请填写 API 基础地址')
    return
  }
  if (form.value.type !== 'local' && !form.value.apiKey.trim()) {
    flash('warn', '非本地推理类型需要填写 API Key')
    return
  }
  if (!form.value.model.model.trim()) {
    flash('warn', '请填写模型名称')
    return
  }
  setProviderConfig(id, {
    ...form.value,
    name: form.value.name?.trim() || undefined,
    baseUrl: form.value.baseUrl.trim(),
    apiKey: form.value.apiKey.trim(),
    model: { ...form.value.model, model: form.value.model.model.trim() },
  })
  // 首个提供商自动激活，避免配完还要手动切
  if (providers.value.length === 0) switchActiveProvider(id)
  reload()
  showForm.value = false
  editingId.value = null
  flash('ok', `已保存「${id}」`)
}

function del(row: ProviderRow): void {
  removeProviderConfig(row.id)
  reload()
  flash('ok', `已删除「${row.id}」`)
}

/** 关闭新增/编辑表单（取消按钮 / 遮罩 / Esc 共用出口） */
function closeForm(): void {
  showForm.value = false
  editingId.value = null
}

// Esc 关闭契约：表单浮层打开时才响应
useEscapeDismiss(() => showForm.value, closeForm)
useBodyScrollLock(() => showForm.value)

function activate(row: ProviderRow): void {
  if (switchActiveProvider(row.id)) {
    reload()
    flash('ok', `已切换到「${row.id}」`)
  }
}

async function test(row: ProviderRow): Promise<void> {
  testingId.value = row.id
  testResult.value = null
  try {
    const ok = await pingProvider(row.id)
    testResult.value = {
      id: row.id,
      ok,
      text: ok ? '连接成功' : '连接失败：请检查地址、密钥与模型名',
    }
  } catch (e) {
    testResult.value = {
      id: row.id,
      ok: false,
      text: `连接异常：${e instanceof Error ? e.message : String(e)}`,
    }
  } finally {
    testingId.value = null
  }
}

function toggleEngine(e: Event): void {
  setAIEngineEnabled((e.target as HTMLInputElement).checked)
  reload()
}

function patchMemory(patch: { maxRounds?: number; enableSummarization?: boolean }): void {
  patchAIEngineConfig({ memory: { ...memory.value, ...patch } })
  reload()
}
</script>

<template>
  <div class="ai-settings">
    <!-- 引擎总开关 -->
    <div class="ai-block">
      <label class="ai-master">
        <input type="checkbox" :checked="cfg.enabled" @change="toggleEngine" />
        <span class="ai-master-text">
          启用 AI 引擎
          <em>关闭时所有 AI 能力（幕僚 / 字镜 / 年度对话）都不外呼</em>
        </span>
      </label>
    </div>

    <!-- 提供商列表 -->
    <div class="ai-block">
      <div class="ai-block-head">
        <span class="hf-panel-title ai-title">提供商</span>
        <button class="hf-btn hf-btn--primary" @click="openAdd">+ 新增</button>
      </div>

      <div v-if="providers.length === 0" class="ai-empty">
        还没有配置任何提供商。点「新增」，本地 Ollama 填
        <code>http://localhost:11434/v1</code> 即可起步。
      </div>

      <div v-for="row in providers" :key="row.id" class="ai-card" :class="{ 'is-active': cfg.activeProviderId === row.id }">
        <div class="ai-card-head">
          <span class="ai-card-name">{{ row.id }}</span>
          <span class="ai-tag">{{ TYPE_LABELS[row.cfg.type] }}</span>
          <span v-if="cfg.activeProviderId === row.id" class="ai-tag ai-tag--on">当前</span>
          <span v-if="isBlocked(row)" class="ai-tag ai-tag--warn">会被出口闸拦截</span>
        </div>
        <div class="ai-card-meta">
          <span class="ai-mono">{{ row.cfg.baseUrl }}</span>
          <span class="ai-dot">·</span>
          <span class="ai-mono">{{ row.cfg.model?.model || '（未填模型）' }}</span>
        </div>

        <div v-if="isBlocked(row)" class="ai-gated">
          非本地端点：需在宪法页开启「允许远程 AI 端点」后才会真正发出请求（宪法第 1 条 · 默认拦截）。
        </div>

        <div class="ai-card-actions">
          <button class="hf-btn" :disabled="testingId === row.id" @click="test(row)">
            {{ testingId === row.id ? '测试中' : '测试连接' }}
          </button>
          <button
            v-if="cfg.activeProviderId !== row.id"
            class="hf-btn"
            @click="activate(row)"
          >
            设为当前
          </button>
          <button class="hf-btn hf-btn--ghost" @click="openEdit(row)">编辑</button>
          <button class="hf-btn hf-btn--danger" @click="del(row)">删除</button>
        </div>

        <p
          v-if="testResult && testResult.id === row.id"
          class="ai-test"
          :class="testResult.ok ? 'ai-test--ok' : 'ai-test--err'"
        >
          {{ testResult.text }}
        </p>
      </div>
    </div>

    <!-- 对话记忆 -->
    <div class="ai-block">
      <span class="hf-panel-title ai-title">对话记忆</span>
      <label class="ai-row">
        <span class="ai-label">保留最近轮数</span>
        <input
          type="number"
          min="1"
          max="100"
          class="ai-input ai-input--num"
          :value="memory.maxRounds"
          @change="patchMemory({ maxRounds: Number(($event.target as HTMLInputElement).value) })"
        />
      </label>
      <label class="ai-check">
        <input
          type="checkbox"
          :checked="memory.enableSummarization"
          @change="patchMemory({ enableSummarization: ($event.target as HTMLInputElement).checked })"
        />
        <span>超出轮数后启用摘要压缩（省 token，但会丢细节）</span>
      </label>
    </div>

    <!-- 新增 / 编辑表单 -->
    <div v-if="showForm" class="ai-modal-mask" @click.self="closeForm">
      <div class="ai-modal" role="dialog" aria-modal="true" :aria-label="editingId ? '编辑提供商' : '新增提供商'">
        <div class="ai-modal-head">
          <span>{{ editingId ? '编辑提供商' : '新增提供商' }}</span>
          <button class="ai-x" @click="closeForm" aria-label="关闭"><UiIcon name="close" /></button>
        </div>

        <div class="ai-form">
          <label class="ai-row">
            <span class="ai-label">标识 *</span>
            <input
              v-model="formId"
              class="ai-input"
              placeholder="如 ollama-local"
              :disabled="!!editingId"
            />
          </label>

          <label class="ai-row">
            <span class="ai-label">类型</span>
            <select v-model="form.type" class="ai-input">
              <option value="local">本地推理（Ollama / LM Studio 等）</option>
              <option value="openai">OpenAI 兼容</option>
              <option value="custom">自定义</option>
            </select>
          </label>

          <label class="ai-row">
            <span class="ai-label">API 基础地址 *</span>
            <input v-model="form.baseUrl" class="ai-input" placeholder="http://localhost:11434/v1" />
          </label>

          <label class="ai-row">
            <span class="ai-label">API 密钥{{ form.type === 'local' ? '（本地可留空）' : ' *' }}</span>
            <input v-model="form.apiKey" type="password" class="ai-input" autocomplete="off" />
          </label>

          <label class="ai-row">
            <span class="ai-label">模型名称 *</span>
            <input v-model="form.model.model" class="ai-input" placeholder="如 qwen2.5:7b / deepseek-chat" />
          </label>

          <div class="ai-row ai-row--split">
            <label class="hf-panel-sub ai-sub">
              <span class="ai-label">温度</span>
              <input
                v-model.number="form.model.temperature"
                type="number"
                step="0.1"
                min="0"
                max="2"
                class="ai-input ai-input--num"
              />
            </label>
            <label class="hf-panel-sub ai-sub">
              <span class="ai-label">最大输出</span>
              <input
                v-model.number="form.model.maxTokens"
                type="number"
                step="256"
                min="256"
                class="ai-input ai-input--num"
              />
            </label>
          </div>

          <label class="ai-row">
            <span class="ai-label">超时（毫秒）</span>
            <input v-model.number="form.timeout" type="number" step="1000" min="1000" class="ai-input ai-input--num" />
          </label>
        </div>

        <div class="ai-modal-foot">
          <button class="hf-btn hf-btn--ghost" @click="closeForm">取消</button>
          <button class="hf-btn hf-btn--primary" @click="save">保存</button>
        </div>
      </div>
    </div>

    <Transition name="ai-fade">
      <span v-if="notice" class="ai-notice" :class="`ai-notice--${notice.kind}`">{{ notice.text }}</span>
    </Transition>
  </div>
</template>

<style scoped>
.ai-settings {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xl);
  color: var(--text-primary);
}

.ai-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ai-block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.ai-title {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  opacity: 0.5;
}

.ai-master {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  cursor: pointer;
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-white-rgb), 0.035);
  border: 1px solid var(--hf-overlay-white-5);
}
.ai-master-text {
  font-size: var(--hf-f-base);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.ai-master-text em {
  font-style: normal;
  font-size: var(--hf-f-xs);
  opacity: 0.5;
}

.ai-empty {
  font-size: var(--hf-f-sm);
  opacity: 0.55;
  line-height: 1.7;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.ai-empty code {
  background: var(--hf-overlay-white-4);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
}

.ai-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-white-rgb), 0.035);
  border: 1px solid var(--hf-overlay-white-5);
  transition: border-color var(--hf-motion-md) var(--hf-ease-base);
}
.ai-card:hover {
  border-color: rgba(var(--accent-rgb), 0.28);
}
.ai-card.is-active {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.06);
}

.ai-card-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.ai-card-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
}
.ai-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-5);
  opacity: 0.7;
}
.ai-tag--on {
  background: rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text, var(--accent));
  opacity: 1;
}
.ai-tag--warn {
  background: rgba(224, 122, 106, 0.16);
  color: #e08a7a;
  opacity: 1;
}

.ai-card-meta {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  opacity: 0.6;
  flex-wrap: wrap;
}
.ai-mono {
  font-family: var(--font-mono, ui-monospace, monospace);
  word-break: break-all;
}
.ai-dot {
  /* W2 deep: parent .ai-card-meta already 0.6; self 0.4 -> 0.24 total, raise self to full. */
  opacity: 1;
}

.ai-gated {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  color: #e0a06a;
  background: rgba(224, 160, 106, 0.1);
}

.ai-card-actions {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.ai-test {
  margin: 0;
  font-size: var(--hf-f-xs);
}
.ai-test--ok {
  color: #7fd0bb;
}
.ai-test--err {
  color: #e08a7a;
}

.ai-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  background: var(--hf-overlay-white-3);
  color: var(--text-primary);
  border: 1px solid var(--hf-overlay-white-7);
  transition: border-color var(--hf-motion-md) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base);
}
.ai-btn:hover:not(:disabled) {
  border-color: rgba(var(--accent-rgb), 0.35);
}
.ai-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.ai-btn--primary {
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent-text, var(--accent));
  border-color: rgba(var(--accent-rgb), 0.35);
}
.ai-btn--ghost {
  background: transparent;
}
.ai-btn--danger {
  color: var(--hf-text-danger);
}

.ai-row {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ai-row--split {
  flex-direction: row;
  gap: var(--hf-s-md);
}
.ai-sub {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ai-label {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.ai-input {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-sm);
  background: var(--hf-overlay-white-3);
  border: 1px solid var(--hf-overlay-white-7);
  color: var(--text-primary);
}
.ai-input:disabled {
  opacity: 0.5;
}
.ai-input--num {
  max-width: 160px;
}
.ai-check {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  opacity: 0.85;
}

.ai-modal-mask {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-panel) + 100);
  display: grid;
  place-items: center;
  background: rgba(8, 6, 5, 0.6);
}
.ai-modal {
  width: min(460px, 92vw);
  max-height: 86vh;
  overflow-y: auto;
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  background: #1e1913;
  border: 1px solid rgba(var(--accent-rgb), 0.25);
}
.ai-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  margin-bottom: var(--hf-s-md);
}
.ai-x {
  background: none;
  border: none;
  color: var(--text-primary);
  opacity: 0.5;
  cursor: pointer;
  font-size: var(--hf-f-md);
}
.ai-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.ai-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-lg);
}

.ai-notice {
  position: fixed;
  left: 50%;
  bottom: var(--hf-s-6xl);
  transform: translateX(-50%);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-sm);
  z-index: calc(var(--hf-z-panel) + 110);
  background: #1f1b16;
  border: 1px solid rgba(var(--accent-rgb), 0.35);
}
.ai-notice--ok {
  color: #7fd0bb;
}
.ai-notice--warn {
  color: #e0a06a;
}
.ai-notice--err {
  color: #e08a7a;
}

.ai-fade-enter-active,
.ai-fade-leave-active {
  transition: opacity var(--hf-motion-md) var(--hf-ease-base);
}
.ai-fade-enter-from,
.ai-fade-leave-to {
  opacity: 0;
}
</style>
