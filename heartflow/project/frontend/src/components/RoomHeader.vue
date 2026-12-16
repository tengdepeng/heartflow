<template>
  <header class="room-header" :class="[{ 'room-header--bare': !ornament }, `room-header--${align}`]">
    <!-- 面包屑（可选）。传入 breadcrumb 数组时渲染，或完全用 #breadcrumb 插槽自定义 -->
    <nav v-if="breadcrumb && breadcrumb.length" class="rh-breadcrumb" aria-label="breadcrumb">
      <template v-for="(b, i) in breadcrumb" :key="i">
        <button
          v-if="b.to !== undefined"
          type="button"
          class="rh-crumb"
          @click="$emit('navigate', b)"
        >
          <span v-if="b.icon" class="rh-crumb-icon" aria-hidden="true"><RoomGlyph v-if="b.roomId" :room-id="b.roomId" :fallback="b.icon" /><template v-else>{{ b.icon }}</template></span
          ><span>{{ b.label }}</span>
        </button>
        <span v-else class="rh-crumb rh-crumb--current"
          ><span v-if="b.icon" class="rh-crumb-icon" aria-hidden="true"><RoomGlyph v-if="b.roomId" :room-id="b.roomId" :fallback="b.icon" /><template v-else>{{ b.icon }}</template></span
          ><span>{{ b.label }}</span></span
        >
        <span v-if="i < breadcrumb.length - 1" class="rh-crumb-sep" aria-hidden="true">›</span>
      </template>
    </nav>
    <slot name="breadcrumb" />

    <!-- 主行：装饰 / 标题组 / 操作 -->
    <div class="rh-main">
      <slot name="ornament">
        <span v-if="ornament" class="rh-ornament" aria-hidden="true">
          <span class="rh-orn-line" />
          <span class="rh-orn-diamond" />
          <span class="rh-orn-line" />
        </span>
      </slot>

      <div class="rh-titles">
        <p v-if="kicker || $slots.kicker" class="rh-kicker"><slot name="kicker">{{ kicker }}</slot></p>
        <h1 class="hf-panel-title rh-title"><slot name="title">{{ title }}</slot></h1>
        <p v-if="subtitle || $slots.subtitle" class="hf-panel-sub rh-subtitle">
          <slot name="subtitle">{{ subtitle }}</slot>
        </p>
      </div>

      <div v-if="$slots.actions" class="rh-actions">
        <slot name="actions" />
      </div>
    </div>

    <!-- 次级内容（版本/元信息/概述卡片等），由各房通过 #meta 插槽注入 -->
    <slot name="meta" />
  </header>
</template>

<script setup lang="ts">
import RoomGlyph from './RoomGlyph.vue'
export interface BreadcrumbItem {
  label: string
  to?: string
  icon?: string
  /**
   * 超级自定义 · 图标可定制：图标对应的房间 id。
   * 传入时图标经 RoomGlyph 统一渲染（内置矢量字形优先，icon 作为 emoji 兜底）；
   * 省略则按普通字符图标渲染。
   */
  roomId?: string
}

withDefaults(
  defineProps<{
    title?: string
    kicker?: string
    subtitle?: string
    breadcrumb?: BreadcrumbItem[]
    ornament?: boolean
    /** 标题组对齐：left 左对齐（默认）/ center 居中。全局由 useRoomShellAppearance 注入，房间可覆盖 */
    align?: 'left' | 'center'
  }>(),
  { title: '', kicker: '', subtitle: '', breadcrumb: undefined, ornament: true, align: 'left' },
)

defineEmits<{ (e: 'navigate', item: BreadcrumbItem): void }>()
</script>

<!-- 全局类名（rh-*），便于各房在自己的 scoped <style> 中用 :deep() 接管视觉，保留房间美学 -->
<style>
.room-header {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  margin: 0;
}
.rh-breadcrumb {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  line-height: 1.4;
}
.rh-crumb {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  background: none;
  border: none;
  font: inherit;
  color: var(--text-secondary);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.rh-crumb:hover {
  color: var(--accent-text);
}
.rh-crumb--current {
  color: var(--text-primary);
  cursor: default;
}
.rh-crumb-icon {
  font-size: var(--hf-icon-micro);
  line-height: 1;
}
.rh-crumb-sep {
  color: var(--text-faint);
}
.rh-main {
  display: flex;
  align-items: center;
  gap: var(--hf-s-lg);
  /* 窄容器鲁棒：actions 超宽时换到下一行，不再挤掉标题（/knowledge 536px 容器实测标题被压成 0 宽） */
  flex-wrap: wrap;
}
/* 居中模式：主行整体居中，标题组与装饰一并居中（全局外观「标题对齐」切换到 center 时） */
.room-header--center .rh-main {
  justify-content: center;
}
.room-header--center .rh-titles {
  align-items: center;
  text-align: center;
  flex: 0 1 auto;
}
.room-header--center .rh-actions {
  margin-left: 0;
}
.rh-ornament {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
}
.rh-orn-line {
  width: 28px;
  height: 1px;
  background: var(--accent);
  opacity: 0.4;
}
.rh-orn-diamond {
  width: 6px;
  height: 6px;
  transform: rotate(45deg);
  background: var(--accent);
}
.rh-titles {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  min-width: min(200px, 100%);
  flex: 1 1 auto;
}
.rh-kicker {
  margin: 0;
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  text-transform: uppercase;
  color: var(--w2-rh-kicker-fg, var(--text-faint));
}
.rh-title {
  margin: 0;
  font-size: clamp(20px, 3vw, 30px);
  font-weight: var(--hf-fw-semibold);
  line-height: 1.15;
  color: var(--text-primary);
}
.rh-subtitle {
  margin: 0;
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
  line-height: 1.6;
}
.rh-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-left: auto;
  flex-shrink: 0;
  /* 宽视口下的窄房间（/knowledge 容器 536px、actions 649px）不再溢出，可横向滚动 */
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
}
.rh-actions::-webkit-scrollbar { display: none; }

/* 窄屏 Header 防挤压（2026-12-04 真机 411px 实测 21/55 房标题被压成 0 宽竖排）：
   .rh-main 横向 flex 下，flex-shrink:0 的 .rh-actions（邻接导航+自定义操作）会挤掉
   min-width:0 的 .rh-titles。改纵向：标题独占全宽，actions 独占一行可横向滑动。
   断点 720px 覆盖真机 411 / headless 390 / 640-641 缝隙及窄屏横屏。 */
@media (max-width: 720px) {
  .rh-main {
    flex-direction: column;
    align-items: stretch;
    flex-wrap: nowrap;
    gap: var(--hf-s-sm);
  }
  .room-header--center .rh-main {
    justify-content: flex-start;
  }
  .rh-titles {
    width: 100%;
    flex: 0 0 auto;
  }
  .room-header--center .rh-titles {
    align-items: center;
    text-align: center;
  }
  .rh-actions {
    width: 100%;
    margin-left: 0;
    flex: 0 0 auto;
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }
  .rh-actions::-webkit-scrollbar { display: none; }
  /* 邻接导航换行替代横滑：8 个按钮（7 图标 + 房间自定义 actions）
     在 design-tokens 强制 min-width:44px 下共 414px > 390px 视口，
     横滑会把末位按钮裁到屏外且无提示，实测「成长庭院」不可点。
     改为占满父宽并 wrap，超出项落到第二行，全部默认可达。 */
  .rh-actions .adj-nav {
    flex: 0 1 auto;
    flex-wrap: wrap;
    width: 100%;
    max-width: 100%;
  }
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
/* W2 浅底对比度：浅底 app-shell 实测翻为浅米(rgb245,243,238)（并非深色壳），rh-kicker 必须用深墨。
   原值 rgb(170,168,166)（浅灰）压浅底仅 2.14:1（真机截图确认近不可见），现改深墨 rgba(31,27,22,0.82) ⇒ 8.9:1。
   深底不使用本令牌（走 --text-faint fallback），故深底渲染不变（值守恒）。 */
[data-bg="light"] .rh-kicker { --w2-rh-kicker-fg: rgba(31, 27, 22, 0.82); }
</style>
