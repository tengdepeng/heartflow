<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance aw">
    <!-- 统一房间壳层 -->
    <RoomLayout :headless="shellProps.embedded"
      title="自动化工坊"
      kicker="自动化工作流编排"
      content-first
      data-enter
    >
      <template #meta>
    <!-- 概览卡片 -->
    <div data-enter class="overview-cards" :class="{ 'overview-cards--empty': !hasAnyStats }">
      <div class="overview-card">
        <span class="ov-icon">📜</span>
        <span class="ov-value">{{ savedFlows.length }}</span>
        <span class="ov-label">已保存流程</span>
      </div>
      <div class="overview-card">
        <span class="ov-icon">📋</span>
        <span class="ov-value">{{ history.length }}</span>
        <span class="ov-label">执行记录</span>
      </div>
      <div class="overview-card">
        <span class="ov-icon">📦</span>
        <span class="ov-value">{{ templates.length }}</span>
        <span class="ov-label">预置模板</span>
      </div>
      <span v-if="!hasAnyStats" class="overview-empty">尚无自动化流程 · 从下方建一个开始</span>
    </div>
      </template>

    <!-- 编排画布 -->
    <section data-enter><h3>🎬 编排画布</h3>
      <div class="aw-canvas-area">
        <div class="canvas-toolbar">
          <span class="canvas-label">触发条件</span>
          <div class="trigger-pool">
            <span v-for="t in triggers" :key="t.key" class="chip trig-chip" draggable="true" @dragstart="dragTrigger=t.key">{{t.icon}} {{t.label}}</span>
          </div>
        </div>
        <div class="canvas-stage" @drop.prevent="onDrop" @dragover.prevent>
          <div v-if="!flowSteps.length" class="stage-hint">将触发、条件、操作拖到这里…</div>
          <div v-for="(step,i) in flowSteps" :key="i" class="flow-step" :class="`step-${step.type}`">
            <span class="step-icon">{{step.icon}}</span>
            <span class="step-label">{{step.label}}</span>
            <span v-if="step.type==='condition'" class="cond-badge">if/else</span>
            <span v-if="i<flowSteps.length-1" class="step-connector">→</span>
            <button aria-label="删除步骤" class="step-del" @click="flowSteps.splice(i,1)"><UiIcon name="close" /></button>
          </div>
        </div>
        <div class="canvas-toolbar">
          <span class="canvas-label">逻辑节点</span>
          <div class="cond-pool">
            <span class="chip cond-chip" draggable="true" @dragstart="dragCondition='if'">❓ 条件分支</span>
          </div>
        </div>
        <div class="canvas-toolbar">
          <span class="canvas-label">原子操作</span>
          <div class="action-pool">
            <span v-for="a in actions" :key="a.key" class="chip action-chip" draggable="true" @dragstart="dragAction=a.key">{{a.icon}} {{a.label}}</span>
          </div>
        </div>
      </div>
      <div class="flow-actions" v-if="flowSteps.length">
        <button class="aw-btn" @click="previewFlow">▶ 预览</button>
        <button class="aw-btn save-btn" @click="saveFlow">保存流程</button>
        <button class="aw-btn danger-btn" @click="flowSteps=[]">清空</button>
        <label class="timer-label">
          <span class="timer-icon">⏱</span>
          <input class="timer-input" type="number" min="0" placeholder="0" v-model.number="cronInterval" />
          <span class="timer-unit">定时(分钟)</span>
        </label>
      </div>
    </section>

    <!-- 流程模板 -->
    <section data-enter><h3>📦 模板</h3>
      <div class="aw-template-grid">
        <div v-for="t in templates" :key="t.id" class="aw-template-card" role="button" tabindex="0" :aria-label="'应用模板 ' + t.name" @click="loadTemplate(t)" @keydown.enter.prevent="loadTemplate(t)" @keydown.space.prevent="loadTemplate(t)">
          <span class="tpl-icon">{{t.icon}}</span>
          <div class="tpl-info">
            <span class="aw-template-name">{{t.name}}</span>
            <span class="aw-template-desc">{{t.description}}</span>
          </div>
          <span class="tpl-apply">应用</span>
        </div>
      </div>
    </section>

    <!-- 演员系统 -->
    <section data-enter><h3>🎭 演员</h3>
      <div class="actor-row">
        <span v-for="a in actors" :key="a.key" class="actor-chip" :class="{active:selectedActor===a.key}" role="radio" tabindex="0" :aria-checked="selectedActor===a.key" :aria-label="'选择演员 ' + a.icon" @click="selectedActor=a.key" @keydown.enter.prevent="selectedActor=a.key" @keydown.space.prevent="selectedActor=a.key">{{a.icon}}</span>
      </div>
      <div v-if="runningFlows.length" class="running-flows">
        <div v-for="rf in runningFlows" :key="rf.id" class="running-flow">
          <span class="rf-actor">{{rf.actor}}</span>
          <span class="rf-name">{{rf.name}}</span>
          <span class="rf-status">● 运行中</span>
          <button aria-label="停止流程" @click="stopFlow(rf.id)" class="aw-del"><UiIcon name="close" /></button>
        </div>
      </div>
    </section>

    <!-- 已保存流程 -->
    <section data-enter><h3>📜 已保存流程</h3>
      <div v-if="savedFlows.length" class="aw-flow-list">
        <div v-for="f in savedFlows" :key="f.id" class="aw-flow-card" role="button" tabindex="0" :aria-label="'载入流程 ' + f.name" @click="loadFlow(f)" @keydown.enter.prevent="loadFlow(f)" @keydown.space.prevent="loadFlow(f)">
          <span class="sf-icon">{{f.actor}}</span>
          <div class="sf-info"><span class="aw-flow-name">{{f.name}}</span><span class="aw-flow-meta">{{f.steps.length}} 步 · {{f.description || ''}}</span></div>
          <button aria-label="删除流程" class="aw-del" @click.stop="deleteFlow(f.id)"><UiIcon name="close" /></button>
        </div>
      </div>
      <EmptyState v-else icon="" title="还没有保存的流程" :glow="false" cta-label="" />
    </section>

    <!-- 执行历史 -->
    <section data-enter><h3>📋 执行历史</h3>
      <div v-if="history.length" class="aw-history-list">
        <div v-for="h in history.slice(0,8)" :key="h.id" class="aw-history-item" :class="{ 'hist-row--expandable': h.details?.length }" role="button" tabindex="0" :aria-expanded="expandedDetail === h.id" :aria-label="'展开或收起执行记录 ' + h.flowName" @click="toggleDetail(h.id)" @keydown.enter.prevent="toggleDetail(h.id)" @keydown.space.prevent="toggleDetail(h.id)">
          <span>{{h.flowName}}</span>
          <span class="aw-history-time">{{fmt(h.at)}}</span>
          <span :class="`aw-flow-status ${h.status}`">{{h.status==='ok'?'✅':h.status==='warn'?'⚠️':'✕'}}</span>
          <span v-if="h.message" class="hist-msg" :title="h.message">ⓘ</span>
          <div v-if="expandedDetail === h.id && h.details" class="hist-detail">
            <div v-for="d in h.details" :key="d.step" class="detail-row">
              <span class="detail-step">{{d.step}}</span>
              <span :class="`detail-status ${d.status}`">{{d.status}}</span>
              <span v-if="d.message" class="detail-msg">{{d.message}}</span>
            </div>
          </div>
        </div>
      </div>
      <EmptyState v-else icon="" title="还没有执行记录" :glow="false" cta-label="" />
    </section>

    <!-- 安全红线 -->
    <section data-enter><h3>🛡 安全红线</h3>
      <div class="rules"><p>• 全部本地 · 不上传不云端</p><p>• 敏感操作不可编排(发送消息/删除数据/转账)</p><p>• 三指三连点 = 全局紧急终止</p><p>• 编排数据仅存本机，不经任何服务器</p></div>
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
const shellProps = defineProps<{ embedded?: boolean }>()
import { ref, computed, onMounted } from 'vue'
import { automationEngine, getFlowTemplates, type SavedFlow, type ExecutionRecord, type FlowStep, type FlowTemplate } from '../engine/automation'
import { useAutomationFlows } from '../modules/automation'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const { flows: savedFlows, load: loadFlows, save: saveFlows } = useAutomationFlows()
// 手机端零值统计降为一行引导；桌面仍显示原始统计，数据口径不变
const hasAnyStats = computed(() => savedFlows.value.length > 0 || history.value.length > 0)
onMounted(loadFlows)

const triggers=[{key:'manual',icon:'👆',label:'手动触发'},{key:'timer',icon:'⏰',label:'定时触发'},{key:'event',icon:'📡',label:'殿堂事件'},{key:'device',icon:'📱',label:'设备状态'}]
const actions=[{key:'focus',icon:'⏱️',label:'开始专注'},{key:'pause',icon:'⏸',label:'暂停专注'},{key:'room',icon:'🚪',label:'进入房间'},{key:'note',icon:'📝',label:'快速记录'},{key:'sound',icon:'🔊',label:'播放环境音'},{key:'dim',icon:'🔅',label:'调整亮度'},{key:'notify',icon:'💬',label:'本地提示'}]
const actors=[{key:'sprite',icon:'✨'},{key:'gear',icon:'⚙️'},{key:'bookworm',icon:'📖'},{key:'eye',icon:'👁'},{key:'droplet',icon:'💧'},{key:'bell',icon:'🔔'},{key:'shadow',icon:'👤'},{key:'particle',icon:'•'}]
const templates = getFlowTemplates()

const flowSteps=ref<FlowStep[]>([])
const selectedActor=ref('sprite')
const dragTrigger=ref('');const dragAction=ref('');const dragCondition=ref('')
const runningFlows=ref<{id:string;name:string;actor:string}[]>([])
const history=ref<ExecutionRecord[]>(automationEngine.getHistory())
const cronInterval=ref<number>(0)
const expandedDetail=ref<string>('')

function onDrop(_e:DragEvent){
  if(dragTrigger.value){
    const t=triggers.find(t=>t.key===dragTrigger.value)
    if(t)flowSteps.value.unshift({type:'trigger',key:t.key,icon:t.icon,label:t.label})
  }else if(dragCondition.value){
    flowSteps.value.push({
      type:'condition',key:'if',icon:'❓',label:'条件分支',
      condition:{type:'count',left:'今日专注次数',operator:'gte',right:'1'},
      thenSteps:[{type:'action',key:'notify',icon:'💬',label:'条件满足时',params:{message:'条件满足'}}],
      elseSteps:[{type:'action',key:'notify',icon:'💬',label:'条件不满足时',params:{message:'条件未满足'}}],
    })
  }else if(dragAction.value){
    const a=actions.find(a=>a.key===dragAction.value)
    if(a)flowSteps.value.push({type:'action',key:a.key,icon:a.icon,label:a.label})
  }
  dragTrigger.value='';dragAction.value='';dragCondition.value=''
}

function loadTemplate(t: FlowTemplate) {
  flowSteps.value = t.steps.map(s => ({ ...s }))
  selectedActor.value = actors.find(a => a.key === t.actor)?.key || 'sprite'
}

async function previewFlow(){
  if(!flowSteps.value.length)return
  const actor=actors.find(a=>a.key===selectedActor.value)
  const tempFlow:SavedFlow={
    id:`sf${Date.now()}`,
    name:`预览流程 ${runningFlows.value.length+1}`,
    actor:actor?.icon||'✨',
    steps:[...flowSteps.value],
    createdAt:new Date().toISOString(),
  }
  const record=await automationEngine.execute(tempFlow, 'manual')
  runningFlows.value.push({id:record.id,name:tempFlow.name,actor:tempFlow.actor})
  history.value=automationEngine.getHistory()
  setTimeout(()=>{runningFlows.value=runningFlows.value.filter(rf=>rf.id!==record.id)},3000)
}

function saveFlow(){
  if(!flowSteps.value.length)return
  const actor=actors.find(a=>a.key===selectedActor.value)
  const flow:SavedFlow={
    id:`sf${Date.now()}`,
    name:`流程 ${savedFlows.value.length+1}`,
    actor:actor?.icon||'✨',
    steps:[...flowSteps.value],
    createdAt:new Date().toISOString(),
    cron: cronInterval.value>0 ? `*/${cronInterval.value} * * * *` : undefined,
  }
  savedFlows.value.unshift(flow)
  saveFlows()

  if(cronInterval.value>0){
    automationEngine.startTimerFlow(flow, cronInterval.value*60*1000)
    runningFlows.value.push({id:flow.id,name:`${flow.name} (定时)`,actor:flow.actor})
  }

  flowSteps.value=[]
  cronInterval.value=0
}

function loadFlow(f:SavedFlow){flowSteps.value=[...f.steps];selectedActor.value=actors.find(a=>a.icon===f.actor)?.key||'sprite'}
function deleteFlow(id:string){
  savedFlows.value=savedFlows.value.filter(f=>f.id!==id)
  saveFlows()
  automationEngine.stopTimerFlow(id)
  runningFlows.value=runningFlows.value.filter(rf=>rf.id!==id)
}
function stopFlow(id:string){
  automationEngine.stopTimerFlow(id)
  runningFlows.value=runningFlows.value.filter(rf=>rf.id!==id)
}
function toggleDetail(id: string) {
  expandedDetail.value = expandedDetail.value === id ? '' : id
}
function fmt(iso:string){const d=new Date(iso);return`${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`}
</script>

<style scoped>
/* ===== Warm Amber Theme ===== */
.aw {
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  position: relative;
  background: transparent;
  color: var(--text-primary);
  font-family: inherit;
  overflow-y: auto;
  min-height: 100%;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .aw { max-width: var(--hf-content-width-wide, 860px); }
}

.aw :deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ambient glow */
.aw::before {
  content: '';
  position: fixed;
  top: -40%;
  left: 50%;
  translate: -50% 0;
  width: 600px;
  height: 600px;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.07) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.aw::after {
  content: '';
  position: fixed;
  bottom: -20%;
  right: -10%;
  width: 400px;
  height: 400px;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.04) 0%, transparent 60%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.aw > * { position: relative; z-index: var(--hf-z-raised); }


/* ===== Overview Cards ===== */
.overview-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm); margin-bottom: var(--hf-s-2xl); }
.overview-card {
  display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  position: relative;
  overflow: hidden;
}
.overview-card::before {
  content: '';
  position: absolute; inset: 0;
  background: radial-gradient(ellipse at 50% 0%, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%);
  pointer-events: none;
}
.ov-icon { font-size: var(--hf-icon-md); }
.ov-value { font-size: var(--hf-f-2xl); font-weight: var(--hf-fw-medium); color: var(--accent); line-height: 1; }
.ov-label { font-size: var(--hf-f-xs); opacity: 0.5; }

/* ===== Sections ===== */
section { margin-bottom: var(--hf-s-2xl); }
section h3 { font-size: var(--hf-f-base); opacity: 0.7; margin-bottom: var(--hf-s-sm); font-weight: var(--hf-fw-medium); letter-spacing: 1px; }

/* ===== Canvas Area ===== */
.aw-canvas-area { border-radius: var(--hf-r-lg); border: 1px solid rgba(var(--accent-rgb), 0.08); overflow: hidden; margin-bottom: var(--hf-s-md); background: var(--hf-overlay-black-4); }
.canvas-toolbar { padding: var(--hf-s-sm) var(--hf-s-md); background: rgba(var(--accent-rgb), 0.02); border-bottom: 1px solid rgba(var(--accent-rgb), 0.04); display: flex; align-items: center; gap: var(--hf-s-sm); }
.canvas-toolbar:last-child { border-bottom: none; border-top: 1px solid rgba(var(--accent-rgb), 0.04); }
.canvas-label { font-size: var(--hf-f-xs); opacity: 0.52; white-space: nowrap; }
.trigger-pool, .action-pool, .cond-pool { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.chip { padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-md); font-size: var(--hf-f-xs); cursor: grab; border: 1px solid; transition: all var(--hf-motion-md); user-select: none; }
.trig-chip { border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.25); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.06); color: var(--warning); }
.trig-chip:hover { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12); }
.cond-chip { border-color: rgba(129,199,132,0.25); background: rgba(129,199,132,0.06); color: #81c784; }
.cond-chip:hover { background: rgba(129,199,132,0.12); }
.action-chip { border-color: rgba(var(--accent-rgb), 0.25); background: rgba(var(--accent-rgb), 0.06); color: var(--accent); }
.action-chip:hover { background: rgba(var(--accent-rgb), 0.12); }

.canvas-stage { min-height: 80px; padding: var(--hf-s-md); display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.stage-hint { font-size: var(--hf-f-xs); color: var(--w2-stage-hint-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.85)); font-style: italic; width: 100%; text-align: center; }
[data-bg="light"] .stage-hint { --w2-stage-hint-fg: rgba(31, 27, 22, 0.9); }
.flow-step { display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-md); border: 1px solid; font-size: var(--hf-f-xs); animation: pulseIn var(--hf-motion-xl) var(--hf-ease-out); }
@keyframes pulseIn { from { transform: scale(0.8); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.step-trigger { border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08); color: var(--warning); }
.step-action { border-color: rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.08); color: var(--accent); }
.step-condition { border-color: rgba(129,199,132,0.3); background: rgba(129,199,132,0.08); color: #81c784; }
.step-connector { opacity: 0.3; font-size: var(--hf-f-base); }
.step-del { width: 16px; height: 16px; border-radius: 50%; border: none; background: var(--hf-overlay-white-4); color: rgba(var(--hf-ink-white-rgb), 0.3); cursor: pointer; font-size: var(--hf-f-micro); display: flex; align-items: center; justify-content: center; 
  min-height: var(--hf-ctrl-mini);
  min-width: 24px;
}
.step-del:hover { color: var(--danger); }
.cond-badge { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); background: rgba(129,199,132,0.2); color: #81c784; }

.flow-actions { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.aw-btn { padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); font-size: var(--hf-f-sm); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.aw-btn:hover { background: rgba(var(--accent-rgb), 0.18); }
.save-btn { border-color: rgba(var(--success-rgb), 0.3); background: rgba(var(--success-rgb), 0.08); color: var(--success); }
.save-btn:hover { background: rgba(var(--success-rgb), 0.15); }
.danger-btn { border-color: rgba(var(--error-rgb), 0.2); background: rgba(var(--error-rgb), 0.05); color: rgba(var(--error-rgb), 0.6); }
.danger-btn:hover { background: rgba(var(--error-rgb), 0.1); }

/* ===== Template Grid ===== */
.aw-template-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: var(--hf-s-sm); }
.aw-template-card { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.06); background: rgba(var(--accent-rgb), 0.02); cursor: pointer; transition: all var(--hf-motion-md); }
.aw-template-card:hover { border-color: rgba(var(--accent-rgb), 0.2); background: rgba(var(--accent-rgb), 0.06); }
.aw-template-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  border-color: rgba(var(--accent-rgb), 0.2);
}
.tpl-icon { font-size: var(--hf-icon-md); }
.tpl-info { flex: 1; min-width: 0; }
.aw-template-name { font-size: var(--hf-f-sm); display: block; }
.aw-template-desc { font-size: var(--hf-f-xs); opacity: 0.55; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tpl-apply { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb), 0.2); color: var(--accent-text); opacity: 1; }

/* ===== Actors ===== */
.actor-row { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.actor-chip { font-size: var(--hf-f-xl); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.06); background: rgba(var(--accent-rgb), 0.02); cursor: pointer; transition: all var(--hf-motion-md); }
.actor-chip:hover { background: rgba(var(--accent-rgb), 0.08); }
.actor-chip:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  background: rgba(var(--accent-rgb), 0.08);
}
.actor-chip.active { border-color: rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.12); }
.running-flows { margin-top: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.running-flow { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-xs); background: rgba(var(--success-rgb), 0.05); border: 1px solid rgba(var(--success-rgb), 0.1); font-size: var(--hf-f-xs); }
.rf-actor { font-size: var(--hf-f-md); }
.rf-name { flex: 1; }
.rf-status { color: var(--success); animation: pulse 1s infinite; }
@keyframes pulse { 50% { opacity: 0.5; } }
.aw-del { width: 18px; height: 18px; border-radius: 50%; border: none; background: var(--hf-overlay-white-4); color: rgba(var(--hf-ink-white-rgb), 0.3); cursor: pointer; font-size: var(--hf-f-micro); display: flex; align-items: center; justify-content: center; 
  min-height: var(--hf-ctrl-mini);
  min-width: 24px;
}
.aw-del:hover { color: var(--danger); }

/* ===== Flow List ===== */
.aw-flow-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.aw-flow-card { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.02); border: 1px solid rgba(var(--accent-rgb), 0.04); cursor: pointer; transition: all var(--hf-motion-md); }
.aw-flow-card:hover { background: rgba(var(--accent-rgb), 0.06); }
.aw-flow-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  background: rgba(var(--accent-rgb), 0.06);
}
.sf-icon { font-size: var(--hf-icon-md); }
.sf-info { flex: 1; }
.aw-flow-name { font-size: var(--hf-f-sm); display: block; }
.aw-flow-meta { font-size: var(--hf-f-xs); opacity: 0.55; display: block; }

/* ===== History List ===== */
.aw-history-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.aw-history-item { display: flex; gap: var(--hf-s-md); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-xs); font-size: var(--hf-f-sm); cursor: default; flex-wrap: wrap; }
.aw-history-item.hist-row--expandable { cursor: pointer; }
.aw-history-item:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  border-radius: var(--hf-r-xs);
}
.aw-history-time { opacity: 0.55; flex: 1; text-align: right; }
.aw-flow-status { width: 24px; text-align: center; }
.aw-flow-status.ok { color: var(--success); }
.aw-flow-status.warn { color: var(--warning); }
.aw-flow-status.error { color: var(--danger); }
.hist-msg { cursor: help; opacity: 0.55; font-size: var(--hf-f-xs); }
.hist-detail { width: 100%; padding: var(--hf-s-xs) var(--hf-s-sm); margin-top: var(--hf-s-xs); background: rgba(var(--accent-rgb), 0.02); border-radius: var(--hf-r-xs); font-size: var(--hf-f-xs); }
.detail-row { display: flex; gap: var(--hf-s-sm); padding: var(--hf-s-xxs) 0; }
.detail-step { flex: 1; opacity: 0.6; }
.detail-status { width: 48px; text-align: center; }
.detail-status.ok { color: var(--success); }
.detail-status.error { color: var(--danger); }
.detail-status.skipped { color: var(--warning); }
.detail-msg { opacity: 0.55; }

/* ===== Timer ===== */
.timer-label { display: flex; align-items: center; gap: var(--hf-s-xs); margin-left: auto; font-size: var(--hf-f-xs); opacity: 0.6; }
.timer-icon { font-size: var(--hf-icon-micro); }
.timer-input { width: 44px; padding: var(--hf-s-xs) var(--hf-s-xs); border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb), 0.1); background: rgba(var(--accent-rgb), 0.04); color: inherit; font-size: var(--hf-f-xs); font-family: inherit; text-align: center; outline: none; }
.timer-input:focus { border-color: rgba(var(--accent-rgb), 0.85); }
.timer-unit { white-space: nowrap; font-size: var(--hf-f-xs); }

/* ===== Rules ===== */
.rules p { font-size: var(--hf-f-xs); opacity: 0.62; padding: var(--hf-s-xxs) 0; }


/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .aw { padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl); }
  .overview-cards { gap: var(--hf-s-sm); }
  .aw-template-grid { grid-template-columns: 1fr; }
}

@media (max-width: 639px) {
  .aw { padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl); }
  .overview-cards { flex-direction: column; }
}

@media (max-width: 480px) {
  .overview-cards { grid-template-columns: repeat(2, 1fr); }
  .aw-template-grid { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: var(--hf-s-sm); }
}

/* W2 deep tpl-apply: accent-text solid + opacity:1; light theme keeps accent+0.7 (zero change) */
[data-bg='light'] .tpl-apply { color: var(--accent); opacity: 0.7; }

/* 手机首屏 IA：零值统计降为一行引导（桌面零变化） */
.overview-empty { display: none; }
@media (max-width: 639px) {
  .overview-cards--empty .overview-card,
  .pm-overview-cards--empty .pm-overview-card,
  .sr-stats-row--empty .sr-stat-card { display: none; }
  .overview-empty {
    display: block;
    width: 100%;
    text-align: center;
    font-size: var(--hf-f-xs);
    color: var(--accent-text);
  }
}
</style>
