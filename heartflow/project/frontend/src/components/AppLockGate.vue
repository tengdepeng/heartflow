<template>
  <!-- 全局启动锁遮罩：仅当配置了启动锁、本会话未解锁、且未被存储解锁门挂起时覆盖全屏 -->
  <div v-if="!suspended && lock.isLocked('startup')" class="alg-mask" role="dialog" aria-modal="true" aria-label="心流已锁定">
    <div class="alg-card">
      <div class="alg-orb"><div class="alg-orb-core"></div><div class="alg-orb-ring"></div></div>
      <h2 class="hf-panel-title alg-title">心流已锁定</h2>
      <p class="hf-panel-sub alg-sub">输入启动密码以进入你的心流</p>
      <form class="alg-form" @submit.prevent="doUnlock">
        <input ref="pwInput" v-model="pwd" type="password" class="alg-input" placeholder="启动密码" autocomplete="off" :disabled="busy" @keyup.enter="doUnlock" />
        <button class="hf-btn" type="submit" :disabled="busy || !pwd">{{ busy ? '解锁中…' : '解锁' }}</button>
      </form>
      <p v-if="err" class="alg-err">密码不正确，请重试</p>
      <p v-if="hint" class="alg-hint">提示：{{ hint }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { useAppLock } from '../modules/app-lock'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'

const props = defineProps<{ suspended?: boolean }>()
// 启动锁：App 顶层挂载。书架锁走 RoomLockGate 同款房间遮罩（见 ShelfLockGate.vue）。
const lock = useAppLock()
const pwd = ref('')
const err = ref(false)
const busy = ref(false)
const pwInput = ref<HTMLInputElement | null>(null)

const locked = computed(() => !props.suspended && lock.isLocked('startup'))
const hint = computed(() => lock.isConfigured('startup') ? lock.getHint('startup') : undefined)

useBodyScrollLock(locked)

function focusInput(): void {
  nextTick(() => pwInput.value?.focus())
}

watch(locked, (v) => {
  pwd.value = ''
  err.value = false
  if (v) focusInput()
})

onMounted(() => { if (locked.value) focusInput() })

function doUnlock(): void {
  if (!pwd.value || busy.value) return
  busy.value = true
  const ok = lock.unlock('startup', pwd.value)
  busy.value = false
  if (ok) {
    pwd.value = ''
    err.value = false
  } else {
    err.value = true
  }
}
</script>

<style scoped>
.alg-mask { position: fixed; inset: 0; z-index: 10000; display: grid; place-items: center; background: rgba(8, 10, 20, 0.86); }
.alg-card { width: min(360px, 88vw); padding: var(--hf-s-3xl) var(--hf-s-2xl); border-radius: var(--hf-r-badge); border: 1px solid rgba(var(--accent-rgb, 150, 160, 200), 0.22); background: var(--bg-card, rgba(20, 24, 40, 0.94)); text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,.5); }
.alg-orb { width: 64px; height: 64px; margin: 0 auto 18px; position: relative; }
.alg-orb-core { position: absolute; inset: 12px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, rgba(var(--accent-rgb, 150,160,200),.9), rgba(var(--accent-rgb, 150,160,200),.2)); }
.alg-orb-ring { position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgba(var(--accent-rgb, 150,160,200),.4); }
.alg-title { margin: 0 0 8px; font-size: 20px; }
.alg-sub { margin: 0 0 22px; font-size: 13px; opacity: .72; }
.alg-form { display: flex; gap: 8px; }
.alg-input { flex: 1; min-width: 0; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(var(--accent-rgb, 150,160,200),.3); background: rgba(0,0,0,.25); color: inherit; font: inherit; }
.alg-err { margin: 12px 0 0; color: #ff8a8a; font-size: 13px; }
.alg-hint { margin: 8px 0 0; font-size: 12px; opacity: .6; }
</style>
