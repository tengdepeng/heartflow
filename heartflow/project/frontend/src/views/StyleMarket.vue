<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance sm">
    <!-- 统一房间壳层 -->
    <RoomLayout
      :headless="shellProps.embedded"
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
      <!-- 弹性条款：编辑内置风格包开关（默认关，关闭时内置包只读） -->
      <label class="sm-edit-toggle">
        <input
          type="checkbox"
          :checked="style.isBuiltinEditEnabled()"
          @change="style.setBuiltinEditEnabled(($event.target as HTMLInputElement).checked)"
        />
        <span>允许编辑内置风格包</span>
        <span class="sm-edit-toggle-hint">开启后可修改内置包并可一键恢复出厂默认</span>
      </label>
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
          :class="{ 'sm-pack-card--active': pack.id === style.activeId }"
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
              :class="{ active: pack.id === style.activeId }"
            :disabled="pack.id === style.activeId"
            @click="style.activate(pack.id)"
            >
              {{ pack.id === style.activeId ? '使用中' : '应用' }}
            </button>
            <button class="sm-pack-btn" @click="style.exportPack(pack.id)">
              导出
            </button>
            <!-- 弹性条款：仅开关开启时，内置风格包显示编辑/恢复入口 -->
            <template v-if="style.isBuiltinEditEnabled() && style.isBuiltinPack(pack.id)">
              <button class="sm-pack-btn" :aria-label="`编辑内置风格包 ${pack.name}`" @click="openEdit(pack)">
                编辑
              </button>
              <button
                v-if="style.hasPackOverride(pack.id)"
                class="sm-pack-btn"
                :aria-label="`恢复默认 ${pack.name}`"
                @click="style.resetBuiltinPack(pack.id)"
              >
                恢复默认
              </button>
            </template>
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
          aria-label="输入风格包名称" />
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
        aria-label="导入风格包文件" />
        <button class="sm-import-btn" @click="fileInputRef?.click()">
          选择文件并导入
        </button>
        <p v-if="importError" class="sm-empty-hint sm-empty-hint--error">{{ importError }}</p>
        <p v-if="importSuccess" class="sm-empty-hint sm-empty-hint--success">{{ importSuccess }}</p>
      </div>
    </section>
    </RoomLayout>

    <!-- 编辑内置风格包模态框（弹性条款：仅开关开启后可达） -->
    <div v-if="editingPack" class="sm-mask" @click.self="editingPack = null">
      <div class="sm-modal" role="dialog" aria-modal="true" aria-label="编辑内置风格包">
        <div class="sm-modal-head">
          <span>编辑内置风格包</span>
          <button class="sm-modal-x" aria-label="关闭" @click="editingPack = null"><UiIcon name="close" /></button>
        </div>
        <div class="sm-modal-body">
          <label class="sm-form-row">
            <span class="sm-form-label">名称</span>
            <input v-model="editPackName" class="sm-form-input" type="text" />
          </label>
          <div class="sm-edit-colors">
            <span class="sm-form-label">主题色（六色）</span>
            <label v-for="c in COLOR_KEYS" :key="c.key" class="sm-edit-color-row">
              <span>{{ c.label }}</span>
              <input v-model="editColors[c.key]" class="sm-form-input" type="text" :placeholder="c.key" />
              <span class="sm-edit-color-swatch" :style="{ background: editColors[c.key] }" />
            </label>
          </div>
          <div class="sm-form-row">
            <label class="sm-form-label">呼吸速度（breathingSpeed）</label>
            <input v-model.number="editBreathing" class="sm-form-input" type="number" step="0.1" min="0.1" max="5" aria-label="呼吸速度" />
          </div>
          <div class="sm-form-row">
            <label class="sm-form-label">粒子密度（particleDensity）</label>
            <input v-model.number="editDensity" class="sm-form-input" type="number" step="0.1" min="0" max="5" aria-label="粒子密度" />
          </div>
          <p v-if="editError" class="sm-empty-hint sm-empty-hint--error">{{ editError }}</p>
        </div>
        <div class="sm-modal-foot">
          <button class="sm-import-btn" @click="editingPack = null">取消</button>
          <button class="sm-import-btn sm-import-btn--primary" @click="handleSaveEdit">保存修改</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
// B 批造物工坊内嵌：true 时隐藏原房间头，由父房间提供统一头部
const shellProps = defineProps<{ embedded?: boolean }>()
import { ref, reactive } from 'vue'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { useStyle } from '../resonance/bridges/style'
import { importStylePack } from '../modules/style'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { CATEGORY_PALETTE } from '../theme/categoryColors'
import type { StylePack } from '../types'

const { entranceRef, entranceClass } = useViewEntrance()
const style = useStyle()
const { packs } = style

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

// ---- 弹性条款：编辑内置风格包（结构化表单，白名单字段） ----
const COLOR_KEYS: Array<{ key: keyof StylePack['theme']['colors']; label: string }> = [
  { key: 'accent', label: '强调色' },
  { key: 'bgPrimary', label: '主背景' },
  { key: 'bgSecondary', label: '次背景' },
  { key: 'textPrimary', label: '主文字' },
  { key: 'textSecondary', label: '次文字' },
  { key: 'border', label: '边框' },
]

const editingPack = ref<StylePack | null>(null)
// 编辑内置风格包浮层：Esc 关闭 + 背景滚动锁
useEscapeDismiss(() => !!editingPack.value, () => { editingPack.value = null })
useBodyScrollLock(() => !!editingPack.value)
const editPackName = ref('')
const editColors = reactive<Record<string, string>>({})
const editBreathing = ref(1)
const editDensity = ref(1)
const editError = ref('')

function openEdit(pack: StylePack) {
  if (!style.isBuiltinEditEnabled() || !style.isBuiltinPack(pack.id)) return
  editingPack.value = pack
  editPackName.value = pack.name
  for (const c of COLOR_KEYS) editColors[c.key] = pack.theme.colors[c.key]
  editBreathing.value = pack.animations.breathingSpeed
  editDensity.value = pack.animations.particleDensity
  editError.value = ''
}

function handleSaveEdit() {
  const pack = editingPack.value
  if (!pack) return
  if (!editPackName.value.trim()) { editError.value = '请填写风格包名称'; return }
  const colors: Partial<StylePack['theme']['colors']> = {}
  for (const c of COLOR_KEYS) {
    const v = editColors[c.key]
    if (typeof v === 'string' && v.trim()) colors[c.key] = v.trim()
  }
  const ok = style.updateBuiltinPack(pack.id, {
    name: editPackName.value.trim(),
    colors,
    breathingSpeed: editBreathing.value,
    particleDensity: editDensity.value,
  })
  if (!ok) { editError.value = '保存失败：编辑内置风格包开关未开启'; return }
  editingPack.value = null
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
[data-bg="light"] .sm-overview-label { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.75); }

/* === 弹性条款：编辑内置风格包开关 + 模态框 === */
.sm-edit-toggle {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  cursor: pointer;
}
.sm-edit-toggle input { accent-color: var(--accent); cursor: pointer; }
.sm-edit-toggle-hint { opacity: 0.65; font-size: var(--hf-f-xxs); }

.sm-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.55);
  padding: var(--hf-s-lg);
}
.sm-modal {
  width: min(520px, 100%);
  max-height: 85vh;
  overflow-y: auto;
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-lg);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
}
.sm-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-bottom: 1px solid var(--border);
  font-weight: 600;
  color: var(--text-bright);
}
.sm-modal-x { background: none; border: 0; color: var(--text-secondary); cursor: pointer; font-size: var(--hf-f-md); }
.sm-modal-body { display: flex; flex-direction: column; gap: var(--hf-s-md); padding: var(--hf-s-lg); }
.sm-modal-foot { display: flex; justify-content: flex-end; gap: var(--hf-s-sm); padding: var(--hf-s-md) var(--hf-s-lg); border-top: 1px solid var(--border); }
.sm-import-btn--primary { background: var(--accent); color: var(--bg-deepest); border-color: var(--accent); }
.sm-edit-colors { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.sm-edit-color-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-primary); }
.sm-edit-color-row .sm-form-input { flex: 1; }
.sm-edit-color-swatch { width: 24px; height: 24px; border-radius: var(--hf-r-sm); border: 1px solid var(--border); flex: none; }
</style>
