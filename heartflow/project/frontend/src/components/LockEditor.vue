<template>
  <div class="lke-block">
    <div class="lke-head">
      <div class="lke-title-wrap">
        <strong class="lke-title">{{ title }}</strong>
        <small class="lke-desc">{{ desc }}</small>
      </div>
      <span class="lke-badge" :class="configured ? 'on' : 'off'">{{ configured ? '已开启' : '未开启' }}</span>
    </div>

    <!-- 未配置：设置密码 -->
    <form v-if="!configured" class="lke-form" @submit.prevent="doSetup">
      <input v-model="setupPwd" type="password" class="lke-input" placeholder="设置密码" autocomplete="new-password" />
      <input v-model="setupHint" class="lke-input" placeholder="提示（可选）" />
      <button class="hf-btn" type="submit" :disabled="!setupPwd">启用</button>
      <p v-if="setupErr" class="lke-err">{{ setupErr }}</p>
    </form>

    <!-- 已配置：改密码 / 关闭 -->
    <template v-else>
      <div class="lke-subrow">
        <button class="lke-mini" type="button" @click="showChange = !showChange">{{ showChange ? '收起改密' : '修改密码' }}</button>
        <button class="lke-mini lke-mini--warn" type="button" @click="showDisable = !showDisable">{{ showDisable ? '收起关闭' : '关闭此锁' }}</button>
      </div>
      <p v-if="hint" class="lke-hint">提示：{{ hint }}</p>

      <form v-if="showChange" class="lke-form" @submit.prevent="doChange">
        <input v-model="oldPwd" type="password" class="lke-input" placeholder="当前密码" autocomplete="off" />
        <input v-model="newPwd" type="password" class="lke-input" placeholder="新密码" autocomplete="new-password" />
        <input v-model="newHint" class="lke-input" placeholder="新提示（可选）" />
        <button class="hf-btn" type="submit" :disabled="!oldPwd || !newPwd">确认修改</button>
        <p v-if="changeErr" class="lke-err">{{ changeErr }}</p>
      </form>

      <form v-if="showDisable" class="lke-form" @submit.prevent="doDisable">
        <input v-model="disablePwd" type="password" class="lke-input" placeholder="输入当前密码以关闭" autocomplete="off" />
        <button class="hf-btn hf-btn--danger" type="submit" :disabled="!disablePwd">关闭</button>
        <p v-if="disableErr" class="lke-err">{{ disableErr }}</p>
      </form>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{
  title: string
  desc: string
  configured: boolean
  hint?: string
}>()

const emit = defineEmits<{
  (e: 'setup', password: string, hint?: string): void
  (e: 'change', oldPwd: string, newPwd: string, hint?: string): void
  (e: 'disable', password: string): void
}>()

const setupPwd = ref('')
const setupHint = ref('')
const setupErr = ref('')
const oldPwd = ref('')
const newPwd = ref('')
const newHint = ref('')
const changeErr = ref('')
const disablePwd = ref('')
const disableErr = ref('')
const showChange = ref(false)
const showDisable = ref(false)

function doSetup(): void {
  setupErr.value = ''
  if (!setupPwd.value) return
  emit('setup', setupPwd.value, setupHint.value || undefined)
  if (!props.configured) {
    setupErr.value = '启用失败，请重试'
    return
  }
  setupPwd.value = ''
  setupHint.value = ''
}

function doChange(): void {
  changeErr.value = ''
  if (!oldPwd.value || !newPwd.value) return
  emit('change', oldPwd.value, newPwd.value, newHint.value || undefined)
  oldPwd.value = ''
  newPwd.value = ''
  newHint.value = ''
  showChange.value = false
}

function doDisable(): void {
  disableErr.value = ''
  if (!disablePwd.value) return
  emit('disable', disablePwd.value)
  disablePwd.value = ''
  showDisable.value = false
}
</script>

<style scoped>
.lke-block { padding: 14px 0; border-top: 1px solid rgba(var(--accent-rgb,150,160,200),.12); }
.lke-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.lke-title-wrap { display: flex; flex-direction: column; gap: 4px; }
.lke-title { font-size: 14px; }
.lke-desc { font-size: 12px; opacity: .65; }
.lke-badge { flex: none; padding: 2px 10px; border-radius: 10px; font-size: 11px; }
.lke-badge.on { background: rgba(120,200,140,.18); color: #8fd6a4; }
.lke-badge.off { background: rgba(150,160,180,.14); opacity: .7; }
.lke-subrow { display: flex; gap: 10px; margin-top: 10px; }
.lke-mini { padding: 4px 12px; border-radius: 8px; border: 1px solid rgba(var(--accent-rgb,150,160,200),.28); background: transparent; color: inherit; font: inherit; font-size: 12px; cursor: pointer; }
.lke-mini--warn { color: #e8a0a0; }
.lke-hint { margin: 8px 0 0; font-size: 12px; opacity: .55; }
.lke-form { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
.lke-input { padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(var(--accent-rgb,150,160,200),.28); background: rgba(0,0,0,.22); color: inherit; font: inherit; font-size: 13px; }
.lke-err { margin: 0; color: #ff8a8a; font-size: 12px; }
</style>
