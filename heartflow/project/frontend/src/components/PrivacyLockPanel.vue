<template>
  <!-- 锁定遮罩：覆盖全屏隐藏敏感内容 -->
  <div v-if="locked && store.isConfigured()" class="pl-lockmask" @click.self="nothing">
    <div class="pl-lockcard" role="dialog" aria-modal="true" aria-label="隐私锁已锁定">
      <div class="pl-lock-icon">🔒</div>
      <h3 class="pl-lock-title">{{ label }}已锁定</h3>
      <p class="pl-lock-sub">输入主密码以查看{{ label }}明细</p>
      <form class="pl-lockform" @submit.prevent="doUnlock">
        <input v-model="unlockPwd" type="password" class="pl-input" placeholder="主密码" autocomplete="off" />
        <button class="hf-btn" :disabled="!unlockPwd">解锁</button>
      </form>
      <p v-if="unlockErr" class="pl-err">密码不正确，请重试</p>
      <p v-if="config?.hint" class="pl-hint">提示：{{ config.hint }}</p>
    </div>
  </div>

  <!-- 管理区 -->
  <section class="pl-panel" aria-label="隐私锁">
    <header class="hf-panel-head pl-head">
      <span class="hf-panel-title pl-title">🔐 隐私锁</span>
      <span class="hf-panel-sub pl-sub">主密码守护 · 解锁查看 · 锁定时隐藏账务</span>
    </header>

    <!-- 未配置：首次设置 -->
    <div v-if="!store.isConfigured()" class="pl-block">
      <p class="pl-desc">设置主密码后，每次打开本页需先解锁才能查看收支与资产明细。</p>
      <form class="pl-form" @submit.prevent="doSetup">
        <input v-model="setupPwd" type="password" class="pl-input" placeholder="设置主密码" autocomplete="new-password" />
        <input v-model="setupHint" class="pl-input" placeholder="提示（可选，用于忘记密码时）" />
        <button class="hf-btn" :disabled="!setupPwd">启用隐私锁</button>
      </form>
    </div>

    <!-- 已配置且解锁：状态 + 管理 -->
    <template v-else>
      <div class="hf-panel-status pl-status">
        <span v-if="locked" class="pl-status-dot off"></span>
        <span>{{ locked ? '已锁定' : '已解锁' }}</span>
        <button v-if="!locked" class="pl-mini pl-mini--warn" @click="doLock">立即锁定</button>
      </div>

      <!-- 伪装模式（一本日记 · 默认关）：紧急避让或连续错误密码切到无害视图 -->
      <div class="pl-form pl-decoy">
        <label class="pl-decoy-toggle">
          <input type="checkbox" data-test="decoy-toggle" :checked="decoyConfig.enabled" @change="onDecoyToggle" />
          <span>伪装模式（默认关）</span>
        </label>
        <template v-if="decoyConfig.enabled">
          <span class="pl-form-t">无害界面</span>
          <div class="pl-form-row">
            <button v-for="v in decoyViews" :key="v.id" class="pl-mini"
              :class="{ active: decoyConfig.view === v.id }" :data-test="`decoy-view-${v.id}`"
              @click="decoy.setView(v.id)">{{ v.label }}</button>
          </div>
          <input v-model="decoyTitleInput" class="pl-input" placeholder="自定义标题（可选，最多 16 字）"
            maxlength="16" data-test="decoy-title" @change="onDecoyTitle" />
          <div class="pl-form-row">
            <button class="pl-mini pl-mini--warn" data-test="decoy-emergency" @click="onDecoyEmergency">紧急避让</button>
            <span class="pl-decoy-hint">或连续 {{ decoyConfig.maxFailures }} 次密码错误自动切入；退出须主密码；Alt+Shift+D</span>
          </div>
        </template>
      </div>

      <!-- 修改密码 -->
      <form class="pl-form" @submit.prevent="doChange">
        <span class="pl-form-t">修改主密码</span>
        <input v-model="changeOld" type="password" class="pl-input" placeholder="当前密码" autocomplete="off" />
        <div class="pl-form-row">
          <input v-model="changeNew" type="password" class="pl-input" placeholder="新密码" autocomplete="new-password" />
          <input v-model="changeHint" class="pl-input" placeholder="新提示（可选）" @keyup.enter="blurNow" />
        </div>
        <button class="hf-btn" :disabled="!changeOld || !changeNew">确认修改</button>
        <p v-if="changeErr" class="pl-err">{{ changeErr }}</p>
      </form>

      <!-- 关闭隐私锁 -->
      <form class="pl-form" @submit.prevent="doDisable">
        <span class="pl-form-t">关闭隐私锁</span>
        <div class="pl-form-row">
          <input v-model="disablePwd" type="password" class="pl-input" placeholder="输入当前密码以关闭" autocomplete="off" />
          <button class="hf-btn hf-btn--danger" :disabled="!disablePwd">关闭</button>
        </div>
        <p v-if="disableErr" class="pl-err">{{ disableErr }}</p>
      </form>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { usePrivacyLock } from '../modules/reward/privacy-lock'
import { DECOY_VIEW_LABELS, useDecoyMode, type TDecoyView } from '../modules/reward/decoy-mode'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'

const props = defineProps<{ moduleLabel?: string }>()
/** 锁定的内容名称（默认「账本」，逐日心锚传「心锚日记」等）——向后兼容 Reward 现用法 */
const label = props.moduleLabel ?? '账本'

const store = usePrivacyLock()
const decoy = useDecoyMode()
const locked = computed(() => store.locked.value)
const config = computed(() => store.config.value)
const decoyConfig = computed(() => decoy.config.value)
const decoyTitleInput = ref(decoyConfig.value.title)
const decoyViews: Array<{ id: TDecoyView; label: string }> = [
  { id: 'calendar', label: DECOY_VIEW_LABELS.calendar },
  { id: 'calculator', label: DECOY_VIEW_LABELS.calculator },
]
// 隐私锁遮罩覆盖全屏期间锁住背景滚动（不可 Esc 关闭，需先解锁）
useBodyScrollLock(() => locked.value && store.isConfigured())

function blurNow(e: Event): void {
  ;(e.target as HTMLInputElement).blur()
}

const setupPwd = ref('')
const setupHint = ref('')
const unlockPwd = ref('')
const unlockErr = ref(false)
const changeOld = ref('')
const changeNew = ref('')
const changeHint = ref('')
const changeErr = ref('')
const disablePwd = ref('')
const disableErr = ref('')

function doSetup(): void {
  if (!setupPwd.value) return
  store.setup(setupPwd.value, setupHint.value.trim() || undefined)
  setupPwd.value = ''
  setupHint.value = ''
}
function doUnlock(): void {
  const ok = store.unlock(unlockPwd.value)
  if (ok) {
    unlockErr.value = false
    unlockPwd.value = ''
    decoy.resetFailures()
    return
  }
  unlockErr.value = true
  if (decoy.recordFailure()) {
    unlockPwd.value = ''
    unlockErr.value = false
    decoy.emergencyExit()
  }
}
function onDecoyToggle(e: Event): void {
  const checked = (e.target as HTMLInputElement).checked
  if (!decoy.setEnabled(checked)) (e.target as HTMLInputElement).checked = false
}
function onDecoyTitle(): void {
  decoy.setTitle(decoyTitleInput.value)
}
function onDecoyEmergency(): void {
  decoy.emergencyExit()
}
function nothing(): void {
  /* 阻止点击遮罩空白处关闭 */
}
function doLock(): void {
  if (store.isConfigured()) store.lock(true)
}
function doChange(): void {
  changeErr.value = store.changePassword(changeOld.value, changeNew.value, changeHint.value.trim() || undefined)
    ? ''
    : '当前密码不正确，无法修改'
  if (!changeErr.value) {
    changeOld.value = ''
    changeNew.value = ''
    changeHint.value = ''
  }
}
function doDisable(): void {
  if (store.disable(disablePwd.value)) {
    disablePwd.value = ''
    disableErr.value = ''
  } else {
    disableErr.value = '密码不正确，无法关闭'
  }
}
</script>

<style scoped>
.pl-lockmask {
  position: fixed; inset: 0; z-index: calc(var(--hf-z-toast) - 1);
  background: rgba(6, 8, 6, 0.88);
  display: flex; align-items: center; justify-content: center; padding: var(--hf-s-2xl);
}
.pl-lockcard {
  width: 100%; max-width: 360px; background: rgb(var(--hf-ink-moss-32-36-31-rgb)); border: 1px solid #4a5243;
  border-radius: var(--hf-r-lg); padding: var(--hf-s-2xl) var(--hf-s-2xl); text-align: center; color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  box-shadow: var(--hf-shadow-2xl);
}
.pl-lock-icon { font-size: var(--hf-f-6xl); }
.pl-lock-title { font-size: var(--hf-f-lg); margin: var(--hf-s-sm) 0 var(--hf-s-xs); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.pl-lock-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); margin: 0 0 var(--hf-s-lg); }
.pl-lockform { display: flex; gap: var(--hf-s-sm); }
.pl-hint { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-107-117-99-rgb)); margin-top: var(--hf-s-md); }

.pl-panel { background: rgb(var(--hf-ink-moss-32-36-31-rgb)); border: 1px solid #333a33; border-radius: var(--hf-r-md); padding: var(--hf-s-md); margin-top: var(--hf-s-md); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.pl-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.pl-title { font-weight: var(--hf-fw-semibold); }
.pl-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; min-width: 120px; }

.pl-desc { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); line-height: 1.6; margin: 0 0 var(--hf-s-sm); }
.pl-form { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.pl-form:last-child { margin-bottom: 0; }
.pl-form-t { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.pl-form-row { display: flex; gap: var(--hf-s-sm); align-items: center; flex-wrap: wrap; }
.pl-input {
  flex: 1; min-width: 100px; background: #101310; border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb)); padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); font-family: inherit;
}
.pl-btn { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); border: none; border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-md); font-weight: var(--hf-fw-semibold); font-size: var(--hf-f-xs); cursor: pointer; white-space: nowrap; font-family: inherit; }
.pl-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.pl-btn--danger { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); color: #1a0f0c; }
.pl-err { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); margin: 0; }

.pl-status { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-sm); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); margin-bottom: var(--hf-s-sm); }
.pl-status-dot { width: 9px; height: 9px; border-radius: 50%; }
.pl-status-dot.on { background: #8aca70; box-shadow: 0 0 8px #8aca70; }
.pl-status-dot.off { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); box-shadow: 0 0 8px #c46a5a; }
.pl-mini { margin-left: auto; background: transparent; border: 1px solid #4a5243; color: rgb(var(--hf-ink-moss-217-222-207-rgb)); border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); cursor: pointer; }
.pl-mini--warn:hover { border-color: rgb(var(--hf-ink-warm-196-106-90-rgb)); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.pl-decoy-toggle { display: inline-flex; align-items: center; gap: var(--hf-s-xs); cursor: pointer; }
.pl-decoy-toggle input { accent-color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.pl-decoy .pl-mini.active { border-color: rgb(var(--hf-ink-warm-232-192-96-rgb)); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.pl-decoy-hint { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); line-height: 1.5; }
</style>