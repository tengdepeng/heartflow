<template>
  <!-- 无害界面：不含任何心流品牌、真实条目文本或计数 -->
  <div class="dmo-root" :aria-label="title">
    <header class="dmo-head">
      <h2 class="dmo-title">{{ title }}</h2>
      <button class="dmo-back" type="button" data-test="decoy-exit-open" @click="showExit = true">返回</button>
    </header>

    <!-- 空白日历：只画年月日几何，零标记 -->
    <div v-if="config.view === 'calendar'" class="dmo-calendar" data-test="decoy-calendar">
      <div class="dmo-monthbar">
        <button type="button" class="dmo-nav" data-test="decoy-prev" @click="shiftMonth(-1)">‹</button>
        <span>{{ year }} 年 {{ month }} 月</span>
        <button type="button" class="dmo-nav" data-test="decoy-next" @click="shiftMonth(1)">›</button>
      </div>
      <div class="dmo-weekdays"><span v-for="w in weekdays" :key="w">{{ w }}</span></div>
      <div class="dmo-grid">
        <span v-for="(d, i) in cells" :key="i" class="dmo-cell" :class="{ empty: d === null }">{{ d ?? '' }}</span>
      </div>
    </div>

    <!-- 普通计算器：纯四则，无 eval -->
    <div v-else class="dmo-calc" data-test="decoy-calculator">
      <div class="dmo-display" data-test="decoy-display">{{ display }}</div>
      <div class="dmo-keys">
        <button v-for="k in keys" :key="k" type="button" class="dmo-key" @click="press(k)">{{ k }}</button>
      </div>
    </div>

    <!-- 返回验证：不提「伪装」「真实数据」，错误密码静默留在当前无害界面 -->
    <div v-if="showExit" class="dmo-exitmask" role="dialog" aria-modal="true" aria-label="验证">
      <form class="dmo-exitcard" @submit.prevent="doExit">
        <input v-model="exitPwd" type="password" class="dmo-input" placeholder="请输入密码" autocomplete="off" data-test="decoy-exit-pwd" />
        <button type="submit" class="dmo-submit" :disabled="!exitPwd" data-test="decoy-exit-submit">确定</button>
        <button type="button" class="dmo-cancel" @click="cancelExit">取消</button>
        <p v-if="exitErr" class="dmo-err" data-test="decoy-exit-err">密码不正确</p>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  buildBlankMonth,
  decoyTitle,
  evaluateDecoyExpression,
  useDecoyMode,
} from '../modules/reward/decoy-mode'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'

const decoy = useDecoyMode()
const config = computed(() => decoy.config.value)
const title = computed(() => decoyTitle(config.value))

const now = new Date()
const year = ref(now.getFullYear())
const month = ref(now.getMonth() + 1)
const weekdays = ['日', '一', '二', '三', '四', '五', '六']
const cells = computed(() => buildBlankMonth(year.value, month.value))

function shiftMonth(delta: number): void {
  const d = new Date(year.value, month.value - 1 + delta, 1)
  year.value = d.getFullYear()
  month.value = d.getMonth() + 1
}

const display = ref('0')
const keys = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '+', '=']
function press(k: string): void {
  if (k === '=') {
    const r = evaluateDecoyExpression(display.value)
    if (r !== null) display.value = r
    return
  }
  display.value = display.value === '0' || display.value === '错误' ? k : (display.value + k).slice(0, 32)
}

const showExit = ref(false)
const exitPwd = ref('')
const exitErr = ref(false)
useBodyScrollLock(() => true)

function cancelExit(): void {
  showExit.value = false
  exitPwd.value = ''
  exitErr.value = false
}

function doExit(): void {
  if (!exitPwd.value) return
  if (decoy.exit(exitPwd.value)) {
    exitPwd.value = ''
    exitErr.value = false
    showExit.value = false
  } else {
    exitErr.value = true
    exitPwd.value = ''
  }
}
</script>

<style scoped>
.dmo-root {
  position: fixed; inset: 0; z-index: 10001;
  background: #f7f7f5; color: #333;
  display: flex; flex-direction: column; align-items: center;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
  padding: 24px 16px;
}
.dmo-head { width: 100%; max-width: 420px; display: flex; align-items: center; justify-content: space-between; margin-bottom: 24px; }
.dmo-title { margin: 0; font-size: 18px; font-weight: 500; }
.dmo-back { border: 1px solid #d8d8d4; background: #fff; border-radius: 8px; padding: 6px 12px; font-size: 13px; color: #555; cursor: pointer; }
.dmo-calendar { width: 100%; max-width: 420px; background: #fff; border: 1px solid #e6e6e2; border-radius: 12px; padding: 16px; }
.dmo-monthbar { display: flex; align-items: center; justify-content: space-between; font-size: 15px; margin-bottom: 12px; }
.dmo-nav { border: none; background: transparent; font-size: 22px; color: #666; cursor: pointer; padding: 0 10px; }
.dmo-weekdays, .dmo-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; text-align: center; }
.dmo-weekdays { font-size: 12px; color: #999; margin-bottom: 6px; }
.dmo-cell { min-height: 34px; line-height: 34px; font-size: 13px; color: #444; }
.dmo-cell.empty { color: transparent; }
.dmo-calc { width: 100%; max-width: 320px; background: #fff; border: 1px solid #e6e6e2; border-radius: 12px; overflow: hidden; }
.dmo-display { padding: 24px 16px; text-align: right; font-size: 28px; min-height: 72px; overflow: hidden; text-overflow: ellipsis; background: #fbfbfa; }
.dmo-keys { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 10px; }
.dmo-key { border: 1px solid #ecece8; background: #fafaf8; border-radius: 8px; padding: 14px 0; font-size: 16px; cursor: pointer; color: #333; }
.dmo-key:active { background: #ededeb; }
.dmo-exitmask { position: fixed; inset: 0; z-index: 2; background: rgba(0, 0, 0, 0.32); display: grid; place-items: center; }
.dmo-exitcard { width: min(300px, 88vw); background: #fff; border-radius: 12px; padding: 20px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 12px 36px rgba(0, 0, 0, 0.16); }
.dmo-input { padding: 10px 12px; border: 1px solid #d8d8d4; border-radius: 8px; font: inherit; }
.dmo-submit { padding: 9px 12px; border: none; border-radius: 8px; background: #4a6b8a; color: #fff; cursor: pointer; }
.dmo-submit:disabled { opacity: 0.5; cursor: not-allowed; }
.dmo-cancel { padding: 6px; border: none; background: transparent; color: #888; cursor: pointer; font-size: 13px; }
.dmo-err { margin: 0; color: #b35b52; font-size: 12px; }
</style>
