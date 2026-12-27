<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref } from 'vue'
import { useRadialMenu } from '../modules/radial-menu'
import type { RadialAction } from '../modules/radial-menu'

const { actions, canAdd, addAction, removeAction, trigger, resetActions } = useRadialMenu()

const open = ref(false)
const feedback = ref('')
const newLabel = ref('')

const INSPIRATIONS = [
  '慢一点，也是在前进。',
  '完成，比完美更重要。',
  '先把第一步做完。',
  '此刻的专注，就是答案。',
  '允许自己休息。',
  '你已经做得够好了。',
]

function actionStyle(i: number) {
  const n = actions.value.length || 1
  const angle = (360 / n) * i - 90
  const rad = (angle * Math.PI) / 180
  const R = 92
  const x = Math.round(Math.cos(rad) * R)
  const y = Math.round(Math.sin(rad) * R)
  return {
    transform: open.value
      ? `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(1)`
      : 'translate(-50%, -50%) scale(0.35)',
    opacity: open.value ? '1' : '0',
    transitionDelay: open.value ? `${i * 40}ms` : '0ms',
  } as Record<string, string>
}

function feedbackFor(a: RadialAction): string {
  if (a.id === 'ra_dice' || a.label.includes('骰')) return `掷出了 ${1 + Math.floor(Math.random() * 6)} 点`
  if (a.id === 'ra_spark' || a.label.includes('灵感')) return INSPIRATIONS[Math.floor(Math.random() * INSPIRATIONS.length)]
  if (a.label.includes('呼吸')) return '跟着圆环，吸气 · 呼气'
  if (a.label.includes('水')) return '喝口水，润一润'
  if (a.label.includes('懒腰')) return '伸个懒腰，松一松肩'
  if (a.label.includes('歇') || a.label.includes('休')) return '歇一会，也是正事'
  return `已执行「${a.label}」`
}

function onTrigger(a: RadialAction) {
  trigger(a.id)
  feedback.value = feedbackFor(a)
  open.value = false
}

function onAdd() {
  if (addAction(newLabel.value)) newLabel.value = ''
}
</script>

<template>
  <section class="rdm-panel">
    <header class="rdm-head">
      <div class="rdm-head-text">
        <span class="rdm-kicker">触角 · 快捷操作</span>
        <h3 class="rdm-title">径向扇形菜单</h3>
      </div>
      <span class="rdm-count">{{ actions.length }} 个动作</span>
    </header>

    <div class="rdm-stage" :class="{ 'is-open': open }">
      <button
        v-for="(a, i) in actions"
        :key="a.id"
        class="rdm-action"
        type="button"
        :style="actionStyle(i)"
        :tabindex="open ? 0 : -1"
        :aria-hidden="!open"
        @click="onTrigger(a)"
      >
        <span class="rdm-action-icon">{{ a.icon }}</span>
        <span class="rdm-action-label">{{ a.label }}</span>
      </button>

      <button
        class="rdm-fab"
        type="button"
        :class="{ 'is-open': open }"
        :aria-expanded="open"
        aria-label="展开快捷操作"
        @click="open = !open"
      >
        <span class="rdm-fab-glyph">{{ open ? '×' : '＋' }}</span>
      </button>
    </div>

    <p class="rdm-feedback" :class="{ 'is-active': !!feedback }">
      {{ feedback || '轻点中心按钮，动作呈扇形弹出。' }}
    </p>

    <div class="rdm-manage">
      <div class="rdm-add">
        <input
          v-model="newLabel"
          class="rdm-input"
          type="text"
          maxlength="10"
          placeholder="新增一个快捷动作…"
          @keydown.enter="onAdd"
        />
        <button class="rdm-add-btn" type="button" :disabled="!canAdd" @click="onAdd">添加</button>
      </div>
      <ul class="rdm-chips">
        <li v-for="a in actions" :key="a.id" class="rdm-chip">
          <span class="rdm-chip-text">{{ a.icon }} {{ a.label }}</span>
          <button class="rdm-chip-del" type="button" aria-label="移除动作" @click="removeAction(a.id)"><UiIcon name="close" /></button>
        </li>
      </ul>
      <button class="rdm-reset" type="button" @click="resetActions">恢复默认动作</button>
    </div>
  </section>
</template>

<style scoped>
.rdm-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), .28);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(52, 40, 30, 0.55), rgba(36, 28, 22, 0.5));
  box-shadow: var(--hf-shadow-md);
  color: #f2e7d6;
}

.rdm-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
}

.rdm-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.12em; color: #d4a15a; opacity: 0.9; }
.rdm-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); color: #f7eddb; }

.rdm-count {
  flex: none;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(212, 163, 90, 0.16);
  font-size: var(--hf-f-xs);
  color: #e2c290;
}

.rdm-stage {
  position: relative;
  height: 300px;
  margin: var(--hf-s-xs) 0 var(--hf-s-sm);
}

.rdm-action,
.rdm-fab {
  position: absolute;
  left: 50%;
  top: 50%;
  border-radius: 50%;
  cursor: pointer;
  transition: transform calc(var(--hf-motion-2xl) + 20ms) cubic-bezier(0.22, 1.2, 0.36, 1), opacity calc(var(--hf-motion-xl) - 20ms) var(--hf-ease-base);
}

.rdm-action {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xxs);
  width: 62px;
  height: 62px;
  border: 1px solid rgba(212, 163, 90, 0.4);
  background: linear-gradient(160deg, rgba(72, 56, 40, 0.95), rgba(48, 36, 26, 0.95));
  color: #f0e2c8;
  pointer-events: auto;
}

.rdm-stage:not(.is-open) .rdm-action { pointer-events: none; }

.rdm-action:hover { border-color: #d4a15a; box-shadow: 0 0 14px rgba(212, 163, 90, 0.4); }
.rdm-action-icon { font-size: var(--hf-icon-sm); line-height: 1; }
.rdm-action-label { font-size: var(--hf-f-micro); letter-spacing: 0.02em; color: #d8c4a2; }

.rdm-fab {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 66px;
  height: 66px;
  transform: translate(-50%, -50%);
  border: 1px solid rgba(212, 163, 90, 0.6);
  background: radial-gradient(circle at 40% 35%, rgba(212, 163, 90, 0.95), rgba(150, 106, 48, 0.95));
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.4);
  z-index: calc(var(--hf-z-raised) + 1);
}

.rdm-fab-glyph { font-size: var(--hf-icon-lg); color: var(--w2-rdm-fab-glyph-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.9)); font-weight: var(--hf-fw-semibold); transition: transform calc(var(--hf-motion-xl) + 50ms) var(--hf-ease-base); }
[data-bg="light"] .rdm-fab-glyph { --w2-rdm-fab-glyph-fg: #2a1d10; }
.rdm-fab.is-open .rdm-fab-glyph { transform: rotate(90deg); }
.rdm-fab:active { transform: translate(-50%, -50%) scale(0.94); }

.rdm-feedback {
  min-height: 20px;
  margin: 0 0 var(--hf-s-xs);
  text-align: center;
  font-size: var(--hf-f-sm);
  color: #a8937a;
  transition: color var(--hf-motion-md) var(--hf-ease-base);
}

.rdm-feedback.is-active { color: #e2c290; }

.rdm-manage { margin-top: var(--hf-s-sm); border-top: 1px solid rgba(212, 163, 90, 0.16); padding-top: var(--hf-s-md); }
.rdm-add { display: flex; gap: var(--hf-s-sm); }

.rdm-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(212, 163, 90, 0.3);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-black-rgb), 0.22);
  color: #f2e7d6;
  font-size: var(--hf-f-sm);
}

.rdm-input::placeholder { color: #a8937a; }

.rdm-add-btn {
  flex: none;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 1px solid rgba(var(--accent-rgb), .4);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-7);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}

.rdm-add-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.rdm-chips { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); margin: var(--hf-s-md) 0 0; padding: 0; list-style: none; }

.rdm-chip {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-xs) var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(212, 163, 90, 0.26);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-black-5);
  font-size: var(--hf-f-xs);
  color: #e7d6bb;
}

.rdm-chip-del {
  width: 18px;
  height: 18px;
  line-height: 1;
  border: none;
  border-radius: 50%;
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.28);
  color: #f0c6bb;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}

.rdm-reset {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(212, 163, 90, 0.24);
  border-radius: var(--hf-r-sm);
  background: none;
  color: #c2ad8d;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.rdm-reset:hover { color: #e2c290; }
</style>
