<script setup lang="ts">
import StarChart from './StarChart.vue'
import DivinationSuitePanel from './DivinationSuitePanel.vue'
/**
 * 文明根系 · 对照面板（星官表 / 历朝年表 / 择吉 / 家谱 / 财喜罗盘）
 *
 * 宪法口径：内核仅第 1 条（本地私有）+ 第 2 条（超级自定义）。
 *  ① 本地私有：全部数据内置或存本机，零网络请求。
 *  ② 超级自定义：各分区可单独折叠；星官支持按宿筛选与搜索；择吉事项为下拉可选。
 * 「全部就地展开/切换，无弹窗、无推送、不打断」出自第 3 条心流第一，属弹性条款、不在内核；
 *   用户可在宪法面板自由增删改弹性条款。
 */
import { computed, ref } from 'vue'
import {
  XINGGUAN, mansionNames, xingguanOfMansion, searchXingguan,
  DYNASTIES, searchHistory,
} from '../modules/civilization'
import {
  addMember, removeMember, familyRef, familyStats, relationOf, getMember,
} from '../modules/civilization/family'
import { fortuneCompass, itemOutlook, ZERI_ITEMS } from '../modules/almanac/fortune'
import { ZERI_CATEGORY_LABEL, zeriItemOf, type ZeriCategory } from '../modules/almanac/zeri-catalog'

type Tab = 'xingguan' | 'history' | 'zeri' | 'family' | 'divination'

const tab = ref<Tab>('xingguan')

// ---- 星官 ----
const mansionFilter = ref<string>('全部')
const xgQuery = ref('')
const filteredXingguan = computed(() => {
  const base = mansionFilter.value === '全部'
    ? searchXingguan(xgQuery.value)
    : xingguanOfMansion(mansionFilter.value).filter((x) =>
        !xgQuery.value || x.name.includes(xgQuery.value) || x.desc.includes(xgQuery.value))
  return base
})

// ---- 历史 ----
const histQuery = ref('')
const histResults = computed(() => (histQuery.value.trim() ? searchHistory(histQuery.value, 30) : []))

// ---- 择吉 ----
const zeriItem = ref<string>(ZERI_ITEMS[0].key)
const zeriFrom = ref('')
const zeriSpan = ref(180)

/** 择吉区间起日 */
function zeriBase(): Date {
  return zeriFrom.value ? new Date(zeriFrom.value + 'T12:00:00') : new Date()
}

/**
 * 宜/忌双呈现（不再只给宜日）。
 * ⚠️ 「平」= 本表未收录此事项，不代表"可以随便做"；只呈现口径内的宜与忌。
 */
const outlook = computed(() => itemOutlook(zeriBase(), zeriSpan.value, zeriItem.value))

/** 当前事项的元信息（类别 + 传统说明） */
const outlookMeta = computed(() => zeriItemOf(zeriItem.value))

/** 事项按类别分组（供下拉 optgroup，避免 41 项平铺） */
const zeriGroups = computed(() => {
  const cats: ZeriCategory[] = ['human', 'earth', 'wealth', 'life', 'move', 'house', 'misc']
  const byCat = new Map<ZeriCategory, Array<{ key: string; label: string }>>()
  for (const it of ZERI_ITEMS) {
    const meta = zeriItemOf(it.key)
    if (!meta) continue
    const arr = byCat.get(meta.category)
    if (arr) arr.push(it)
    else byCat.set(meta.category, [it])
  }
  return cats
    .map((c) => ({ category: c, label: ZERI_CATEGORY_LABEL[c], items: byCat.get(c) ?? [] }))
    .filter((g) => g.items.length > 0)
})

const compassToday = computed(() => fortuneCompass(new Date()))

// ---- 家谱 ----
const members = familyRef()
const stats = computed(() => familyStats())
const selectedMemberId = ref<string>('')
const newName = ref('')
const newGender = ref<'male' | 'female' | 'other'>('male')
const newBirth = ref('')
const selectedMember = computed(() => (selectedMemberId.value ? getMember(selectedMemberId.value) : undefined))
const selectedRelations = computed(() => {
  if (!selectedMemberId.value) return []
  const out: { label: string; name: string }[] = []
  for (const m of members.value) {
    const rel = relationOf(m.id, selectedMemberId.value)
    if (rel && rel !== '本人') out.push({ label: rel, name: m.name })
  }
  return out
})

function pickToday() {
  const d = new Date()
  zeriFrom.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function submitMember() {
  const name = newName.value.trim()
  if (!name) return
  const m = addMember({ name, gender: newGender.value, birthDate: newBirth.value || undefined })
  if (m) {
    selectedMemberId.value = m.id
    newName.value = ''
    newBirth.value = ''
  }
}
function removeSelected() {
  if (!selectedMemberId.value) return
  removeMember(selectedMemberId.value)
  selectedMemberId.value = ''
}
pickToday()
</script>

<template>
  <section class="cv-root" data-enter data-test="civilization-panel">
    <nav class="cv-tabs" role="tablist" aria-label="文明根系分区">
      <button
        v-for="t in ([['xingguan', '星官'], ['history', '历朝'], ['zeri', '择吉'], ['family', '家谱'], ['divination', '术数']] as const)"
        :key="t[0]"
        class="cv-tab"
        :class="{ 'is-on': tab === t[0] }"
        role="tab"
        :aria-selected="tab === t[0]"
        :data-test="`cv-tab-${t[0]}`"
        @click="tab = t[0]"
      >{{ t[1] }}</button>
    </nav>

    <!-- ============ 星官对照 ============ -->
    <div v-if="tab === 'xingguan'" class="cv-sec" data-test="cv-xingguan">
      <!-- 星盘：本地静态星官天区图，可旋转缩放（零联网） -->
      <StarChart />

      <div class="cv-row">
        <input v-model="xgQuery" class="cv-input" placeholder="搜索星官名或释义…" aria-label="搜索星官" />
      </div>
      <div class="cv-chips">
        <button class="cv-chip" :class="{ 'is-on': mansionFilter === '全部' }" @click="mansionFilter = '全部'">全部</button>
        <button
          v-for="m in mansionNames()"
          :key="m"
          class="cv-chip"
          :class="{ 'is-on': mansionFilter === m }"
          @click="mansionFilter = m"
        >{{ m }}</button>
      </div>
      <p class="cv-meta">共 {{ XINGGUAN.length }} 星官 · 当前 {{ filteredXingguan.length }}</p>
      <ul class="cv-list">
        <li v-for="x in filteredXingguan" :key="x.name + '|' + x.mansion" class="cv-xg">
          <div class="cv-xg-head">
            <span class="cv-xg-name">{{ x.name }}</span>
            <span class="cv-xg-mansion">{{ x.mansion }}</span>
            <span v-if="x.ra" class="cv-xg-coord">α{{ x.ra }}° δ{{ x.dec }}°</span>
          </div>
          <p v-if="x.desc" class="cv-xg-desc">{{ x.desc }}</p>
        </li>
      </ul>
    </div>

    <!-- ============ 历朝年表 ============ -->
    <div v-else-if="tab === 'history'" class="cv-sec" data-test="cv-history">
      <div class="cv-row">
        <input v-model="histQuery" class="cv-input" placeholder="检索历史事件…" aria-label="检索历史" />
      </div>
      <ul v-if="histResults.length" class="cv-list">
        <li v-for="(e, i) in histResults" :key="i" class="cv-ev">
          <span class="cv-ev-date">{{ e.date }}</span>
          <span class="cv-ev-text">{{ e.text }}</span>
        </li>
      </ul>
      <ol v-else class="cv-dyn">
        <li v-for="d in DYNASTIES" :key="d.name" class="cv-dyn-item">
          <div class="cv-dyn-head">
            <span class="cv-dyn-name">{{ d.name }}</span>
            <span class="cv-dyn-period">{{ d.period }}</span>
          </div>
          <ul class="cv-dyn-events">
            <li v-for="(e, i) in d.events" :key="i" class="cv-dyn-ev">
              <span class="cv-dyn-ev-date">{{ e.date }}</span>{{ e.text }}
            </li>
          </ul>
        </li>
      </ol>
    </div>

    <!-- ============ 择吉日 ============ -->
    <div v-else-if="tab === 'zeri'" class="cv-sec" data-test="cv-zeri">
      <p class="cv-meta">
        财神 {{ compassToday.wealth }} · 喜神 {{ compassToday.joy }} · 福神 {{ compassToday.fortune }}
      </p>
      <div class="cv-row">
        <select v-model="zeriItem" class="cv-select" aria-label="择吉事项">
          <optgroup v-for="g in zeriGroups" :key="g.category" :label="g.label">
            <option v-for="it in g.items" :key="it.key" :value="it.key">{{ it.label }}</option>
          </optgroup>
        </select>
        <input v-model="zeriFrom" type="date" class="cv-input" aria-label="起始日期" />
        <select v-model.number="zeriSpan" class="cv-select" aria-label="查询跨度">
          <option :value="90">90 天</option>
          <option :value="180">180 天</option>
          <option :value="365">365 天</option>
        </select>
        <button class="hf-btn" @click="pickToday">今天起</button>
      </div>
      <p class="cv-meta">
        未来 {{ outlook.total }} 天内「宜{{ outlook.item }}」{{ outlook.yiDays.length }} 天 ·
        传统上避讳（忌）{{ outlook.jiDays.length }} 天
      </p>
      <p v-if="outlookMeta" class="cv-zeri-note">{{ outlookMeta.note }}</p>

      <div v-if="outlook.yiDays.length" class="hf-panel-sub cv-sub">
        <h4 class="cv-sub-h">宜 · 可选之日</h4>
        <ul class="cv-list">
          <li v-for="d in outlook.yiDays.slice(0, 30)" :key="d.dateKey" class="cv-lucky" data-test="cv-lucky">
            <span class="cv-lucky-date">{{ d.dateKey }}</span>
            <span class="cv-lucky-lunar">{{ d.lunarDay }}</span>
            <span class="cv-lucky-gz">{{ d.ganzhi }}</span>
            <span class="cv-lucky-b">{{ d.building }}</span>
            <span v-if="d.auspicious" class="cv-lucky-dot" aria-hidden="true"></span>
          </li>
        </ul>
      </div>

      <div v-if="outlook.jiDays.length" class="hf-panel-sub cv-sub">
        <h4 class="cv-sub-h">忌 · 传统上避讳之日</h4>
        <ul class="cv-list">
          <li v-for="d in outlook.jiDays.slice(0, 30)" :key="d.dateKey" class="cv-inauspicious" data-test="cv-inauspicious">
            <span class="cv-lucky-date">{{ d.dateKey }}</span>
            <span class="cv-lucky-gz">{{ d.ganzhi }}</span>
            <span class="cv-lucky-b">{{ d.building }}</span>
          </li>
        </ul>
      </div>
      <p v-if="outlook.jiDays.length > 30 || outlook.yiDays.length > 30" class="cv-meta">
        仅显示前 30 条，缩小跨度可查看完整结果。
      </p>
      <p class="cv-note">以上为传统黄历口径的择日参考，各家说法不一，不构成任何判断或建议。</p>
      <div class="cv-link">
        <span>要看此刻的四盘结构？</span>
        <button type="button" class="hf-btn" data-test="cv-goto-divination" @click="tab = 'divination'">大六壬 / 奇门 / 六爻 / 八卦 → 术数</button>
      </div>
    </div>

    <!-- ============ 家谱 ============ -->
    <div v-else-if="tab === 'family'" class="cv-sec" data-test="cv-family">
      <p class="cv-meta">{{ stats.total }} 位成员 · {{ stats.generations }} 世（数据仅存本机）</p>

      <div class="cv-row">
        <input v-model="newName" class="cv-input" placeholder="成员姓名…" aria-label="成员姓名" @keyup.enter="submitMember" />
        <select v-model="newGender" class="cv-select" aria-label="性别">
          <option value="male">男</option><option value="female">女</option><option value="other">其他</option>
        </select>
        <input v-model="newBirth" type="date" class="cv-input" aria-label="出生日期" />
        <button class="hf-btn" data-test="cv-family-add" @click="submitMember">添加</button>
      </div>

      <ul v-if="members.length" class="cv-list">
        <li
          v-for="m in members"
          :key="m.id"
          class="cv-fm"
          :class="{ 'is-on': m.id === selectedMemberId }"
          @click="selectedMemberId = m.id"
        >
          <span class="cv-fm-name">{{ m.name }}</span>
          <span class="cv-fm-birth">{{ m.birthDate || '—' }}</span>
        </li>
      </ul>
      <p v-else class="cv-note">还没有成员，从上方添加第一位。</p>

      <div v-if="selectedMember" class="cv-detail" data-test="cv-family-detail">
        <p class="cv-meta">{{ selectedMember.name }} 的亲属</p>
        <ul v-if="selectedRelations.length" class="cv-rel">
          <li v-for="(r, i) in selectedRelations" :key="i">{{ r.label }}：{{ r.name }}</li>
        </ul>
        <p v-else class="cv-note">尚未登记亲属关系。</p>
        <button class="hf-btn hf-btn--danger" @click="removeSelected">删除该成员</button>
      </div>
    </div>

    <!-- ============ 术数（大六壬/奇门/六爻/八卦四盘并列，总开关默认关闭） ============ -->
    <div v-else class="cv-sec" data-test="cv-divination">
      <DivinationSuitePanel @goto-zeri="tab = 'zeri'" />
    </div>
  </section>
</template>

<style scoped>
.cv-root {
  --cv-ink: var(--text-primary, #e8e0d8);
  --cv-dim: var(--text-medium, rgba(var(--text-primary-rgb), 0.6));
  --cv-line: rgba(var(--text-primary-rgb), 0.12);
  --cv-gold: var(--sr-gold, var(--accent, #d4a574));
  --cv-gold-text: var(--sr-gold, var(--accent-text, #d4a574));
  --cv-danger-rgb: 224, 108, 138;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  background: var(--bg-surface);
  border: 1px solid var(--cv-line);
  font-size: var(--hf-f-xs);
}

.cv-tabs { display: flex; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.cv-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--cv-line);
  background: transparent;
  color: var(--cv-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.cv-tab.is-on { background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.14); border-color: var(--cv-gold); color: var(--cv-gold-text); }

.cv-row { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.cv-input, .cv-select {
  flex: 1 1 120px;
  min-width: 100px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--cv-line);
  background: var(--hf-overlay-white-2);
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
}
.cv-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--cv-line);
  background: transparent;
  color: var(--cv-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
}
.cv-btn--danger { border-color: rgba(var(--cv-danger-rgb), 0.35); color: var(--cv-btn-danger-fg, #e06c8a); }

.cv-chips { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.cv-chip {
  padding: var(--hf-s-xxs) 8px;
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--cv-line);
  background: transparent;
  color: var(--cv-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.cv-chip.is-on { background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.16); border-color: var(--cv-gold); color: var(--cv-gold-text); }

.cv-meta { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--cv-dim); }
.cv-note { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-micro); line-height: 1.7; color: rgba(var(--text-primary-rgb), var(--cv-note-a, 0.4)); }
.cv-link { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-top: var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-secondary); }

.cv-list { list-style: none; margin: 0; padding: 0; max-height: 340px; overflow-y: auto; }
.cv-xg { padding: var(--hf-s-xs) 0; border-bottom: 1px solid var(--cv-line); }
.cv-xg-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; flex-wrap: wrap; }
.cv-xg-name { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.cv-xg-mansion { font-size: var(--hf-f-xs); color: var(--cv-gold-text); }
.cv-xg-coord { font-size: var(--hf-f-micro); color: rgba(var(--text-primary-rgb), var(--cv-xg-coord-a, 0.65)); }
.cv-xg-desc { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-xs); line-height: 1.7; color: var(--cv-dim); }

.cv-ev, .cv-lucky, .cv-fm { display: flex; gap: var(--hf-s-sm); padding: var(--hf-s-xs) 0; border-bottom: 1px solid var(--cv-line); align-items: baseline; }
.cv-ev-date, .cv-lucky-date { color: var(--cv-gold-text); font-size: var(--hf-f-xs); min-width: 96px; }
.cv-ev-text, .cv-lucky-lunar { color: var(--cv-dim); font-size: var(--hf-f-xs); }
.cv-lucky-gz, .cv-lucky-b { font-size: var(--hf-f-xs); }
.cv-lucky-dot { width: 5px; height: 5px; border-radius: 50%; background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.75); }

/* 择吉：宜/忌双列表的分段 */
.cv-sub { margin-top: var(--hf-s-md); }
.cv-sub-h { margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--cv-gold-text); }
.cv-zeri-note { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-xs); line-height: 1.7; color: var(--cv-dim); }
.cv-inauspicious { display: flex; gap: var(--hf-s-sm); padding: var(--hf-s-xs) 0; border-bottom: 1px solid var(--cv-line); align-items: baseline; }
.cv-inauspicious .cv-lucky-date { color: var(--text-secondary); }

.cv-dyn { margin: 0; padding-left: var(--hf-s-lg); max-height: 340px; overflow-y: auto; }
.cv-dyn-item { margin-bottom: var(--hf-s-md); }
.cv-dyn-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; }
.cv-dyn-name { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.cv-dyn-period { font-size: var(--hf-f-xs); color: var(--cv-dim); }
.cv-dyn-events { list-style: none; margin: var(--hf-s-xs) 0 0; padding: 0; }
.cv-dyn-ev { font-size: var(--hf-f-xs); line-height: 1.7; color: var(--cv-dim); }
.cv-dyn-ev-date { color: var(--cv-gold-text); margin-right: var(--hf-s-xs); }

.cv-fm { cursor: pointer; }
.cv-fm.is-on { background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.1); }
.cv-fm-name { flex: 1; font-size: var(--hf-f-xs); }
.cv-fm-birth { font-size: var(--hf-f-xs); color: var(--cv-dim); }

.cv-detail { margin-top: var(--hf-s-sm); padding: var(--hf-s-sm); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid var(--cv-line); }
.cv-rel { list-style: none; margin: 0 0 var(--hf-s-sm); padding: 0; }
.cv-rel li { font-size: var(--hf-f-xs); line-height: 1.8; color: var(--cv-dim); }

/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   .cv-xg-coord 原用 rgba(var(--text-primary-rgb), 0.35) 写死 alpha，
   浅底合成后为 rgb(173,171,168)，对底 rgb(250,249,247) 仅 2.17:1（门槛 4.5，本类 312 处违规）。
   改为组件级令牌 --cv-xg-coord-a，fallback 仍取原值 0.35：
   深底下该令牌未定义 ⇒ 回退 0.35 ⇒ 深底渲染逐字节不变；
   浅底覆写 0.8 ⇒ 合成 rgb(75,71,67)，对比度约 8.75:1，达 WCAG AA。
   覆写必须用后代选择器 [data-bg="light"] .cv-xg-coord —— data-bg 挂在 documentElement 上，
   裸选择器 .cv-xg-coord[data-bg="light"] 会要求元素自身带 data-bg，在 scoped 编译后永不匹配。 */
[data-bg="light"] .cv-xg-coord { --cv-xg-coord-a: 0.8; }

/* W2 第十五批：深底对比度收口（浅底逐字节不变）。
   第十批-C 只把浅底翻深，深底侧遗留：fallback 0.35 在深底合成 rgb(94,90,91)，
   对深卡底 rgb(20,18,24) 仅 2.74:1（门槛 4.5）⇒ 本类 312 处违规（全深底失败量的 20%，
   且全部集中在 seasonal 路由的星官坐标 α/δ 行）。
   改法：把 fallback alpha 由 0.35 提到 0.65（深底合成 rgb(158,152,149)，对比度约 6.5:1，
   留足余量）；浅底仍由上方 [data-bg="light"] 覆写 0.8 决定 ⇒ 浅底渲染逐字节不变。
   实测 alpha 与对比度：0.35→2.74 ✗ / 0.50→4.33 ✗ / 0.60→5.72 ✓ / 0.65→6.52 ✓（取 0.65 留余量）。 */

/* W2 第十批-C 补：同文件另外两类（探针未计入本批工作单，一并收编）。
   .cv-note 同为写死 alpha 的弱化文字，浅底需提到 0.8（约 8.7:1）。
   .cv-btn--danger 的 #e06c8a 是深底用玫瑰色，浅底落浅卡仅 ≈2.84:1，
   浅底改用同色相深版 #a23a59（与第九批-B 经期阶段色同值，实测 ≈5.8:1）。
   两处均以组件级令牌承载，fallback 即原值 ⇒ 深底逐字节不变。 */
[data-bg="light"] .cv-note { --cv-note-a: 0.8; }
[data-bg="light"] .cv-btn--danger { --cv-btn-danger-fg: #a23a59; --cv-danger-rgb: 162, 58, 89; }
</style>