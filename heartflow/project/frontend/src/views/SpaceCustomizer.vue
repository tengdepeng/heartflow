<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance sc">
    <RoomLayout
      :headless="shellProps.embedded"
      data-enter
      align="center"
      title="空间自定义"
      kicker="自定义你的空间，让它成为你的样子"
    >
      <template #ornament>
        <div class="header-ornament">
          <span class="orn-line"></span>
          <span class="orn-diamond">&#10026;</span>
          <span class="orn-line"></span>
        </div>
      </template>

      <!-- 当前活跃配置 -->
    <div data-enter class="sc-active" v-if="activeConfig">
      <span class="sc-active-label">当前配置</span>
      <span class="sc-active-name">{{ activeConfig.name }}</span>
      <span class="sc-active-badge">{{ activeConfig.presetId ? getPresetById(activeConfig.presetId)?.name || '自定义' : '自定义' }}</span>
    </div>

    <!-- 预置模板选择 -->
    <section data-enter class="sc-section">
      <div class="sc-section-header">
        <h3 class="sc-section-title">预置模板</h3>
        <select
          class="sc-layout-select"
          :value="presetCardLayout"
          @change="setPresetCardLayout(($event.target as HTMLSelectElement).value as PresetCardLayout)"
          aria-label="预置卡桌面版式"
        >
          <option v-for="opt in PRESET_CARD_LAYOUT_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </div>
      <p class="sc-section-desc">选择一个模板快速开始，之后可以自定义调整；桌面版式可在上方切换。</p>
      <div class="sc-preset-grid">
        <div
          v-for="preset in SPACE_PRESETS"
          :key="preset.id"
          class="sc-preset-card"
          :class="{ active: activeConfig?.presetId === preset.id }"
          role="button"
          tabindex="0"
          :aria-pressed="activeConfig?.presetId === preset.id"
          :aria-label="'应用模板 ' + preset.name"
          @click="applyPresetTemplate(preset.id)"
          @keydown.enter.prevent="applyPresetTemplate(preset.id)"
          @keydown.space.prevent="applyPresetTemplate(preset.id)"
        >
          <span class="sc-preset-icon">{{ presetIcon(preset.icon) }}</span>
          <span class="sc-preset-name">{{ preset.name }}</span>
          <span class="sc-preset-desc">{{ preset.description }}</span>
        </div>
      </div>
    </section>

    <!-- 空间布局模板库：8 个预设各有真实房间坐标，切换即在此渲染可见预览（2026-12-02 接上孤儿） -->
    <section data-enter class="sc-section" data-test="layout-templates">
      <h3 class="sc-section-title">空间布局</h3>
      <p class="sc-section-desc">选择布局查看房间排布预览；点「应用为房间入口」后房间块可直接点击进房。「贴纸墙」里的房间卡可进房，便签仅作自由拼贴。</p>
      <div class="sc-layout-grid">
        <button
          v-for="l in allLayouts"
          :key="l.id"
          type="button"
          class="sc-layout-btn hf-press"
          :class="{ active: activeLayoutId === l.id }"
          :aria-pressed="activeLayoutId === l.id"
          @click="setActiveLayout(l.id)"
        >
          <span class="sc-layout-btn__icon">{{ layoutTypeMeta[l.type]?.icon }}</span>
          <span class="sc-layout-btn__name">{{ l.name }}</span>
        </button>
      </div>
      <!-- 贴纸墙 + 已应用：切换为可交互画布（拖拽/旋转/换色/便签）；其余仍用只读预览 -->
      <StickerBoard v-if="activeLayoutType === 'sticker' && applyGlobalLayout" />
      <LayoutPreview
        v-else
        class="sc-layout-preview"
        :positions="activeLayoutPositions"
        :layout-name="activeLayoutName"
        :active-room-id="activeConfig?.presetId ?? undefined"
        :interactive="applyGlobalLayout"
        :sticker="activeLayoutType === 'sticker'"
      />
      <p v-if="activeLayoutType === 'sticker' && !applyGlobalLayout" class="sc-sticker-tip">点下方「应用为房间入口」即可解锁贴纸墙的拖拽、旋转与便签编辑。</p>
      <!-- 全局布局真正应用：开启后总览房间块升级为可点击入口，点击直接进房 -->
      <button
        type="button"
        class="sc-apply-layout-btn"
        data-test="apply-global-layout"
        :aria-pressed="applyGlobalLayout ? 'true' : 'false'"
        @click="onToggleApplyGlobalLayout"
      >{{ applyGlobalLayout ? '✓ 已应用到房间入口 · 点总览房间块进房' : '应用为房间入口（总览可点击进房）' }}</button>

      <!-- 房间视图偏好：各房间内部的排版切换（抽屉柜/书架/2D-3D…）也归这一处统一管理 -->
      <div class="sc-room-views" data-test="room-view-prefs">
        <p class="sc-room-views__title">房间视图偏好 <span>各房间内的显示方式，切换后全局记住</span></p>
        <ul class="sc-room-views__list">
          <li v-for="item in roomViewRegistry" :key="item.key" class="sc-room-views__row">
            <span class="sc-room-views__name">{{ item.name }}</span>
            <span class="sc-room-views__mode" :class="{ 'is-custom': isRoomViewCustomized(item) }">{{ roomViewLabel(item) }}</span>
            <button
              v-if="isRoomViewCustomized(item)"
              type="button"
              class="sc-room-views__reset"
              :aria-label="`重置${item.name}视图为默认`"
              @click="onResetRoomView(item)"
            >重置</button>
          </li>
        </ul>
      </div>
      <!-- 入口收敛：空间布局被并进造物工坊后无独立侧栏项，给一个显式的「加回直达」开关（默认关，零行为变化） -->
      <div class="sc-layout-entry-hint">
        <span class="sc-layout-entry-hint-txt">这里已并入造物工坊，默认不在侧栏单列。想更快找到，可加回侧栏直达入口。</span>
        <button
          type="button"
          class="sc-layout-entry-btn"
          data-test="space-customizer-nav-entry"
          :aria-pressed="spaceCustomizerNavVisible ? 'true' : 'false'"
          @click="onToggleSpaceCustomizerNav"
        >{{ spaceCustomizerNavVisible ? '移出侧栏' : '加回侧栏直达' }}</button>
      </div>
    </section>

    <!-- H14 每日壁纸轮换 -->
    <section data-enter class="sc-section">
      <h3 class="sc-section-title">🖼️ 每日壁纸轮换</h3>
      <p class="sc-section-desc">选择本地图片目录，每隔 N 分钟自动轮换桌面背景</p>
      <div style="display:flex; flex-wrap:wrap; gap:var(--hf-s-sm); align-items:center;">
        <button class="hf-btn" @click="wrPickDir" :disabled="wrScanning">
          {{ wrScanning ? '扫描中…' : (wrConfig.dirPath ? '📁 更换目录' : '📁 选择图片目录') }}
        </button>
        <span v-if="wrImages.length" style="font-size:var(--hf-f-xs); color:var(--text-low);">{{ wrImages.length }} 张 · 当前 #{{ wrConfig.currentIndex + 1 }}</span>
        <span v-if="!wrConfig.dirPath" style="font-size:var(--hf-f-xs); color:var(--text-low);">需桌面端（Tauri runtime）</span>
      </div>
      <div v-if="wrImages.length" style="display:flex; gap:var(--hf-s-sm); align-items:center; margin-top:var(--hf-s-sm);">
        <label style="display:flex; align-items:center; gap:var(--hf-s-xs); font-size:var(--hf-f-xs); color:var(--text-medium); cursor:pointer;">
          <input type="checkbox" :checked="wrConfig.enabled" @change="wrSetEnabled(($event.target as HTMLInputElement).checked)" />
          开启自动轮换
        </label>
        <label style="display:flex; align-items:center; gap:var(--hf-s-xs); font-size:var(--hf-f-xs); color:var(--text-medium);">
          每
          <input type="number" v-model.number="wrConfig.intervalMinutes" min="1" style="width:56px; padding:var(--hf-s-xxs) var(--hf-s-xs); border-radius:var(--hf-r-xs); background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:var(--text-bright); font-size:var(--hf-f-xs); text-align:center;" />
          分钟
        </label>
        <button class="hf-btn" @click="wrNext" :disabled="!wrImages.length" style="font-size:var(--hf-f-xs); padding:var(--hf-s-xxs) var(--hf-s-sm);">下一张 →</button>
      </div>
      <div v-if="wrCurrentUrl" style="margin-top:var(--hf-s-sm); padding:var(--hf-s-xs); border-radius:var(--hf-r-xs); background:rgba(255,255,255,0.03);">
        <img :src="wrCurrentUrl" style="max-width:100%; max-height:120px; object-fit:cover; border-radius:var(--hf-r-xs);" alt="壁纸预览" />
      </div>
    </section>

    <!-- ================================================================ -->
    <!-- 维度编辑器（NEW） -->
    <!-- ================================================================ -->
    <section v-if="editingConfig" data-enter class="sc-section sc-dim-editor">
      <div class="sc-section-header">
        <h3 class="sc-section-title">编辑维度 &#8250; {{ editingConfig.name }}</h3>
        <div class="sc-dim-actions">
          <button class="hf-btn" @click="saveDimensionChanges">保存修改</button>
          <button class="sc-config-btn" @click="stopEditing">取消</button>
        </div>
      </div>
      <p class="sc-section-desc">调整当前配置的七个维度，打造属于你的空间</p>

      <div class="dim-grid">
        <!-- 1. 空间结构 -->
        <div class="dim-card" data-dim="structure">
          <div class="dim-card-header">
            <span class="dim-icon">&#9638;</span>
            <span class="dim-label">空间结构</span>
            <span class="dim-badge">{{ getDimOption('structure', 'rooms', []).length }} 房间</span>
          </div>
          <div class="dim-body">
            <div class="dim-row">
              <span class="dim-opt-label">布局</span>
              <select class="dim-select" aria-label="空间布局" :value="getDimOption('structure', 'layout', 'grid')" @change="setDimOption('structure', 'layout', ($event.target as HTMLSelectElement).value)">
                <option value="grid">网格</option>
                <option value="list">列表</option>
                <option value="flow">流式</option>
              </select>
            </div>
            <div class="dim-row">
              <span class="dim-opt-label">房间</span>
              <div class="dim-chips">
                <span
                  v-for="room in ALL_ROOMS"
                  :key="room.key"
                  class="dim-chip"
                  :class="{ active: getDimOption('structure', 'rooms', []).includes(room.key) }"
                  role="checkbox"
                  tabindex="0"
                  :aria-checked="getDimOption('structure', 'rooms', []).includes(room.key)"
                  :aria-label="'切换房间 ' + room.label"
                  @click="toggleRoom(room.key)"
                  @keydown.enter.prevent="toggleRoom(room.key)"
                  @keydown.space.prevent="toggleRoom(room.key)"
                >{{ room.label }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 2. 功能特性 -->
        <div class="dim-card" data-dim="features">
          <div class="dim-card-header">
            <span class="dim-icon">&#9889;</span>
            <span class="dim-label">功能特性</span>
            <span class="dim-badge">{{ getDimOption('features', 'enabled', []).length }} / {{ ALL_FEATURES.length }}</span>
          </div>
          <div class="dim-body">
            <div class="dim-chips">
              <span
                v-for="feat in ALL_FEATURES"
                :key="feat.key"
                class="dim-chip"
                :class="{ active: getDimOption('features', 'enabled', []).includes(feat.key) }"
                role="checkbox"
                tabindex="0"
                :aria-checked="getDimOption('features', 'enabled', []).includes(feat.key)"
                :aria-label="'切换功能 ' + feat.label"
                @click="toggleFeature(feat.key)"
                @keydown.enter.prevent="toggleFeature(feat.key)"
                @keydown.space.prevent="toggleFeature(feat.key)"
              >{{ feat.label }}</span>
            </div>
          </div>
        </div>

        <!-- 3. 交互方式 -->
        <div class="dim-card" data-dim="interaction">
          <div class="dim-card-header">
            <span class="dim-icon">&#9997;</span>
            <span class="dim-label">交互方式</span>
            <span class="dim-badge">{{ gestureLabel(getDimOption('interaction', 'gestures', 'essential')) }}</span>
          </div>
          <div class="dim-body">
            <div class="dim-row">
              <span class="dim-opt-label">手势集</span>
              <select class="dim-select" aria-label="手势集" :value="getDimOption('interaction', 'gestures', 'essential')" @change="setDimOption('interaction', 'gestures', ($event.target as HTMLSelectElement).value)">
                <option value="minimal">最少</option>
                <option value="essential">核心</option>
                <option value="full">完整</option>
              </select>
            </div>
            <div class="dim-toggles">
              <label class="dim-toggle">
                <input type="checkbox" :checked="getDimOption('interaction', 'keyboardShortcuts', true)" @change="setDimOption('interaction', 'keyboardShortcuts', ($event.target as HTMLInputElement).checked)" />
                <span>键盘快捷键</span>
              </label>
              <label class="dim-toggle">
                <input type="checkbox" :checked="getDimOption('interaction', 'hapticFeedback', false)" @change="setDimOption('interaction', 'hapticFeedback', ($event.target as HTMLInputElement).checked)" />
                <span>触觉反馈</span>
              </label>
              <label class="dim-toggle">
                <input type="checkbox" :checked="getDimOption('interaction', 'soundEnabled', true)" @change="setDimOption('interaction', 'soundEnabled', ($event.target as HTMLInputElement).checked)" />
                <span>音效</span>
              </label>
            </div>
          </div>
        </div>

        <!-- 4. 视觉风格 -->
        <div class="dim-card" data-dim="style">
          <div class="dim-card-header">
            <span class="dim-icon">&#127912;</span>
            <span class="dim-label">视觉风格</span>
            <span class="dim-badge">{{ themeLabel(getDimOption('style', 'theme', 'dark')) }}</span>
          </div>
          <div class="dim-body">
            <div class="dim-row">
              <span class="dim-opt-label">主题</span>
              <div class="dim-theme-toggle">
                <button
                  class="dim-theme-btn"
                  :class="{ active: getDimOption('style', 'theme', 'dark') === 'dark' }"
                  @click="setDimOption('style', 'theme', 'dark')"
                >&#9790; 暗色</button>
                <button
                  class="dim-theme-btn"
                  :class="{ active: getDimOption('style', 'theme', 'dark') === 'light' }"
                  @click="setDimOption('style', 'theme', 'light')"
                >&#9788; 亮色</button>
              </div>
            </div>
            <div class="dim-row">
              <span class="dim-opt-label">风格包</span>
              <select class="dim-select" aria-label="视觉风格包" :value="getDimOption('style', 'activeStylePack', 'default-gravity')" @change="setDimOption('style', 'activeStylePack', ($event.target as HTMLSelectElement).value)">
                <option value="default-gravity">默认引力</option>
                <option value="zen">禅意</option>
              </select>
            </div>
            <div class="dim-row">
              <span class="dim-opt-label">过渡速度</span>
              <input type="range" aria-label="过渡速度（毫秒）" min="150" max="800" step="50" :value="getDimOption('style', 'transitionDuration', 350)" @input="setDimOption('style', 'transitionDuration', Number(($event.target as HTMLInputElement).value))" class="dim-slider" />
              <span class="dim-slider-val">{{ getDimOption('style', 'transitionDuration', 350) }}ms</span>
            </div>
          </div>
        </div>

        <!-- 5. 数据管理 -->
        <div class="dim-card" data-dim="data">
          <div class="dim-card-header">
            <span class="dim-icon">&#128451;</span>
            <span class="dim-label">数据管理</span>
            <span class="dim-badge">{{ syncLabel(getDimOption('data', 'sync', 'local')) }}</span>
          </div>
          <div class="dim-body">
            <div class="dim-row">
              <span class="dim-opt-label">同步模式</span>
              <select class="dim-select" aria-label="同步模式" :value="getDimOption('data', 'sync', 'local')" @change="setDimOption('data', 'sync', ($event.target as HTMLSelectElement).value)">
                <option value="local">本地</option>
                <option value="full">全量</option>
              </select>
            </div>
            <label class="dim-toggle">
              <input type="checkbox" :checked="getDimOption('data', 'autoBackup', false)" @change="setDimOption('data', 'autoBackup', ($event.target as HTMLInputElement).checked)" />
              <span>自动备份</span>
            </label>
            <div class="dim-row">
              <span class="dim-opt-label">保留天数</span>
              <select class="dim-select" aria-label="数据保留天数" :value="getDimOption('data', 'retentionDays', 90)" @change="setDimOption('data', 'retentionDays', Number(($event.target as HTMLSelectElement).value))">
                <option :value="30">30 天</option>
                <option :value="60">60 天</option>
                <option :value="90">90 天</option>
                <option :value="180">180 天</option>
                <option :value="365">365 天</option>
              </select>
            </div>
          </div>
        </div>

        <!-- 6. 权限配置 -->
        <div class="dim-card" data-dim="permission">
          <div class="dim-card-header">
            <span class="dim-icon">&#128737;</span>
            <span class="dim-label">权限配置</span>
            <span class="dim-badge">{{ getDimOption('permission', 'role', 'owner') }}</span>
          </div>
          <div class="dim-body">
            <div class="dim-row">
              <span class="dim-opt-label">角色</span>
              <select class="dim-select" aria-label="权限角色" :value="getDimOption('permission', 'role', 'owner')" @change="setDimOption('permission', 'role', ($event.target as HTMLSelectElement).value)">
                <option value="owner">拥有者</option>
              </select>
            </div>
            <label class="dim-toggle">
              <input type="checkbox" :checked="getDimOption('permission', 'multiUser', false)" @change="setDimOption('permission', 'multiUser', ($event.target as HTMLInputElement).checked)" />
              <span>多用户</span>
            </label>
            <div class="dim-row">
              <span class="dim-opt-label">访问控制</span>
              <select class="dim-select" aria-label="访问控制级别" :value="getDimOption('permission', 'accessControl', 'basic')" @change="setDimOption('permission', 'accessControl', ($event.target as HTMLSelectElement).value)">
                <option value="basic">基础</option>
                <option value="full">完整</option>
              </select>
            </div>
          </div>
        </div>

        <!-- 7. 场景预设 -->
        <div class="dim-card" data-dim="scene">
          <div class="dim-card-header">
            <span class="dim-icon">&#127750;</span>
            <span class="dim-label">场景预设</span>
            <span class="dim-badge">{{ getDimOption('scene', 'presets', []).length }} 场景</span>
          </div>
          <div class="dim-body">
            <div class="dim-row">
              <span class="dim-opt-label">活跃场景</span>
              <select class="dim-select" aria-label="活跃场景" :value="getDimOption('scene', 'activeScene', 'default')" @change="setDimOption('scene', 'activeScene', ($event.target as HTMLSelectElement).value)">
                <option v-for="sc in getDimOption('scene', 'presets', ['default'])" :key="sc" :value="sc">{{ sceneLabel(sc) }}</option>
              </select>
            </div>
            <div class="dim-chips">
              <span
                v-for="sc in ALL_SCENES"
                :key="sc.key"
                class="dim-chip"
                :class="{ active: getDimOption('scene', 'presets', []).includes(sc.key) }"
                role="checkbox"
                tabindex="0"
                :aria-checked="getDimOption('scene', 'presets', []).includes(sc.key)"
                :aria-label="'切换场景 ' + sc.label"
                @click="toggleScene(sc.key)"
                @keydown.enter.prevent="toggleScene(sc.key)"
                @keydown.space.prevent="toggleScene(sc.key)"
              >{{ decodeNumericEntities(sc.icon) }} {{ sc.label }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 保存的配置列表 -->
    <section class="sc-section">
      <div class="sc-section-header">
        <h3 class="sc-section-title">我的配置 ({{ spaceConfigs.length }})</h3>
        <button class="hf-btn" @click="createNewConfig">+ 新建配置</button>
      </div>
      <div v-if="spaceConfigs.length === 0" class="sc-empty">
        <p>还没有保存的配置，可以从预置模板创建或新建空白配置</p>
      </div>
      <div v-else class="sc-config-list">
        <div v-for="cfg in spaceConfigs" :key="cfg.id" class="sc-config-card" :class="{ active: activeConfig?.id === cfg.id }">
          <div class="sc-config-header">
            <span class="sc-config-name">{{ cfg.name }}</span>
            <span class="sc-config-date">{{ cfg.updatedAt ? getLocalDateKey(new Date(cfg.updatedAt)) : '' }}</span>
          </div>
          <p class="sc-config-desc" v-if="cfg.description">{{ cfg.description }}</p>
          <div class="sc-config-actions">
            <button class="sc-config-btn" @click="activateConfig(cfg.id)" :disabled="activeConfig?.id === cfg.id">激活</button>
            <button class="sc-config-btn" @click="startEditing(cfg.id)" :disabled="editingConfigId === cfg.id">编辑维度</button>
            <button class="sc-config-btn" @click="duplicateConfig(cfg.id)">复制</button>
            <button class="sc-config-btn danger" @click="deleteConfig(cfg.id)">删除</button>
          </div>
        </div>
      </div>
    </section>

    <!-- 装修档案 · 健康度/维度/最近活动（customization/customization-bridge 引擎，INCR-272 补挂载孤儿组件，薄委托化：组件自包含） -->
    <section data-enter class="sc-section">
      <RenovationArchivePanel />
    </section>

    <!-- 高级定制 -->
    <section data-enter class="sc-section">
      <h3 class="sc-section-title">高级定制</h3>
      <p class="sc-section-desc">主题、材质、动画与空间快照</p>
      <CustomizationAdvancedPanel />
    </section>

    <!-- 布局与快照 -->
    <section data-enter class="sc-section">
      <h3 class="sc-section-title">布局与快照</h3>
      <p class="sc-section-desc">布局模板、深度主题与快照对比</p>
      <WorkspaceAdvancedPanel />
    </section>

    <!-- 预览引擎 -->
    <section data-enter class="sc-section">
      <h3 class="sc-section-title">预览引擎</h3>
      <p class="sc-section-desc">撤销重做、装修历史与批量操作</p>
      <PreviewEnginePanel />
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
// B 批造物工坊内嵌：true 时隐藏原房间头，由父房间提供统一头部
const shellProps = defineProps<{ embedded?: boolean }>()
import { useViewEntrance } from '../composables/useViewEntrance'
import { getLocalDateKey } from '../utils/time'
import { showToast } from '../modules/toast'
import { SPACE_PRESETS, getPresetById, useLayoutTemplates } from '../modules/customization/index'
import { useAppSpaceManager } from '../modules/space/app-space-manager'
import CustomizationAdvancedPanel from '../components/CustomizationAdvancedPanel.vue'
import WorkspaceAdvancedPanel from '../components/WorkspaceAdvancedPanel.vue'
import PreviewEnginePanel from '../components/PreviewEnginePanel.vue'
import RenovationArchivePanel from '../components/RenovationArchivePanel.vue'
import LayoutPreview from '../components/LayoutPreview.vue'
import StickerBoard from '../components/StickerBoard.vue'
import { useRoomLayoutPrefs, ROOM_VIEW_REGISTRY } from '../modules/customization/room-layout-prefs'
import RoomLayout from '../components/RoomLayout.vue'
import { useWallpaperRotator } from '../composables/useWallpaperRotator'
import { useAppearance, PRESET_CARD_LAYOUT_OPTIONS, type PresetCardLayout } from '../modules/customization/useAppearance'
import {
  ALL_ROOMS, ALL_FEATURES, ALL_SCENES,
  decodeNumericEntities, presetIcon, gestureLabel, themeLabel, syncLabel, sceneLabel,
} from '../modules/customization/space-view-meta'
import { useSpaceConfig } from '../modules/customization/use-space-config'

// H14 壁纸轮换
const {
  config: wrConfig, images: wrImages, currentUrl: wrCurrentUrl, scanning: wrScanning,
  pickDirAndScan: wrPickDir, next: wrNext, setEnabled: wrSetEnabled,
} = useWallpaperRotator()

const { entranceRef, entranceClass } = useViewEntrance()
const { recordActivity } = useAppSpaceManager()

const { presetCardLayout, setPresetCardLayout, spaceCustomizerShortcut, setSpaceCustomizerShortcut } = useAppearance()

// 空间布局模板库（原孤儿：有数据与坐标但无 UI；接可见切换 + 真实预览）
const layoutTemplates = useLayoutTemplates()

// 统一排版偏好层：全局布局开关决定总览房间块是否升级为可点击入口（默认关=零行为变化）
const roomLayoutPrefs = useRoomLayoutPrefs()
const applyGlobalLayout = computed(() => roomLayoutPrefs.applyGlobalLayout.value)
function onToggleApplyGlobalLayout(): void {
  const next = !applyGlobalLayout.value
  roomLayoutPrefs.setApplyGlobalLayout(next)
  showToast(
    next ? '已应用 · 总览房间块现在可直接点击进入' : '已撤回 · 总览恢复为只读预览',
    'info',
  )
}

// 房间视图偏好统一展示：列出各房间已保存的视图模式（与房间内切换共享同一偏好层）
const roomViewRegistry = ROOM_VIEW_REGISTRY
const prefsSnapshot = computed(() => roomLayoutPrefs.snapshot.value)
function roomViewLabel(item: typeof ROOM_VIEW_REGISTRY[number]): string {
  const saved = prefsSnapshot.value.roomViews[item.key]
  const mode = typeof saved === 'string' && saved.length > 0 ? saved : item.fallback
  return item.labels[mode] ?? mode
}
function isRoomViewCustomized(item: typeof ROOM_VIEW_REGISTRY[number]): boolean {
  return typeof prefsSnapshot.value.roomViews[item.key] === 'string'
}
function onResetRoomView(item: typeof ROOM_VIEW_REGISTRY[number]): void {
  roomLayoutPrefs.resetRoomView(item.key)
  showToast(`「${item.name}」视图已恢复默认`, 'info')
}

const {
  allLayouts, layoutTypeMeta, activeLayoutId,
  activeLayoutPositions, activeLayoutName, setActiveLayout,
  spaceConfigs, activeConfig, editingConfigId, editingConfig,
  applyPresetTemplate, createNewConfig, activateConfig, duplicateConfig, deleteConfig,
  startEditing, stopEditing, getDimOption, setDimOption,
  toggleRoom, toggleFeature, toggleScene, saveDimensionChanges,
} = useSpaceConfig({
  recordActivity: (type, detail, id) => { recordActivity(type as any, detail, id) },
  layoutTemplates,
})

// 当前布局类型：贴纸墙走旋转/纸片视觉，其余布局零影响
const activeLayoutType = computed(() => layoutTemplates.getLayout(activeLayoutId.value)?.type ?? 'grid')

// 空间布局被造物工坊收编后无独立房间节点（room-manager 的 toggleVisibility 对它无效），
// 用独立 KV 开关控制侧栏直达项；App.vue 读同一份 state 渲染。默认关 = 零行为变化。
const spaceCustomizerNavVisible = computed(() => spaceCustomizerShortcut.value)
function onToggleSpaceCustomizerNav(): void {
  const willShow = !spaceCustomizerNavVisible.value
  setSpaceCustomizerShortcut(willShow)
  showToast(willShow ? '已加回侧栏 · 可在导航中找到「空间布局」' : '已从侧栏移出 · 仍可从造物工坊进入', 'info')
}
</script>






<style scoped>
.sc {
  position: relative;
  max-width: 680px;
  margin: 0 auto;
  padding: var(--hf-s-4xl) var(--hf-s-3xl) 80px;
  min-height: 100%;
  overflow-y: auto;
  background: transparent;
}

/* Desktop content width customization: narrow screens keep original 680px, wide screens follow user setting */
@media (min-width: 1024px) {
  .sc { max-width: var(--hf-content-width-wide, 860px); }
  /* Preset card layout: six user-selectable variants. 'flex' (default-off form)
     has no rule here and falls back to the natural wrap above. */
  :root[data-preset-layout="two-vertical"] .sc-preset-grid,
  :root[data-preset-layout="two-horizontal"] .sc-preset-grid {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  :root[data-preset-layout="three"] .sc-preset-grid {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  :root[data-preset-layout="four"] .sc-preset-grid {
    display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  :root[data-preset-layout="auto"] .sc-preset-grid {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  }
  :root[data-preset-layout="two-vertical"] .sc-preset-card,
  :root[data-preset-layout="two-horizontal"] .sc-preset-card,
  :root[data-preset-layout="three"] .sc-preset-card,
  :root[data-preset-layout="four"] .sc-preset-card,
  :root[data-preset-layout="auto"] .sc-preset-card { min-width: 0; }
  /* Two-column horizontal: icon left, name/description stacked on the right */
  :root[data-preset-layout="two-horizontal"] .sc-preset-card {
    display: grid;
    grid-template-columns: 48px 1fr;
    grid-template-areas: "icon name" "icon desc";
    align-items: center;
    column-gap: var(--hf-s-lg, 16px);
    text-align: left;
  }
  :root[data-preset-layout="two-horizontal"] .sc-preset-icon { grid-area: icon; font-size: 34px; }
  :root[data-preset-layout="two-horizontal"] .sc-preset-name { grid-area: name; text-align: left; }
  :root[data-preset-layout="two-horizontal"] .sc-preset-desc { grid-area: desc; text-align: left; }
}
.header-ornament { display: flex; align-items: center; justify-content: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-sm); }
.orn-line { display: block; width: 60px; height: 1px; background: linear-gradient(90deg, transparent, rgba(var(--accent-rgb), 0.25), transparent); }
.orn-diamond { font-size: var(--hf-f-micro); color: rgba(var(--accent-rgb), 0.85); }
/* 统一壳层接入（RoomLayout）：头部居中堆叠，间距由元素自身 margin 驱动以守恒旧布局 */
.sc :deep(.room-layout__body) {
  /* 房间模块尺寸统一契约：水平/顶部 padding 从视图根移交 body */
  padding: var(--hf-s-4xl) var(--hf-s-3xl) 0;
  gap: 0;
  margin-top: var(--hf-s-xl);
}
.sc :deep(.rh-main) {
  flex-direction: column;
  align-items: center;
  gap: 0;
}
.sc :deep(.rh-titles) {
  gap: 0;
}
.sc :deep(.rh-kicker) {
  text-align: center;
  text-transform: none;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 4px;
  margin: 0 0 var(--hf-s-xs);
}
.sc :deep(.rh-title) {
  text-align: center;
  font-family: var(--font-heading-en);
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-regular);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 6px;
  margin: 0;
}
.sc-active { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.08); border: 1px solid rgba(var(--accent-rgb), 0.15); margin-bottom: var(--hf-s-xl); }
.sc-active-label { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); }
.sc-active-name { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--accent); flex: 1; }
.sc-active-badge { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); background: rgba(var(--accent-rgb), 0.1); color: rgba(var(--accent-rgb), 0.85); }
.sc-section { margin-bottom: var(--hf-s-2xl); }
.sc-section-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: rgba(var(--text-primary-rgb), 0.8); margin: 0 0 var(--hf-s-xs); }
.sc-section-desc { font-size: var(--hf-f-xs); color: var(--text-low); margin: 0 0 var(--hf-s-md); }
.sc-section-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; gap: var(--hf-s-sm); }
.sc-section-header .sc-section-title { margin: 0; }
.sc-layout-select { background: var(--card-bg); color: var(--text-medium); border: 1px solid rgba(var(--accent-rgb), 0.12); border-radius: var(--hf-r-xs); padding: var(--hf-s-xxs) var(--hf-s-xs); font-size: var(--hf-f-xs); cursor: pointer; }
/* 空间布局模板库：8 预设按钮 + 真实坐标预览 */
.sc-layout-grid { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin: var(--hf-s-sm) 0; }
.sc-layout-btn {
  display: inline-flex; align-items: center; gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.05);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all calc(var(--hf-motion-lg) - 30ms);
}
.sc-layout-btn:hover { border-color: rgba(var(--accent-rgb), 0.36); background: rgba(var(--accent-rgb), 0.1); }
.sc-layout-btn.active { border-color: rgba(var(--accent-rgb), 0.85); background: rgba(var(--accent-rgb), 0.18); color: var(--accent-text, var(--accent)); }
.sc-layout-btn__icon { font-size: var(--hf-f-md); line-height: 1; }
.sc-layout-preview { margin-top: var(--hf-s-sm); }
.sc-layout-entry-hint {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: var(--hf-s-xs); margin-top: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.04);
}
.sc-layout-entry-hint-txt { flex: 1 1 240px; font-size: var(--hf-f-micro); color: var(--text-low); line-height: 1.5; }
.sc-layout-entry-btn {
  flex: none; padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.4); border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.12); color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer;
  transition: border-color var(--hf-motion-md), background var(--hf-motion-md);
}
.sc-layout-entry-btn:hover { border-color: rgba(var(--accent-rgb), 0.7); background: rgba(var(--accent-rgb), 0.2); }
.sc-layout-entry-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.sc-apply-layout-btn {
  display: block; width: 100%; margin-top: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.4); border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.1); color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer;
  transition: border-color var(--hf-motion-md), background var(--hf-motion-md);
}
.sc-apply-layout-btn[aria-pressed='true'] { background: rgba(var(--accent-rgb), 0.28); border-color: rgba(var(--accent-rgb), 0.85); }
.sc-apply-layout-btn:hover { border-color: rgba(var(--accent-rgb), 0.75); background: rgba(var(--accent-rgb), 0.2); }
.sc-apply-layout-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.sc-sticker-tip { margin: var(--hf-s-xs) 0 0; font-size: 11px; color: var(--text-low); line-height: 1.5; }
.sc-room-views { margin-top: var(--hf-s-md); }
.sc-room-views__title { margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-sm); color: var(--text-medium); }
.sc-room-views__title span { margin-left: 6px; font-size: var(--hf-f-micro); color: var(--text-low); }
.sc-room-views__list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: var(--hf-s-xxs); }
.sc-room-views__row { display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xxs) var(--hf-s-xs); border: 1px solid rgba(var(--accent-rgb), 0.14); border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.03); }
.sc-room-views__name { flex: 1 1 auto; font-size: var(--hf-f-xs); color: var(--text-medium); }
.sc-room-views__mode { flex: none; font-size: var(--hf-f-micro); color: var(--text-low); }
.sc-room-views__mode.is-custom { color: var(--accent-text, var(--accent)); }
.sc-room-views__reset { flex: none; padding: 1px 6px; border: 1px solid rgba(var(--accent-rgb), 0.3); border-radius: var(--hf-r-xs); background: transparent; color: var(--text-low); font-size: var(--hf-f-micro); font-family: inherit; cursor: pointer; }
.sc-room-views__reset:hover { border-color: rgba(var(--accent-rgb), 0.7); color: var(--accent-text, var(--accent)); }
.sc-room-views__reset:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
/* Narrow screens keep the fixed two-column vertical layout: no switcher there. */
@media (max-width: 639px) { .sc-layout-select { display: none; } }
.sc-dim-actions { display: flex; gap: var(--hf-s-xs); align-items: center; }
.sc-preset-grid { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
/* Narrow screens: global [role="button"] min-width:36px !important collapses
   cards to 40px; force a 2-column grid and reset that min-width here. */
@media (max-width: 639px) {
  .sc .sc-preset-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sc .sc-preset-grid .sc-preset-card { min-width: 0 !important; }
}
.sc-preset-card { flex: 1; min-width: 140px; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-lg) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--card-bg); border: 1px solid rgba(var(--accent-rgb), 0.08); cursor: pointer; transition: all var(--hf-motion-md); }
.sc-preset-card:hover { background: rgba(var(--bg-card-hover-rgb), 0.6); }
.sc-preset-card.active { background: rgba(var(--accent-rgb), 0.1); border-color: rgba(var(--accent-rgb), 0.25); }
.sc-preset-icon { font-size: var(--hf-icon-xl); }
.sc-preset-name { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: rgba(var(--text-primary-rgb), 0.8); }
.sc-preset-desc { font-size: var(--hf-f-xs); color: var(--text-low); text-align: center; line-height: 1.4; }
.sc-empty { text-align: center; padding: var(--hf-s-4xl) 0; color: var(--text-faint); font-size: var(--hf-f-base); }
.sc-config-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.sc-config-card { padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--card-bg); border: 1px solid rgba(var(--accent-rgb), 0.08); transition: all var(--hf-motion-md); }
.sc-config-card.active { border-color: rgba(var(--accent-rgb), 0.25); }
.sc-config-header { display: flex; justify-content: space-between; margin-bottom: var(--hf-s-xs); }
.sc-config-name { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: rgba(var(--text-primary-rgb), 0.8); }
.sc-config-date { font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.25); }
.sc-config-desc { font-size: var(--hf-f-xs); color: var(--text-low); margin: 0 0 var(--hf-s-sm); }
.sc-config-actions { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.sc-config-btn { padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb), 0.12); background: transparent; color: var(--text-medium); font-family: inherit; font-size: var(--hf-f-xs); cursor: pointer; transition: all var(--hf-motion-md); }
.sc-config-btn:hover { background: var(--card-bg); color: var(--text-bright); }
.sc-config-btn:disabled { opacity: 0.3; cursor: not-allowed; }
.sc-config-btn.danger:hover { color: rgba(var(--danger-rgb), .7); }
.sc-btn { padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.2); background: rgba(var(--accent-rgb), 0.08); color: var(--accent); font-family: inherit; font-size: var(--hf-f-xs); cursor: pointer; transition: all var(--hf-motion-md); }
.sc-btn:hover { background: rgba(var(--accent-rgb), 0.15); }

/* ---- 维度编辑器 ---- */
.sc-dim-editor {
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.3);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
}
.dim-grid {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.dim-card {
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  transition: border-color var(--hf-motion-md);
}
.dim-card:hover {
  border-color: rgba(var(--accent-rgb), 0.15);
}
.dim-card-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.dim-icon {
  font-size: var(--hf-icon-sm);
  color: var(--accent-text);
  opacity: 0.6;
}
.dim-label {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.8);
  flex: 1;
}
.dim-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.dim-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.dim-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.dim-opt-label {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
  min-width: 56px;
}
.dim-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: var(--text-bright);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  outline: none;
  cursor: pointer;
}
.dim-select:focus {
  border-color: rgba(var(--accent-rgb), 0.3);
}
.dim-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.dim-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: var(--card-bg);
  color: var(--text-low);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-sm);
  user-select: none;

  min-height: var(--hf-ctrl-mini);
}
.dim-chip:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--text-medium);
}
.dim-chip.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
}
.dim-toggles {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-lg);
}
.dim-toggle {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.dim-toggle input[type="checkbox"] {
  accent-color: var(--accent);
  width: 14px;
  height: 14px;
  cursor: pointer;
}
.dim-theme-toggle {
  display: flex;
  gap: var(--hf-s-xs);
}
.dim-theme-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: var(--text-dim);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}
.dim-theme-btn:hover {
  color: rgba(var(--text-primary-rgb), 0.6);
}
.dim-theme-btn.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
}
.dim-slider {
  flex: 1;
  max-width: 160px;
  accent-color: var(--accent);
  height: 4px;
}
.dim-slider-val {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
  min-width: 40px;
  text-align: right;
}
</style>