<template>
  <transition name="rlg-fade">
    <div v-if="locked" class="rlg-mask" role="dialog" aria-modal="true" :aria-label="`${roomName} 已锁定`">
      <div class="rlg-card">
        <div class="rlg-icon">🔒</div>
        <h2 class="hf-panel-title rlg-title">{{ roomName }} 已锁定</h2>
        <p class="hf-panel-sub rlg-sub">该房间已开启房间锁，输入密码以进入</p>

        <form class="rlg-form" @submit.prevent="submit">
          <input
            ref="pwInput"
            v-model="pwd"
            type="password"
            class="rlg-input"
            placeholder="房间密码"
            autocomplete="off"
            @keyup.enter="submit"
          />
          <button class="hf-btn" type="submit" :disabled="!pwd">解锁</button>
        </form>

        <p v-if="err" class="rlg-err">密码不正确，请重试</p>
        <p v-if="hint" class="rlg-hint">提示：{{ hint }}</p>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
// ============================================================
// 房间级锁 · 进入遮罩（INCR-469）
// 当当前房间「已配置房间锁且本会话未解锁」时覆盖全屏，
// 校验通过即解锁。挂载于 App.vue 主内容区，随路由切换自动重判。
// ============================================================
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { useRoomLock } from '../modules/room-lock'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { getAllRooms } from '../engine/room-graph'

const props = defineProps<{ roomId: string }>()

const lock = useRoomLock()
const pwd = ref('')
const err = ref(false)
const pwInput = ref<HTMLInputElement | null>(null)

const locked = computed(() => lock.isLocked(props.roomId))
// 房间锁遮罩期间锁住背景滚动（不可 Esc 跳过，需先输入密码）
useBodyScrollLock(locked)
const hint = computed(() => lock.getHint(props.roomId))
const roomName = computed(
  () => getAllRooms().find((r) => r.id === props.roomId)?.name ?? '房间',
)

function focusInput(): void {
  nextTick(() => pwInput.value?.focus())
}

// 切换房间：清空输入与错误，若目标房间上锁则聚焦
watch(
  () => props.roomId,
  () => {
    pwd.value = ''
    err.value = false
    if (locked.value) focusInput()
  },
)

watch(locked, (v) => {
  if (v) focusInput()
})

onMounted(() => {
  if (locked.value) focusInput()
})

function submit(): void {
  if (!pwd.value) return
  if (lock.unlock(props.roomId, pwd.value)) {
    pwd.value = ''
    err.value = false
  } else {
    err.value = true
    pwd.value = ''
    focusInput()
  }
}
</script>

<style scoped>
.rlg-mask {
  position: fixed;
  inset: 0;
  z-index: calc(var(--z-modal, 9999) - 1);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hf-s-2xl);
  background:
    radial-gradient(120% 120% at 50% 30%, rgba(28, 22, 18, 0.9), rgba(10, 8, 14, 0.96));
  backdrop-filter: blur(14px);
}

.rlg-card {
  width: min(360px, 90vw);
  padding: var(--hf-s-3xl) var(--hf-s-2xl) var(--hf-s-2xl);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-md);
  text-align: center;
  background: rgba(var(--bg-card-rgb), 0.66);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-badge);
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.5), inset 0 1px 1px rgba(255, 255, 255, 0.06);
}

.rlg-icon {
  font-size: var(--hf-f-5xl);
  line-height: 1;
}

.rlg-title {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-warm-245-232-210-rgb), 0.92);
}

.rlg-sub {
  margin: 0;
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-245-232-210-rgb), 0.5);
  line-height: 1.6;
}

.rlg-form {
  display: flex;
  gap: var(--hf-s-sm);
  width: 100%;
  margin-top: var(--hf-s-xs);
}

.rlg-input {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.22);
  background: rgba(20, 16, 14, 0.5);
  color: rgba(var(--hf-ink-warm-245-232-210-rgb), 0.9);
  font-size: var(--hf-f-base);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md);
}

.rlg-input:focus {
  border-color: rgba(var(--accent-rgb), 0.85);
}

.rlg-input::placeholder {
  color: rgba(var(--hf-ink-warm-245-232-210-rgb), 0.32);
}

.rlg-btn {
  padding: 0 var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.4);
  background: rgba(var(--accent-rgb), 0.14);
  color: #e6c878;
  font-size: var(--hf-f-base);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.rlg-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.24);
}

.rlg-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.rlg-err {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: #ee8888;
}

.rlg-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-245-232-210-rgb), 0.4);
}

.rlg-fade-enter-active,
.rlg-fade-leave-active {
  transition: opacity var(--hf-motion-lg) var(--hf-ease-base);
}

.rlg-fade-enter-from,
.rlg-fade-leave-to {
  opacity: 0;
}
</style>
