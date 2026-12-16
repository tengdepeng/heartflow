<template>
  <div class="nav-tree-node">
    <div
      class="nav-item nav-item-core"
      :class="{
        active: isActive,
        'is-adjacent': isAdjacent,
        'nav-item-constitution': node.id === 'constitution',
        'can-drag': canDrag,
        'is-drop-target': isDropTarget,
        'is-dragging': isDragging,
        'is-empty-group': isEmptyGroup,
        'is-group-head': isGroupHead,
      }"
    :style="indentStyle"
    :data-node-id="node.id"
  >
    <button
      v-if="canDrag"
      type="button"
      class="nav-grip"
      aria-label="拖动以移动到其他分组"
      title="拖动以移动"
      @pointerdown.stop.prevent="onGripDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
    ><UiIcon name="grip" size="14px" /></button>
    <button
      v-if="hasChildren"
      type="button"
      class="nav-caret"
      :class="{ open: isOpen }"
      :aria-label="isOpen ? '收起' : '展开'"
      :title="isOpen ? '收起' : '展开'"
      @click.stop="toggle"
    ><UiIcon name="caret-down" size="14px" /></button>
    <span v-else class="nav-caret-spacer" aria-hidden="true" />

      <router-link v-if="node.path" :to="node.path" class="nav-link-row" @click="onNavClick">
        <!-- 图片型图标必须由宿主渲染 <img>：RoomGlyph 按设计显式忽略图片型 custom（退到内置字形）。
             优先用户选定的 customIcon；兼容历史把图片直接写在 icon 的节点。 -->
        <span v-if="imageIconSrc" class="nav-icon nav-icon-img"><img :src="imageIconSrc" :alt="node.name" /></span>
        <RoomGlyph v-else class="nav-icon" :room-id="node.id" :custom="node.customIcon" :fallback="node.icon" />
        <span class="nav-label" :title="node.name">{{ node.name }}</span>
        <span v-if="node.id === 'sanctuary'" class="nav-pill pill-silent">静默</span>
        <span v-else-if="node.id === 'constitution'" class="constitution-foundation-seal">基石</span>
        <span v-else-if="hasChildren && !isOpen" class="nav-child-count">{{ node.children.length }}</span>
      </router-link>
      <div
        v-else
        class="nav-link-row nav-group-head"
        role="button"
        :aria-expanded="hasChildren ? isOpen : undefined"
        :tabindex="hasChildren ? 0 : -1"
        @click="hasChildren && toggle()"
        @keydown.enter.prevent="hasChildren && toggle()"
        @keydown.space.prevent="hasChildren && toggle()"
      >
        <span v-if="imageIconSrc" class="nav-icon nav-icon-img"><img :src="imageIconSrc" :alt="node.name" /></span>
        <RoomGlyph v-else class="nav-icon" :room-id="node.id" :custom="node.customIcon" :fallback="node.icon" />
        <span class="nav-label" :title="node.name">{{ node.name }}</span>
        <span v-if="hasChildren && !isOpen" class="nav-child-count">{{ node.children.length }}</span>
        <!-- 空分组占位：分组头必须保留可命中的高度，否则房间被全部移走后
             落点消失、再也拖不回去。用弱化虚线态提示「这里可以拖回来」。 -->
        <span v-if="isEmptyGroup" class="nav-empty-hint">空 · 拖到此处</span>
      </div>
    </div>

    <Transition name="nav-expand">
      <div v-if="hasChildren && isOpen" class="nav-children">
        <NavTreeNode
          v-for="child in node.children"
          :key="child.id"
          :node="child"
          :depth="depth + 1"
          :active-id="activeId"
          :adjacent-ids="adjacentIds"
          :expanded-ids="expandedIds"
          :toggle-expand="toggleExpand"
          :draggable="child.path ? true : false"
          @move-node="(id, target) => emit('moveNode', id, target)"
          @close="emit('close')"
        />
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { navReorder, navDrag } from '../modules/nav/navReorderState'
import { isImageIcon } from '../utils/icon'
import RoomGlyph from './RoomGlyph.vue'
import UiIcon from './ui/UiIcon.vue'

export interface NavTreeNodeData {
  id: string
  name: string
  icon: string
  /** 超级自定义 · 图标可定制：用户在房间管理器里为该房间选定的图标（字形） */
  customIcon?: string | null
  color: string
  path: string
  group: string
  children: NavTreeNodeData[]
}

const props = defineProps<{
  node: NavTreeNodeData
  depth: number
  activeId: string
  adjacentIds: string[]
  expandedIds: Set<string>
  toggleExpand: (id: string) => void
  /** 是否允许拖拽（叶子房间可拖，分组头不可作为拖拽源） */
  draggable?: boolean
}>()

const emit = defineEmits<{
  close: []
  /** 长按拖拽落到本节点：draggedId 被移到 targetId 之前（targetId 可能是房间或分组头 id） */
  moveNode: [draggedId: string, targetId: string]
}>()

/** 图片型自定义图标：优先用户在房间管理器选定的 customIcon，兼容历史把图片写在 icon 的节点。
 *  字形型 customIcon 不走这里，仍由 RoomGlyph 按优先级解析（用户字形 > 内置矢量 > 兜底 emoji）。 */
const imageIconSrc = computed(() => {
  if (isImageIcon(props.node.customIcon)) return props.node.customIcon ?? ''
  if (isImageIcon(props.node.icon)) return props.node.icon
  return ''
})

const hasChildren = computed(() => props.node.children.length > 0)
const isOpen = computed(() => props.expandedIds.has(props.node.id))
const isActive = computed(() => props.activeId === props.node.id)
const isAdjacent = computed(() => props.adjacentIds.includes(props.node.id))
// 每层缩进 14px，呈现「包含」层级；根层（depth 0）保持与原侧栏一致的左内边距
const indentStyle = computed(() => ({ paddingLeft: `${10 + props.depth * 14}px` }))

// 分组头（无 path）与房间（有 path）都可拖：分组头之间拖动 = 重排分组顺序；
// 房间拖到分组头 = 改变归属。home-space 与「未分组」兜底头不可作拖拽源。
const canDrag = computed(
  () => (props.draggable ?? true)
    && props.node.id !== 'home-space'
    && props.node.id !== 'tax-custom-ungrouped',
)

/** 分类分组头（tax-* 体系头 / 家原点容器等无 path 的聚合节点） */
const isGroupHead = computed(() => !props.node.path)
/** 空分组：有分组头但没有成员房间。必须照常渲染（见模板注释），仅弱化视觉。 */
const isEmptyGroup = computed(() => isGroupHead.value && props.node.children.length === 0)

// ---- 拖拽重排 ----
// 拖拽态为模块级共享（见 modules/nav/navReorderState.ts）：
// 递归组件每实例各持一份会导致目标节点收不到 targetId、落点高亮永不出现。
const isDropTarget = computed(() => navDrag.active && navDrag.targetId === props.node.id && navDrag.draggedId !== props.node.id)
const isDragging = computed(() => navDrag.active && navDrag.draggedId === props.node.id)

let dragging = false

// 拖拽手柄（⠿）按下即进入拖拽：拖拽与「点击进房」彻底解耦，
// 不再依赖 400ms 长按（长按不可发现、且易与列表触摸滑动冲突）。
function onGripDown(e: PointerEvent): void {
  if (!canDrag.value) return
  startDrag(e)
}

function startDrag(e: PointerEvent) {
  if (!canDrag.value) return
  navDrag.active = true
  navReorder.active = true // 通知 App.vue：房间重排进行中，放弃侧栏拖动
  navDrag.draggedId = props.node.id
  navDrag.targetId = ''
  dragging = true
  try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* noop */ }
}

// 侧栏滚动容器（拖拽自动滚动用）
function navScroller(): HTMLElement | null {
  return document.querySelector('.nav-scroll')
}

function onPointerMove(e: PointerEvent) {
  if (!dragging) return
  // 拖拽靠近侧栏上/下边缘时自动滚动，让屏幕外的目标分组头滚入视野
  // （修复：手机长列表下源房间与目标分组无法同时可见、够不到目标）
  const sc = navScroller()
  if (sc) {
    const r = sc.getBoundingClientRect()
    const y = e.clientY ?? 0
    const margin = 48
    if (y < r.top + margin) sc.scrollTop -= (r.top + margin - y) * 0.35
    else if (y > r.bottom - margin) sc.scrollTop += (y - (r.bottom - margin)) * 0.35
  }
  const el = document.elementFromPoint(e.clientX ?? 0, e.clientY ?? 0) as HTMLElement | null
  const item = el?.closest('.nav-item-core') as HTMLElement | null
  // 分组头之间才重排：拖动分组头时，落点到房间/家原点不算有效目标（避免误重排）
  const draggedIsGroup = navDrag.draggedId.startsWith('tax-')
  const itemIsGroup = !!item && item.classList.contains('is-group-head')
  if (draggedIsGroup && !itemIsGroup) {
    navDrag.targetId = ''
    return
  }
  navDrag.targetId = item?.getAttribute('data-node-id') ?? ''
}

function onPointerUp(e: PointerEvent) {
  if (!dragging) return
  dragging = false
  try { (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId) } catch { /* noop */ }
  if (navDrag.active) {
    if (navDrag.targetId && navDrag.targetId !== navDrag.draggedId) {
      emit('moveNode', navDrag.draggedId, navDrag.targetId)
      navDrag.consumed = true
    }
    navDrag.active = false
    navReorder.active = false
    navDrag.draggedId = ''
    navDrag.targetId = ''
  }
}

function onPointerCancel() {
  dragging = false
  navDrag.active = false
  navReorder.active = false
  navDrag.draggedId = ''
  navDrag.targetId = ''
}

// 拖拽结束后松手会触发一次 click，需拦截以免误跳转
function onNavClick(e: MouseEvent) {
  if (navDrag.consumed) {
    e.preventDefault()
    e.stopPropagation()
    navDrag.consumed = false
    return
  }
  emit('close')
}

function toggle() {
  if (!hasChildren.value) return
  props.toggleExpand(props.node.id)
}
</script>

<style scoped>
.nav-tree-node {
  display: block;
}

/* ---- 导航项视觉（与侧栏 .nav-item 一致，自包含以保证子组件内生效） ---- */
.nav-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--nav-item-py, 9px) clamp(10px, 1vw, 14px);
  border-radius: var(--hf-r-sm);
  font-size: var(--nav-item-font, 13px);
  color: var(--text-secondary);
  /* 触感过渡：背景/颜色柔、阴影缓、位移用 premium 缓动 */
  transition: background var(--hf-motion-md) var(--hf-ease-base), color var(--hf-motion-md) var(--hf-ease-base),
    box-shadow calc(var(--hf-motion-xl) - 20ms) var(--hf-ease-base), transform calc(var(--hf-motion-md) - 20ms) var(--hf-ease-smooth);
  position: relative;
  overflow: hidden;
  will-change: background, color;
}

.nav-item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 0;
  border-radius: 0 var(--hf-r-hair) var(--hf-r-hair) 0;
  background: var(--accent);
  transition: height var(--hf-motion-xl) var(--hf-ease-smooth), opacity var(--hf-motion-xl) var(--hf-ease-base);
  opacity: 0;
}

.nav-item:hover {
  background: var(--bg-surface);
  color: var(--text-primary);
  /* 悬停抬升 + 暖琥珀内描边，立得住不飘 */
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.22),
    inset 0 0 0 1px rgba(var(--accent-rgb), 0.07);
}
/* 悬停时左缘强调条微露，预示「激活」方向，又不抢 active 满条 */
.nav-item:not(.active):hover::before {
  height: 32%;
  opacity: 0.6;
}

.nav-item:not(.is-dragging):active {
  transform: scale(0.985);
}

.nav-item.active {
  background: var(--accent-glow);
  color: var(--accent-text);
  /* active 柔光：内描边 + 极淡外晕，区别于普通 hover */
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.16),
    0 1px 10px rgba(var(--accent-rgb), 0.10);
}

/* 激活态左缘条改由 App.vue .nav-active-indicator 滑动呈现（去静态双条） */

/* 拖拽落点高亮（虚线描边，提示可放下） */
.nav-item.is-drop-target {
  outline: 1px dashed var(--accent);
  outline-offset: -2px;
  background: var(--accent-glow);
}
.nav-item.can-drag {
  cursor: default;
}
/* 拖拽手柄：独立抓取点，按下即拖（与点击进房解耦）；touch-action:none 仅限手柄，
   房间本体仍可正常接收触摸滚动，避免长列表侧栏在手机上滑不动。 */
.nav-grip {
  flex: 0 0 auto;
  width: 18px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 var(--hf-s-xxs) 0 -2px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  /* W2：原 0.4 在深底上合成对比度仅 1.90:1，拖拽把手这个功能性控件完全不可辨
     （WCAG 1.4.11 非文本要求 3:1）。0.66 为实测达标下限（3.21:1），保留静默态与
     hover(0.95) 的层级差。 */
  opacity: 0.66;
  font-size: var(--hf-f-xs);
  line-height: 1;
  border-radius: var(--hf-r-xs);
  cursor: grab;
  touch-action: none;
  transition: opacity var(--hf-motion-md) var(--hf-ease-base), color var(--hf-motion-md) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base);
}
.nav-grip:hover {
  opacity: 0.95;
  color: var(--accent-text);
  background: var(--hf-overlay-white-3);
}
.nav-grip:active {
  cursor: grabbing;
}
.nav-item.can-drag:active {
  cursor: grabbing;
}
.nav-item.is-dragging {
  opacity: 0.55;
  outline: 1px solid var(--accent);
  outline-offset: -2px;
  /* 拖拽源节点自身不拦截 elementFromPoint：否则光标若压在源 item 上，
     命中检测只会拿到自身 → targetId 恒等于 draggedId → 永远拖不动。
     让命中检测穿透到源下方的真实落点（如被源压住的空分组头）。 */
  pointer-events: none;
}
/* 但拖拽手柄仍须接收事件：setPointerCapture 在手柄上，须保持可命中，
   否则 move/up 收不到、整条拖拽链路断。 */
.nav-item.is-dragging .nav-grip {
  pointer-events: auto;
}

/* ---- 空分组头：保留可命中的高度 + 弱化虚线态，提示「可拖回」----
   背景：分组头集合改为「维度全集 ∪ 实际有房间的桶」后，空组也会渲染。
   若不给最小高度/虚线提示，用户会以为是渲染故障；若不给高度，则落点不可命中。 */
.nav-item.is-empty-group {
  min-height: 34px;
  margin: var(--hf-s-xxs) 0;
  border: 1px dashed rgba(var(--accent-rgb), 0.18);
  background: transparent;
  /* W2：整组 opacity:0.6 会累乘到组内每个子元素的实际透明度上——房间名 2.84:1、
     提示文案 1.85:1、图标 1.38:1，全部不达标。「空组」的弱化改由虚线边框 +
     「空 · 拖到此处」文案表达，不再靠压暗整组（那会把文字一起压没）。 */
}
.nav-item.is-empty-group:hover {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.04);
}
.nav-empty-hint {
  margin-left: auto;
  flex: 0 0 auto;
  font-size: var(--hf-f-xs);
  letter-spacing: 0.4px;
  color: var(--text-secondary);
  /* W2：原 0.65 合成后 2.84:1。这是给用户的操作指引文案，须达正文 4.5:1。 */
  opacity: 0.85;
  white-space: nowrap;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  border: 1px dashed rgba(var(--accent-rgb), 0.25);
}
/* 空分组被拖拽悬停时，明确给出「可放下」的落点反馈 */
.nav-item.is-empty-group.is-drop-target {
  opacity: 1;
  border-style: solid;
  border-color: var(--accent);
  background: var(--accent-glow);
}

.nav-item.is-adjacent {
  opacity: 1;
}

.nav-item-core {
  background: rgba(var(--hf-white-rgb), 0.01);
}

.nav-icon {
  font-size: clamp(14px, 1.3vw, 16px);
  width: 20px;
  text-align: center;
  flex-shrink: 0;
  opacity: 0.7;
  transition: transform var(--hf-motion-md) var(--hf-ease-smooth), opacity var(--hf-motion-md) var(--hf-ease-base);
}

.nav-icon-img {
  width: 20px;
  height: 20px;
  display: inline-grid;
  place-items: center;
  overflow: hidden;
}
.nav-icon-img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: var(--hf-r-xs);
}

.nav-item.active .nav-icon {
  opacity: 1;
  transform: scale(1.05);
}
.nav-item:not(.active):hover .nav-icon {
  opacity: 0.95;
  transform: scale(1.08);
}

.nav-label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nav-pill {
  margin-left: auto;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-overlay-white-4);
  font-size: var(--hf-f-xs);
  color: var(--w2-nav-pill-fg, rgba(var(--hf-ink-white-rgb), 0.5));
  letter-spacing: 0.5px;
  white-space: nowrap;
  transition: color var(--hf-motion-md) var(--hf-ease-base), border-color var(--hf-motion-md) var(--hf-ease-base);
}

.nav-item.active .nav-pill,
.nav-item-core:hover .nav-pill {
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text);
}

.pill-silent {
  border-color: var(--hf-overlay-white-4);
  /* W2 第十九批：收编到 .nav-pill 的组件级令牌。
     原为裸 rgba(var(--hf-ink-white-rgb), 0.38)，因本类选择器比 .nav-pill 更具体
     （同为单类但后定义 ⇒ 同特异性后者胜），绕过了 --w2-nav-pill-fg，
     导致浅底覆写 rgba(31,27,22,0.98) 完全失效。
     实测（真机探针，全站 86 路由各 1 处）：
       深底 0.38 → 合成 rgb(107,107,110) 对底 rgb(17,16,21) 仅 3.56:1（门槛 4.5）；
       浅底 0.38 → 合成 rgb(128,125,122) 对侧栏底 rgb(187,185,183) 仅 2.09:1。
     改为消费 --w2-nav-pill-fg（fallback 取深底达标值 0.55 ⇒ 合成 rgb(148,147,150)
     对底 6.22:1），浅底由既有 [data-bg="light"] 覆写 0.98 接管（8.45:1）。 */
  color: var(--w2-nav-pill-fg, rgba(var(--hf-ink-white-rgb), 0.55));
}

.nav-item-constitution {
  position: relative;
}

.constitution-foundation-seal {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  /* W2：「基石」是文字标签（非装饰），原 opacity:0.3 合成后仅 1.45:1，
     远低于正文 4.5:1。accent 色本身不透明时在该底色上为 4.87:1，故直接撤掉压暗。 */
  color: var(--accent-text);
  margin-left: var(--hf-s-xxs);
  font-weight: var(--hf-fw-regular);
  white-space: nowrap;
}

/* ---- 树形专用：展开箭头 / 链接行 / 子层导光线 ---- */
.nav-caret {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  line-height: 1;
  cursor: pointer;
  /* W2：原 0.5 合成后 2.33:1，展开/收起指示看不清。0.66 → 3.21:1 达非文本 3:1。 */
  opacity: 0.66;
  transition: transform calc(var(--hf-motion-lg) - 30ms) var(--hf-ease-smooth), opacity var(--hf-motion-md) var(--hf-ease-base);
  display: flex;
  align-items: center;
  justify-content: center;
}
.nav-caret:hover {
  opacity: 0.95;
  color: var(--accent-text);
}
.nav-caret.open {
  transform: rotate(0deg);
}
.nav-caret:not(.open) {
  transform: rotate(-90deg);
}
.nav-caret-spacer {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  display: inline-block;
}

.nav-link-row {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.nav-child-count {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  /* W2：子项数量是文本，原 0.6 合成后仅 2.84:1。取不透明——弱化已由小字号、
     pill 边框与 margin-left:auto 的右端对齐承担，不需要再压暗到不可读。
     普通底色 5.55:1，active 项的 accent 叠加底色上也有 5.55:1。 */
  color: var(--text-secondary);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-overlay-white-4);
  flex-shrink: 0;
}

/* 子层级左侧导光线，强化「包含」关系（更漏 ⊃ 息壤 等） */
.nav-children {
  position: relative;
}
.nav-children::before {
  content: '';
  position: absolute;
  left: 17px;
  top: 0;
  bottom: 6px;
  width: 1px;
  background: linear-gradient(
    180deg,
    rgba(var(--accent-rgb), 0.14),
    rgba(var(--accent-rgb), 0.04)
  );
}

/* ---- 分组展开/收起平滑过渡（细节交互）----
   max-height + opacity 缓动；终态为自然高度，不建 containing block，
   不影响拖拽命中检测（elementFromPoint 按真实 DOM，mask 不参与）。
   初始即展开的分组不播 enter（未设 appear），避免挂载闪现。 */
.nav-expand-enter-active,
.nav-expand-leave-active {
  overflow: hidden;
  transition: max-height var(--hf-motion-xl) var(--hf-ease-smooth),
    opacity calc(var(--hf-motion-lg) - 30ms) var(--hf-ease-base);
}
.nav-expand-enter-from,
.nav-expand-leave-to {
  max-height: 0;
  opacity: 0;
}
.nav-expand-enter-to,
.nav-expand-leave-from {
  max-height: 800px;
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .nav-expand-enter-active,
  .nav-expand-leave-active { transition: none; }
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .nav-pill { --w2-nav-pill-fg: rgba(31,27,22,0.98); }
</style>
