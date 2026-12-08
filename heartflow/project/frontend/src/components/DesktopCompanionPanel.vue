<template>
  <section class="dcp-panel">
    <header class="dcp-head">
      <div class="dcp-kicker">家 · 陪伴</div>
      <h3 class="dcp-title">陪伴精灵</h3>
      <span v-if="companion.isAdopted.value" class="dcp-level">Lv.{{ companion.level.value }} · {{ companion.levelTitle.value }}</span>
    </header>

    <!-- 未领养：领养流程 -->
    <div v-if="!companion.isAdopted.value" class="dcp-adopt">
      <p class="dcp-guide">领养一只属于你的精灵，陪你走过每个房间。</p>
      <div class="dcp-forms">
        <button
          v-for="f in COMPANION_FORMS"
          :key="f.id"
          class="dcp-form"
          :class="{ active: selectedForm === f.id }"
          @click="selectedForm = f.id"
        >
          <CompanionFace kind="form" :index="formIndexFor(f.id)" :size="36" />
          <span class="dcp-form-name">{{ f.name }}</span>
        </button>
      </div>
      <div class="dcp-name-row">
        <input
          v-model="nameDraft"
          class="dcp-name-input"
          type="text"
          maxlength="12"
          placeholder="给精灵起个名字"
          @keyup.enter="doAdopt"
        />
        <button class="dcp-adopt-btn" :disabled="!nameDraft.trim()" @click="doAdopt">
          领养
        </button>
      </div>
    </div>

    <!-- 已领养：养成主界面 -->
    <div v-else class="dcp-main">
      <div class="dcp-pet">
        <!-- 同一颗球：立绘 + 程序化动画（呼吸/悬浮/注意力跟随），不再用 emoji 占位 -->
        <CompanionSprite
          class="dcp-sprite"
          :width="112"
          :src="carrierSrc"
          :mood="spriteMood"
          :attention="true"
          :line="`${companion.state.value.name}，我在呢。`"
          @tap="onSpriteTap"
        />
        <div class="dcp-pet-info">
          <span class="dcp-pet-name">{{ companion.state.value.name }}</span>
          <span class="dcp-pet-sub">
            {{ companion.formMeta.value.name }} · 小窝 Lv.{{ companion.homeLevel.value }} · {{ companion.mood.value.emoji }}{{ companion.mood.value.label }}
          </span>
        </div>
      </div>

      <!-- 气质即性格：六档随调，立绘动效/台词/桌面球同源 -->
      <div class="dcp-temper">
        <span class="dcp-temper-label">气质</span>
        <div class="dcp-temper-list">
          <button
            v-for="t in COMPANION_TEMPERAMENTS"
            :key="t.id"
            class="dcp-temper-btn"
            :class="{ active: spriteMood === t.id }"
            :aria-pressed="spriteMood === t.id"
            :title="t.label"
            @click="companion.setTemperament(t.id)"
          >
            <CompanionFace :mood="t.id" :size="30" />{{ t.label }}
          </button>
        </div>
      </div>

      <div class="dcp-stats">
        <div class="dcp-stat">
          <span class="dcp-stat-label">饱食</span>
          <div class="dcp-bar"><i :style="{ width: companion.state.value.satiety + '%' }" /></div>
        </div>
        <div class="dcp-stat">
          <span class="dcp-stat-label">亲密</span>
          <div class="dcp-bar"><i :style="{ width: companion.state.value.affection + '%' }" /></div>
        </div>
        <div class="dcp-stat">
          <span class="dcp-stat-label">精力</span>
          <div class="dcp-bar"><i :style="{ width: companion.state.value.energy + '%' }" /></div>
        </div>
      </div>

      <div class="dcp-progress">
        <span class="dcp-progress-label">升级进度</span>
        <div class="dcp-bar dcp-bar--xp"><i :style="{ width: (companion.progress.value.ratio * 100) + '%' }" /></div>
        <span class="dcp-progress-num">
          {{ companion.progress.value.current }}/{{ companion.progress.value.next }}
          <template v-if="companion.progress.value.nextTitle"> · {{ companion.progress.value.nextTitle }}</template>
        </span>
      </div>

      <div class="dcp-actions">
        <button class="dcp-act" @click="onFeed">🍚 喂食</button>
        <button class="dcp-act" @click="onPlay">🤝 陪伴</button>
        <button class="dcp-act" @click="onRest">🌙 歇息</button>
        <button class="dcp-act dcp-act--release" @click="onRelease">放归</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { useDesktopCompanion, COMPANION_FORMS, type CompanionForm } from '../modules/desktop-companion'
import { useAdvisorStore } from '../stores/advisor'
import CompanionSprite from './companion/CompanionSprite.vue'
import CompanionFace from './companion/CompanionFace.vue'
import { formIndexFor } from './companion/face-grid'
import { useDesktopCarrierSrc } from './companion/use-desktop-carrier-src'
import { COMPANION_TEMPERAMENTS, moodFromCare } from './companion/companion-moods'
import type { AdvisorProfile } from '../types/advisor'

const companion = useDesktopCompanion()
/** 用户在幕僚设置导入的形态图，直接作为桌面立绘（无则默认） */
const carrierSrc = useDesktopCarrierSrc({ advisors: () => useAdvisorStore().advisors as AdvisorProfile[] })

const nameDraft = ref('')
const selectedForm = ref<CompanionForm>('sprite')

/** 用户显式选的气质优先；缺省时按照顾状态兜底（默认温柔）。 */
const spriteMood = computed(() => companion.state.value.temperament ?? moodFromCare(companion.mood.value.key))

/** 点击立绘 = 摸摸她的头：走既有幕僚感知桥，不新造一套对话。 */
function onSpriteTap() {
  try {
    useAdvisorStore().onTap?.()
  } catch {
    /* 幕僚子系统不可用时静默跳过 */
  }
}

function doAdopt() {
  if (companion.adopt(nameDraft.value, selectedForm.value)) {
    nameDraft.value = ''
  }
}

/**
 * 幕僚好感联动接口：照顾精灵会被幕僚「见证」（witnessAll 记录生活陪伴事件，
 * 同步 lastActiveAt）。陪伴精灵不依赖幕僚子系统，故窄兜底跳过不可用情形。
 */
function linkAdvisorWitness() {
  try {
    useAdvisorStore().witnessAll('companion_interact')
  } catch {
    /* 幕僚子系统不可用时静默跳过 */
  }
}

function onFeed() {
  if (companion.feed()) linkAdvisorWitness()
}
function onPlay() {
  if (companion.play()) linkAdvisorWitness()
}
function onRest() {
  companion.rest()
}
function onRelease() {
  companion.clearAll()
}

/** 专注完成等外部事件也涨同一份好感：回到应用时重算等级/进度条。 */
function onWindowFocus() { companion.refreshAffinity() }

onMounted(() => {
  companion.tickDaily()
  companion.refreshAffinity()
  window.addEventListener('focus', onWindowFocus)
})
onBeforeUnmount(() => window.removeEventListener('focus', onWindowFocus))
</script>

<style scoped>
.dcp-panel {
  position: relative;
  z-index: var(--hf-z-raised);
  padding: var(--hf-s-xl) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(255, 252, 245, 0.06);
  border: 1px solid rgba(180, 160, 130, 0.16);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}

.dcp-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.dcp-kicker {
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: rgba(var(--text-primary-rgb), 0.6); /* W2: 0.42 deep 3.4 -> 0.6; light override unchanged */
}
.dcp-title {
  margin: 0;
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary, #e8e0d8);
  font-family: var(--font-heading-zh);
}
.dcp-level {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text, #d4a574);
  font-variant-numeric: tabular-nums;
}

.dcp-guide {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.dcp-forms {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.dcp-form {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(180, 160, 130, 0.2);
  background: rgba(255, 252, 245, 0.04);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}
.dcp-form.active {
  border-color: var(--accent, #d4a574);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text, #d4a574);
  transform: translateY(-1px);
}
.dcp-form-emoji {
  font-size: var(--hf-icon-lg);
  line-height: 1;
}
.dcp-form-name {
  font-size: var(--hf-f-xs);
}

.dcp-name-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.dcp-name-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(180, 160, 130, 0.22);
  background: rgba(var(--bg-primary-rgb), 0.4);
  color: var(--text-primary, #e8e0d8);
  font-size: var(--hf-f-sm);
  font-family: inherit;
}
.dcp-name-input::placeholder {
  color: var(--text-faint);
}
.dcp-adopt-btn {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--accent, #d4a574);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text, #d4a574);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}
.dcp-adopt-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.dcp-pet {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  min-height: 168px;
}
.dcp-sprite { flex: none; }
.dcp-pet-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.dcp-pet-name {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary, #e8e0d8);
}
.dcp-pet-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.dcp-temper {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.dcp-temper-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.dcp-temper-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xxs);
}
.dcp-temper-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(180, 160, 130, 0.2);
  background: rgba(255, 252, 245, 0.04);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}
.dcp-temper-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--text-primary, #e8e0d8);
}
.dcp-temper-btn.active {
  border-color: var(--accent, #d4a574);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text, #d4a574);
}

.dcp-stats {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.dcp-stat {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.dcp-stat-label {
  width: 28px;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.dcp-bar {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-pill);
  background: rgba(180, 160, 130, 0.14);
  overflow: hidden;
}
.dcp-bar > i {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgba(var(--accent-rgb), 0.7), var(--accent, #d4a574));
  transition: width var(--hf-motion-2xl) var(--hf-ease-smooth);
}
.dcp-bar--xp > i {
  background: linear-gradient(90deg, rgba(143, 154, 122, 0.7), #8a9a7a);
}

.dcp-progress {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.dcp-progress-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.dcp-progress-num {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-variant-numeric: tabular-nums;
}

.dcp-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}
.dcp-act {
  flex: 1;
  min-width: 64px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(180, 160, 130, 0.2);
  background: rgba(255, 252, 245, 0.05);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}
.dcp-act:hover {
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--text-primary, #e8e0d8);
  transform: translateY(-1px);
}
.dcp-act--release {
  flex: 0 0 auto;
  color: rgba(var(--text-primary-rgb), 0.4);
}
.dcp-act--release:hover {
  border-color: rgba(200, 120, 120, 0.4);
  color: #d98c7a;
}

/* W2 home-space 浅底对比度收编：深底 base 逐字节不动，仅加浅底后代覆写。 */
[data-bg="light"] .dcp-kicker { color: rgba(62, 52, 40, 0.9); }
</style>
