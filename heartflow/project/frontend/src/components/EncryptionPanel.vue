<template>
  <section class="en-panel" aria-label="数据加密">
    <header class="hf-panel-head en-head">
      <span class="hf-panel-title en-title">🧪 数据加密</span>
      <span class="hf-panel-sub en-sub">口令加密账本备份 · 下载加密文件 · 解密恢复</span>
    </header>

    <!-- 尚无备份：加密当前账本 -->
    <div v-if="!backup" class="en-block">
      <p class="en-desc">使用口令将当前全部记账记录加密保存。加密文件可下载防丢失；需同一口令才能恢复。</p>
      <form class="en-form" @submit.prevent="doSave">
        <div class="en-row">
          <input v-model="pwd" type="password" class="en-input" placeholder="加密口令" autocomplete="new-password" />
          <input v-model="label" class="en-input en-label" placeholder="备份备注（可选）" />
          <button class="hf-btn" :disabled="!pwd">加密并备份</button>
        </div>
      </form>
    </div>

    <!-- 已有备份：状态 + 恢复/下载/清除 -->
    <template v-else>
      <div class="hf-panel-status en-status">
        <span class="en-status-t">已加密备份</span>
        <span class="en-status-meta">{{ backup.label }} · {{ fmtDate(backup.savedAt) }}</span>
        <span class="en-status-enc">RC4 流加密 · {{ backup.box.ct.length }} 字符</span>
      </div>

      <form class="en-form" @submit.prevent="doRestore">
        <span class="en-form-t">解密恢复</span>
        <div class="en-row">
          <input v-model="restorePwd" type="password" class="en-input" placeholder="加密口令" autocomplete="off" />
          <button class="hf-btn" :disabled="!restorePwd">恢复账本</button>
        </div>
        <p v-if="restoreErr" class="en-err">口令错误或数据损坏，无法恢复</p>
        <p v-if="restored" class="en-ok">已恢复 {{ restored }} 条记录，并写入账本</p>
      </form>

      <div class="en-actions">
        <button class="en-mini" @click="download">⬇ 下载加密文件(.json)</button>
        <button class="en-mini en-mini--danger" @click="clear">🗑 清除备份</button>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDataEncryption } from '../modules/reward/data-encryption'
import { showToast } from '../modules/toast'
import { askConfirm } from '../composables/useConfirm'
import type { RewardRecord } from '../modules/reward/reward-list'

const props = defineProps<{ records: RewardRecord[] }>()
const emit = defineEmits<{ (e: 'update:records', list: RewardRecord[]): void }>()

const enc = useDataEncryption()
const backup = computed(() => enc.backup.value)
const pwd = ref('')
const label = ref('')
const restorePwd = ref('')
const restoreErr = ref(false)
const restored = ref<number | null>(null)

function doSave(): void {
  if (!pwd.value) return
  if (!props.records.length) {
    showToast('当前账本还没有记录，无需加密备份', 'info')
    return
  }
  enc.saveBackup(props.records, pwd.value, label.value.trim() || undefined)
  pwd.value = ''
  label.value = ''
}
function doRestore(): void {
  const list = enc.restoreBackup(restorePwd.value)
  if (!list) {
    restoreErr.value = true
    return
  }
  restoreErr.value = false
  restored.value = list.length
  emit('update:records', list)
}
function download(): void {
  const text = enc.backupText()
  if (!text) return
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = '心流账本-加密备份.json'
  a.click()
  URL.revokeObjectURL(url)
}
async function clear(): Promise<void> {
  if (await askConfirm('清除加密备份？该操作不可撤销。', { danger: true })) {
    enc.clearBackup()
    restored.value = null
    restorePwd.value = ''
  }
}
function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<style scoped>
.en-panel { background: rgb(var(--hf-ink-moss-32-36-31-rgb)); border: 1px solid #333a33; border-radius: var(--hf-r-md); padding: var(--hf-s-md); margin-top: var(--hf-s-md); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.en-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.en-title { font-weight: var(--hf-fw-semibold); }
.en-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; min-width: 120px; }

.en-desc { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); line-height: 1.6; margin: 0 0 var(--hf-s-sm); }
.en-form { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.en-form-t { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.en-row { display: flex; gap: var(--hf-s-sm); align-items: center; flex-wrap: wrap; }
.en-input { flex: 1; min-width: 100px; background: #101310; border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); border-radius: var(--hf-r-sm); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); font-family: inherit; }
.en-label { flex: 0 1 180px; }
.en-btn { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); border: none; border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-md); font-weight: var(--hf-fw-semibold); font-size: var(--hf-f-xs); cursor: pointer; white-space: nowrap; font-family: inherit; }
.en-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.en-err { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); margin: 0; }
.en-ok { font-size: var(--hf-f-xs); color: #8aca70; margin: 0; }

.en-status { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.en-status-t { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.en-status-meta { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
.en-status-enc { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-107-117-99-rgb)); }

.en-actions { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.en-mini { background: transparent; border: 1px solid #4a5243; color: rgb(var(--hf-ink-moss-217-222-207-rgb)); border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); cursor: pointer; font-family: inherit; }
.en-mini:hover { border-color: var(--accent-blue); color: var(--accent-text); }
[data-bg="light"] .en-mini:hover { color: color-mix(in srgb, var(--accent) 35%, white); }
.en-mini--danger:hover { border-color: rgb(var(--hf-ink-warm-196-106-90-rgb)); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
</style>