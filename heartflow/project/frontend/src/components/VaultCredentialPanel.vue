<template>
  <section class="vcp" data-test="vault-credential" aria-label="凭证保险箱">
    <header class="hf-panel-head vcp-head">
      <div class="vcp-head-titles">
        <span class="hf-panel-title vcp-title">🗝️ 凭证保险箱</span>
        <span class="hf-panel-sub vcp-sub">密码条目 · 弱密审计 · 重复口令</span>
      </div>
    </header>

    <!-- 审计概览 + 洞察 -->
    <div v-if="overview.totalCredentials" class="vcp-ov" data-test="vcp-ov">
      <div class="vcp-ov-box"><strong class="vcp-ov-num">{{ overview.totalCredentials }}</strong><span class="vcp-ov-label">条目</span></div>
      <div class="vcp-ov-box"><strong class="vcp-ov-num">{{ overview.weakCount }}</strong><span class="vcp-ov-label">弱密</span></div>
      <div class="vcp-ov-box"><strong class="vcp-ov-num">{{ overview.reusedCount }}</strong><span class="vcp-ov-label">重复</span></div>
      <div class="vcp-ov-box"><strong class="vcp-ov-num">{{ overview.emptyCount }}</strong><span class="vcp-ov-label">空密</span></div>
      <div class="vcp-rate">
        <span class="vcp-chip">弱率 {{ overview.weakRate }}%</span>
        <span class="vcp-chip">复率 {{ overview.reusedRate }}%</span>
      </div>
    </div>
    <ul v-if="insights.length" class="vcp-insights" data-test="vcp-insights">
      <li v-for="(it, i) in insights" :key="i" class="vcp-insight">💡 {{ it }}</li>
    </ul>

    <p v-if="!overview.totalCredentials && !overview.totalAssets && !overview.totalArchives" class="vcp-empty" data-test="vcp-empty">
      保险库还空着。把常用账号的登录信息收进来，解锁后即可一键复制密码。
    </p>

    <!-- 新增 / 编辑凭证 -->
    <div class="vcp-card" data-test="vcp-card-new">
      <div class="vcp-card-head">
        <span class="vcp-card-title">{{ editingId ? '✏️ 编辑凭证' : '✏️ 新增凭证' }}</span>
        <button v-if="editingId" class="vcp-mini" data-test="vcp-cancel-edit" type="button" @click="cancelEdit">取消编辑</button>
      </div>
      <form class="vcp-add" @submit.prevent="doSave">
        <input v-model="form.title" class="vcp-input" data-test="vcp-title" placeholder="标题（如 邮箱）" required />
        <input v-model="form.username" class="vcp-input" data-test="vcp-username" placeholder="账号" required />
        <input v-model="form.password" class="vcp-input" data-test="vcp-password" placeholder="密码" required />
        <input v-model="form.url" class="vcp-input" data-test="vcp-url" placeholder="网址（可选）" />
        <select v-model="form.category" class="vcp-select" data-test="vcp-category">
          <option v-for="c in CATEGORIES" :key="c.id" :value="c.id">{{ c.icon }} {{ c.name }}</option>
        </select>
        <input v-model="form.notes" class="vcp-input vcp-input--wide" data-test="vcp-notes" placeholder="备注（可选）" />
        <button class="hf-btn" data-test="vcp-create" type="submit">{{ editingId ? '保存修改' : '存入' }}</button>
      </form>
      <p v-if="editingId" class="vcp-editing-hint" data-test="vcp-editing-hint">正在编辑「{{ editingTitle }}」，保存后将刷新更新时间。</p>
    </div>

    <!-- 凭证分组列表 -->
    <div class="vcp-card" data-test="vcp-card-list">
      <div class="vcp-card-head">
        <span class="vcp-card-title">🔐 我的凭证</span>
        <input v-model.trim="query" class="vcp-input vcp-input--grow" data-test="vcp-query" placeholder="搜索标题 / 账号 / 网址" />
        <button
          v-if="webauthn.available && webauthn.platformAvailable"
          class="hf-btn vcp-btn--wh"
          :data-test="'vcp-' + (webauthn.registered ? 'wh-unlock' : 'wh-register')"
          @click="webauthn.registered ? handleAuthenticate() : handleRegister()"
          :title="whMsg || (webauthn.registered ? '用 Windows Hello 验证身份' : '注册 Windows Hello 生物识别')"
        >
          🪪 {{ webauthn.registered ? '解锁' : '注册' }}
        </button>
        <button
          v-if="webauthn.registered"
          class="hf-btn hf-btn--danger"
          data-test="vcp-wh-clear"
          title="注销 Windows Hello"
          @click="handleClearWebAuthn()"
        ><UiIcon name="close" /></button>
      </div>
      <p v-if="whMsg" class="vcp-wh-msg">{{ whMsg }}</p>

      <p v-if="!credentials.length" class="vcp-empty">还没有密码条目，先在上面添加一条。</p>

      <div v-for="group in grouped" :key="group.category.id" class="vcp-group" :data-test="`vcp-group-${group.category.id}`">
        <div class="vcp-group-title">{{ group.category.icon }} {{ group.category.name }} · {{ group.items.length }}</div>
        <ul class="vcp-cr-list">
          <li v-for="c in group.items" :key="c.id" class="vcp-cr" :data-test="`vcp-cr-${c.id}`">
            <div class="vcp-cr-main">
              <div class="vcp-cr-name">
                <strong>{{ c.title || c.username }}</strong>
                <span class="vcp-strength" :class="`vcp-strength--${strengthTone(c.password)}`" :data-test="`vcp-strength-${c.id}`">
                  {{ strengthLabel(c.password) }}
                </span>
              </div>
              <div class="vcp-cr-meta">{{ c.username }}</div>
              <div class="vcp-pwd">
                <span :data-test="`vcp-pwdtext-${c.id}`">{{ revealId === c.id ? c.password || '(空)' : maskPassword(c.password) }}</span>
                <button class="vcp-mini" :data-test="`vcp-reveal-${c.id}`" type="button" @click="toggleReveal(c.id)">{{ revealId === c.id ? '隐藏' : '显示' }}</button>
                <button class="vcp-mini" :data-test="`vcp-copy-${c.id}`" type="button" @click="copyText(c.password)">复制</button>
              </div>
              <div v-if="c.url" class="vcp-cr-meta">{{ c.url }}</div>
              <div v-if="c.notes" class="vcp-cr-note">{{ c.notes }}</div>
            </div>
            <div class="vcp-cr-ops">
              <button class="vcp-mini" :data-test="`vcp-edit-${c.id}`" type="button" @click="startEdit(c)">编辑</button>
              <button class="vcp-mini" :data-test="`vcp-remove-${c.id}`" type="button" @click="removeCredential(c.id)">删除</button>
            </div>
          </li>
        </ul>
      </div>
    </div>

    <!-- 安全审计：弱密 / 重复 -->
    <div v-if="weakList.length" class="vcp-card" data-test="vcp-card-weak">
      <div class="vcp-card-head"><span class="vcp-card-title">⚠️ 弱密码</span><span class="vcp-card-count">{{ weakList.length }} 条</span></div>
      <ul class="vcp-audit-list">
        <li v-for="w in weakList" :key="w.id" class="vcp-audit" :data-test="`vcp-weak-${w.id}`">
          <span class="vcp-audit-dot vcp-audit-dot--weak"></span>
          <span class="vcp-audit-name">{{ w.title }}</span>
          <span class="vcp-score">{{ w.score }}分 · {{ w.label }}</span>
        </li>
      </ul>
    </div>

    <div v-if="reusedList.length" class="vcp-card" data-test="vcp-card-reused">
      <div class="vcp-card-head"><span class="vcp-card-title">🔁 重复密码</span><span class="vcp-card-count">{{ reusedList.length }} 条</span></div>
      <ul class="vcp-audit-list">
        <li v-for="r in reusedList" :key="r.id" class="vcp-audit" :data-test="`vcp-reused-${r.id}`">
          <span class="vcp-audit-dot vcp-audit-dot--reused"></span>
          <span class="vcp-audit-name">{{ r.title }}</span>
          <span class="vcp-score">同密 ×{{ r.count }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed, onMounted } from 'vue'
import { storage } from '../engine/storage'
import { createCredential, updateCredential, searchCredentials, credentialsByCategory, maskPassword, DEFAULT_VAULT_CATEGORIES } from '../modules/vault/vault-entries'
import type { Credential, CredentialInput, VaultCategory } from '../modules/vault/vault-entries'
import { vaultOverview, weakPasswords, reusedPasswords, vaultInsights } from '../modules/vault/vault-analytics'
import { evaluatePasswordStrength } from '../modules/vault/password-generator'
// H8: WebAuthn Windows Hello 生物识别（纯本地，零联网）
import { checkWebAuthnSupport, registerWebAuthn, authenticateWebAuthn, clearWebAuthn } from '../composables/useWebAuthn'
import type { WebAuthnSupport } from '../composables/useWebAuthn'

const CREDENTIALS_KEY = 'hf:vault_credentials'
const CATEGORIES: VaultCategory[] = DEFAULT_VAULT_CATEGORIES

const credentials = ref<Credential[]>([])
const query = ref('')
const revealId = ref('')
/** INCR-449：正在编辑的凭证 id（空 = 新增态） */
const editingId = ref('')
const editingTitle = ref('')

// H8: WebAuthn Windows Hello 状态
const webauthn = ref<WebAuthnSupport>({ available: false, platformAvailable: false, registered: false })
const whMsg = ref('')
async function refreshWebAuthn() {
  webauthn.value = await checkWebAuthnSupport()
}
onMounted(async () => { load(); await refreshWebAuthn() })

const form = ref<CredentialInput>({
  title: '',
  username: '',
  password: '',
  url: '',
  notes: '',
  category: 'login',
})

function load(): void {
  const list = storage.getKV<Credential[]>(CREDENTIALS_KEY, [])
  credentials.value = Array.isArray(list) ? [...list] : []
}
function persist(): void {
  storage.setKV(CREDENTIALS_KEY, credentials.value)
}
// onMounted 已合并到上面的 async 版本，同时做 load + refreshWebAuthn

const overview = computed(() => vaultOverview(credentials.value))
const insights = computed(() => vaultInsights(credentials.value, [], []))
const weakList = computed(() => weakPasswords(credentials.value))
const reusedList = computed(() => reusedPasswords(credentials.value))
const grouped = computed(() => credentialsByCategory(searchCredentials(credentials.value, query.value), CATEGORIES))

function resetForm(): void {
  form.value.title = ''
  form.value.username = ''
  form.value.password = ''
  form.value.url = ''
  form.value.notes = ''
  form.value.category = 'login'
  editingId.value = ''
  editingTitle.value = ''
}

/** INCR-449：新增 / 编辑共用入口（编辑态走 updateCredential） */
function doSave(): void {
  const t = form.value.title.trim()
  const u = form.value.username.trim()
  const pw = form.value.password
  if (!t || !u || !pw) return
  if (editingId.value) {
    credentials.value = credentials.value.map(c =>
      c.id === editingId.value ? updateCredential(c, { ...form.value }) : c,
    )
    persist()
    resetForm()
    return
  }
  credentials.value = [...credentials.value, createCredential({ ...form.value })]
  persist()
  resetForm()
}

/** INCR-449：把已有凭证回填进表单进入编辑态 */
function startEdit(c: Credential): void {
  editingId.value = c.id
  editingTitle.value = c.title || c.username
  form.value.title = c.title
  form.value.username = c.username
  form.value.password = c.password
  form.value.url = c.url
  form.value.notes = c.notes
  form.value.category = c.category
  revealId.value = ''
}

function cancelEdit(): void {
  resetForm()
}

function removeCredential(id: string): void {
  credentials.value = credentials.value.filter(c => c.id !== id)
  if (editingId.value === id) resetForm()
  persist()
}

// H8: Windows Hello 生物识别处理
async function handleRegister() {
  whMsg.value = '准备注册 Windows Hello…'
  const res = await registerWebAuthn('heartflow-vault')
  if (res.success) {
    whMsg.value = '✅ Windows Hello 注册成功'
  } else {
    whMsg.value = `❌ ${res.error ?? '注册失败'}`
  }
  await refreshWebAuthn()
}
async function handleAuthenticate() {
  whMsg.value = '请用 Windows Hello 验证身份…'
  const res = await authenticateWebAuthn()
  if (res.success) {
    whMsg.value = '✅ Windows Hello 验证通过'
  } else {
    whMsg.value = `❌ ${res.error ?? '验证失败'}`
  }
}
function handleClearWebAuthn() {
  clearWebAuthn()
  whMsg.value = 'Windows Hello 凭证已注销'
  refreshWebAuthn()
}

function toggleReveal(id: string): void {
  revealId.value = revealId.value === id ? '' : id
}

async function copyText(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    }
  } catch {
    /* 剪贴板不可用时静默忽略 */
  }
}

function strengthLabel(password: string): string {
  if (!password) return '空密码'
  return evaluatePasswordStrength(password).label
}
function strengthTone(password: string): string {
  if (!password) return 'empty'
  const s = evaluatePasswordStrength(password).score
  if (s >= 60) return 'ok'
  return 'weak'
}
</script>

<style scoped>
.vcp {
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  background: linear-gradient(180deg, rgba(var(--accent-rgb, 212, 165, 116), 0.05), rgba(var(--accent-rgb, 212, 165, 116), 0.02));
  border: 1px solid color-mix(in srgb, var(--accent, #d4a574) 22%, transparent);
}
.vcp-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--hf-s-md); }
.vcp-head-titles { display: flex; flex-direction: column; }
.vcp-title { font-size: 1.05rem; font-weight: var(--hf-fw-bold); color: var(--text, #2b2b35); }
.vcp-sub { font-size: 0.78rem; color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48)); margin-top: var(--hf-s-xxs); }

.vcp-ov { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); align-items: center; margin-bottom: var(--hf-s-sm); }
.vcp-ov-box { display: flex; flex-direction: column; align-items: center; min-width: 56px; padding: var(--hf-s-sm) var(--hf-s-sm); background: rgba(var(--hf-white-rgb), 0.5); border-radius: var(--hf-r-md); }
.vcp-ov-num { font-size: 1.15rem; font-weight: var(--hf-fw-bold); color: var(--accent); }
.vcp-ov-label { font-size: 0.72rem; color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48)); margin-top: var(--hf-s-xxs); }
.vcp-rate { display: flex; gap: var(--hf-s-xs); margin-left: auto; flex-wrap: wrap; }
.vcp-chip, .vcp-score { font-size: 0.72rem; padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(var(--accent-rgb, 212, 165, 116), 0.1); color: var(--accent); }

.vcp-insights { list-style: none; padding: 0; margin: 0 0 var(--hf-s-md); display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.vcp-insight { font-size: 0.8rem; color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48)); }

.vcp-empty { font-size: 0.82rem; color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48)); padding: var(--hf-s-sm) 0; }
.vcp-card { margin-top: var(--hf-s-md); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--hf-overlay-white-11); border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.12); }
.vcp-card-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.vcp-card-title { font-weight: var(--hf-fw-bold); color: var(--text, #2b2b35); }
.vcp-card-count { font-size: 0.74rem; color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48)); }

.vcp-add { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.vcp-input, .vcp-select { padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.25); background: var(--hf-white); font-size: 0.82rem; color: var(--text, #2b2b35); }
.vcp-input { flex: 1; min-width: 110px; }
.vcp-input--wide { min-width: 180px; }
.vcp-input--grow { flex: 1 1 auto; max-width: 260px; }
.vcp-select { min-width: 120px; }
.vcp-btn { padding: var(--hf-s-sm) var(--hf-s-md); border: none; border-radius: var(--hf-r-sm); background: var(--accent, #d4a574); color: var(--hf-white); font-size: 0.82rem; cursor: pointer; }
.vcp-mini { padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb, 212, 165, 116),0.25); background: transparent; font-size: 0.76rem; color: var(--accent); cursor: pointer; }

.vcp-group { margin-top: var(--hf-s-sm); }
.vcp-group-title { font-size: 0.78rem; font-weight: var(--hf-fw-semibold); color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48)); margin-bottom: var(--hf-s-xs); }
.vcp-cr-list { list-style: none; padding: 0; margin: 0; }
.vcp-cr { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-xs); border-bottom: 1px dashed rgba(var(--accent-rgb, 212, 165, 116),0.15); }
.vcp-cr:last-child { border-bottom: none; }
.vcp-cr-main { min-width: 0; }
.vcp-cr-name { display: flex; align-items: center; gap: var(--hf-s-xs); }
.vcp-cr-name strong { font-size: 0.86rem; color: var(--text, #2b2b35); }
.vcp-cr-meta, .vcp-cr-note { font-size: 0.74rem; color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48)); }
.vcp-strength { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-pill); }
.vcp-strength--ok { background: #3aa06a22; color: #2f8a58; }
.vcp-strength--weak { background: #c46a5a22; color: #b55544; }
.vcp-strength--empty { background: #9a9aab22; color: #8b8d9a; }
.vcp-pwd { display: flex; align-items: center; gap: var(--hf-s-xs); font-size: 0.8rem; color: var(--text, #2b2b35); margin-top: var(--hf-s-xxs); flex-wrap: wrap; }
.vcp-cr-ops { display: flex; gap: var(--hf-s-xs); }
.vcp-editing-hint { margin: var(--hf-s-sm) 0 0; font-size: 0.76rem; color: var(--accent); }

.vcp-audit-list { list-style: none; padding: 0; margin: 0; }
.vcp-audit { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) var(--hf-s-xs); border-bottom: 1px dashed rgba(var(--accent-rgb, 212, 165, 116),0.15); }
.vcp-audit:last-child { border-bottom: none; }
.vcp-audit { align-items: center; }
.vcp-audit-dot { width: 9px; height: 9px; flex: 0 0 9px; border-radius: 50%; }
.vcp-audit-dot--weak { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.vcp-audit-dot--reused { background: #d9a03c; }
.vcp-audit-name { font-size: 0.82rem; color: var(--text, #2b2b35); min-width: 0; flex: 1; }
</style>