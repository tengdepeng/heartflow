<template>
  <RoomLayout
    title="古典语引"
    kicker="知识 · 词法形态"
    subtitle="输入动词变形体，自动判别语言并还原时态 · 语气 · 语态 · 人称"
  >
    <div class="mc-wrapper">
      <!-- 输入区 -->
      <div class="mc-input-row">
        <input
          v-model="form"
          class="mc-input"
          type="text"
          spellcheck="false"
          autocomplete="off"
          placeholder="如 esti / ἐστι / asmyasti / eimi"
          aria-label="古典语变形体"
        />
        <div class="mc-hint">
          <label class="mc-hint-label" for="mc-hint-select">语言提示</label>
          <select id="mc-hint-select" v-model="hint" class="mc-select">
            <option value="">自动判别</option>
            <option value="greek">古希腊语</option>
            <option value="sanskrit">梵语</option>
          </select>
        </div>
      </div>

      <!-- 示例快捷填入 -->
      <div class="mc-examples">
        <span class="mc-examples-label">示例</span>
        <button
          v-for="ex in examples"
          :key="ex"
          type="button"
          class="mc-example"
          @click="form = ex"
        >
          {{ ex }}
        </button>
      </div>

      <!-- 语言判别状态 -->
      <div v-if="form" class="mc-detect">
        语言判别：<span class="mc-chip mc-chip--accent">{{ detectedLabel }}</span>
      </div>

      <!-- 未命中 -->
      <div v-if="form && resolutions.length === 0" class="mc-empty">
        未命中词库。若输入为罗马化转写（如 IAST 梵语、拉丁字母），请在上方「语言提示」中显式指定语言。
      </div>

      <!-- 解析结果 -->
      <div v-else-if="resolutions.length > 0" class="mc-results">
        <div v-if="resolutions.length > 1" class="mc-multi">
          一形多解：此形在引擎中有 {{ resolutions.length }} 种解读，请结合上下文判断。
        </div>
        <div
          v-for="(res, i) in resolutions"
          :key="i"
          class="mc-card"
        >
          <div class="mc-card-head">
            <span class="mc-lang">{{ langLabel(res.language) }}</span>
            <span class="mc-cite">{{ res.citation }}</span>
            <span class="mc-lemma">根 / 原形 · {{ res.lemma }}</span>
          </div>
          <div class="mc-chips">
            <span
              v-for="c in featureChips(res)"
              :key="c.k"
              class="mc-chip"
            >
              <i class="mc-chip-k">{{ c.k }}</i>{{ c.v }}
            </span>
          </div>
        </div>
      </div>

      <!-- 连声还原提示 -->
      <div v-if="sandhiSplits.length > 0" class="mc-sandhi">
        <div class="mc-sandhi-title">连声还原</div>
        <div v-for="(sp, i) in sandhiSplits" :key="i" class="mc-sandhi-row">
          <b>{{ form }}</b> = {{ sp.left }} + {{ sp.right }}
        </div>
      </div>

      <!-- 说明 -->
      <div class="mc-help">
        当前覆盖：古希腊语（εἰμί / εἶμι / φημί / δίδωμι / 异相动词…）· 梵语（√as / √bhū / √kṛ / √vid，含连声）。
        拉丁语引擎已独立落地，接线路径另计。
      </div>
    </div>
  </RoomLayout>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import RoomLayout from '../components/RoomLayout.vue'
import {
  resolveClassicalVerbs,
  detectClassicalLanguage,
  CLASSICAL_LANGUAGE_LABELS,
  type ClassicalLanguage,
  type ClassicalVerbResolution,
} from '../modules/morphology-langs'
import { splitSanskritSandhi } from '../modules/morphology-sanskrit'
import {
  GREEK_MOOD_LABELS,
  GREEK_VOICE_LABELS,
  GREEK_TENSE_LABELS,
  GREEK_PERSON_LABELS,
  GREEK_NUMBER_LABELS,
  GREEK_GENDER_LABELS,
  type GreekVerbAnalysis,
} from '../modules/morphology-greek'
import {
  SANSKRIT_MOOD_LABELS,
  SANSKRIT_VOICE_LABELS,
  SANSKRIT_TENSE_LABELS,
  SANSKRIT_PURUSHA_LABELS,
  SANSKRIT_NUMBER_LABELS,
  SANSKRIT_GENDER_LABELS,
  type SanskritVerbAnalysis,
} from '../modules/morphology-sanskrit'

const form = ref('')
const hint = ref<ClassicalLanguage | ''>('')

const examples = ['esti', 'ἐστι', 'asmyasti', 'eimi', 'āsa']

const detectedRaw = computed(() => detectClassicalLanguage(form.value))

const detectedLabel = computed(() => {
  if (!form.value) return '—'
  if (detectedRaw.value) return CLASSICAL_LANGUAGE_LABELS[detectedRaw.value]
  if (hint.value) return `未判定（按提示：${CLASSICAL_LANGUAGE_LABELS[hint.value]}）`
  if (resolutions.value.length > 0) return '罗马化 · 多语言匹配'
  return '未能判定（罗马化转写请指定语言提示）'
})

const resolutions = computed<ClassicalVerbResolution[]>(() => {
  const form_ = form.value
  if (!form_) return []
  const primary = resolveClassicalVerbs(form_, hint.value || undefined)
  if (primary.length > 0) return primary
  // 自动判别失败且无显式提示：罗马化转写（IAST / 希腊罗马化）无法凭字符区分语言，
  // 回退为依次尝试两种已接入语言引擎，合并命中结果，使罗马化输入开箱即用。
  if (!hint.value && !detectedRaw.value) {
    return [
      ...resolveClassicalVerbs(form_, 'greek'),
      ...resolveClassicalVerbs(form_, 'sanskrit'),
    ]
  }
  return primary
})

const sandhiSplits = computed(() => {
  if (!form.value) return []
  return splitSanskritSandhi(form.value)
})

function langLabel(lang: ClassicalLanguage): string {
  return CLASSICAL_LANGUAGE_LABELS[lang]
}

interface Chip {
  k: string
  v: string
}

function featureChips(res: ClassicalVerbResolution): Chip[] {
  const chips: Chip[] = []
  const push = (k: string, raw: string | undefined, map: Record<string, string>) => {
    if (raw === undefined) return
    chips.push({ k, v: map[raw] ?? raw })
  }
  if (res.language === 'greek') {
    const g = res.analysis as GreekVerbAnalysis
    push('语气', g.mood, GREEK_MOOD_LABELS)
    push('语态', g.voice, GREEK_VOICE_LABELS)
    push('时态', g.tense, GREEK_TENSE_LABELS)
    push('人称', g.person, GREEK_PERSON_LABELS)
    push('数', g.number, GREEK_NUMBER_LABELS)
    push('性', g.gender, GREEK_GENDER_LABELS)
  } else if (res.language === 'sanskrit') {
    const s = res.analysis as SanskritVerbAnalysis
    push('语气', s.mood, SANSKRIT_MOOD_LABELS)
    push('语态', s.voice, SANSKRIT_VOICE_LABELS)
    push('时态', s.tense, SANSKRIT_TENSE_LABELS)
    push('人称', s.purusha, SANSKRIT_PURUSHA_LABELS)
    push('数', s.number, SANSKRIT_NUMBER_LABELS)
    push('性', s.gender, SANSKRIT_GENDER_LABELS)
  }
  return chips
}
</script>

<style scoped>
.mc-wrapper {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 760px;
  margin: 0 auto;
  padding: 8px 0 24px;
}

.mc-input-row {
  display: flex;
  gap: 12px;
  align-items: stretch;
  flex-wrap: wrap;
}

.mc-input {
  flex: 1 1 320px;
  min-width: 0;
  background: var(--bg-card, rgba(42, 36, 30, 0.6));
  border: 1px solid var(--border-color, rgba(212, 165, 116, 0.12));
  border-radius: var(--radius-md, 10px);
  color: var(--text-primary, #e8e0d8);
  font-size: 18px;
  padding: 12px 16px;
  outline: none;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.mc-input:focus {
  border-color: var(--accent, #d4a574);
  box-shadow: 0 0 0 3px rgba(212, 165, 116, 0.12);
}

.mc-hint {
  display: flex;
  flex-direction: column;
  gap: 4px;
  justify-content: center;
}

.mc-hint-label {
  font-size: 12px;
  color: var(--text-secondary, rgba(232, 224, 216, 0.55));
}

.mc-select {
  background: var(--bg-card, rgba(42, 36, 30, 0.6));
  border: 1px solid var(--border-color, rgba(212, 165, 116, 0.12));
  border-radius: var(--radius-md, 10px);
  color: var(--text-primary, #e8e0d8);
  padding: 10px 12px;
  font-size: 14px;
  cursor: pointer;
}

.mc-examples {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.mc-examples-label {
  font-size: 12px;
  color: var(--text-secondary, rgba(232, 224, 216, 0.55));
}

.mc-example {
  background: var(--bg-surface, rgba(255, 255, 255, 0.03));
  border: 1px solid var(--border-light, rgba(212, 165, 116, 0.06));
  border-radius: var(--radius-sm, 6px);
  color: var(--text-bright, rgba(232, 224, 216, 0.7));
  padding: 6px 12px;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
}

.mc-example:hover {
  background: var(--bg-card-hover, rgba(55, 48, 40, 0.7));
  color: var(--text-primary, #e8e0d8);
}

.mc-detect {
  font-size: 14px;
  color: var(--text-secondary, rgba(232, 224, 216, 0.55));
}

.mc-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.03));
  border: 1px solid var(--border-light, rgba(212, 165, 116, 0.06));
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 13px;
  color: var(--text-primary, #e8e0d8);
  margin: 0 2px;
}

.mc-chip--accent {
  border-color: rgba(212, 165, 116, 0.3);
  color: var(--accent, #d4a574);
}

.mc-chip-k {
  font-style: normal;
  color: var(--text-secondary, rgba(232, 224, 216, 0.55));
  font-size: 11px;
}

.mc-empty {
  background: var(--bg-card, rgba(42, 36, 30, 0.6));
  border: 1px dashed var(--border-color, rgba(212, 165, 116, 0.12));
  border-radius: var(--radius-md, 10px);
  padding: 16px;
  color: var(--text-secondary, rgba(232, 224, 216, 0.55));
  font-size: 14px;
  line-height: 1.6;
}

.mc-results {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mc-multi {
  font-size: 13px;
  color: var(--warning, #f0c040);
  background: rgba(240, 192, 64, 0.08);
  border: 1px solid rgba(240, 192, 64, 0.2);
  border-radius: var(--radius-md, 10px);
  padding: 10px 14px;
  line-height: 1.6;
}

.mc-card {
  background: var(--bg-card, rgba(42, 36, 30, 0.6));
  border: 1px solid var(--border-color, rgba(212, 165, 116, 0.12));
  border-radius: var(--radius-lg, 16px);
  padding: 16px;
  box-shadow: var(--shadow, 0 4px 24px rgba(0, 0, 0, 0.4));
}

.mc-card-head {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.mc-lang {
  font-size: 12px;
  color: var(--accent, #d4a574);
  border: 1px solid rgba(212, 165, 116, 0.3);
  border-radius: 999px;
  padding: 2px 10px;
}

.mc-cite {
  font-size: 22px;
  font-weight: 600;
  color: var(--text-primary, #e8e0d8);
}

.mc-lemma {
  font-size: 13px;
  color: var(--text-secondary, rgba(232, 224, 216, 0.55));
}

.mc-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mc-sandhi {
  background: rgba(90, 184, 160, 0.06);
  border: 1px solid rgba(90, 184, 160, 0.2);
  border-radius: var(--radius-md, 10px);
  padding: 14px 16px;
}

.mc-sandhi-title {
  font-size: 12px;
  color: var(--accent-cyan, #5ab8a0);
  margin-bottom: 6px;
}

.mc-sandhi-row {
  font-size: 15px;
  color: var(--text-primary, #e8e0d8);
  line-height: 1.8;
}

.mc-help {
  font-size: 12px;
  color: var(--text-muted, rgba(232, 224, 216, 0.44));
  line-height: 1.7;
}
</style>
