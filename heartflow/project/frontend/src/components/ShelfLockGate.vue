<template>
  <!-- 书架锁遮罩：仅当配置了书架锁、当前在阅览殿且本会话未解锁时覆盖全屏 -->
  <transition name="slg-fade">
    <div v-if="locked" class="slg-mask" role="dialog" aria-modal="true" aria-label="书架已锁定">
      <div class="slg-card">
        <div class="slg-icon">📚</div>
        <h2 class="hf-panel-title slg-title">书架已锁定</h2>
        <p class="hf-panel-sub slg-sub">已开启书架锁，输入密码以进入阅览殿</p>
        <form class="slg-form" @submit.prevent="submit">
          <input ref="pwInput" v-model="pwd" type="password" class="slg-input" placeholder="书架锁密码" autocomplete="off" :disabled="busy" @keyup.enter="submit" />
          <button class="hf-btn" type="submit" :disabled="busy || !pwd">{{ busy ? '解锁中…' : '解锁' }}</button>
        </form>
        <p v-if="err" class="slg-err">密码不正确，请重试</p>
        <p v-if="hint" class="slg-hint">提示：{{ hint }}</p>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { useAppLock } from '../modules/app-lock'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'

const props = defineProps<{ roomId: string }>()

const lock = useAppLock()
const pwd = ref('')
const err = ref(false)
const busy = ref(false)
const pwInput = ref<HTMLInputElement | null>(null)

// 仅阅览殿房间 + 书架锁已配 + 本会话未解锁时才锁
const locked = computed(() => props.roomId === 'reading' && lock.isLocked('shelf'))
const hint = computed(() => lock.isConfigured('shelf') ? lock.getHint('shelf') : undefined)

useBodyScrollLock(locked)

function focusInput(): void {
  nextTick(() => pwInput.value?.focus())
}

watch([() => props.roomId, locked], () => {
  pwd.value = ''
  err.value = false
  if (locked.value) focusInput()
})

onMounted(() => { if (locked.value) focusInput() })

function submit(): void {
  if (!pwd.value || busy.value) return
  busy.value = true
  const ok = lock.unlock('shelf', pwd.value)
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
.slg-mask { position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center; background: rgba(8, 10, 20, .86); }
.slg-card { width: min(360px, 88vw); padding: var(--hf-s-3xl) var(--hf-s-2xl); border-radius: var(--hf-r-badge); border: 1px solid rgba(var(--accent-rgb, 150, 160, 200), .22); background: var(--bg-card, rgba(20, 24, 40, .94)); text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,.5); }
.slg-icon { font-size: 40px; margin-bottom: 12px; }
.slg-title { margin: 0 0 8px; font-size: 20px; }
.slg-sub { margin: 0 0 22px; font-size: 13px; opacity: .72; }
.slg-form { display: flex; gap: 8px; }
.slg-input { flex: 1; min-width: 0; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(var(--accent-rgb, 150,160,200),.3); background: rgba(0,0,0,.25); color: inherit; font: inherit; }
.slg-err { margin: 12px 0 0; color: #ff8a8a; font-size: 13px; }
.slg-hint { margin: 8px 0 0; font-size: 12px; opacity: .6; }
.slg-fade-enter-active, .slg-fade-leave-active { transition: opacity .2s; }
.slg-fade-enter-from, .slg-fade-leave-to { opacity: 0; }
</style>
