<template>
  <section class="lsp lsp-panel">
    <header class="hf-panel-head lsp-head">
      <h3 class="hf-panel-title lsp-title">🌐 语言设置</h3>
      <p class="hf-panel-sub lsp-sub">界面语言 · 翻译状态</p>
    </header>

    <div class="lsp-cards">
      <button
        v-for="lang in languages"
        :key="lang.code"
        class="lsp-card"
        :class="{ 'lsp-card--active': currentLocale === lang.code }"
        @click="onSwitch(lang.code)"
      >
        <span class="lsp-card-name">{{ lang.label }}</span>
        <span class="lsp-card-native">{{ lang.native }}</span>
        <span v-if="currentLocale === lang.code" class="lsp-card-on">当前</span>
      </button>
    </div>

    <div class="lsp-preview">
      <h4 class="lsp-h">翻译预览</h4>
      <ul class="lsp-prev-list">
        <li v-for="sample in samples" :key="sample.key" class="lsp-prev">
          <span class="lsp-prev-key">{{ sample.key }}</span>
          <span class="lsp-prev-val">{{ sample.val }}</span>
        </li>
      </ul>
    </div>

    <div class="lsp-coverage">
      <h4 class="lsp-h">翻译覆盖</h4>
      <div v-for="lang in languages" :key="lang.code" class="lsp-cov-row">
        <span class="lsp-cov-name">{{ lang.label }}</span>
        <div class="lsp-cov-bar"><div class="lsp-cov-fill" :style="{ width: `${coverageOf(lang.code)}%` }" /></div>
        <span class="lsp-cov-n">{{ coverageOf(lang.code) }}/{{ totalKeys }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/modules/i18n'
import { getLocaleMap, type SupportedLocale } from '@/modules/i18n/types'

const { locale, setLocale } = useI18n()
const currentLocale = computed(() => locale.value)

const languages = [
  { code: 'zh-CN' as SupportedLocale, label: '中文', native: '简体中文' },
  { code: 'en' as SupportedLocale, label: 'English', native: 'English' },
  { code: 'ja' as SupportedLocale, label: '日本語', native: '日本語' },
]

const samples = computed(() => [
  { key: 'common.save', val: tKey('common.save') },
  { key: 'settings.language', val: tKey('settings.language') },
  { key: 'nav.study', val: tKey('nav.study') },
  { key: 'time.minutesAgo', val: tKey('time.minutesAgo', { n: 5 }) },
  { key: 'note.empty', val: tKey('note.empty') },
])

function tKey(key: string, params?: Record<string, string | number>) {
  const map = getLocaleMap(currentLocale.value)
  let text = map[key]
  if (text === undefined) return key
  if (params) for (const [k, v] of Object.entries(params)) text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v))
  return text
}

const totalKeys = computed(() => {
  const zh = getLocaleMap('zh-CN')
  return Object.keys(zh).length
})
function coverageOf(code: SupportedLocale): number {
  const map = getLocaleMap(code)
  const total = totalKeys.value || 1
  const filled = Object.values(map).filter(v => typeof v === 'string' && v.length > 0).length
  return Math.round((filled / total) * 100)
}

function onSwitch(code: SupportedLocale) {
  setLocale(code)
}
</script>

<style scoped>
.lsp-panel {
  background: var(--hf-surface);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-radius);
  box-shadow: var(--hf-shadow);
  padding: var(--hf-s-lg);
  color: var(--hf-text);
  max-width: 480px;
}
.lsp-head { margin-bottom: var(--hf-s-md); }
.lsp-title { margin: 0; font-size: var(--hf-f-md); }
.lsp-sub { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-xs); color: var(--w2-lsp-sub-fg, var(--hf-text-muted)); }
.lsp-cards { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.lsp-card {
  flex: 1; position: relative; display: flex; flex-direction: column; gap: var(--hf-s-xxs);
  background: var(--hf-bg); border: 1px solid var(--hf-border); border-radius: var(--hf-radius);
  padding: var(--hf-s-sm); cursor: pointer; color: var(--hf-text); text-align: left;
}
.lsp-card--active { border-color: var(--hf-primary); box-shadow: 0 0 0 1px var(--hf-primary); }
.lsp-card-name { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.lsp-card-native { font-size: var(--hf-f-xs); color: var(--w2-lsp-card-native-fg, var(--hf-text-muted)); }
.lsp-card-on { position: absolute; top: 6px; right: var(--hf-s-sm); font-size: var(--hf-f-xs); color: #0c0a08; background: var(--hf-primary); border-radius: var(--hf-r-xs); padding: var(--hf-s-xxs) var(--hf-s-xs); }
.lsp-h { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-sm); color: var(--w2-lsp-h-fg, var(--hf-text-muted)); }
.lsp-preview { margin-bottom: var(--hf-s-md); }
.lsp-prev-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.lsp-prev { display: flex; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.lsp-prev-key { color: var(--w2-lsp-prev-key-fg, var(--hf-text-muted)); min-width: 120px; }
.lsp-prev-val { color: var(--hf-text); }
.lsp-coverage { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.lsp-cov-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.lsp-cov-name { min-width: 64px; }
.lsp-cov-bar { flex: 1; height: 6px; background: var(--hf-border); border-radius: var(--hf-r-pill); overflow: hidden; }
.lsp-cov-fill { height: 100%; background: var(--hf-primary); }
.lsp-cov-n { color: var(--w2-lsp-cov-n-fg, var(--hf-text-muted)); min-width: 56px; text-align: right; }


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .lsp-sub { --w2-lsp-sub-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .lsp-card-native { --w2-lsp-card-native-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .lsp-h { --w2-lsp-h-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .lsp-prev-key { --w2-lsp-prev-key-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .lsp-cov-n { --w2-lsp-cov-n-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .lsp-card-on { color: rgb(var(--hf-ink-gray-255-255-255-rgb)); }
</style>
