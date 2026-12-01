<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance sm">
    <!-- 统一房间壳层 -->
    <RoomLayout
      title="风格工坊"
      kicker="自定义你的殿堂风格"
      data-enter
    >
      <template #meta>
        <!-- Overview cards -->
        <div data-enter class="sm-overview">
      <div class="sm-overview-card">
        <div class="sm-overview-value">{{ packs.length }}</div>
        <div class="sm-overview-label">风格包</div>
      </div>
      <div class="sm-overview-card">
        <div class="sm-overview-value">2</div>
        <div class="sm-overview-label">明暗模式</div>
      </div>
      <div class="sm-overview-card">
        <div class="sm-overview-value">1</div>
        <div class="sm-overview-label">导入区</div>
      </div>
    </div>
      </template>

    <!-- 我的风格包 -->
    <section data-enter class="sm-section">
      <h2 class="sm-section-title">我的风格包</h2>
      <EmptyState
        v-if="packs.length === 0"
        icon="🎨"
        title="暂无风格包，创建一个吧"
        :glow="false"
        cta-label=""
      />
      <div v-else class="sm-pack-grid">
        <article
          v-for="pack in packs"
          :key="pack.id"
          class="sm-pack-card hf-press hf-lift"
          :class="{ 'sm-pack-card--active': pack.id === activeId }"
        >
          <div class="sm-pack-colors">
            <span :style="{ background: pack.theme.colors.accent }" />
            <span :style="{ background: pack.theme.colors.bgPrimary }" />
            <span :style="{ background: pack.theme.colors.textPrimary }" />
            <span :style="{ background: pack.theme.colors.bgSecondary }" />
          </div>
          <div class="sm-pack-info">
            <h3 class="sm-pack-name">{{ pack.name }}</h3>
            <span class="sm-pack-version">v{{ pack.version }}</span>
          </div>
          <div class="sm-pack-actions">
            <button
              class="sm-pack-btn"
              :class="{ active: pack.id === activeId }"
            :disabled="pack.id === activeId"
            @click="style.activate(pack.id)"
            >
              {{ pack.id === activeId ? '使用中' : '应用' }}
            </button>
            <button class="sm-pack-btn" @click="style.exportPack(pack.id)">
              导出
            </button>
          </div>
        </article>
      </div>
    </section>

    <!-- 创建新风格包 -->
    <section data-enter class="sm-section">
      <h2 class="sm-section-title">创建新风格包</h2>
      <div class="sm-create-form">
        <div class="sm-mode-tabs">
          <button
            class="sm-mode-tab hf-press"
            :class="{ active: newPackMode === 'dark' }"
            @click="newPackMode = 'dark'"
          >
            暗色
          </button>
          <button
            class="sm-mode-tab hf-press"
            :class="{ active: newPackMode === 'light' }"
            @click="newPackMode = 'light'"
          >
            亮色
          </button>
        </div>
        <div class="sm-form-row">
          <label class="sm-form-label">风格包名称</label>
          <input
            v-model="newPackName"
            class="sm-form-input"
            placeholder="输入风格包名称"
            type="text"
          />
        </div>
        <div class="sm-form-row">
          <label class="sm-form-label">基础色</label>
          <div class="sm-palette-preview">
            <button
              v-for="c in paletteColors"
              :key="c"
              class="sm-palette-color"
              :class="{ active: newPackColor === c }"
              :style="{ background: c }"
              :aria-label="'选择颜色 ' + c"
              @click="newPackColor = c"
            />
          </div>
        </div>
        <button
          class="sm-form-btn"
          :disabled="!newPackName.trim()"
          @click="handleCreate"
        >
          创建风格包
        </button>
      </div>
    </section>

    <!-- 导入风格包 -->
    <section data-enter class="sm-section">
      <h2 class="sm-section-title">导入风格包</h2>
      <div class="sm-import-section">
        <input
          ref="fileInputRef"
          class="sr-only"
          type="file"
          accept=".hf-style.json,.json"
          @change="handleImport"
        />
        <button class="sm-import-btn" @click="fileInputRef?.click()">
          选择文件并导入
        </button>
        <p v-if="importError" class="sm-empty-hint sm-empty-hint--error">{{ importError }}</p>
        <p v-if="importSuccess" class="sm-empty-hint sm-empty-hint--success">{{ importSuccess }}</p>
      </div>
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useStyle } from '../resonance/bridges/style'
import { importStylePack } from '../modules/style'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { CATEGORY_PALETTE } from '../theme/categoryColors'

const { entranceRef, entranceClass } = useViewEntrance()
const style = useStyle()
const { packs, activeId } = style

const fileInputRef = ref<HTMLInputElement | null>(null)
const importError = ref('')
const importSuccess = ref('')

const newPackName = ref('')
const newPackColor = ref('#d4a574')
const newPackMode = ref<'dark' | 'light'>('dark')

const paletteColors = [
  CATEGORY_PALETTE[0],  // 琥珀（品牌主色）
  CATEGORY_PALETTE[3],  // 赭石
  CATEGORY_PALETTE[2],  // 古铜
  CATEGORY_PALETTE[5],  // 陶土玫
  CATEGORY_PALETTE[6],  // 烟玫
  CATEGORY_PALETTE[7],  // 雾紫（低饱和紫点缀）
  CATEGORY_PALETTE[10], // 雾青（低饱和青点缀）
  CATEGORY_PALETTE[14], // 暖锈（红·暖替）
]

function handleCreate() {
  const name = newPackName.value.trim()
  if (!name) return
  style.createFromBaseColor(name, newPackColor.value, newPackMode.value)
  newPackName.value = ''
  newPackColor.value = '#d4a574'
  newPackMode.value = 'dark'
}

function handleImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  importError.value = ''
  importSuccess.value = ''

  const reader = new FileReader()
  reader.onload = () => {
    const json = reader.result as string
    const share = importStylePack(json)
    if (!share) {
      importError.value = '文件格式不正确，请检查是否为有效的风格包文件。'
      return
    }
    style.importPack(share)
    importSuccess.value = `成功导入风格包「${share.name}」`
  }
  reader.onerror = () => {
    importError.value = '文件读取失败，请重试。'
  }
  reader.readAsText(file)
  input.value = ''
}
</script>

<style scoped>
/* =========================================================
   Style Market — Warm Amber Theme
   All classes use sm- prefix.
   ========================================================= */

/* === Base Container === */
.sm {
  position: relative;
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  background: transparent;
  color: var(--text-primary);
  isolation: isolate;
  min-height: 100%;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .sm { max-width: var(--hf-content-width-wide, 860px); }
}

.sm :deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* Ambient glow — top-left aura */
.sm::before {
  content: '';
  position: fixed;
  top: -30%;
  left: 50%;
  translate: -50% 0;
  width: 700px;
  height: 700px;
  background: radial-gradient(
    ellipse,
    rgba(var(--accent-rgb), 0.07) 0%,
    transparent 65%
  );
  pointer-events: none;
  z-index: var(--hf-z-base);
}

/* Ambient glow — bottom-right aura */
.sm::after {
  content: '';
  position: fixed;
  bottom: -25%;
  right: -15%;
  width: 500px;
  height: 500px;
  background: radial-gradient(
    ellipse,
    rgba(var(--accent-rgb), 0.04) 0%,
    transparent 70%
  );
  pointer-events: none;
  z-index: var(--hf-z-base);
}


/* === Overview Cards === */
.sm-overview {
  display: flex;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-4xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.sm-overview-card {
  flex: 1;
  padding: var(--hf-s-lg) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-white-rgb), 0.025);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  text-align: center;
  transition: border-color var(--hf-motion-lg) var(--hf-ease-base), background var(--hf-motion-lg) var(--hf-ease-base);
}

.sm-overview-card:hover {
  border-color: rgba(var(--accent-rgb), 0.25);
  background: var(--hf-overlay-white-2);
}

.sm-overview-value {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-light);
  color: var(--accent-text);
  line-height: 1.2;
  margin-bottom: var(--hf-s-xs);
}

.sm-overview-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
  letter-spacing: 1px;
}

/* === Section === */
.sm-section {
  margin-bottom: var(--hf-s-3xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.sm-section-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  margin: 0 0 var(--hf-s-lg);
  letter-spacing: 2px;
  text-transform: uppercase;
  padding-bottom: var(--hf-s-sm);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.12);
}

/* === Empty Hint === */
.sm-empty-hint {
  padding: var(--hf-s-3xl) var(--hf-s-xl);
  text-align: center;
  font-size: var(--hf-f-sm);
  color: var(--text-low);
  border-radius: var(--hf-r-md);
  border: 1px dashed rgba(var(--accent-rgb), 0.12);
  background: var(--hf-overlay-white-1);
}

.sm-empty-hint--error {
  color: #e87a6b;
  border-color: rgba(232, 122, 107, 0.2);
  background: rgba(232, 122, 107, 0.04);
  margin-top: var(--hf-s-md);
}

.sm-empty-hint--success {
  color: #7ab88a;
  border-color: rgba(122, 184, 138, 0.2);
  background: rgba(122, 184, 138, 0.04);
  margin-top: var(--hf-s-md);
}

/* === Pack Grid === */
.sm-pack-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--hf-s-md);
}

.sm-pack-card {
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-white-rgb), 0.025);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  transition: border-color var(--hf-motion-lg) var(--hf-ease-base), background var(--hf-motion-lg) var(--hf-ease-base), transform calc(calc(var(--hf-motion-sm) + 10ms) / var(--hf-animate-speed, 1)) var(--hf-ease-smooth);
}

.sm-pack-card:hover {
  background: var(--hf-overlay-white-2);
  border-color: rgba(var(--accent-rgb), 0.15);
}

.sm-pack-card--active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.06);
}

/* === Pack Colors (inline color dots) === */
.sm-pack-colors {
  display: flex;
  gap: var(--hf-s-xs);
}

.sm-pack-colors span {
  width: 24px;
  height: 24px;
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--hf-overlay-white-6);
}

/* === Pack Info === */
.sm-pack-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sm-pack-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  margin: 0;
}

.sm-pack-version {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

/* === Pack Actions === */
.sm-pack-actions {
  display: flex;
  gap: var(--hf-s-sm);
}

.sm-pack-btn {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.sm-pack-btn:hover:not(:disabled) {
  background: var(--hf-overlay-white-4);
  border-color: rgba(var(--accent-rgb), 0.25);
}

.sm-pack-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.sm-pack-btn.active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--text-primary);
}

/* === Create Form === */
.sm-create-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-2xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-white-rgb), 0.025);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

/* === Mode Tabs === */
.sm-mode-tabs {
  display: flex;
  gap: var(--hf-s-sm);
}

.sm-mode-tab {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-surface);
  color: rgba(var(--text-primary-rgb), 0.6);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  text-align: center;
}

.sm-mode-tab:hover {
  background: var(--hf-overlay-white-4);
  color: var(--text-primary);
}

.sm-mode-tab.active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--text-primary);
}

/* === Form Row === */
.sm-form-row {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.sm-form-label {
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  letter-spacing: 0.5px;
}

.sm-form-input {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md) var(--hf-ease-base);
}

.sm-form-input:focus {
  border-color: var(--accent);
}

.sm-form-input::placeholder {
  color: rgba(var(--text-primary-rgb), 0.25);
}

/* === Palette Preview === */
.sm-palette-preview {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.sm-palette-color {
  width: 32px;
  height: 32px;
  border-radius: var(--hf-r-sm);
  border: 2px solid transparent;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  padding: 0;
}

.sm-palette-color:hover {
  transform: scale(1.1);
}

.sm-palette-color.active {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px rgba(var(--accent-rgb), 0.3);
}

/* === Form Button === */
.sm-form-btn {
  align-self: flex-start;
  padding: var(--hf-s-sm) var(--hf-s-2xl);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--accent);
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.sm-form-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.25);
}

.sm-form-btn:disabled {
  opacity: 0.35;
  cursor: default;
  border-color: rgba(var(--accent-rgb), 0.08);
}

/* === Import Section === */
.sm-import-section {
  padding: var(--hf-s-2xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-white-rgb), 0.025);
  border: 1px dashed rgba(var(--accent-rgb), 0.15);
  text-align: center;
}

.sm-import-btn {
  padding: var(--hf-s-sm) var(--hf-s-2xl);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.sm-import-btn:hover {
  background: var(--hf-overlay-white-4);
  border-color: rgba(var(--accent-rgb), 0.25);
}

/* === Screen Reader Only === */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

@media (max-width: 860px) {
  .sm { padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl); }
  .sm-pack-grid { grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); }
  .sm-title { font-size: var(--hf-f-2xl); }
}

@media (max-width: 639px) {
  .sm { padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl); }
  .sm-pack-grid { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: var(--hf-s-sm); }
  .sm-pack-card { padding: var(--hf-s-md); }
  .sm-pack-actions { flex-direction: column; }
  .sm-pack-btn { width: 100%; }
}
/* W2 E�sm-overview-label �0.6=4.36 4� � 0.75 */
[data-bg="light"] .sm-overview-label { color: rgba(31, 27, 22, 0.75); }
</style>