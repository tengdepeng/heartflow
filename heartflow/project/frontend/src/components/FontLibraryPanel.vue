<script setup lang="ts">
// ============================================================
// 全局 UI · 字体库面板（INCR-501）
// 正文 / 标题可分别选择字族，卡片以内联字体即时预览；
// 选中写入 CSS 变量全局生效并持久化。纯本地、零网络。
// ============================================================
import { ref } from 'vue'
import {
  useFontLibrary,
  FONT_SCALE_MIN,
  FONT_SCALE_MAX,
  FONT_SCALE_STEP,
} from '../modules/font-library/font-library'

const {
  presets,
  customFonts,
  bodyId,
  headingId,
  body,
  heading,
  fontScale,
  scalePercent,
  setBody,
  setHeading,
  setFontScale,
  importFont,
  removeFont,
  reset,
} = useFontLibrary()

const fontInput = ref<HTMLInputElement | null>(null)
const importError = ref('')
const importBusy = ref(false)

async function onImportFont(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  importError.value = ''
  importBusy.value = true
  try {
    await importFont(file)
  } catch (e) {
    importError.value = e instanceof Error ? e.message : '导入失败'
  } finally {
    importBusy.value = false
    input.value = ''
  }
}

function onRemoveFont(id: string): void {
  void removeFont(id)
}

/** 卡片是否为自定义字体（带删除按钮） */
function isCustom(id: string): boolean {
  return id.startsWith('custom:')
}

/** 自定义字体的元数据 id（从选择 id 去掉前缀） */
function customMetaId(selectId: string): string {
  return selectId.slice('custom:'.length)
}

/** Range input handler: keep the cast in script, never in the template. */
function onScaleInput(event: Event): void {
  const input = event.target as HTMLInputElement
  setFontScale(Number(input.value))
}

const SAMPLE_ZH = '心流所至，皆是归途'
const SAMPLE_EN = 'Mind in flow'
</script>

<template>
  <section class="flp-panel">
    <header class="flp-head">
      <span class="flp-kicker">外观 · 字体</span>
      <h4 class="flp-title">字体库</h4>
      <p class="flp-sub">正文与标题分别选字族，选中即全局生效</p>
    </header>

    <div class="flp-group">
      <div class="flp-group-head">
        <span class="flp-group-label">正文字体</span>
        <span class="flp-group-current">当前：{{ body.label }}</span>
      </div>
      <div class="flp-grid">
        <button
          v-for="p in presets"
          :key="'body-' + p.id"
          class="flp-card"
          :class="{ 'is-active': p.id === bodyId }"
          type="button"
          :title="p.desc"
          @click="setBody(p.id)"
        >
          <span class="flp-sample" :style="{ fontFamily: p.stackZh }">{{ SAMPLE_ZH }}</span>
          <span class="flp-sample-en" :style="{ fontFamily: p.stackEn }">{{ SAMPLE_EN }}</span>
          <span class="flp-name">{{ p.label }}<em>{{ p.labelEn }}</em></span>
          <span
            v-if="isCustom(p.id)"
            class="flp-card-del"
            role="button"
            tabindex="0"
            :aria-label="'删除字体 ' + p.label"
            @click.stop="onRemoveFont(customMetaId(p.id))"
            @keydown.enter.prevent.stop="onRemoveFont(customMetaId(p.id))"
            @keydown.space.prevent.stop="onRemoveFont(customMetaId(p.id))"
          >×</span>
        </button>
      </div>
      <div class="flp-import">
        <button
          class="flp-import-btn"
          type="button"
          data-test="import-font-btn"
          :disabled="importBusy"
          @click="fontInput?.click()"
        >{{ importBusy ? '导入中…' : '导入本地字体 (.ttf/.otf/.woff2)' }}</button>
        <input
          ref="fontInput"
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          hidden
          data-test="font-file-input"
          @change="onImportFont"
        />
        <span v-if="importError" class="flp-import-err" data-test="import-error">{{ importError }}</span>
        <span v-else-if="customFonts.length" class="flp-import-note">已导入 {{ customFonts.length }} 款（仅本机）</span>
      </div>
    </div>

    <div class="flp-group">
      <div class="flp-group-head">
        <span class="flp-group-label">标题字体</span>
        <span class="flp-group-current">当前：{{ heading.label }}</span>
      </div>
      <div class="flp-grid">
        <button
          v-for="p in presets"
          :key="'head-' + p.id"
          class="flp-card"
          :class="{ 'is-active': p.id === headingId }"
          type="button"
          :title="p.desc"
          @click="setHeading(p.id)"
        >
          <span class="flp-sample flp-sample--head" :style="{ fontFamily: p.stackZh }">{{ p.label }}</span>
          <span class="flp-sample-en" :style="{ fontFamily: p.stackEn }">{{ p.labelEn }}</span>
          <span class="flp-tags"><em v-for="t in p.tags" :key="t">{{ t }}</em></span>
        </button>
      </div>
    </div>

    <div class="flp-scale">
      <div class="flp-group-head">
        <span class="flp-group-label">字号缩放</span>
        <span class="flp-group-current">{{ scalePercent }}%</span>
      </div>
      <input
        class="flp-scale-range"
        type="range"
        aria-label="字号缩放"
        :min="FONT_SCALE_MIN"
        :max="FONT_SCALE_MAX"
        :step="FONT_SCALE_STEP"
        :value="fontScale"
        @input="onScaleInput"
      />
      <div class="flp-scale-legend">
        <span>90%</span>
        <span>100% 默认</span>
        <span>150%</span>
      </div>
    </div>

    <div class="flp-foot">
      <span class="flp-hint">系统 / 随包字体 + 本地导入，不联网</span>
      <button class="flp-reset" type="button" @click="reset">恢复默认</button>
    </div>
  </section>
</template>

<style scoped>
.flp-panel {
  padding: var(--hf-s-md) var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--bg-card-rgb), 0.45);
}

.flp-head { margin-bottom: var(--hf-s-md); }
.flp-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.14em; color: rgba(var(--accent-rgb), 0.85); }
.flp-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--accent); letter-spacing: 1px; }
.flp-sub { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.42); }

.flp-group { margin-bottom: var(--hf-s-md); }

.flp-group-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.flp-group-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--text-primary); letter-spacing: 0.5px; }
.flp-group-current { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); }

.flp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
  gap: var(--hf-s-sm);
}

.flp-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-3);
  color: rgba(var(--text-primary-rgb), 0.7);
  text-align: left;
  cursor: pointer;
  transition: border-color var(--hf-motion-md), background var(--hf-motion-md), transform var(--hf-motion-md);
}
.flp-card:hover { border-color: rgba(var(--accent-rgb), 0.32); transform: translateY(-1px); }
.flp-card.is-active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
  box-shadow: 0 0 0 1px rgba(var(--accent-rgb), 0.25);
}

.flp-sample {
  font-size: var(--hf-f-base);
  line-height: 1.4;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flp-sample--head { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); }

.flp-sample-en {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.04em;
  color: rgba(var(--accent-text-rgb), 0.85);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.flp-name {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--text-primary-rgb), 0.85);
}
.flp-name em {
  font-style: normal;
  font-size: var(--hf-f-micro);
  font-weight: var(--hf-fw-regular);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.flp-tags { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-top: var(--hf-s-xxs); }
.flp-tags em {
  font-style: normal;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.flp-card-del {
  position: absolute;
  top: 4px;
  right: 6px;
  width: 18px;
  height: 18px;
  line-height: 16px;
  text-align: center;
  border-radius: 50%;
  font-size: 14px;
  color: rgba(var(--text-primary-rgb), 0.5);
  cursor: pointer;
}
.flp-card-del:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12); }
.flp-card { position: relative; }

.flp-import { display: flex; flex-direction: column; gap: var(--hf-s-xxs); margin-top: var(--hf-s-sm); }
.flp-import-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  border: 1px dashed rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: rgba(var(--accent-rgb), 0.9);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.flp-import-btn:hover:not(:disabled) { border-color: var(--accent); background: rgba(var(--accent-rgb), 0.06); }
.flp-import-btn:disabled { opacity: 0.6; cursor: default; }
.flp-import-err { font-size: var(--hf-f-micro); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.flp-import-note { font-size: var(--hf-f-micro); color: rgba(var(--text-primary-rgb), 0.4); }

.flp-scale { margin-bottom: var(--hf-s-md); }
.flp-scale-range {
  width: 100%;
  accent-color: var(--accent);
  cursor: pointer;
}
.flp-scale-legend {
  display: flex;
  justify-content: space-between;
  margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.45);
}

.flp-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xs);
}

.flp-hint { font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.4); }

.flp-reset {
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--text-primary-rgb), 0.8);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.flp-reset:hover { border-color: rgba(var(--accent-rgb), 0.34); }
</style>
