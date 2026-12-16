<template>
  <div class="timeline-view view-entrance" :class="entranceClass">
    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 副标题 / 眉标），
         取代原 bespoke .timeline-header（视觉与全局房间一致，仍可被外观编辑器统一调） -->
    <RoomLayout
      title="时间长廊"
      kicker="时间 · 记忆"
      subtitle="把专注、锚点、情绪和笔记放回同一条时间流里逐日回看"
      :ornament="true"
      data-enter
    >
      <!-- 概览统计（原 header-stats 上提 RoomHeader #meta 子头位） -->
      <template #meta>
        <div class="header-stats">
          <div class="stat-card">
            <span class="stat-value">{{ riverItems.length }}</span>
            <span class="stat-label">总记录数</span>
          </div>
          <div class="stat-card">
            <span class="stat-value">{{ todayCount }}</span>
            <span class="stat-label">今日记录</span>
          </div>
          <div class="stat-card">
            <span class="stat-value">{{ riverFragments.length }}</span>
            <span class="stat-label">累计天数</span>
          </div>
        </div>
      </template>

      <!-- 时间线枢纽导航（C 批：索引/长廊/胶囊并入本房间，改切内嵌视图，旧路由 redirect 兼容书签） -->
      <div class="hub-nav" data-enter>
        <button v-for="v in embeddedViews" :key="v.id" class="hub-nav-btn" :class="{'is-on':activeEmbedded===v.id}" @click="setEmbedded(v.id)">
          <span class="hub-nav-icon">{{v.icon}}</span>
          <span>{{v.label}}</span>
        </button>
        <button class="hub-nav-btn" data-test="viz-studio-entry" @click="router.push('/visualization-studio')">
          <span class="hub-nav-icon">◇</span>
          <span>数据视觉工坊</span>
        </button>
      </div>

      <div class="tab-bar" data-enter v-if="!activeEmbedded">
        <button v-for="t in subTabs" :key="t.id" :class="['sub-tab',{active:activeSubTab===t.id}]" @click="activeSubTab=t.id">
          <span class="sub-tab-icon">{{t.icon}}</span><span>{{t.label}}</span>
        </button>
      </div>

      <div class="sub-view-container">
        <!-- C 批：时间线索引 / 时间长廊 / 时光胶囊内嵌视图（懒加载，返回按钮回主时间流） -->
        <div v-if="activeEmbedded" class="embedded-panel">
          <div class="embedded-bar">
            <button class="embedded-back" @click="setEmbedded('')">← 返回时间之河</button>
            <span class="embedded-title">{{ currentEmbedded?.label }}</span>
          </div>
          <Transition name="slide-up" mode="out-in">
            <component :is="currentEmbedded?.comp" :key="activeEmbedded" :embedded="true" />
          </Transition>
        </div>
        <Transition v-else name="slide-up" mode="out-in">
          <!-- 统一时间线 -->
          <div v-if="activeSubTab==='river'" key="river" class="river-view">
            <!-- 模式切换 -->
            <div class="river-filter">
              <button v-for="f in typeFilters" :key="f.key" :class="['river-filter-btn',{active:activeFilters.includes(f.key)}]" @click="toggleFilter(f.key)">{{f.icon}} {{f.label}}</button>
              <span style="flex:1"/>
                <button class="river-filter-btn replay-btn" :class="{active:replayMode}" @click="toggleReplay">{{replayMode?'退出回看':'▶ 逐日回看'}}</button>
               <button class="river-filter-btn export-btn" @click="dataPort.downloadMarkdown(30)">↓ MD</button>
               <button class="river-filter-btn export-btn" @click="dataPort.downloadJSON()">↓ JSON</button>
               <button class="river-filter-btn export-btn" @click="openImportFilePicker">↑ 导入 JSON</button>
               <input ref="importFileInput" class="import-file-input" type="file" accept="application/json,.json" @change="handleImportFileChange">
             </div>
             <div v-if="importFeedback" class="import-feedback" :class="`is-${importFeedback.kind}`" :role="importFeedback.kind==='error'?'alert':'status'">
               <template v-if="importFeedback.kind==='success'">
                 <span>已从本地文件导入新增数据：</span>
                 <span v-for="entry in importEntries" :key="entry.key" class="import-count-item">{{entry.label}} +{{entry.count}}</span>
               </template>
               <span v-else>{{importFeedback.message}}</span>
             </div>

            <!-- 回看控件 -->
            <div v-if="replayMode" class="replay-bar">
              <button @click="replaySlower">⏪</button>
              <button @click="toggleReplayPause">{{replayPaused?'▶':'⏸'}}</button>
              <button @click="replayFaster">⏩</button>
              <span class="replay-speed">×{{replaySpeed}}x</span>
              <span class="replay-date">{{replayCurrentDate}}</span>
              <div class="replay-progress"><div class="replay-progress-fill" :style="{width:replayProgress+'%'}"/></div>
            </div>

            <!-- 时间河流 -->
            <div class="river-scroll hf-stagger" ref="riverScrollRef" v-if="riverFragments.length>0">
              <template v-for="(group,gi) in riverFragments" :key="gi">
                <div class="date-separator" :class="{dimmed:group.dimmed}">
                  <span class="date-line"/>
                  <span class="date-label">
                    {{group.label}}
                    <span v-if="group.date===todayStr" class="now-dot hf-now-pulse" aria-hidden="true"></span>
                  </span>
                  <span class="date-line"/>
                </div>
                <TimelineFragment v-for="item in group.items" :key="getRiverItemKey(item)"
                  :type="item.type" :crystal="item.crystal??null" :session="item.session??null"
                  :note="item.note??null" :emotion="item.emotion??null" :anchor="item.anchor??null"
                  :body="item.body??null" :habit="item.habit??null"
                  :movement="item.movement??null" :rest="item.rest??null" :dialogue="item.dialogue??null"
                  :photo="item.photo??null"
                  :class="{'frag-highlight':highlightedIds.has(getRiverItemKey(item)), 'frag-dimmed':dimmedIds.has(getRiverItemKey(item))}"
                  @click="handleFragmentClick(item)"/>
              </template>
            </div>
            <div v-else class="river-empty"><span class="empty-icon">◌</span><p>时间之河还静默着</p></div>
          </div>

          <CalendarView v-else-if="activeSubTab==='calendar'" key="calendar"/>
          <StatsPanel v-else-if="activeSubTab==='stats'" key="stats"/>
          <TimeLensPanel v-else-if="activeSubTab==='lens'" key="lens"/>
          <TimeArchivePanel v-else-if="activeSubTab==='archive'" key="archive"/>
          <RecordList v-else-if="activeSubTab==='records'" key="records"/>
          <TimeCorridor v-else-if="activeSubTab==='corridor'" key="corridor" :sessionMap="sessionMap"/>
          <TimelineRadarPanel v-else-if="activeSubTab==='radar'" key="radar"/>
          <TimelineSearchPanel v-else-if="activeSubTab==='search'" key="search"/>
          <TimelineExportPanel v-else-if="activeSubTab==='export'" key="export"/>
          <AnniversaryPanel v-else-if="activeSubTab==='anniversary'" key="anniversary"/>
        </Transition>
      </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted, defineAsyncComponent, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { getKV, setKV } from '../engine/storage/kv'
import RoomLayout from '../components/RoomLayout.vue'
import CalendarView from '../components/CalendarView.vue'
import StatsPanel from '../components/StatsPanel.vue'
import TimeArchivePanel from '../components/TimeArchivePanel.vue'
import RecordList from '../components/RecordList.vue'
import TimelineFragment from '../components/TimelineFragment.vue'
import TimeCorridor from '../components/TimeCorridor.vue'
import TimeLensPanel from '../components/TimeLensPanel.vue'
import TimelineRadarPanel from '../components/TimelineRadarPanel.vue'
import TimelineSearchPanel from '../components/TimelineSearchPanel.vue'
import TimelineExportPanel from '../components/TimelineExportPanel.vue'
import AnniversaryPanel from '../components/AnniversaryPanel.vue'
import { useTraceMode } from '../modules/trace/use-trace-mode'
import { storage, storageVersion } from '../engine/storage'
import { useDataPort } from '../composables/useDataPort'
import { createReplayTimer, createRiverItems, getRiverItemKey, getRiverSource } from '../modules/timeline/river'
import type { RiverItemType, RiverItem } from '../modules/timeline/river'
import { getItemsOnDate } from '../modules/timeline/timeline-filters'
import { getLocalDateKey } from '../utils/time'
import type { FocusSession } from '../types'
import type { ImportCounts } from '../engine/data-port'
import { getImportCountEntries } from '../engine/data-port'
import { useViewEntrance } from '../composables/useViewEntrance'
import { navigateToRoom } from '../composables/useRoomNavigation'

const { entranceClass } = useViewEntrance()

const router=useRouter();const route=useRoute();const dataPort=useDataPort()

// C 批：原 /timeline-index /time-corridor /capsule 三房间并入本房间为内嵌视图
const EMBEDDED_KEY='hf:timeline:active-view'
const embeddedViews=[
  {id:'index',label:'时间线索引',icon:'◉',comp:defineAsyncComponent(()=>import('./TimelineIndex.vue'))},
  {id:'corridor',label:'时间长廊',icon:'◈',comp:defineAsyncComponent(()=>import('./TimeCorridorView.vue'))},
  {id:'capsule',label:'时光胶囊',icon:'⏳',comp:defineAsyncComponent(()=>import('./Capsule.vue'))},
] as const
const isValidEmbedded=(v:unknown):v is string=>typeof v==='string'&&embeddedViews.some(x=>x.id===v)
const initEmbedded=route.query.view??getKV<string>(EMBEDDED_KEY,'')
const activeEmbedded=ref<string>(isValidEmbedded(initEmbedded)?initEmbedded:'')
const currentEmbedded=computed(()=>embeddedViews.find(x=>x.id===activeEmbedded.value))
function setEmbedded(id:string){
  activeEmbedded.value=id
  setKV(EMBEDDED_KEY,id)
  const query={...route.query}
  if(id)query.view=id;else delete query.view
  void router.replace({path:route.path,query})
}
watch(()=>route.query.view,v=>{
  const next=isValidEmbedded(v)?v:''
  if(next!==activeEmbedded.value)activeEmbedded.value=next
})

const activeSubTab=ref<string>('river')
const traceMode = useTraceMode()
const subTabs=computed(()=>[{id:'river',label:'时间之河',icon:'≋'},{id:'calendar',label:'日历',icon:'📅'},{id:'stats',label:'统计',icon:'📊'},{id:'radar',label:'数据雷达',icon:'📡'},{id:'search',label:'检索',icon:'🔎'},{id:'export',label:'导出',icon:'📤'},{id:'lens',label:'透视',icon:'🔭'},{id:'archive',label:'时光档案',icon:'🗓️'},{id:'records',label:'记录',icon:'📋'},{id:'corridor',label:'时间长廊',icon:'◈'},...(traceMode.enabled.value ? [{id:'anniversary',label:'同期回望',icon:'◌'}] : [])])
const activeFilters=ref<RiverItemType[]>(['crystal','note','emotion','session','anchor','body','habit','movement','rest','dialogue','photo'])
const typeFilters:{key:RiverItemType;label:string;icon:string}[]=[{key:'crystal',label:'结晶',icon:'💎'},{key:'note',label:'笔记',icon:'📝'},{key:'emotion',label:'情绪',icon:'🌷'},{key:'session',label:'专注',icon:'⏱️'},{key:'anchor',label:'心锚',icon:'⚓'},{key:'body',label:'身体',icon:'🌿'},{key:'habit',label:'习惯',icon:'🎯'},{key:'movement',label:'运动',icon:'🏃'},{key:'rest',label:'休息',icon:'🍃'},{key:'dialogue',label:'对话',icon:'💬'},{key:'photo',label:'照片',icon:'📷'}]
function toggleFilter(k:RiverItemType){const i=activeFilters.value.indexOf(k);i>=0&&activeFilters.value.length>1?activeFilters.value.splice(i,1):activeFilters.value.push(k)}

type ImportFeedback = { kind:'success';counts:ImportCounts } | { kind:'error';message:string }
const importFileInput=ref<HTMLInputElement|null>(null)
const importFeedback=ref<ImportFeedback|null>(null)
const importEntries = computed(() =>
  importFeedback.value?.kind === 'success' ? getImportCountEntries(importFeedback.value.counts) : []
)
function openImportFilePicker(){importFileInput.value?.click()}
async function handleImportFileChange(event:Event){
  const input=event.target as HTMLInputElement
  const file=input.files?.[0]
  input.value=''
  if(!file)return

  let json:string
  try{json=await file.text()}
  catch{importFeedback.value={kind:'error',message:'无法读取此本地文件。请确认文件可访问后重试。'};return}

  try{importFeedback.value={kind:'success',counts:dataPort.importJSON(json)}}
  catch(error){
    importFeedback.value={kind:'error',message:error instanceof SyntaxError?'无法解析此本地 JSON 文件。请确认文件内容是有效的 JSON 后重试。':'此本地 JSON 文件暂时无法导入，原有数据未被更改。'}
  }
}

// 高亮/暗淡
const highlightedIds=ref(new Set<string>());const dimmedIds=ref(new Set<string>())
const riverScrollRef=ref<HTMLElement|null>(null)

// 沉浸回看
const replayMode=ref(false);const replayPaused=ref(false);const replaySpeed=ref(1)
const replayCurrentDate=ref('');const replayProgress=ref(0)
const replayTimer=createReplayTimer(()=>{
  if(replayPaused.value)return
  const dates=riverDateKeys.value
  const idx=dates.indexOf(replayCurrentDate.value)
  if(idx<dates.length-1){replayCurrentDate.value=dates[idx+1];replayProgress.value=Math.min(((idx+1)/dates.length)*100,100);highlightDay()}
  else{stopReplay();replayMode.value=false}
})
function toggleReplay(){
  replayMode.value=!replayMode.value
  if(replayMode.value){startReplay()}else{stopReplay()}
}
function startReplay(options:{date?:string;paused?:boolean}={}){
  if(!riverFragments.value.length)return
  const today=getLocalDateKey()
  const dates=riverDateKeys.value
  const todayIdx=dates.indexOf(today)
  if(options.date){replayCurrentDate.value=options.date}
  else if(todayIdx>=0){replayCurrentDate.value=dates[Math.max(0,todayIdx-3)]}
  else{replayCurrentDate.value=dates[0]||today}
  replayProgress.value=0;highlightDay()
  replayPaused.value=options.paused??false
  if(replayPaused.value)replayTimer.stop()
  else replayTimer.start(replaySpeed.value)
}
function stopReplay(){replayTimer.stop();highlightedIds.value=new Set();dimmedIds.value=new Set();replayProgress.value=0}
function toggleReplayPause(){replayPaused.value=!replayPaused.value;if(replayPaused.value)replayTimer.stop();else replayTimer.start(replaySpeed.value)}
function replaySlower(){replaySpeed.value=Math.max(0.5,replaySpeed.value-0.5);if(replayMode.value&&!replayPaused.value)replayTimer.start(replaySpeed.value)}
function replayFaster(){replaySpeed.value=Math.min(5,replaySpeed.value+1);if(replayMode.value&&!replayPaused.value)replayTimer.start(replaySpeed.value)}
function highlightDay(){
  const h=new Set<string>();const d=new Set<string>()
  for(const item of riverItems.value){
    const ds=getLocalDateKey(new Date(item.ts))
    const itemKey=getRiverItemKey(item)
    if(ds===replayCurrentDate.value)h.add(itemKey)
    else if(ds>replayCurrentDate.value)d.add(itemKey)
  }
  highlightedIds.value=h;dimmedIds.value=d
}

interface RiverGroup{label:string;date:string;dimmed:boolean;items:RiverItem[]}

// 时间长廊状态
const sessionMap=computed<Map<string,FocusSession>>(()=>{storageVersion.value;return new Map(storage.getSessions().map(s=>[s.id,s]))})

const todayStr=getLocalDateKey()
const yesterday=getLocalDateKey(new Date(Date.now()-86400000))
const riverItems=computed<RiverItem[]>(()=>{
  storageVersion.value
  return createRiverItems(getRiverSource(), activeFilters.value)
})
// 回看播放头用的日期轴：本地日历日升序（与分组键同口径，避免 UTC 切日导致跨日错位）
const riverDateKeys=computed<string[]>(()=>[...new Set(riverItems.value.map(i=>getLocalDateKey(new Date(i.ts))))].sort())
// 今日记录：按本地日边界计数（getLocalDateKey 与 getItemsOnDate 均为本地口径）
const todayCount=computed<number>(()=>getItemsOnDate(riverItems.value,new Date()).length)

const riverFragments=computed<RiverGroup[]>(()=>{
  const groups:RiverGroup[]=[]
  for(const item of riverItems.value){
    const ds=getLocalDateKey(new Date(item.ts))
    const label=ds===todayStr?'今天':ds===yesterday?'昨天':`${new Date(item.ts).getMonth()+1}月${new Date(item.ts).getDate()}日`
     let g=groups.find(g=>g.date===ds);if(!g){g={label,date:ds,dimmed:replayMode.value && ds>replayCurrentDate.value,items:[]};groups.push(g)}
     g.items.push(item)
   }
   return groups
})

function handleFragmentClick(item:RiverItem){
  if(item.type==='crystal'&&item.crystal){
    // 结晶重访: 高亮那一天
    const ds=getLocalDateKey(new Date(item.crystal.createdAt))
    replayMode.value=true;startReplay({date:ds,paused:true})
  }else if(item.type==='note')navigateToRoom('study')
  else if(item.type==='emotion')navigateToRoom('garden')
  else if(item.type==='anchor')navigateToRoom('anchor')
  else if(item.type==='body')navigateToRoom('body')
  else if(item.type==='habit')router.push('/discipline')
  else if(item.type==='movement')router.push('/movement')
  else if(item.type==='rest')navigateToRoom('rest')
  else if(item.type==='dialogue')navigateToRoom('word-mirror')
  else if(item.type==='photo')navigateToRoom('anchor')
}

// 跨房定位：?date=YYYY-MM-DD 跳到指定日并高亮（结晶阁等源房回跳用）。
// 放在 script 末尾确保 riverFragments/riverDateKeys 等依赖已初始化；
// 无 query 时零行为变化；日期格式不合法则忽略。
const focusDate=typeof route.query.date==='string'?route.query.date:''
if(/^\d{4}-\d{2}-\d{2}$/.test(focusDate)){
  replayMode.value=true
  startReplay({date:focusDate,paused:true})
}

onUnmounted(stopReplay)
</script>

<style scoped>
/* ===== 深夜食堂 · 暖琥珀主题 ===== */
:root {
  --bg-primary: var(--bg-primary);
  --accent: var(--accent);
  --accent-dim: rgba(var(--accent-rgb), 0.2);
  --text-primary: var(--text-high);
  --text-secondary: var(--text-secondary);
  --text-muted: var(--text-secondary);
  --border-color: rgba(var(--accent-rgb), 0.12);
  --bg-card: var(--bg-card);
}

/* ===== 光丝动画 ===== */
@keyframes filamentPulse {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 0.8; }
}

@keyframes flowDown {
  0% { background-position-y: 0; }
  100% { background-position-y: 60px; }
}

@keyframes nodeGlow {
  0%, 100% { box-shadow: 0 0 4px var(--accent, #d4a574), 0 0 10px rgba(var(--accent-rgb), 0.2); }
  50% { box-shadow: 0 0 8px var(--accent, #d4a574), 0 0 20px rgba(var(--accent-rgb), 0.4); }
}

@keyframes cardGlow {
  0%, 100% { box-shadow: 0 0 6px rgba(var(--accent-rgb), 0.04); }
  50% { box-shadow: 0 0 10px rgba(var(--accent-rgb), 0.08); }
}

@keyframes staggerIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

/* 基础容器 */
.timeline-view {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
  background: transparent;
}

/* 统一房间壳层接入：保持「定高链」——.timeline-view 高 100% + overflow:hidden，
   .room-layout / .room-layout__body 必须可收缩（flex:1 1 0 + min-height:0），否则内容增高时整房被裁剪、
   河流内部滚动（.river-scroll flex:1 + overflow-y:auto）失效。
   特异性：.timeline-view :deep(x) = (0,3,0) 稳赢 RoomLayout scoped (0,2,0)，无注入顺序依赖 */
.timeline-view :deep(.room-layout),
.timeline-view :deep(.room-layout__body) {
  flex: 1 1 0;
  min-height: 0;
}

/* 暖色侧光 — 光从光丝向两侧扩散 */
.timeline-view::before,
.timeline-view::after {
  content: '';
  position: fixed;
  top: 0;
  bottom: 0;
  width: 200px;
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.timeline-view::before {
  left: 0;
  background:
    radial-gradient(ellipse 180px 100% at 0% 50%, rgba(var(--accent-rgb), 0.06), transparent 70%),
    radial-gradient(ellipse 120px 80% at 20% 50%, rgba(var(--accent-rgb), 0.025), transparent 60%);
}
.timeline-view::after {
  right: 0;
  background:
    radial-gradient(ellipse 180px 100% at 100% 50%, rgba(var(--accent-rgb), 0.06), transparent 70%),
    radial-gradient(ellipse 120px 80% at 80% 50%, rgba(var(--accent-rgb), 0.025), transparent 60%);
}

/* 概览统计卡片（现居 RoomHeader #meta 子头位，随统一房间头呈现） */
.header-stats {
  display: flex;
  justify-content: center;
  gap: var(--hf-s-lg);
  flex-wrap: wrap;
}

.stat-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-2xl);
  min-width: 100px;
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--hf-r-md);
  backdrop-filter: blur(8px);
  box-shadow: 0 0 12px rgba(var(--accent-rgb), 0.03), inset 0 0 20px rgba(var(--accent-rgb), 0.02);
}

.stat-value {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: var(--accent-text, var(--accent));
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  letter-spacing: 1px;
}

/* ---- 枢纽导航 ---- */
.hub-nav {
  display: flex;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}

.hub-nav-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  font-family: inherit;
}

.hub-nav-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text, var(--accent));
  box-shadow: 0 0 12px rgba(var(--accent-rgb), 0.06);
}

.hub-nav-icon {
  font-size: var(--hf-icon-sm);
}

.hub-nav-btn.is-on {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.12);
}

.hub-nav-btn:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* C 批内嵌子视图 */
.embedded-panel { min-height: 320px; }
.embedded-bar { display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.embedded-back { padding: var(--hf-s-xxs) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); color: var(--accent-text); font: inherit; font-size: var(--hf-f-xs); cursor: pointer; }
.embedded-back:hover { border-color: rgba(var(--accent-rgb), 0.4); }
.embedded-back:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.embedded-title { font-size: var(--hf-f-sm); color: var(--text-secondary); }

/* 标签栏 */
.tab-bar {
  display: flex;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
  position: relative;
  z-index: var(--hf-z-raised);
}

.sub-tab {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm) var(--hf-r-sm) 0 0;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  background: transparent;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
  position: relative;
  border: none;
  cursor: pointer;
  font-family: inherit;
}

.sub-tab:hover {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  background: var(--accent-dim, rgba(var(--accent-rgb), 0.2));
}

.sub-tab.active {
  color: var(--accent-text, var(--accent));
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
}

.sub-tab.active::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: var(--hf-s-sm);
  right: var(--hf-s-sm);
  height: 2px;
  background: var(--accent, #d4a574);
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  box-shadow: 0 0 6px var(--accent, #d4a574);
}

.sub-tab-icon {
  font-size: var(--hf-icon-sm);
}

/* 子视图容器 */
.sub-view-container {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  margin: 0 0 var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  position: relative;
  z-index: var(--hf-z-raised);
  box-shadow: inset 0 0 30px rgba(var(--accent-rgb), 0.02);
}

/* 河流视图 */
.river-view {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 过滤器 */
.river-filter {
  display: flex;
  gap: var(--hf-s-xs);
  padding-bottom: var(--hf-s-md);
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
}

.river-filter-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  background: transparent;
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}

.river-filter-btn:hover {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--accent);
}

.river-filter-btn.active {
  background: var(--accent-dim, rgba(var(--accent-rgb), 0.2));
  border-color: var(--accent);
  /* W2 deep: accent-text 157,145,244 on active purple bg only 4.41; brighten lavender, light keeps accent-text. */
  color: var(--w2-river-active-fg, rgba(200, 192, 255, 0.95));
}

.replay-btn {
  border-color: var(--accent-dim, rgba(var(--accent-rgb), 0.2));
  color: var(--accent-text, var(--accent));
}

.replay-btn.active {
  background: var(--accent-dim, rgba(var(--accent-rgb), 0.2));
}

.export-btn {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
}

.import-file-input {
  display: none;
}

.import-feedback {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  margin: -4px 0 var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  background: var(--accent-dim, rgba(var(--accent-rgb), 0.2));
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
}

.import-feedback.is-success {
  border-color: var(--accent);
}

.import-feedback.is-error {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: rgba(var(--accent-rgb), 0.2);
}

.import-count-item {
  color: var(--accent-text, var(--accent));
  font-weight: var(--hf-fw-medium);
}

/* 回看栏 */
.replay-bar {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--accent-dim, rgba(var(--accent-rgb), 0.2));
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  box-shadow: 0 0 12px rgba(var(--accent-rgb), 0.04);
}

.replay-bar button {
  width: 28px;
  height: 28px;
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  background: var(--hf-overlay-white-2);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  cursor: pointer;
  font-size: var(--hf-f-xs);
  display: flex;
  align-items: center;
  justify-content: center;
}

.replay-bar button:hover {
  background: var(--accent-dim, rgba(var(--accent-rgb), 0.2));
}

.replay-speed {
  font-size: var(--hf-f-xs);
  color: var(--accent-text, var(--accent));
  min-width: 30px;
}

.replay-date {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  min-width: 80px;
}

.replay-progress {
  flex: 1;
  height: 2px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}

.replay-progress-fill {
  height: 100%;
  background: var(--accent, #d4a574);
  transition: width calc(var(--hf-motion-2xl) + 100ms);
}

/* 河流滚动区 — 光丝主轴容器 */
.river-scroll {
  flex: 1;
  overflow-y: auto;
  padding-right: var(--hf-s-xs);
  position: relative;
  z-index: var(--hf-z-base);
}

/* 光丝主轴 — 一条极淡的垂直光丝，从顶部贯穿到底部 */
.river-scroll::before {
  content: '';
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 1px;
  height: 100%;
  background: linear-gradient(
    180deg,
    transparent 0%,
    rgba(var(--accent-rgb), 0.02) 8%,
    rgba(var(--accent-rgb), 0.07) 20%,
    rgba(var(--accent-rgb), 0.12) 50%,
    rgba(var(--accent-rgb), 0.07) 80%,
    rgba(var(--accent-rgb), 0.02) 92%,
    transparent 100%
  );
  animation: filamentPulse 4s var(--hf-ease-in-out) infinite;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

/* 流动光点 — 光丝上流动的光点 */
.river-scroll::after {
  content: '';
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 3px;
  height: 100%;
  background: repeating-linear-gradient(
    180deg,
    transparent 0px,
    transparent 26px,
    rgba(var(--accent-rgb), 0.25) 26px,
    rgba(var(--accent-rgb), 0.55) 27px,
    rgba(var(--accent-rgb), 0.25) 28px,
    transparent 28px,
    transparent 56px
  );
  background-size: 3px 56px;
  animation: flowDown 2.5s var(--hf-ease-linear) infinite;
  pointer-events: none;
  z-index: var(--hf-z-base);
  opacity: 0.5;
}

/* 日期分隔 — 光丝上的节点 */
.date-separator {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xl) 0 var(--hf-s-md);
  position: relative;
}

.date-separator:first-child {
  padding-top: var(--hf-s-sm);
}

/* 中央光点 — 光丝上的节点 */
.date-separator::before {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent, #d4a574);
  box-shadow: 0 0 6px var(--accent, #d4a574), 0 0 14px rgba(var(--accent-rgb), 0.3);
  z-index: var(--hf-z-raised);
  animation: nodeGlow 3s var(--hf-ease-in-out) infinite;
}

.date-line {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(var(--accent-rgb), 0.15), transparent);
  opacity: 0.5;
}

.date-label {
  font-size: var(--hf-f-xs);
  color: var(--accent-text, var(--accent));
  flex-shrink: 0;
  letter-spacing: 1.5px;
  opacity: 0.75;
  z-index: calc(var(--hf-z-raised) + 1);
  position: relative;
  padding: 0 var(--hf-s-xl);
  font-weight: var(--hf-fw-regular);
  text-shadow: 0 0 8px rgba(var(--accent-rgb), 0.15);
}

/* 「此刻」脉冲点：仅「今天」分组显示，琥珀光环外扩提示当前位置 */
.now-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-left: var(--hf-s-sm);
  background: var(--accent, #d4a574);
  vertical-align: middle;
  box-shadow: 0 0 8px var(--accent, #d4a574);
}

.date-separator.dimmed {
  opacity: 0.5;
}

/* 条目卡片发光增强 — 从父组件穿透到 TimelineFragment */
.river-scroll :deep(.fragment) {
  position: relative;
  border-radius: var(--hf-r-sm);
  box-shadow: 0 0 6px rgba(var(--accent-rgb), 0.04);
  animation: cardGlow 4s var(--hf-ease-in-out) infinite;
  transition: box-shadow var(--hf-motion-2xl) var(--hf-ease-base), background var(--hf-motion-xl) var(--hf-ease-base), transform var(--hf-motion-xl) var(--hf-ease-base);
  z-index: var(--hf-z-raised);
}

/* 卡片边缘发光 — 用伪元素实现柔和光晕 */
.river-scroll :deep(.fragment)::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: var(--hf-r-sm);
  border: 1px solid transparent;
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.06), transparent 40%, transparent 60%, rgba(var(--accent-rgb), 0.04)) border-box;
  -webkit-mask: linear-gradient(var(--hf-white) 0 0) padding-box, linear-gradient(var(--hf-white) 0 0);
  mask: linear-gradient(var(--hf-white) 0 0) padding-box, linear-gradient(var(--hf-white) 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
  opacity: 0.6;
  transition: opacity var(--hf-motion-2xl) var(--hf-ease-base);
}

/* hover 卡片增强发光 */
.river-scroll :deep(.fragment):hover {
  box-shadow: 0 0 16px rgba(var(--accent-rgb), 0.12), 0 0 30px rgba(var(--accent-rgb), 0.05);
  background: var(--card-bg);
  transform: translateX(2px);
}

.river-scroll :deep(.fragment):hover::before {
  opacity: 1;
  border-color: rgba(var(--accent-rgb), 0.15);
}

/* 片段入场交错动画 */
.river-scroll :deep(.fragment) {
  animation: staggerIn var(--hf-motion-2xl) var(--hf-ease-base) both;
}

/* 用 nth-child 实现交错延迟 */
.river-scroll :deep(.fragment):nth-child(2)  { animation-delay: 0.02s; }
.river-scroll :deep(.fragment):nth-child(3)  { animation-delay: calc(var(--hf-motion-xs) - 60ms); }
.river-scroll :deep(.fragment):nth-child(4)  { animation-delay: calc(var(--hf-motion-xs) - 40ms); }
.river-scroll :deep(.fragment):nth-child(5)  { animation-delay: calc(var(--hf-motion-xs) - 20ms); }
.river-scroll :deep(.fragment):nth-child(6)  { animation-delay: var(--hf-motion-xs); }
.river-scroll :deep(.fragment):nth-child(7)  { animation-delay: calc(var(--hf-motion-sm) - 30ms); }
.river-scroll :deep(.fragment):nth-child(8)  { animation-delay: calc(var(--hf-motion-sm) - 10ms); }
.river-scroll :deep(.fragment):nth-child(9)  { animation-delay: calc(var(--hf-motion-sm) + 10ms); }
.river-scroll :deep(.fragment):nth-child(10) { animation-delay: calc(var(--hf-motion-md) - 20ms); }
.river-scroll :deep(.fragment):nth-child(11) { animation-delay: var(--hf-motion-md); }
.river-scroll :deep(.fragment):nth-child(12) { animation-delay: calc(var(--hf-motion-lg) - 30ms); }

/* 高亮/暗淡 */
.frag-highlight {
  background: var(--accent-dim, rgba(var(--accent-rgb), 0.2)) !important;
  border-radius: var(--hf-r-sm);
}

.frag-dimmed {
  opacity: 0.25;
  pointer-events: none;
}

/* 空状态 */
.river-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  gap: var(--hf-s-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.river-empty .empty-icon {
  font-size: var(--hf-f-6xl);
  opacity: var(--w2-river-empty-icon-op, 1);
}
[data-bg="light"] .river-empty .empty-icon { --w2-river-empty-icon-op: 0.4; }
[data-bg="light"] .river-filter-btn.active { --w2-river-active-fg: var(--accent-text, #d4a574); }

.river-empty p {
  font-size: var(--hf-f-base);
}

/* 过渡动画 */
.slide-up-enter-active,
.slide-up-leave-active {
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.slide-up-enter-from {
  opacity: 0;
  transform: translateY(12px);
}

.slide-up-leave-to {
  opacity: 0;
  transform: translateY(-12px);
}

/* ---- 响应式 ---- */
@media (max-width: 860px) {
  /* 平板端：紧凑化 */
  .timeline-header {
    padding: var(--hf-s-xl) var(--hf-s-lg) var(--hf-s-md);
  }

  .header-title {
    font-size: var(--hf-f-xl);
    letter-spacing: 3px;
  }

  .header-subtitle {
    font-size: var(--hf-f-xs);
    max-width: 360px;
    margin-bottom: var(--hf-s-lg);
  }

  .header-stats {
    gap: var(--hf-s-sm);
  }

  .stat-card {
    padding: var(--hf-s-sm) var(--hf-s-lg);
    min-width: 80px;
}

  .stat-value {
    font-size: var(--hf-f-lg);
  }

  .stat-label {
    font-size: var(--hf-f-xs);
  }

  .tab-bar {
    padding: 0 var(--hf-s-md);
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }
  .tab-bar::-webkit-scrollbar { display: none; }

  .sub-tab {
    padding: var(--hf-s-xs) var(--hf-s-md);
    font-size: var(--hf-f-sm);
    flex-shrink: 0;
  }

  .sub-view-container {
    padding: var(--hf-s-md) var(--hf-s-md) var(--hf-s-lg);
    margin: 0 var(--hf-s-sm) var(--hf-s-md);
    border-radius: var(--hf-r-md);
  }

  .river-filter {
    gap: var(--hf-s-xxs);
  }

  .river-filter-btn {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-xxs) var(--hf-s-sm);
  }
}

@media (max-width: 639px) {
  /* 移动端：完全重排 */
  .timeline-header {
    padding: var(--hf-s-5xl) var(--hf-s-md) var(--hf-s-sm);
  }

  .header-ornament {
    gap: var(--hf-s-sm);
    margin-bottom: var(--hf-s-sm);
  }

  .ornament-line {
    width: 28px;
  }

  .ornament-diamond {
    font-size: var(--hf-f-micro);
  }

  .header-title {
    font-size: var(--hf-f-lg);
    letter-spacing: 2px;
  }

  .header-subtitle {
    font-size: var(--hf-f-xs);
    max-width: 100%;
    margin-bottom: var(--hf-s-md);
    -webkit-line-clamp: 2;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .header-stats {
    gap: var(--hf-s-xs);
  }

  .stat-card {
    padding: var(--hf-s-sm) var(--hf-s-sm);
    min-width: 60px;
    min-height: 56px;
    flex: 1;
  }

  .stat-value {
    font-size: var(--hf-f-md);
  }

  .stat-label {
    font-size: var(--hf-f-xs);
  }

  .sub-tab {
    padding: var(--hf-s-xs) var(--hf-s-sm);
    font-size: var(--hf-f-xs);
  }

  .sub-tab-icon {
    font-size: var(--hf-icon-micro);
  }

  .sub-view-container {
    padding: var(--hf-s-sm) var(--hf-s-sm) var(--hf-s-md);
    margin: 0 var(--hf-s-xs) var(--hf-s-sm);
    border-radius: var(--hf-r-sm);
  }

  .river-filter {
    gap: var(--hf-s-xxs);
    padding-bottom: var(--hf-s-sm);
  }

  .river-filter-btn {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-xxs) var(--hf-s-xs);
    border-radius: var(--hf-r-sm);
  }

  .replay-btn {
    font-size: var(--hf-f-xs);
  }

  .export-btn {
    font-size: var(--hf-f-xs);
  }

  .replay-bar {
    flex-wrap: wrap;
    padding: var(--hf-s-xs) var(--hf-s-sm);
    gap: var(--hf-s-xs);
  }

  .replay-date {
    font-size: var(--hf-f-micro);
    min-width: 60px;
}

  .date-separator {
    padding: var(--hf-s-sm) 0 var(--hf-s-xs);
  }

  .date-label {
    font-size: var(--hf-f-micro);
  }

  .river-empty .empty-icon {
    font-size: var(--hf-icon-xl);
  }

  .river-empty p {
    font-size: var(--hf-f-xs);
  }
}
</style>