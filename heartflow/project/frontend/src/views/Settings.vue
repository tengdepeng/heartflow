<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance settings">
    <!-- G 批：交互配置/房间管理/场景/环境/小组件并入殿堂设置，顶部 hub-nav 切内嵌视图 -->
    <div class="st-hub-nav" data-enter>
      <button v-for="v in embeddedViews" :key="v.id" type="button" class="st-hub-btn" :class="{'is-on':activeEmbedded===v.id}" @click="setEmbedded(v.id)">
        <span class="st-hub-icon">{{v.icon}}</span><span>{{v.label}}</span>
      </button>
    </div>

    <div v-if="activeEmbedded" class="st-embedded-panel" data-test="embedded-panel">
      <div class="st-embedded-bar">
        <button type="button" class="st-embedded-back" data-test="embedded-back" @click="setEmbedded('')">← 返回殿堂设置</button>
        <span class="st-embedded-title">{{ currentEmbedded?.label }}</span>
      </div>
      <component :is="currentEmbedded?.comp" :key="activeEmbedded" :embedded="true" />
    </div>

    <!-- Ambient background layer -->
    <div v-if="!activeEmbedded" data-enter class="settings-ambient" aria-hidden="true">
      <div class="ambient-grid"></div>
      <div class="ambient-glow"></div>
    </div>

    <div v-if="!activeEmbedded" class="settings-layout">
      <nav class="settings-nav" aria-label="设置分组导航">
        <p class="settings-nav__title">分组</p>
        <ul class="settings-nav__list">
          <template v-for="(item, idx) in visibleNavItems" :key="item.key">
            <li
              v-if="idx === 0 || visibleNavItems[idx - 1].category !== item.category"
              class="settings-nav__group"
              aria-hidden="true"
            >{{ item.category }}</li>
            <li
              class="settings-nav__item hf-press"
              :class="{ 'is-active': activeKey === item.key }"
              role="button"
              tabindex="0"
              @click="onNavClick(item.key)"
              @keydown.enter="onNavClick(item.key)"
              @keydown.space.prevent="onNavClick(item.key)"
            >{{ item.label }}</li>
          </template>
        </ul>
      </nav>
      <div class="settings-content">
        <div class="settings-filter">
          <input
            class="settings-filter__input"
            type="search"
            placeholder="搜索设置项…"
            :value="sectionFilter"
            @input="sectionFilter = ($event.target as HTMLInputElement).value"
          aria-label="搜索设置项" />
        </div>

    <RoomHeader
      class="settings-room-header"
      data-enter
      kicker="CONTROL PANEL"
      title="殿堂设置"
      subtitle="自定义你的心流工坊环境与交互体验"
    >
      <template #ornament>
        <div class="settings-ornament">
          <span class="ornament-line"></span>
          <span class="ornament-diamond">✦</span>
          <span class="ornament-line"></span>
        </div>
      </template>
    </RoomHeader>

    <div data-enter class="settings-section super-custom">
      <h2 class="section-title">超级自定义</h2>
      <p class="section-desc">统一调校你的心流工坊环境、动效与界面显隐，打造只属于你的沉浸空间。</p>

      <!-- 排版与布局快捷区：把原本藏在折叠组里的高频布局开关提到首屏，一眼可见、即点即生效。
           各项仍指向同一 store/KV，与深度设置页双向同步；默认档位零行为变化。 -->
      <div class="layout-quick" data-test="layout-quick">
        <div class="layout-quick__head">
          <h3 class="layout-quick__title">排版与布局</h3>
          <p class="layout-quick__desc">高频排版入口集中在这里；重复项已归并到对应分组，点胶囊可直接跳转并展开细调。</p>
        </div>
        <div class="layout-quick__grid">
          <div class="layout-quick__item" data-layout-quick="nav">
            <span class="layout-quick__label">导航模式</span>
            <div class="seg seg--compact">
              <button
                v-for="opt in NAV_MODE_OPTIONS"
                :key="opt.value"
                type="button"
                :class="['seg-btn', 'hf-press', { active: navMode === opt.value }]"
                :aria-pressed="navMode === opt.value"
                @click="setNavMode(opt.value)"
              >{{ opt.label }}</button>
            </div>
          </div>
          <div class="layout-quick__item" data-layout-quick="wide">
            <span class="layout-quick__label">桌面内容宽度 · {{ wideContentWidth }}px</span>
            <button
              type="button"
              class="layout-quick__jump hf-press"
              @click="onNavClick('visual')"
            >在「视觉强度」中调整 →</button>
          </div>
          <div class="layout-quick__item" data-layout-quick="tile">
            <span class="layout-quick__label">瓦片减负 · {{ tileLiteModeLabel }}</span>
            <button
              type="button"
              class="layout-quick__jump hf-press"
              @click="onNavClick('tile')"
            >在「瓦片减负」中调整 →</button>
          </div>
          <div class="layout-quick__item" data-layout-quick="sidebar">
            <span class="layout-quick__label">侧栏密度 · {{ sidebarDensityLabel }}</span>
            <button
              type="button"
              class="layout-quick__jump hf-press"
              @click="onNavClick('sidebar')"
            >在「侧边栏」中调整 →</button>
          </div>
          <div class="layout-quick__item" data-layout-quick="room">
            <span class="layout-quick__label">房间外观（内边距 / 对齐 / 标题尺度）</span>
            <button
              type="button"
              class="layout-quick__action hf-press"
              data-test="room-shell-quick"
              @click="roomAppearanceOpen = true"
            >打开房间外观面板</button>
          </div>
        </div>
        <p class="field-desc seg-desc">导航「上下固定栏」仅桌面端（≥1024px）生效，移动端恒为悬浮浮岛。全部档位持久化、随时可切回。</p>
      </div>

      <TtsSettingsPanel />

      <AlmanacDayCardSettingsPanel />

      <AlmanacDisplaySettingsPanel />

      <div class="sub-group" :class="sectionClass('bg')" :data-section="'bg'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('bg')" @keydown.enter="toggleSection('bg')" @keydown.space.prevent="toggleSection('bg')">
          <span class="sub-group__chevron">{{ openSections.bg ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">背景介质</h3>
            <p class="sub-desc">图片 ≤ 2MB · 视频 ≤ 4MB，内容会留在当前设备。</p>
          </div>
        </div>

      <div class="bg-preview" :class="{ 'bg-preview--default': currentBackground.type === 'default' }">
        <img
          v-if="currentBackground.type === 'image' && currentBackground.dataUrl"
          class="bg-preview__asset"
          :src="previewSrc || undefined"
          :alt="currentBackground.fileName ?? '自定义背景预览'"
        />
        <video
          v-else-if="currentBackground.type === 'video' && currentBackground.dataUrl"
          ref="previewVideoRef"
          class="bg-preview__asset"
          :src="previewSrc || undefined"
          :muted="!(previewOwnsAudio && currentBackground.muted === false)"
          loop
          playsinline
          autoplay
          preload="metadata"
        />
        <div v-else class="bg-preview__empty">
          <span>默认氛围背景</span>
        </div>
        <span class="bg-preview__badge">{{ backgroundTypeLabel }}</span>
      </div>

      <div class="bg-actions">
        <button class="bg-btn" type="button" :disabled="backgroundBusy" @click="pickImageBackground">
          导入图片
        </button>
        <button class="bg-btn" type="button" :disabled="backgroundBusy" @click="pickVideoBackground">
          导入视频
        </button>
        <button class="bg-btn" type="button" :disabled="backgroundBusy" @click="setGradientBackground">
          渐变
        </button>
        <button class="bg-btn bg-btn--ghost" type="button" :disabled="backgroundBusy" @click="resetBackgroundMedia">
          回到默认
        </button>
      </div>

      <div
        v-if="currentBackground.type === 'video'"
        class="toggle-row"
        role="switch"
        :aria-checked="backgroundHasSound"
        tabindex="0"
        @click="toggleBackgroundSound"
        @keydown.enter="toggleBackgroundSound"
        @keydown.space.prevent="toggleBackgroundSound"
      >
        <div class="toggle-info">
          <span class="toggle-label">视频原声</span>
          <span class="toggle-desc">{{ backgroundHasSound ? '正在播放声音' : '已静音播放' }}</span>
        </div>
        <span class="switch" :class="{ on: backgroundHasSound }" aria-hidden="true">
          <span class="switch-knob"></span>
        </span>
      </div>

      <div class="slider-group" v-if="currentBackground.type === 'video'" style="margin-top: var(--hf-s-md)">
        <label class="slider-label">
          <span>视频播放速度</span>
          <span class="slider-value">{{ bgVideoRate }}×</span>
        </label>
        <input
          type="range"
          min="0.5"
          max="2"
          step="0.25"
          class="slider-input"
          :value="bgVideoRate"
          @input="onBgVideoRate"
         aria-label="视频播放速度"/>
        <div class="slider-hints">
          <span>慢 0.5×</span>
          <span>快 2×</span>
        </div>
      </div>

      <div
        v-if="currentBackground.type === 'video'"
        class="toggle-row"
        role="switch"
        :aria-checked="previewFollowsGlobal"
        tabindex="0"
        @click="togglePreviewFollowsGlobal"
        @keydown.enter="togglePreviewFollowsGlobal"
        @keydown.space.prevent="togglePreviewFollowsGlobal"
      >
        <div class="toggle-info">
          <span class="toggle-label">预览与全局实时同步</span>
          <span class="toggle-desc">{{ previewFollowsGlobal ? '预览跟随全局播放进度（同帧）' : '预览独立播放' }}</span>
        </div>
        <span class="switch" :class="{ on: previewFollowsGlobal }" aria-hidden="true">
          <span class="switch-knob"></span>
        </span>
      </div>

      <!-- 背景遮罩透出度（超级自定义）：图1 样图底与图4 自定义壁纸蒙版统一为一层。
           0 = 现状不动；100 = 遮罩全透、壁纸原图透出（像看相册）。仅自定义背景有意义。 -->
      <div class="slider-group" style="margin-top: var(--hf-s-md)">
        <label class="slider-label">
          <span>背景遮罩透出度</span>
          <span class="slider-value">{{ bgVeilTransparency }}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          class="slider-input"
          :value="bgVeilTransparency"
          @input="onAlpha(setBgVeilTransparency, $event)"
         aria-label="背景遮罩透出度"/>
        <div class="slider-hints">
          <span>原样遮罩</span>
          <span>壁纸原图透出</span>
        </div>
      </div>
      <p class="field-desc seg-desc">默认 0% 与现状完全一致。调高会逐渐减弱壁纸上方的暗色遮罩与压暗，到 100% 时自定义壁纸原样透出，如同看相册；对「回到默认」的暖宣纸背景不生效。</p>

      <div class="bg-presets">
        <h3 class="hf-panel-title preset-title">预设场景</h3>
        <div class="option-deck preset-deck" role="listbox" aria-label="全局预设场景（左右滑动选择）" @wheel="onHorizontalDeckWheel">
          <button
            v-for="s in presetScenes"
            :key="s.value"
            class="option-card preset-card"
            :class="{ 'is-active': currentBackground.type === 'preset' && currentBackground.presetScene === s.value }"
            type="button"
            role="option"
            :aria-selected="currentBackground.type === 'preset' && currentBackground.presetScene === s.value"
            :data-preset="s.value"
            :disabled="backgroundBusy"
            @click="selectPresetScene(s.value)"
          >
            <span class="preset-card__preview" :style="{ '--preset-color': s.color }" aria-hidden="true"></span>
            <span class="preset-card__label">{{ s.label }}</span>
            <span v-if="currentBackground.type === 'preset' && currentBackground.presetScene === s.value" class="preset-card__check" aria-hidden="true">✓</span>
          </button>
        </div>
      </div>

      <div v-if="currentBackground.type === 'gradient'" class="bg-gradient-edit">
        <h3 class="hf-panel-title preset-title">渐变编辑</h3>
        <GradientEditor :model-value="currentGradient" @update:model-value="onGradientEdit" />
      </div>

      <!-- 背景随机轮播：导入多张图片/视频，随机切换作首页背景（复用 IndexedDB 媒体仓） -->
      <BackgroundSlideshowPanel />

      <p class="bg-summary">{{ backgroundSummary }}</p>
      <p class="bg-meta">{{ backgroundMeta }}</p>
      <p v-if="backgroundAppliedMessage" class="bg-success">{{ backgroundAppliedMessage }}</p>
      <p v-if="backgroundError" class="bg-error">{{ backgroundError }}</p>

      <input
        ref="imageInputRef"
        class="sr-only"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        @change="onBackgroundFileChange($event, 'image')"
       aria-label="导入背景图片"/>
      <input
        ref="videoInputRef"
        class="sr-only"
        type="file"
        accept="video/mp4,video/webm"
        @change="onBackgroundFileChange($event, 'video')"
       aria-label="导入背景视频"/>
    </div>


      <!-- 房间背景（宪法第二条超级自定义 · 每个房间可单独设背景 / 跟随全局 / 多房间选同一项即天然分组） -->
      <div class="sub-group" :class="sectionClass('roombg')" :data-section="'roombg'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('roombg')" @keydown.enter="toggleSection('roombg')" @keydown.space.prevent="toggleSection('roombg')">
          <span class="sub-group__chevron">{{ openSections.roombg ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">房间背景</h3>
            <p class="sub-desc">为每个房间单独指定背景，或统一跟随全局；多房间选同一项即天然「分组」。与主题色正交。</p>
          </div>
        </div>

        <div class="roombg-body">
          <div class="roombg-picker">
            <div class="roombg-picker__head">
              <label class="rm-detail-label">选择房间</label>
              <span class="roombg-picker__count">{{ filteredRoomList.length }} 间 · 左右滑动</span>
            </div>
            <div class="roombg-search">
              <input
                v-model="roomBgRoomQuery"
                class="roombg-search__input"
                type="search"
                placeholder="搜索房间名或图标…"
                aria-label="搜索房间"
              />
              <button v-if="roomBgRoomQuery" type="button" class="roombg-search__clear hf-press" @click="roomBgRoomQuery = ''">清空</button>
            </div>
            <div class="option-deck roombg-room-deck" role="listbox" aria-label="选择房间（左右滑动）" @wheel="onHorizontalDeckWheel">
              <button
                v-for="r in filteredRoomList"
                :key="r.id"
                type="button"
                role="option"
                class="option-card roombg-room-card"
                :class="{ 'is-active': selectedRoomId === r.id, ['is-state-' + roomBgStateFor(r.id)]: true }"
                :aria-selected="selectedRoomId === r.id"
                :data-room-id="r.id"
                @click="selectedRoomId = r.id"
              >
                <span class="roombg-room-card__top">
                  <span class="roombg-room-card__icon" aria-hidden="true">{{ r.icon }}</span>
                  <span class="roombg-room-card__status">{{ roomBgStateLabel(r.id) }}</span>
                </span>
                <span class="roombg-room-card__name">{{ r.name }}</span>
              </button>
              <p v-if="!filteredRoomList.length" class="roombg-empty">没有匹配的房间，换个关键词试试。</p>
            </div>
            <p class="roombg-selected-note">当前正在设置：<strong>{{ selectedRoom?.icon }} {{ selectedRoom?.name ?? '未选择' }}</strong></p>
          </div>

          <div class="roombg-modes" role="group" aria-label="背景模式">
            <span class="seg-label">背景模式</span>
            <div class="option-deck roombg-mode-deck" @wheel="onHorizontalDeckWheel">
              <button
                v-for="m in roomBgModeOptions"
                :key="m.value"
                type="button"
                class="option-card roombg-mode-card"
                :class="{ 'is-active': roomBgModeView === m.value }"
                :aria-pressed="roomBgModeView === m.value"
                @click="setRoomBgMode(m.value)"
              >
                <span class="roombg-mode-card__icon" aria-hidden="true">{{ m.icon }}</span>
                <span class="roombg-mode-card__label">{{ m.label }}</span>
              </button>
            </div>
          </div>

          <p v-if="roomBgModeView === 'global'" class="sub-desc">该房间当前跟随全局背景（与其他房间共享同一背景）。左右滑动上方卡片换房间，点「场景 / 渐变 / 图片」可单独指定。</p>

          <div v-else-if="roomBgModeView === 'preset'" class="bg-presets roombg-presets">
            <div class="option-deck preset-deck" role="listbox" aria-label="房间预设场景（左右滑动选择）" @wheel="onHorizontalDeckWheel">
              <button
                v-for="s in presetScenes"
                :key="s.value"
                class="option-card preset-card roombg-preset-card"
                :class="{ 'is-active': roomCurrentBg && roomCurrentBg.type === 'preset' && roomCurrentBg.presetScene === s.value }"
                type="button"
                role="option"
                :aria-selected="!!(roomCurrentBg && roomCurrentBg.type === 'preset' && roomCurrentBg.presetScene === s.value)"
                :data-preset="s.value"
                :disabled="roomBgBusy"
                @click="setRoomPreset(s.value)"
              >
                <span class="preset-card__preview" :style="{ '--preset-color': s.color }" aria-hidden="true"></span>
                <span class="preset-card__label">{{ s.label }}</span>
                <span v-if="roomCurrentBg && roomCurrentBg.type === 'preset' && roomCurrentBg.presetScene === s.value" class="preset-card__check" aria-hidden="true">✓</span>
              </button>
            </div>
          </div>

          <div v-else-if="roomBgModeView === 'gradient'" class="bg-gradient-edit">
            <GradientEditor :model-value="roomGradient" @update:model-value="onRoomGradientEdit" />
          </div>

          <div v-else-if="roomBgModeView === 'image'" class="roombg-image">
            <div class="bg-preview" :class="{ 'bg-preview--default': !(roomCurrentBg && roomCurrentBg.type === 'image' && roomCurrentBg.dataUrl) }">
              <img v-if="roomCurrentBg && roomCurrentBg.type === 'image' && roomCurrentBg.dataUrl" class="bg-preview__asset" :src="roomCurrentBg.dataUrl" :alt="roomCurrentBg.fileName ?? '房间背景预览'" />
              <div v-else class="bg-preview__empty"><span>尚未选择图片</span></div>
            </div>
            <div class="bg-actions">
              <button class="bg-btn" type="button" :disabled="roomBgBusy" @click="pickRoomImage">
                {{ roomCurrentBg && roomCurrentBg.type === 'image' && roomCurrentBg.dataUrl ? '更换图片' : '选择图片' }}
              </button>
              <button v-if="roomBgMode !== 'global'" class="bg-btn bg-btn--ghost" type="button" :disabled="roomBgBusy" @click="setRoomBgMode('global')">改回跟随全局</button>
            </div>
            <input ref="roomImageInputRef" class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" @change="onRoomImageChange"  aria-label="导入房间背景图片"/>
          </div>

          <p v-if="roomBgMessage" class="bg-success">{{ roomBgMessage }}</p>
          <p v-if="roomBgError" class="bg-error">{{ roomBgError }}</p>
        </div>
      </div>

      <!-- 氛围主题（原右下角常驻浮层：迁至此处与幕僚阁两入口） -->
      <div class="sub-group" :class="sectionClass('aura')" :data-section="'aura'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('aura')" @keydown.enter="toggleSection('aura')" @keydown.space.prevent="toggleSection('aura')">
          <span class="sub-group__chevron">{{ openSections.aura ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">氛围主题</h3>
            <p class="sub-desc">星图 / 呼吸球 / 流体壁纸等多元氛围，本地保存。</p>
          </div>
        </div>

        <AuraThemePicker />
      </div>

      <!-- 字体库（INCR-501，借鉴 96 APK 组件岛字体包：正文/标题分别选字族，全局生效） -->
      <div class="sub-group" :class="sectionClass('font')" :data-section="'font'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('font')" @keydown.enter="toggleSection('font')" @keydown.space.prevent="toggleSection('font')">
          <span class="sub-group__chevron">{{ openSections.font ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">字体</h3>
            <p class="sub-desc">正文与标题分别选择字族，选中即全局生效，本地保存。</p>
          </div>
        </div>

        <FontLibraryPanel />
      </div>

      <div class="sub-group" :class="sectionClass('taxonomy')" :data-section="'taxonomy'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('taxonomy')" @keydown.enter="toggleSection('taxonomy')" @keydown.space.prevent="toggleSection('taxonomy')">
          <span class="sub-group__chevron">{{ openSections.taxonomy ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">侧栏分类</h3>
            <p class="sub-desc">切换导航树聚合维度，或自建分组拖拽归并。</p>
          </div>
        </div>

        <div class="tax-body">
          <div class="tax-schemes">
            <button
              v-for="t in TAXONOMY_ORDER"
              :key="t"
              type="button"
              class="seg-btn hf-press"
              :class="{ active: selectedTaxonomy === t }"
              @click="setTaxonomy(t)"
            >{{ TAXONOMY_LABELS[t] }}</button>
          </div>

          <div v-if="selectedTaxonomy === 'custom'" class="tax-groups">
            <div
              v-for="(g, i) in customGroups"
              :key="g.id"
              class="tax-group-row"
              :class="{ 'is-drop-target': groupDragOver === i && groupDragFrom !== i }"
              draggable="true"
              @dragstart="onGroupDragStart(i, $event)"
              @dragover="onGroupDragOver(i, $event)"
              @drop="onGroupDrop(i, $event)"
              @dragend="onGroupDragEnd"
            >
              <span class="tax-grip" title="拖动排序" aria-label="拖动排序">⠿</span>
              <input
                class="tax-group-input"
                :value="g.name"
                @change="renameCustomGroup(g.id, ($event.target as HTMLInputElement).value)"
               aria-label="分组名称"/>
              <span class="tax-group-count">{{ g.roomIds?.length ?? 0 }}</span>
              <button type="button" class="tax-group-del" title="删除分组" @click="deleteGroup(g.id)"><UiIcon name="close" /></button>
            </div>
            <p v-if="customGroups.length === 0" class="sub-desc">尚无自定义分组，点击下方新建。按住左侧 ⠿ 上下拖动可调整分组顺序。</p>
            <button type="button" class="tax-group-add" @click="createCustomGroup()">＋ 新建分组</button>
          </div>
          <p v-else class="sub-desc">当前为预设体系；选「自定义」后可新建/改名/删除分组，并在侧栏长按拖动房间归入。</p>
        </div>
      </div>

      <!-- 房间设置（聚合面板：所有房间的显隐 / 自定义 / 钉入归属集中至此一处，与「房间管理器」路由同源） -->
      <div class="sub-group" :class="sectionClass('rooms')" :data-section="'rooms'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('rooms')" @keydown.enter="toggleSection('rooms')" @keydown.space.prevent="toggleSection('rooms')">
          <span class="sub-group__chevron">{{ openSections.rooms ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">房间设置</h3>
            <p class="sub-desc">集中管理每个房间在导航中的显隐、名称/图标/颜色与归入院中领域，归纳于一处。</p>
          </div>
        </div>

        <RoomSettingsPanel />
      </div>

      <div class="sub-group" :class="sectionClass('operation')" :data-section="'operation'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('operation')" @keydown.enter="toggleSection('operation')" @keydown.space.prevent="toggleSection('operation')">
          <span class="sub-group__chevron">{{ openSections.operation ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">三级操作模式</h3>
            <p class="sub-desc">决定幕僚顾问主动动作与自动化流程如何被执行：静默自动 / 确认后执行 / 仅建议。</p>
          </div>
        </div>

        <div class="opmode-grid">
          <button
            v-for="opt in OPERATION_MODE_OPTIONS"
            :key="opt.value"
            type="button"
            class="opmode-option hf-press"
            :class="{ 'opmode-option--active': configRef.operationMode === opt.value }"
            @click="setOperationMode(opt.value)"
          >
            <span class="opmode-option__icon">{{ opt.icon }}</span>
            <span class="opmode-option__label">{{ opt.label }}</span>
            <span class="opmode-option__desc">{{ opt.desc }}</span>
          </button>
        </div>
      </div>

      <div class="sub-group" :class="sectionClass('gesture')" :data-section="'gesture'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('gesture')" @keydown.enter="toggleSection('gesture')" @keydown.space.prevent="toggleSection('gesture')">
          <span class="sub-group__chevron">{{ openSections.gesture ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">手势映射</h3>
            <p class="sub-desc">为不同手势指定对应动作，修改后立即生效，不重启，不唠叨。</p>
          </div>
        </div>
        <GestureConfigEditor
          :bindings="configRef.gestures.bindings"
          @change="updateGestureBinding"
        />
      </div>

      <div class="sub-group" :class="sectionClass('anim')" :data-section="'anim'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('anim')" @keydown.enter="toggleSection('anim')" @keydown.space.prevent="toggleSection('anim')">
          <span class="sub-group__chevron">{{ openSections.anim ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">界面动画</h3>
            <p class="sub-desc">控制房间切换动画的时长，适应你的心流节奏。</p>
          </div>
        </div>

      <div class="slider-group">
        <label class="slider-label">
          <span>切换动画时长</span>
          <span class="slider-value">{{ localTransitionDuration }}ms</span>
        </label>
        <input
          type="range"
          min="50"
          max="1000"
          step="50"
          class="slider-input"
          v-model.number="localTransitionDuration"
          @change="applyTransitionDuration"
         aria-label="切换动画时长"/>
        <div class="slider-hints">
          <span>快 (50ms)</span>
          <span>慢 (1000ms)</span>
        </div>
      </div>

      <!-- 骨架完整展示（超级自定义 · 默认关闭）：3D 房间加载时让骨架至少转完一圈再渲染，
           缓存命中时不再一闪而过；关闭时 WebGL 就绪即渲染，行为与现状一致 -->
      <div
        class="toggle-row"
        role="switch"
        :aria-checked="sceneSkeletonHold"
        tabindex="0"
        data-testid="settings-skeleton-hold-toggle"
        @click="setSceneSkeletonHold(!sceneSkeletonHold)"
        @keydown.enter="setSceneSkeletonHold(!sceneSkeletonHold)"
        @keydown.space.prevent="setSceneSkeletonHold(!sceneSkeletonHold)"
      >
        <div class="toggle-info">
          <span class="toggle-label">骨架完整展示</span>
          <span class="toggle-desc">{{ sceneSkeletonHold ? '已开启：3D 场景加载时骨架至少转完一圈再渲染，过渡更完整' : '默认关闭：WebGL 就绪即渲染，保持原有速度' }}</span>
        </div>
        <span class="switch" :class="{ on: sceneSkeletonHold }" aria-hidden="true">
          <span class="switch-knob"></span>
        </span>
      </div>
    </div>

      <div class="sub-group" :class="sectionClass('visual')" :data-section="'visual'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('visual')" @keydown.enter="toggleSection('visual')" @keydown.space.prevent="toggleSection('visual')">
          <span class="sub-group__chevron">{{ openSections.visual ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">视觉强度</h3>
            <p class="sub-desc">微调环境氛围、粒子画布与自定义背景的呈现强度。</p>
          </div>
        </div>

      <!-- 琉璃通透度：净透琉璃材质主控，统管全部玻璃面（对话框/状态面板/流星标签/侧栏/浮岛） -->
      <div class="slider-group">
        <label class="slider-label">
          <span>琉璃通透度</span>
          <span class="slider-value">{{ glassClearAlpha }}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          class="slider-input"
          :value="glassClearAlpha"
          @input="onAlpha(setGlassClearAlpha, $event)"
         aria-label="琉璃通透度"/>
        <div class="slider-hints">
          <span>透</span>
          <span>实</span>
        </div>
      </div>
      <p class="field-desc seg-desc">统管镜我对话框、状态面板、流星标签、侧边栏与悬浮浮岛的玻璃透明度（与幕僚球同源材质）；各面旧滑块降级为其叠加倍率。</p>

      <!-- 柔光玻璃（超级自定义 · 默认关闭）：环境色染色 + 自适应通透度 + 跟随操作光效，关闭零监听残留 -->
      <div
        class="toggle-row"
        role="switch"
        :aria-checked="softGlassEnabled"
        tabindex="0"
        data-testid="settings-soft-glass-toggle"
        @click="setSoftGlass(!softGlassEnabled)"
        @keydown.enter="setSoftGlass(!softGlassEnabled)"
        @keydown.space.prevent="setSoftGlass(!softGlassEnabled)"
      >
        <div class="toggle-info">
          <span class="toggle-label">柔光玻璃材质</span>
          <span class="toggle-desc">{{ softGlassEnabled ? '已开启：玻璃高光感知房间环境色，光感跟随指针' : '默认关闭：维持现状材质，不注册任何监听' }}</span>
        </div>
        <span class="switch" :class="{ on: softGlassEnabled }" aria-hidden="true">
          <span class="switch-knob"></span>
        </span>
      </div>

      <!-- 玻璃材质细项（超级自定义 · 默认 = 现状硬编码，零行为变化） -->
      <div class="slider-group">
        <label class="slider-label">
          <span>玻璃模糊</span>
          <span class="slider-value">{{ glassBlur }}px</span>
        </label>
        <input
          type="range"
          min="0"
          max="40"
          step="1"
          class="slider-input"
          :value="glassBlur"
          @input="onAlpha(setGlassBlur, $event)"
         aria-label="玻璃模糊"/>
        <div class="slider-hints">
          <span>清晰</span>
          <span>朦胧</span>
        </div>
      </div>

      <div class="slider-group">
        <label class="slider-label">
          <span>玻璃饱和度</span>
          <span class="slider-value">{{ glassSaturate }}%</span>
        </label>
        <input
          type="range"
          min="100"
          max="200"
          step="5"
          class="slider-input"
          :value="glassSaturate"
          @input="onAlpha(setGlassSaturate, $event)"
         aria-label="玻璃饱和度"/>
        <div class="slider-hints">
          <span>素净</span>
          <span>浓艳</span>
        </div>
      </div>

      <div class="slider-group">
        <label class="slider-label">
          <span>大面板通透倍率</span>
          <span class="slider-value">{{ glassMulSurface }}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          class="slider-input"
          :value="glassMulSurface"
          @input="onAlpha(setGlassMulSurface, $event)"
         aria-label="大面板通透倍率"/>
        <div class="slider-hints">
          <span>更透</span>
          <span>更实</span>
        </div>
      </div>

      <div class="slider-group">
        <label class="slider-label">
          <span>小件通透倍率</span>
          <span class="slider-value">{{ glassMulChip }}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          class="slider-input"
          :value="glassMulChip"
          @input="onAlpha(setGlassMulChip, $event)"
         aria-label="小件通透倍率"/>
        <div class="slider-hints">
          <span>更透</span>
          <span>更实</span>
        </div>
      </div>

      <div class="slider-group">
        <label class="slider-label">
          <span>浮岛通透倍率</span>
          <span class="slider-value">{{ glassMulWhite }}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          class="slider-input"
          :value="glassMulWhite"
          @input="onAlpha(setGlassMulWhite, $event)"
         aria-label="浮岛通透倍率"/>
        <div class="slider-hints">
          <span>更透</span>
          <span>更实</span>
        </div>
      </div>
      <p class="field-desc seg-desc">模糊/饱和度作用于全部玻璃面；三项倍率分别微调大面板、流星小件与悬浮浮岛，叠加在「琉璃通透度」主控之上。</p>

      <div class="slider-group">
        <label class="slider-label">
          <span>桌面内容宽度</span>
          <span class="slider-value">{{ wideContentWidth }}px</span>
        </label>
        <input
          type="range"
          min="600"
          max="1200"
          step="20"
          class="slider-input"
          :value="wideContentWidth"
          @input="onAlpha(setWideContentWidth, $event)"
         aria-label="桌面内容宽度"/>
        <div class="slider-hints">
          <span>紧凑 600px</span>
          <span>宽敞 1200px</span>
        </div>
      </div>
      <p class="field-desc seg-desc">仅桌面端（≥1024px）生效，窄屏保持各房原宽；拖动即时预览并本地保存，可随时调回。</p>

      <div class="slider-group">
        <label class="slider-label">
          <span>底部避让留白</span>
          <span class="slider-value">{{ bottomSafeSpace }}px</span>
        </label>
        <input
          type="range"
          min="40"
          max="160"
          step="4"
          class="slider-input"
          :value="bottomSafeSpace"
          @input="onAlpha(setBottomSafeSpace, $event)"
         aria-label="底部避让留白"/>
        <div class="slider-hints">
          <span>紧凑 40px</span>
          <span>宽松 160px</span>
        </div>
      </div>
      <p class="field-desc seg-desc">全房间底部浮动栏避让统一值，拖动即时预览并本地保存。</p>

      <div class="slider-group">
        <label class="slider-label">
          <span>幕僚小人大小</span>
          <span class="slider-value">{{ companionSize }}%</span>
        </label>
        <input
          type="range"
          min="80"
          max="320"
          step="10"
          class="slider-input"
          :value="companionSize"
          @input="onAlpha(setCompanionSize, $event)"
         aria-label="幕僚小人大小"/>
        <div class="slider-hints">
          <span>小巧 80%</span>
          <span>醒目 320%</span>
        </div>
      </div>
      <p class="field-desc seg-desc">全站悬浮幕僚立绘大小，拖动即时预览并本地保存；默认 200%，手机与桌面端同步生效。</p>

      <div class="seg-row">
        <span class="seg-label">预置卡版式</span>
        <div class="seg">
          <button
            v-for="opt in PRESET_CARD_LAYOUT_OPTIONS"
            :key="opt.value"
            type="button"
            :class="['seg-btn', 'hf-press', { active: presetCardLayout === opt.value }]"
            @click="setPresetCardLayout(opt.value)"
          >{{ opt.label }}</button>
        </div>
      </div>
      <p class="field-desc seg-desc">空间自定义预置模板卡：六版全部可用，仅桌面端（≥1024px）生效，窄屏固定两列纵向。选「自然排布」回到原样。</p>

      <div class="slider-group">
        <label class="slider-label">
          <span>粒子画布强度</span>
          <span class="slider-value">{{ canvasAlpha }}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          class="slider-input"
          :value="canvasAlpha"
          @input="onAlpha(setCanvasAlpha, $event)"
         aria-label="粒子画布强度"/>
        <div class="slider-hints">
          <span>透出背景</span>
          <span>满强度</span>
        </div>
      </div>

      <div class="slider-group">
        <label class="slider-label">
          <span>环境辉光</span>
          <span class="slider-value">{{ ambientGlowAlpha }}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          class="slider-input"
          :value="ambientGlowAlpha"
          @input="onAlpha(setAmbientGlowAlpha, $event)"
         aria-label="环境辉光"/>
        <div class="slider-hints">
          <span>暗</span>
          <span>亮</span>
        </div>
      </div>

      <div class="slider-group">
        <label class="slider-label">
          <span>环境颗粒</span>
          <span class="slider-value">{{ ambientGrainAlpha }}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          class="slider-input"
          :value="ambientGrainAlpha"
          @input="onAlpha(setAmbientGrainAlpha, $event)"
         aria-label="环境颗粒"/>
        <div class="slider-hints">
          <span>无</span>
          <span>明显</span>
        </div>
      </div>

      <div class="slider-group">
        <label class="slider-label">
          <span>漂浮微尘</span>
          <span class="slider-value">{{ ambientDustAlpha }}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          class="slider-input"
          :value="ambientDustAlpha"
          @input="onAlpha(setAmbientDustAlpha, $event)"
         aria-label="漂浮微尘"/>
        <div class="slider-hints">
          <span>无</span>
          <span>浓郁</span>
        </div>
      </div>

      <div class="slider-group">
        <label class="slider-label">
          <span>背景强度</span>
          <span class="slider-value">{{ appBgAlpha }}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          class="slider-input"
          :value="appBgAlpha"
          @input="onAlpha(setAppBgAlpha, $event)"
         aria-label="背景强度"/>
        <div class="slider-hints">
          <span>隐去</span>
          <span>实底</span>
        </div>
      </div>

      <!-- 对话框形态 + 结晶风格（宪法第二条超级自定义 · 多选择可切换，保留全部选项） -->
      <div class="seg-row">
        <span class="seg-label">对话框形态</span>
        <div class="seg">
          <button
            v-for="opt in dialogueShapeOptions"
            :key="opt.value"
            type="button"
            :class="['seg-btn', 'hf-press', { active: dialogueShape === opt.value }]"
            @click="setDialogueShape(opt.value)"
          >{{ opt.label }}</button>
        </div>
      </div>
      <p class="field-desc seg-desc">镜我对话气泡外形，告别方盒：对话泡 / 有机斑团 / 弧顶卡 / 极简胶囊。</p>

      <div class="seg-row">
        <span class="seg-label">结晶风格</span>
        <div class="seg">
          <button
            v-for="opt in crystalStyleOptions"
            :key="opt.value"
            type="button"
            :class="['seg-btn', 'hf-press', { active: crystalStyle === opt.value }]"
            @click="setCrystalStyle(opt.value)"
          >{{ opt.label }}</button>
        </div>
      </div>
      <p class="field-desc seg-desc">专注结晶渲染形态：真实切面宝石 / 玻璃光球 / 极简线晶 / 极光棱镜。</p>

      <div class="seg-row">
        <span class="seg-label">收纳空间动效</span>
        <div class="seg">
          <button type="button" :class="['seg-btn', 'hf-press', { active: deskEnterAnim }]"
            @click="setDeskEnterAnim(!deskEnterAnim)">{{ deskEnterAnim ? '开' : '关' }}</button>
        </div>
      </div>
      <p class="field-desc seg-desc">进入桌面收纳空间时的光晕与图标入场动效；默认关闭，系统「减少动态效果」开启时自动禁用。</p>

      <div class="seg-row">
        <span class="seg-label">小组件时段轮换</span>
        <div class="seg">
          <button type="button" :class="['seg-btn', 'hf-press', { active: widgetPeriodSwap }]"
            @click="setWidgetPeriodSwap(!widgetPeriodSwap)">{{ widgetPeriodSwap ? '开' : '关' }}</button>
        </div>
      </div>
      <p class="field-desc seg-desc">桌面一言卡按时段切换内容（晨间 / 日间 / 傍晚 / 夜间）；默认关闭，保持按日期取一言。</p>
      </div>

      <!-- 瓦片减负（实验性 · 单独开关，默认关闭；用于 A/B 分析移动端瓦片内存超限） -->
      <div class="sub-group" :class="sectionClass('tile')" :data-section="'tile'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('tile')" @keydown.enter="toggleSection('tile')" @keydown.space.prevent="toggleSection('tile')">
          <span class="sub-group__chevron">{{ openSections.tile ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">瓦片减负（实验）</h3>
            <p class="sub-desc">针对移动端 WebView 合成器瓦片内存超限导致的内容不绘制：关闭毛玻璃合成层、停掉装饰画布与无限动画，玻璃面改用实底承托。</p>
          </div>
        </div>

        <div class="seg-row">
          <span class="seg-label">减负档位</span>
          <div class="seg">
            <button
              v-for="opt in tileLiteModeOptions"
              :key="opt.value"
              type="button"
              :class="['seg-btn', 'hf-press', { active: tileLiteMode === opt.value }]"
              :aria-pressed="tileLiteMode === opt.value"
              @click="setTileLiteMode(opt.value)"
            >{{ opt.label }}</button>
          </div>
        </div>
        <p class="field-desc seg-desc">默认「关闭」零行为变化。「分层」只停装饰画布/动画、保留玻璃质感；「全量」再摘毛玻璃合成层、实底托文字（低端 WebView 瓦片超限时用）。档位持久化、随时可切回。</p>

        <div class="slider-group" v-if="tileLiteMode === 'performance'" style="margin-top: var(--hf-s-md)">
          <label class="slider-label">
            <span>背景不透明度</span>
            <span class="slider-value">{{ tileLiteBgAlpha }}%</span>
          </label>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            class="slider-input"
            :value="tileLiteBgAlpha"
            @input="onAlpha(setTileLiteBgAlpha, $event)"
           aria-label="背景不透明度"/>
          <div class="slider-hints">
            <span>透</span>
            <span>实</span>
          </div>
        </div>
        <p v-if="tileLiteMode === 'performance'" class="field-desc seg-desc">数值越高越不透明（默认 85%），用于在去除毛玻璃后保住面板文字对比度。侧栏玻璃为分层渐变、不占瓦片预算，两档均保留通透观感。</p>
      </div>

      <div class="sub-group" :class="sectionClass('chrome')" :data-section="'chrome'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('chrome')" @keydown.enter="toggleSection('chrome')" @keydown.space.prevent="toggleSection('chrome')">
          <span class="sub-group__chevron">{{ openSections.chrome ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">界面显隐</h3>
            <p class="sub-desc">开启后，侧边栏与悬浮按钮（星盘、画布控制、笔记板）在桌面与移动端均会在静止数秒后自动隐藏，移动鼠标或触摸时再现，更专注。</p>
          </div>
        </div>
        <div
          class="toggle-row"
          role="switch"
          :aria-checked="autoHideChrome"
          tabindex="0"
          @click="toggleAutoHide"
          @keydown.enter="toggleAutoHide"
          @keydown.space.prevent="toggleAutoHide"
        >
          <div class="toggle-info">
            <span class="toggle-label">自动隐藏侧边栏与悬浮按钮</span>
            <span class="toggle-desc">默认开启 · 关闭后界面元素常驻显示</span>
          </div>
          <span class="switch" :class="{ on: autoHideChrome }" aria-hidden="true">
            <span class="switch-knob"></span>
          </span>
        </div>

        <div
          class="toggle-row"
          role="switch"
          :aria-checked="androidStatusBarHidden"
          tabindex="0"
          @click="toggleAndroidStatusBar"
          @keydown.enter="toggleAndroidStatusBar"
          @keydown.space.prevent="toggleAndroidStatusBar"
        >
          <div class="toggle-info">
            <span class="toggle-label">安卓隐藏系统状态栏</span>
            <span class="toggle-desc">默认开启 · 进入应用即全屏沉浸；关闭后恢复系统状态栏（桌面/Web 不受影响）</span>
          </div>
          <span class="switch" :class="{ on: androidStatusBarHidden }" aria-hidden="true">
            <span class="switch-knob"></span>
          </span>
        </div>

        <div
          class="toggle-row"
          role="switch"
          :aria-checked="advisorFloatOn"
          tabindex="0"
          @click="toggleAdvisorFloat"
          @keydown.enter="toggleAdvisorFloat"
          @keydown.space.prevent="toggleAdvisorFloat"
        >
          <div class="toggle-info">
            <span class="toggle-label">幕僚悬浮球（桌面 / 安卓）</span>
            <span class="toggle-desc">默认关闭 · 桌面端升起独立置顶窗（全屏时自动隐身）；安卓端需授权「显示在其他应用上层」，退出应用仍常驻，点击可唤回</span>
          </div>
          <span class="switch" :class="{ on: advisorFloatOn }" aria-hidden="true">
            <span class="switch-knob"></span>
          </span>
        </div>

        <!-- 下拉快捷开关（Quick Settings Tile）：对标 DeepSeek Android Tile -->
        <div class="toggle-row quick-tile-row">
          <div class="toggle-info">
            <span class="toggle-label">安卓下拉快捷开关</span>
            <span class="toggle-desc">把「心流 · 今日心锚」加到系统控制中心，下拉一点直达；不联网、不常驻</span>
          </div>
          <button type="button" class="bg-btn" @click="onAddQuickTile">添加</button>
        </div>
        <p v-if="quickTileHint" class="toggle-desc quick-tile-hint">{{ quickTileHint }}</p>

        <div
          class="toggle-row"
          role="switch"
          :aria-checked="androidFloatPortrait"
          tabindex="0"
          @click="toggleAndroidFloatPortrait"
          @keydown.enter="toggleAndroidFloatPortrait"
          @keydown.space.prevent="toggleAndroidFloatPortrait"
        >
          <div class="toggle-info">
            <span class="toggle-label">安卓悬浮球默认用林晓满立绘</span>
            <span class="toggle-desc">默认开启 · 关闭后悬浮球沿用载体几何形态；用户自定义导入图始终优先</span>
          </div>
          <span class="switch" :class="{ on: androidFloatPortrait }" aria-hidden="true">
            <span class="switch-knob"></span>
          </span>
        </div>

        <div
          class="toggle-row"
          role="switch"
          :aria-checked="persistentHudOn"
          tabindex="0"
          @click="togglePersistentHud"
          @keydown.enter="togglePersistentHud"
          @keydown.space.prevent="togglePersistentHud"
        >
          <div class="toggle-info">
            <span class="toggle-label">常驻状态条</span>
            <span class="toggle-desc">默认关闭 · 桌面小组件窗与安卓悬浮球同步显示专注倒计时 / 今日心锚 / 情绪三行状态，仅本地呈现</span>
          </div>
          <span class="switch" :class="{ on: persistentHudOn }" aria-hidden="true">
            <span class="switch-knob"></span>
          </span>
        </div>

        <div
          class="toggle-row"
          role="switch"
          :aria-checked="immersiveHint"
          tabindex="0"
          @click="toggleImmersiveHint"
          @keydown.enter="toggleImmersiveHint"
          @keydown.space.prevent="toggleImmersiveHint"
        >
          <div class="toggle-info">
            <span class="toggle-label">首次沉浸提示</span>
            <span class="toggle-desc">默认开启 · 第一次自动隐藏时提示「移动鼠标唤出导航」，只提示一次</span>
          </div>
          <span class="switch" :class="{ on: immersiveHint }" aria-hidden="true">
            <span class="switch-knob"></span>
          </span>
        </div>

        <div class="slider-group" style="margin-top: var(--hf-s-lg)">
          <label class="slider-label">
            <span>空闲隐藏时长</span>
            <span class="slider-value">{{ (autoHideDelay / 1000).toFixed(1) }}s</span>
          </label>
          <input
            type="range"
            min="1000"
            max="10000"
            step="500"
            class="slider-input"
            :value="autoHideDelay"
            @input="onAutoHideDelay"
           aria-label="空闲隐藏时长"/>
          <div class="slider-hints">
            <span>快 1.0s</span>
            <span>慢 10.0s</span>
          </div>
        </div>
      </div>

      <div class="sub-group" :class="sectionClass('sidebar')" :data-section="'sidebar'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('sidebar')" @keydown.enter="toggleSection('sidebar')" @keydown.space.prevent="toggleSection('sidebar')">
          <span class="sub-group__chevron">{{ openSections.sidebar ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">侧边栏</h3>
            <p class="sub-desc">自定义导航侧栏的宽度、背景质感、默认状态与密度。</p>
          </div>
        </div>

        <div class="seg-row">
          <span class="seg-label">宽度</span>
          <div class="seg">
            <button
              v-for="w in sidebarWidthOptions"
              :key="w"
              type="button"
              :class="['seg-btn', 'hf-press', { active: sidebarWidth === w }]"
              @click="setSidebarWidth(w)"
            >{{ w }}</button>
          </div>
        </div>

        <div
          class="toggle-row"
          role="switch"
          :aria-checked="sidebarBgMode === 'glass'"
          tabindex="0"
          @click="toggleSidebarBgMode"
          @keydown.enter="toggleSidebarBgMode"
          @keydown.space.prevent="toggleSidebarBgMode"
        >
          <div class="toggle-info">
            <span class="toggle-label">毛玻璃通透背景</span>
            <span class="toggle-desc">关闭为独立深色实底；开启后侧栏变透明，露出全局背景</span>
          </div>
          <span class="switch" :class="{ on: sidebarBgMode === 'glass' }" aria-hidden="true">
            <span class="switch-knob"></span>
          </span>
        </div>

        <div class="toggle-row" style="margin-top: var(--hf-s-md)">
          <div class="toggle-info">
            <span class="toggle-label">收起形态</span>
            <span class="toggle-desc">≡ 收起时的形态：默认完全隐藏；可选图标栏常驻（悬停浮标 / 悬停展开 / 始终文字）或三态循环。仅桌面端生效</span>
          </div>
        </div>
        <div class="seg" style="margin-top: var(--hf-s-sm); flex-wrap: wrap">
          <button
            v-for="m in sidebarCollapseModeOptions"
            :key="m.value"
            type="button"
            :class="['seg-btn', 'hf-press', { active: sidebarCollapseMode === m.value }]"
            @click="setSidebarCollapseMode(m.value)"
          >{{ m.label }}</button>
        </div>

        <div class="slider-group" v-if="sidebarBgMode === 'glass'" style="margin-top: var(--hf-s-md)">
          <label class="slider-label">
            <span>叠加倍率</span>
            <span class="slider-value">{{ sidebarGlass }}%</span>
          </label>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            class="slider-input"
            :value="sidebarGlass"
            @input="onSidebarGlass"
           aria-label="叠加倍率"/>
          <div class="slider-hints">
            <span>淡</span>
            <span>浓</span>
          </div>
        </div>

        <div
          class="toggle-row"
          role="switch"
          :aria-checked="sidebarDefaultCollapsed"
          tabindex="0"
          @click="toggleSidebarDefaultCollapsed"
          @keydown.enter="toggleSidebarDefaultCollapsed"
          @keydown.space.prevent="toggleSidebarDefaultCollapsed"
        >
          <div class="toggle-info">
            <span class="toggle-label">启动即进入沉浸</span>
            <span class="toggle-desc">开启后桌面端启动默认收起侧栏（自动隐藏）；关闭则启动即展开</span>
          </div>
          <span class="switch" :class="{ on: sidebarDefaultCollapsed }" aria-hidden="true">
            <span class="switch-knob"></span>
          </span>
        </div>

        <div class="seg-row">
          <span class="seg-label">密度</span>
          <div class="seg">
            <button
              v-for="d in sidebarDensityOptions"
              :key="d.value"
              type="button"
              :class="['seg-btn', 'hf-press', { active: sidebarDensity === d.value }]"
              @click="setSidebarDensity(d.value)"
            >{{ d.label }}</button>
          </div>
        </div>

        <!-- 侧栏边框（超级自定义）：总开关 → 色调 / 粗细 / 圆角 -->
        <div
          class="toggle-row"
          role="switch"
          :aria-checked="sidebarBorderEnabled"
          tabindex="0"
          style="margin-top: var(--hf-s-md)"
          @click="toggleSidebarBorderEnabled"
          @keydown.enter="toggleSidebarBorderEnabled"
          @keydown.space.prevent="toggleSidebarBorderEnabled"
        >
          <div class="toggle-info">
            <span class="toggle-label">显示侧栏边框</span>
            <span class="toggle-desc">关闭后边框与右缘光条一并隐藏，侧栏呈无轮廓悬浮质感</span>
          </div>
          <span class="switch" :class="{ on: sidebarBorderEnabled }" aria-hidden="true">
            <span class="switch-knob"></span>
          </span>
        </div>

        <template v-if="sidebarBorderEnabled">
          <div class="seg-row">
            <span class="seg-label">边框色调</span>
            <div class="seg" style="flex-wrap: wrap">
              <button
                v-for="t in sidebarBorderToneOptions"
                :key="t.value"
                type="button"
                :class="['seg-btn', 'hf-press', { active: sidebarBorderTone === t.value }]"
                @click="setSidebarBorderTone(t.value)"
              >{{ t.label }}</button>
            </div>
          </div>
          <div class="seg-row">
            <span class="seg-label">边框粗细</span>
            <div class="seg">
              <button
                v-for="w in sidebarBorderWidthOptions"
                :key="w"
                type="button"
                :class="['seg-btn', 'hf-press', { active: sidebarBorderWidth === w }]"
                @click="setSidebarBorderWidth(w)"
              >{{ w }}px</button>
            </div>
          </div>
          <div class="seg-row">
            <span class="seg-label">吸附圆角</span>
            <div class="seg">
              <button
                v-for="r in sidebarBorderRadiusOptions"
                :key="r"
                type="button"
                :class="['seg-btn', 'hf-press', { active: sidebarBorderRadius === r }]"
                @click="setSidebarBorderRadius(r)"
              >{{ r }}px</button>
            </div>
          </div>
        </template>

        <!-- 边缘悬停唤出（默认关闭 → 零行为变化） -->
        <div
          class="toggle-row"
          role="switch"
          :aria-checked="sidebarEdgePeek"
          tabindex="0"
          style="margin-top: var(--hf-s-md)"
          @click="toggleSidebarEdgePeek"
          @keydown.enter="toggleSidebarEdgePeek"
          @keydown.space.prevent="toggleSidebarEdgePeek"
        >
          <div class="toggle-info">
            <span class="toggle-label">边缘悬停唤出侧栏</span>
            <span class="toggle-desc">开启后侧栏空闲贴边隐藏，鼠标移到所贴的边才滑出；关闭时任意鼠标移动都会唤出</span>
          </div>
          <span class="switch" :class="{ on: sidebarEdgePeek }" aria-hidden="true">
            <span class="switch-knob"></span>
          </span>
        </div>
      </div>

      <div class="sub-group" :class="sectionClass('edgebar')" :data-section="'edgebar'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('edgebar')" @keydown.enter="toggleSection('edgebar')" @keydown.space.prevent="toggleSection('edgebar')">
          <span class="sub-group__chevron">{{ openSections.edgebar ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">悬浮浮岛通透度</h3>
            <p class="sub-desc">底部悬浮双浮岛的玻璃通透度，受全局「琉璃通透度」统管。</p>
          </div>
        </div>
        <div class="slider-group">
          <label class="slider-label">
            <span>浮岛不透明度</span>
            <span class="slider-value">{{ edgeBarAlpha }}%</span>
          </label>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            class="slider-input"
            :value="edgeBarAlpha"
            @input="onEdgeBarAlpha"
           aria-label="浮岛不透明度"/>
          <div class="slider-hints">
            <span>透明</span>
            <span>实底</span>
          </div>
        </div>

        <div class="edge-bar-preview" aria-hidden="true">
          <div class="edge-bar-preview__scene">
            <div
              class="edge-bar-preview__bar edge-bar-preview__bar--top"
              :style="{ background: 'rgba(var(--bg-primary-rgb), ' + (edgeBarAlpha / 100) + ')' }"
            >
              <span class="edge-bar-preview__tag">左浮岛</span>
            </div>
            <div class="edge-bar-preview__content">
              <span>示例内容 · 背景从这里透出</span>
            </div>
            <div
              class="edge-bar-preview__bar edge-bar-preview__bar--bottom"
              :style="{ background: 'rgba(var(--bg-primary-rgb), ' + (edgeBarAlpha / 100) + ')' }"
            >
              <span class="edge-bar-preview__tag">右浮岛</span>
            </div>
          </div>
        </div>
      </div>

      <div class="sub-group" :class="sectionClass('astrolabe')" :data-section="'astrolabe'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('astrolabe')" @keydown.enter="toggleSection('astrolabe')" @keydown.space.prevent="toggleSection('astrolabe')">
          <span class="sub-group__chevron">{{ openSections.astrolabe ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">星图主题</h3>
            <p class="sub-desc">自定义天星盘的背景配色与搜索栏造型，仅作用于星图，本地保存。</p>
          </div>
        </div>

        <!-- 背景星图方案 -->
        <div class="theme-grid">
          <button
            v-for="s in astrolabeSchemes"
            :key="s.value"
            type="button"
            class="theme-chip hf-press"
            :class="{ 'theme-chip--active': astrolabeTheme.scheme === s.value }"
            :style="{ '--chip-accent': s.color }"
            @click="setAstrolabeScheme(s.value)"
          >
            <span class="theme-chip__dot" :style="{ background: s.color }" />
            <span class="theme-chip__label">{{ s.label }}</span>
          </button>
        </div>

        <!-- 搜索栏造型 -->
        <div class="seg-row">
          <span class="seg-label">搜索栏造型</span>
          <div class="seg">
            <button
              v-for="st in astrolabeSearchStyles"
              :key="st.value"
              type="button"
              :class="['seg-btn', 'hf-press', { active: astrolabeTheme.search === st.value }]"
              @click="setAstrolabeSearchStyle(st.value)"
            >{{ st.label }}</button>
          </div>
        </div>

        <div class="astrolabe-theme-reset">
          <button class="bg-btn bg-btn--ghost" type="button" @click="resetAstrolabeTheme">恢复默认</button>
        </div>
      </div>

      <!-- 应用图标（自定义房间图标 + 电脑端 exe 图标向导） -->
      <div class="sub-group" :class="sectionClass('appicon')" :data-section="'appicon'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('appicon')" @keydown.enter="toggleSection('appicon')" @keydown.space.prevent="toggleSection('appicon')">
          <span class="sub-group__chevron">{{ openSections.appicon ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">应用品牌</h3>
            <p class="sub-desc">自定义 app 品牌名 / 标语 / 图标（侧栏徽标 / favicon）与房间图标；电脑端窗口图标为构建期资源，见向导。</p>
          </div>
        </div>

        <div class="rm-detail-field">
          <label class="rm-detail-label">应用品牌图标（app 自身 logo）</label>
          <IconPicker :model-value="appBrandIcon" :label="appBrandName || '心流工坊'" @change="onAppBrandIconChange" />
        </div>

        <div class="rm-detail-field">
          <label class="rm-detail-label" for="brand-name">应用品牌名</label>
          <input
            id="brand-name"
            class="brand-text-input"
            type="text"
            maxlength="24"
            placeholder="心流工坊"
            :value="appBrandName"
            @change="onAppBrandNameChange"
            aria-label="应用品牌名"/>
          <p class="sub-desc">留空恢复默认「心流工坊」；实时同步侧栏品牌与窗口标题。</p>
        </div>

        <div class="rm-detail-field">
          <label class="rm-detail-label" for="brand-slogan">品牌标语</label>
          <input
            id="brand-slogan"
            class="brand-text-input"
            type="text"
            maxlength="48"
            placeholder="深夜食堂 · 灯一直亮着"
            :value="appBrandSlogan"
            @change="onAppBrandSloganChange"
            aria-label="品牌标语"/>
          <p class="sub-desc">留空恢复默认标语；仅存本机，不联网。</p>
        </div>

        <div class="rm-detail-field">
          <label class="rm-detail-label">电脑端图标（窗口 / 任务栏 / 桌面快捷方式）</label>
          <DesktopIconWizard />
        </div>
      </div>

      <!-- 桌面小组件（系统级 widget 的「选组件/排布」编辑面；首页不再渲染，见 /widgets） -->
      <div class="sub-group" :class="sectionClass('widget')" :data-section="'widget'">
        <div class="sub-group__head" role="button" tabindex="0" @click="toggleSection('widget')" @keydown.enter="toggleSection('widget')" @keydown.space.prevent="toggleSection('widget')">
          <span class="sub-group__chevron">{{ openSections.widget ? '▼' : '▶' }}</span>
          <div class="sub-group__heading">
            <h3 class="sub-title">桌面小组件</h3>
            <p class="sub-desc">配置安卓桌面 / 电脑桌面的系统级小组件（番茄钟、心锚、四象限等）；此处仅作编辑面，常驻展示发生在系统桌面。</p>
          </div>
        </div>

        <div class="widget-entry">
          <p class="sub-desc">在系统桌面添加的小组件，内容由这里统一编排并实时同步到安卓原生 widget 与 Tauri 置顶浮窗。</p>
          <button class="bg-btn" type="button" @click="goWidgets">打开小组件管理</button>
        </div>

        <!-- 手机桌面小组件配色：三级覆盖 L1 全局主题 → L2 部件主题 → L3 此处独立 -->
        <div class="native-widget-theme">
          <p class="sub-desc">手机桌面小组件配色默认跟随全局主题；在「小组件管理」里改部件强调色会覆盖它；此处可再单独指定（最高优先级）。正文色按背景亮度自动推导，保证可读。</p>
          <div class="seg-row">
            <span class="seg-label">小组件背景</span>
            <div class="seg" style="flex-wrap: wrap">
              <button
                v-for="b in nativeWidgetBgPresets"
                :key="b.value"
                type="button"
                :class="['seg-btn', 'hf-press', { active: nativeWidgetPatch.bg === b.value }]"
                @click="setNativeWidgetTheme({ bg: b.value })"
              ><span class="native-swatch" :style="{ background: b.value }"></span>{{ b.label }}</button>
            </div>
          </div>
          <div class="seg-row">
            <span class="seg-label">小组件强调</span>
            <div class="seg" style="flex-wrap: wrap">
              <button
                v-for="a in nativeWidgetAccentPresets"
                :key="a.id"
                type="button"
                :class="['seg-btn', 'hf-press', { active: nativeWidgetPatch.accent === a.value }]"
                @click="setNativeWidgetTheme({ accent: a.value })"
              ><span class="native-swatch" :style="{ background: a.value }"></span>{{ a.label }}</button>
            </div>
          </div>
          <div class="seg-row">
            <span class="seg-label">卡片透明</span>
            <input
              class="seg-range"
              type="range"
              min="0.4"
              max="1"
              step="0.02"
              :value="nativeWidgetPatch.alpha ?? 0.74"
              aria-label="桌面小组件卡片不透明度"
              @input="onNativeWidgetAlpha"
            />
            <span class="seg-value">{{ Math.round((nativeWidgetPatch.alpha ?? 0.74) * 100) }}%</span>
          </div>
          <p class="sub-desc">默认 74%：让自定义壁纸透出，又保住文字对比度；拉到 100% 即恢复实底。</p>
          <button class="bg-btn" type="button" @click="resetNativeWidgetTheme">重置为跟随主题</button>
        </div>
      </div>

      <!-- 专注花园 · 植物自定义（独立面板，自带 KV 开关；不占 sub-group 配额） -->
      <GardenPlantPanel />

      <!-- 专注圆满 · 水墨庆祝层（独立面板，自带 KV 开关；不占 sub-group 配额） -->
      <FocusCelebrationPanel />

      <!-- 迹 · 自我演化记忆（总闸 + 三件打散能力；不占 sub-group 配额） -->
      <TraceModePanel />

      <!-- 性能调试（超级自定义 · 默认关闭：关闭时零 DOM、零采样） -->
      <PerfDebugPanel />

      <!-- 工具与数据：大卡片内嵌可横向滑动的小堆叠卡片（移动端），桌面端双列紧凑卡片。
           把原纵向长列收成左右滑动卡片，点胶囊三角展开当前卡；只保留一张展开，减少纵向滚屏。 -->
      <div class="settings-deck" data-test="settings-deck" :class="{ 'is-expanded': !!deckActiveKey, 'is-search-empty': !visibleDeck }">
        <div class="settings-deck__head">
          <div>
            <h3 class="settings-deck__title">工具与数据</h3>
            <p class="settings-deck__hint settings-deck__hint--mobile">左右滑动切换卡片 · 点三角展开</p>
            <p class="settings-deck__hint settings-deck__hint--desktop">点三角展开卡片 · 双列紧凑排布</p>
          </div>
          <span class="settings-deck__count" data-test="settings-deck-count" aria-live="polite">{{ deckIndex + 1 }} / {{ DECK_CARDS.length }}</span>
        </div>

        <div ref="deckTrackRef" class="settings-deck__track" data-test="settings-deck-track" @scroll.passive="onDeckScroll">
          <!-- 数据整理（data:cleanup · 仅宪法显式启用后出现入口） -->
          <article
            class="settings-deck__card settings-deck__card--panel"
            :class="{ 'is-open': deckOpenPanel === 'cleanup', 'is-current': deckIndex === 0 }"
            data-deck-card="cleanup"
            @click="onDeckPanelClick('cleanup')"
          >
            <button
              type="button"
              class="deck-tri"
              data-test="deck-tri-cleanup"
              :aria-expanded="deckOpenPanel === 'cleanup'"
              :aria-label="deckOpenPanel === 'cleanup' ? '收起整理旧数据' : '展开整理旧数据'"
              @click.stop="toggleDeckPanel('cleanup')"
            ><span class="deck-tri__icon" aria-hidden="true">{{ deckOpenPanel === 'cleanup' ? '▼' : '▶' }}</span></button>
            <div class="settings-deck__panel-content"><DataCleanupPanel /></div>
          </article>

          <!-- 同步中心（INCR-251 补挂载孤儿组件：多端同步 · 冲突协调 · 快照备份） -->
          <article
            class="settings-deck__card settings-deck__card--panel"
            :class="{ 'is-open': deckOpenPanel === 'sync', 'is-current': deckIndex === 1 }"
            data-deck-card="sync"
            @click="onDeckPanelClick('sync')"
          >
            <button
              type="button"
              class="deck-tri"
              data-test="deck-tri-sync"
              :aria-expanded="deckOpenPanel === 'sync'"
              :aria-label="deckOpenPanel === 'sync' ? '收起同步中心' : '展开同步中心'"
              @click.stop="toggleDeckPanel('sync')"
            ><span class="deck-tri__icon" aria-hidden="true">{{ deckOpenPanel === 'sync' ? '▼' : '▶' }}</span></button>
            <div class="settings-deck__panel-content"><SyncCenterPanel /></div>
          </article>

          <!-- A/B 测试（开发者工具，自包含，INCR-178） -->
          <article
            class="settings-deck__card settings-deck__card--panel"
            :class="{ 'is-open': deckOpenPanel === 'ab', 'is-current': deckIndex === 2 }"
            data-deck-card="ab"
            @click="onDeckPanelClick('ab')"
          >
            <button
              type="button"
              class="deck-tri"
              data-test="deck-tri-ab"
              :aria-expanded="deckOpenPanel === 'ab'"
              :aria-label="deckOpenPanel === 'ab' ? '收起 A/B 测试' : '展开 A/B 测试'"
              @click.stop="toggleDeckPanel('ab')"
            ><span class="deck-tri__icon" aria-hidden="true">{{ deckOpenPanel === 'ab' ? '▼' : '▶' }}</span></button>
            <div class="settings-deck__panel-content"><ABTestPanel /></div>
          </article>

          <!-- 语言设置（INCR-259 补挂载孤儿组件：界面语言 · 翻译状态） -->
          <article
            class="settings-deck__card settings-deck__card--panel"
            :class="{ 'is-open': deckOpenPanel === 'language', 'is-current': deckIndex === 3 }"
            data-deck-card="language"
            @click="onDeckPanelClick('language')"
          >
            <button
              type="button"
              class="deck-tri"
              data-test="deck-tri-language"
              :aria-expanded="deckOpenPanel === 'language'"
              :aria-label="deckOpenPanel === 'language' ? '收起语言设置' : '展开语言设置'"
              @click.stop="toggleDeckPanel('language')"
            ><span class="deck-tri__icon" aria-hidden="true">{{ deckOpenPanel === 'language' ? '▼' : '▶' }}</span></button>
            <div class="settings-deck__panel-content"><LanguageSettingsPanel /></div>
          </article>

          <!-- H17 配置备份/恢复（独立于数据备份，覆盖 theme/background/gestures/compliance 等用户偏好） -->
          <div
            class="sub-group settings-deck__card settings-deck__card--sub"
            :class="[sectionClass('cfgbackup'), { 'is-current': deckIndex === 4 }]"
            data-section="cfgbackup"
            data-deck-card="cfgbackup"
          >
            <div class="sub-group__head" role="button" tabindex="0" @click="onDeckSubToggle('cfgbackup')" @keydown.enter="onDeckSubToggle('cfgbackup')" @keydown.space.prevent="onDeckSubToggle('cfgbackup')">
              <span class="sub-group__chevron" aria-hidden="true">{{ openSections.cfgbackup ? '▼' : '▶' }}</span>
              <div class="sub-group__heading">
                <h3 class="sub-title">⚙️ 配置备份与恢复</h3>
                <p class="sub-desc">导出/导入用户偏好（主题/背景/手势/合规开关等），独立于数据备份。</p>
              </div>
            </div>
            <div class="sub-group__body">
              <div class="cfgbackup-actions">
                <button class="btn btn--ghost" @click="cfgExport" :disabled="cfgLoading === 'export'">
                  {{ cfgLoading === 'export' ? '导出中…' : '📤 导出配置为 JSON' }}
                </button>
                <button class="btn btn--ghost" @click="cfgImport" :disabled="cfgLoading === 'import'">
                  {{ cfgLoading === 'import' ? '导入中…' : '📥 从 JSON 导入配置' }}
                </button>
              </div>
              <span v-if="cfgMsg" class="cfgbackup-msg" :class="cfgMsgType">{{ cfgMsg }}</span>
            </div>
          </div>

          <!-- 正向反馈（超级自定义 · 默认关闭的例外）：不渲染/不计时/不写额外 KV，直到用户主动开启 -->
          <div
            class="sub-group settings-deck__card settings-deck__card--sub"
            :class="[sectionClass('feedback'), { 'is-current': deckIndex === 5 }]"
            :data-section="'feedback'"
            data-deck-card="feedback"
          >
            <div class="sub-group__head" role="button" tabindex="0" @click="onDeckSubToggle('feedback')" @keydown.enter="onDeckSubToggle('feedback')" @keydown.space.prevent="onDeckSubToggle('feedback')">
              <span class="sub-group__chevron" aria-hidden="true">{{ openSections.feedback ? '▼' : '▶' }}</span>
              <div class="sub-group__heading">
                <h3 class="sub-title">正向反馈</h3>
                <p class="sub-desc">可选的 if-then 奖励契约与完成时轻庆祝；默认关闭，不排行、不催促、不联网。</p>
              </div>
            </div>
            <div class="sub-group__body">
              <div
                class="toggle-row"
                role="switch"
                :aria-checked="positiveFeedbackEnabled"
                tabindex="0"
                @click="setPositiveFeedbackEnabled(!positiveFeedbackEnabled)"
                @keydown.enter="setPositiveFeedbackEnabled(!positiveFeedbackEnabled)"
                @keydown.space.prevent="setPositiveFeedbackEnabled(!positiveFeedbackEnabled)"
              >
                <div class="toggle-info">
                  <span class="toggle-label">开启正向反馈</span>
                  <span class="toggle-desc">{{ positiveFeedbackEnabled ? '已开启：奖励契约与完成微反馈仅在本机生效' : '默认关闭：不渲染反馈 UI、不写入额外数据' }}</span>
                </div>
                <span class="switch" :class="{ on: positiveFeedbackEnabled }" aria-hidden="true">
                  <span class="switch-knob"></span>
                </span>
              </div>
              <!-- 功能主体仅在开启时挂载：关闭时零 DOM / 零 timer / 零 CSS 注入 -->
              <PositiveFeedbackPanel v-if="positiveFeedbackEnabled" />
            </div>
          </div>

          <!-- 首次体验引导（超级自定义 · 默认关闭）：开启后首次进首页弹一次，可跳过/可勾选增强；跳过不开任何东西 -->
          <div
            class="sub-group settings-deck__card settings-deck__card--sub"
            :class="[sectionClass('onboarding'), { 'is-current': deckIndex === 6 }]"
            :data-section="'onboarding'"
            data-deck-card="onboarding"
          >
            <div class="sub-group__head" role="button" tabindex="0" @click="onDeckSubToggle('onboarding')" @keydown.enter="onDeckSubToggle('onboarding')" @keydown.space.prevent="onDeckSubToggle('onboarding')">
              <span class="sub-group__chevron" aria-hidden="true">{{ openSections.onboarding ? '▼' : '▶' }}</span>
              <div class="sub-group__heading">
                <h3 class="sub-title">首次引导</h3>
                <p class="sub-desc">开启后首次进首页弹一次轻引导，可勾选想用的增强；跳过不开任何东西，只看一次不打扰。</p>
              </div>
            </div>
            <div class="sub-group__body">
              <div
                class="toggle-row"
                role="switch"
                :aria-checked="onboardingEnabled"
                tabindex="0"
                data-testid="settings-onboarding-toggle"
                @click="onboarding.setEnabled(!onboardingEnabled)"
                @keydown.enter="onboarding.setEnabled(!onboardingEnabled)"
                @keydown.space.prevent="onboarding.setEnabled(!onboardingEnabled)"
              >
                <div class="toggle-info">
                  <span class="toggle-label">开启首次体验引导</span>
                  <span class="toggle-desc">{{ onboardingEnabled ? '已开启：下次进首页弹一次；重新开启可再看一次' : '默认关闭：首页不弹任何引导' }}</span>
                </div>
                <span class="switch" :class="{ on: onboardingEnabled }" aria-hidden="true">
                  <span class="switch-knob"></span>
                </span>
              </div>
              <button
                v-if="onboardingEnabled"
                class="btn btn--ghost"
                type="button"
                data-testid="settings-onboarding-reset"
                @click="onboarding.resetShown()"
              >重新看一次引导</button>
            </div>
          </div>
        </div>

        <div class="settings-deck__dots" aria-hidden="true">
          <span
            v-for="(key, i) in DECK_CARDS"
            :key="key"
            class="settings-deck__dot"
            :class="{ 'is-active': i === deckIndex }"
          ></span>
        </div>
      </div>
    </div>
    </div>
    </div>

    <!-- 房间外观常驻面板：由排版快捷区按钮打开，与全局壳层共享同一本地 KV 单例 -->
    <RoomAppearancePopover v-if="!activeEmbedded && roomAppearanceOpen" v-model:open="roomAppearanceOpen" />
  </div>
</template>

<script lang="ts">
// 分组导航真源：放普通 script 块导出，供单元测试派生分组数与索引。
// <script setup>
// import UiIcon from '../components/ui/UiIcon.vue' 内的顶层绑定虽可在同 SFC 内引用，但无法被外部 import，
// 放这里才能让测试断言 DOM 数量 === NAV_ITEMS.length（防止新增分组时测试静默腐烂）。
export const SETTINGS_NAV_ITEMS = [
  { key: 'bg', label: '背景介质', category: '外观与氛围' },
  { key: 'roombg', label: '房间背景', category: '外观与氛围' },
  { key: 'aura', label: '氛围主题', category: '外观与氛围' },
  { key: 'font', label: '字体', category: '外观与氛围' },
  { key: 'taxonomy', label: '侧栏分类', category: '布局与房间' },
  { key: 'rooms', label: '房间设置', category: '布局与房间' },
  { key: 'operation', label: '三级操作模式', category: '交互与界面' },
  { key: 'gesture', label: '手势映射', category: '交互与界面' },
  { key: 'anim', label: '界面动画', category: '交互与界面' },
  { key: 'visual', label: '视觉强度', category: '交互与界面' },
  { key: 'tile', label: '瓦片减负', category: '交互与界面' },
  { key: 'chrome', label: '界面显隐', category: '交互与界面' },
  { key: 'sidebar', label: '侧边栏', category: '交互与界面' },
  { key: 'edgebar', label: '上下边栏', category: '交互与界面' },
  { key: 'astrolabe', label: '星图主题', category: '主题与品牌' },
  { key: 'appicon', label: '应用图标', category: '主题与品牌' },
  { key: 'widget', label: '桌面小组件', category: '主题与品牌' },
  { key: 'cfgbackup', label: '配置备份', category: '数据与引导' },
  { key: 'feedback', label: '正向反馈', category: '数据与引导' },
  { key: 'onboarding', label: '首次引导', category: '数据与引导' },
] as const
</script>

<script setup lang="ts">
import { ref, computed, watch, nextTick, defineAsyncComponent, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { getKV, setKV } from '../engine/storage/kv'
import { useConfig } from '../resonance/bridges/config'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useAppearance, PRESET_CARD_LAYOUT_OPTIONS } from '../modules/customization/useAppearance'
import { useSettingsBackground } from '../modules/settings/use-settings-background'
import BackgroundSlideshowPanel from '../components/BackgroundSlideshowPanel.vue'
import { useSettingsRoomBackground } from '../modules/settings/use-settings-room-background'
import { useSettingsTaxonomy } from '../modules/settings/use-settings-taxonomy'
import { useSettingsNavigation } from '../modules/settings/use-settings-navigation'
import { useRoomStyle } from '../modules/customization/useRoomStyle'
import { getAllRooms } from '../engine/room-graph'
import GradientEditor from '../components/GradientEditor.vue'
import { useAstrolabeTheme, ASTROLABE_SCHEMES, ASTROLABE_SEARCH_STYLES } from '../modules/astrolabe/useAstrolabeTheme'
import GestureConfigEditor from '../components/GestureConfigEditor.vue'
import PerfDebugPanel from '../components/PerfDebugPanel.vue'
import DataCleanupPanel from '../components/DataCleanupPanel.vue'
import AlmanacDayCardSettingsPanel from '../components/AlmanacDayCardSettingsPanel.vue'
import AlmanacDisplaySettingsPanel from '../components/AlmanacDisplaySettingsPanel.vue'
import SyncCenterPanel from '../components/SyncCenterPanel.vue'
import ABTestPanel from '../components/ABTestPanel.vue'
import AuraThemePicker from '../modules/aura/AuraThemePicker.vue'
import RoomSettingsPanel from '../components/RoomSettingsPanel.vue'
import LanguageSettingsPanel from '../components/LanguageSettingsPanel.vue'
import PositiveFeedbackPanel from '../components/PositiveFeedbackPanel.vue'
import { useHomeOnboarding } from '../modules/customization/home-onboarding'
import { useSoftGlass } from '../modules/customization/soft-glass'
import { useSceneSkeletonHold } from '../modules/customization/scene-skeleton-hold'
import GardenPlantPanel from '../components/GardenPlantPanel.vue'
import FocusCelebrationPanel from '../components/FocusCelebrationPanel.vue'
import TraceModePanel from '../components/TraceModePanel.vue'
import FontLibraryPanel from '../components/FontLibraryPanel.vue'
import IconPicker from '../components/IconPicker.vue'
import DesktopIconWizard from '../components/DesktopIconWizard.vue'
import RoomHeader from '../components/RoomHeader.vue'
import TtsSettingsPanel from '../components/TtsSettingsPanel.vue'
import RoomAppearancePopover from '../components/RoomAppearancePopover.vue'
import { useConfigStore } from '../stores/config'
import { WIDGET_ACCENT_PRESETS } from '../modules/touchpoints'
import {
  readNativeWidgetPatch,
  writeNativeWidgetPatch,
  clearNativeWidgetPatch,
} from '../modules/desktop-widget/theme'
import { pushWidgetSnapshotNow } from '../modules/desktop-widget/sync'
import { exportConfig, importConfig } from '../composables/useDataBackup'
import { useRoomTaxonomy } from '../modules/room-taxonomy'
import type { GestureAction } from '../modules/gesture/contracts'
import type { GestureType } from '../modules/gesture/types'
import { useSettingsConfigBackup } from '../modules/settings/use-settings-config-backup'
import { useSettingsWidgetTheme } from '../modules/settings/use-settings-widget-theme'
import { useSettingsAppearanceControls, onAlpha } from '../modules/settings/use-settings-appearance-controls'
import { addQuickTile } from '../modules/customization/android-quick-tile'
import { useSettingsVideoPreview } from '../modules/settings/use-settings-video-preview'

const { entranceRef, entranceClass } = useViewEntrance()
const router = useRouter()

// G 批：原 /interaction-config /widgets /room-manager /scene-editor /environment-editor 并入本房间为内嵌视图
// room-manager 承担侧栏可见性控制，入口保留在 hub-nav 第二位。
const route = useRoute()
const EMBEDDED_KEY = 'hf:settings:active-view'
const embeddedViews = [
  { id: 'interaction-config', label: '交互配置', icon: '🖐️', comp: defineAsyncComponent(() => import('./InteractionConfig.vue')) },
  { id: 'room-manager', label: '房间管理', icon: '▦', comp: defineAsyncComponent(() => import('./RoomManager.vue')) },
  { id: 'scene-editor', label: '场景编辑', icon: '🎬', comp: defineAsyncComponent(() => import('./SceneEditor.vue')) },
  { id: 'environment-editor', label: '环境编辑', icon: '🌤', comp: defineAsyncComponent(() => import('./EnvironmentEditor.vue')) },
  { id: 'widgets', label: '小组件', icon: '🧩', comp: defineAsyncComponent(() => import('./WidgetsManage.vue')) },
  // 静读天下借鉴清单 P3：更多格式 / 应用锁 / 书架小组件（全部默认关）
  { id: 'p3-extras', label: '扩展功能', icon: '🔐', comp: defineAsyncComponent(() => import('../components/P3ExtrasPanel.vue')) },
] as const
const isValidEmbedded = (v: unknown): v is string => typeof v === 'string' && embeddedViews.some((x) => x.id === v)
const initEmbedded = (route.query?.view ?? getKV<string>(EMBEDDED_KEY, ''))
const activeEmbedded = ref<string>(isValidEmbedded(initEmbedded) ? initEmbedded : '')
const currentEmbedded = computed(() => embeddedViews.find((x) => x.id === activeEmbedded.value))
function setEmbedded(id: string) {
  activeEmbedded.value = id
  setKV(EMBEDDED_KEY, id)
  const query = { ...(route.query ?? {}) }
  if (id) query.view = id; else delete query.view
  void router.replace({ path: route.path, query })
}
watch(() => route.query?.view, (v) => {
  const next = isValidEmbedded(v) ? v : ''
  if (next !== activeEmbedded.value) activeEmbedded.value = next
})
const configBridge = useConfig()
const { config: configRef } = configBridge

// 应用图标：品牌图标经 pinia config store 持久化，与侧栏品牌徽标/ favicon 同源实时联动
const configStore = useConfigStore()
const appBrandIcon = computed(() => configStore.config.appBrandIcon ?? null)
function onAppBrandIconChange(v: string | null) {
  configStore.updateAppBrandIcon(v)
}
const appBrandName = computed(() => configStore.config.appBrandName ?? '')
const appBrandSlogan = computed(() => configStore.config.appBrandSlogan ?? '')
function onAppBrandNameChange(e: Event) {
  configStore.updateAppBrandName((e.target as HTMLInputElement).value)
}
function onAppBrandSloganChange(e: Event) {
  configStore.updateAppBrandSlogan((e.target as HTMLInputElement).value)
}

// ---- 子分组折叠 + 导航过滤（逻辑见 modules/settings/use-settings-navigation.ts）----
const {
  openSections,
  toggleSection,
  navItems,
  sectionFilter,
  sectionClass,
  activeKey,
  onNavClick,
  goWidgets,
} = useSettingsNavigation(SETTINGS_NAV_ITEMS, router)

// 分区归类：保留 NAV_ITEMS 顺序与索引映射，仅渲染时按 category 插入分类标题；
// 搜索时只显示命中项，并在命中组第一项前显示其分类标题。
const visibleNavItems = computed(() => {
  const kw = sectionFilter.value.trim()
  if (!kw) return navItems
  return navItems.filter((item) => item.label.includes(kw))
})
// 搜索过滤时：若工具堆叠区没有任何命中卡片，整块隐藏但保留子卡 DOM（与分组过滤口径一致）。
const visibleDeck = computed(() => {
  const kw = sectionFilter.value.trim()
  if (!kw) return true
  return navItems.some((item) => DECK_SUB_KEYS.includes(item.key as typeof DECK_SUB_KEYS[number]) && item.label.includes(kw))
})

// ---- 工具与数据：大卡片内嵌可横向滑动的小堆叠卡片 ----
// 移动端一屏只露主卡 + 下一张卡边，左右滑切换，减少纵向长滚动；
// 桌面端改为双列紧凑网格。所有展开控件统一为「已开启」同款胶囊三角。
const DECK_CARDS = ['cleanup', 'sync', 'ab', 'language', 'cfgbackup', 'feedback', 'onboarding'] as const
type DeckCardKey = typeof DECK_CARDS[number]
type DeckPanelKey = 'cleanup' | 'sync' | 'ab' | 'language'
const DECK_SUB_KEYS = ['cfgbackup', 'feedback', 'onboarding'] as const
const deckOpenPanel = ref<DeckPanelKey | null>(null)
const deckTrackRef = ref<HTMLElement | null>(null)
const deckIndex = ref(0)
const deckActiveKey = computed<DeckCardKey | null>(() => (
  deckOpenPanel.value ?? DECK_SUB_KEYS.find((k) => openSections[k]) ?? null
))

function closeOtherDeckSubs(keep?: string) {
  for (const k of DECK_SUB_KEYS) {
    if (k !== keep) openSections[k] = false
  }
}

let deckScrollTimer: ReturnType<typeof setTimeout> | null = null
let deckScrollLockUntil = 0
let deckAutoScrollTarget: DeckCardKey | null = null
function scrollDeckTo(key: DeckCardKey) {
  // 程序化滑到某张卡时先别触发「滑走自动收起」，等目标卡落位后再恢复
  deckAutoScrollTarget = key
  deckScrollLockUntil = Date.now() + 1200
  setTimeout(() => {
    if (deckAutoScrollTarget === key) deckAutoScrollTarget = null
  }, 1200)
  nextTick(() => {
    const track = deckTrackRef.value
    if (!track) return
    const el = track.querySelector<HTMLElement>(`[data-deck-card="${key}"]`)
    const first = track.querySelector<HTMLElement>('[data-deck-card]')
    if (!el || !first) return
    const left = el.offsetLeft - first.offsetLeft
    if (typeof track.scrollTo === 'function') {
      track.scrollTo({ left: Math.max(0, left), behavior: 'smooth' })
    } else {
      track.scrollLeft = Math.max(0, left)
    }
  })
}

function toggleDeckPanel(key: DeckPanelKey) {
  if (deckOpenPanel.value === key) {
    deckOpenPanel.value = null
    return
  }
  deckOpenPanel.value = key
  closeOtherDeckSubs()
  scrollDeckTo(key)
}

function onDeckPanelClick(key: DeckPanelKey) {
  if (deckOpenPanel.value === key) return
  toggleDeckPanel(key)
}

function onDeckSubToggle(key: typeof DECK_SUB_KEYS[number]) {
  if (!openSections[key]) {
    deckOpenPanel.value = null
    closeOtherDeckSubs(key)
  }
  toggleSection(key)
  if (openSections[key]) scrollDeckTo(key)
}

// 导航锚点 / 搜索或程序化展开子分组时，同步关闭同组其他卡并滑到该卡
watch(
  () => DECK_SUB_KEYS.find((k) => openSections[k]) ?? '',
  (opened) => {
    if (!opened) return
    closeOtherDeckSubs(opened)
    deckOpenPanel.value = null
    scrollDeckTo(opened)
  },
)

function onDeckScroll() {
  const track = deckTrackRef.value
  if (!track) return
  const cards = Array.from(track.querySelectorAll<HTMLElement>('[data-deck-card]'))
  if (!cards.length) return
  const base = cards[0].offsetLeft
  let activeIdx = 0
  let maxVisible = -1
  cards.forEach((card, i) => {
    const left = card.offsetLeft - base - track.scrollLeft
    const visible = Math.min(left + card.offsetWidth, track.clientWidth) - Math.max(left, 0)
    if (visible > maxVisible) {
      maxVisible = visible
      activeIdx = i
    }
  })
  deckIndex.value = activeIdx

  // 滑到别的卡片后，自动收起留在屏外的展开卡，避免整块卡片区保持很高
  if (deckScrollTimer) clearTimeout(deckScrollTimer)
  deckScrollTimer = setTimeout(() => {
    const t = deckTrackRef.value
    if (!t) return
    const openKey = deckOpenPanel.value ?? DECK_SUB_KEYS.find((k) => openSections[k])
    if (!openKey) {
      deckAutoScrollTarget = null
      return
    }
    const card = t.querySelector<HTMLElement>(`[data-deck-card="${openKey}"]`)
    const first = t.querySelector<HTMLElement>('[data-deck-card]')
    if (!card || !first) return
    const left = card.offsetLeft - first.offsetLeft - t.scrollLeft
    const visible = Math.min(left + card.offsetWidth, t.clientWidth) - Math.max(left, 0)
    if (deckAutoScrollTarget) {
      // 仍在等程序化滚动落位：目标卡已露大半就解除锁定；超时也解除
      if (visible >= card.offsetWidth * 0.6 || Date.now() > deckScrollLockUntil) {
        deckAutoScrollTarget = null
      }
      return
    }
    if (visible < card.offsetWidth * 0.5) {
      if (deckOpenPanel.value) deckOpenPanel.value = null
      else closeOtherDeckSubs()
    }
  }, 160)
}

onUnmounted(() => {
  if (deckScrollTimer) clearTimeout(deckScrollTimer)
})

// ---- H17 配置备份/恢复（逻辑见 modules/settings/use-settings-config-backup.ts）----
const {
  cfgLoading,
  cfgMsg,
  cfgMsgType,
  cfgExport,
  cfgImport,
} = useSettingsConfigBackup({ exportConfig, importConfig })

// 手机桌面小组件独立配色（L3）：改完立即重推快照 + 广播刷新原生 widget
const {
  nativeWidgetBgPresets,
  nativeWidgetAccentPresets,
  nativeWidgetPatch,
  setNativeWidgetTheme,
  resetNativeWidgetTheme,
} = useSettingsWidgetTheme({
  accentPresets: WIDGET_ACCENT_PRESETS,
  readPatch: readNativeWidgetPatch,
  writePatch: writeNativeWidgetPatch,
  clearPatch: clearNativeWidgetPatch,
  pushSnapshot: pushWidgetSnapshotNow,
})

function onNativeWidgetAlpha(e: Event) {
  const v = Number((e.target as HTMLInputElement).value)
  if (Number.isFinite(v)) setNativeWidgetTheme({ alpha: v })
}

let io: IntersectionObserver | null = null

// ---- 侧栏分类体系 + 分组拖拽（逻辑见 modules/settings/use-settings-taxonomy.ts）----
const taxonomy = useRoomTaxonomy()
const {
  selectedTaxonomy,
  customGroups,
  TAXONOMY_ORDER,
  TAXONOMY_LABELS,
  setTaxonomy,
  renameCustomGroup,
  createCustomGroup,
  deleteGroup,
  groupDragFrom,
  groupDragOver,
  onGroupDragStart,
  onGroupDragOver,
  onGroupDragEnd,
  onGroupDrop,
} = useSettingsTaxonomy(taxonomy)

// ---- 三级操作模式 ----
// 房间外观常驻面板（排版快捷区入口；与 App.vue 的命令面板入口共用同一本地 KV 单例）
const roomAppearanceOpen = ref(false)

// 导航布局模式（原孤儿 ui:nav-mode：有状态与 CSS 分支但无 UI 入口，2026-12-02 接上）
const NAV_MODE_OPTIONS: { value: 'floating' | 'docked'; label: string }[] = [
  { value: 'floating', label: '悬浮浮岛' },
  { value: 'docked', label: '上下固定栏' },
]

const OPERATION_MODE_OPTIONS: { value: 'silent' | 'confirm' | 'suggest'; icon: string; label: string; desc: string }[] = [
  { value: 'silent', icon: '🤫', label: '静默执行', desc: '系统安静自动完成，不打扰' },
  { value: 'confirm', icon: '🖐️', label: '执行前确认', desc: '自动动作先待确认，点头才执行' },
  { value: 'suggest', icon: '💡', label: '仅建议', desc: '只提示建议，从不自动执行' },
]
function setOperationMode(mode: 'silent' | 'confirm' | 'suggest') {
  configBridge.updateOperationMode(mode)
}

// ---- 背景设置（逻辑见 modules/settings/use-settings-background.ts）----
const {
  imageInputRef,
  videoInputRef,
  backgroundError,
  backgroundBusy,
  backgroundAppliedMessage,
  currentBackground,
  presetScenes,
  backgroundSummary,
  backgroundTypeLabel,
  backgroundMeta,
  backgroundHasSound,
  toggleBackgroundSound,
  selectPresetScene,
  pickImageBackground,
  pickVideoBackground,
  resetBackgroundMedia,
  currentGradient,
  onGradientEdit,
  setGradientBackground,
  onBackgroundFileChange,
} = useSettingsBackground(() => configRef, {
  updateBackgroundMedia: (bg) => configBridge.updateBackgroundMedia?.(bg),
  setPresetScene: (scene) => configBridge.setPresetScene?.(scene),
  resetBackgroundMedia: () => configBridge.resetBackgroundMedia?.(),
})
// 房间图片背景复用同一上传上限（与原背景块同口径）
const IMAGE_MAX_BYTES = configRef.display.uploadImageMaxBytes


// ---- 房间背景（逻辑见 modules/settings/use-settings-room-background.ts）----
const roomStyle = useRoomStyle()
const {
  selectedRoomId,
  selectedRoom,
  roomBgRoomQuery,
  filteredRoomList,
  roomBgStateFor,
  roomBgStateLabel,
  roomBgModeOptions,
  roomCurrentBg,
  roomBgMode,
  roomBgModeView,
  roomGradient,
  roomBgMessage,
  roomBgError,
  roomBgBusy,
  setRoomBgMode,
  setRoomPreset,
  onRoomGradientEdit,
  roomImageInputRef,
  pickRoomImage,
  onRoomImageChange,
} = useSettingsRoomBackground(() => getAllRooms(), {
  roomBackground: id => roomStyle.roomBackground(id),
  setRoomBackground: (id, cfg) => roomStyle.setRoomBackground(id, cfg),
  clearRoomBackground: id => roomStyle.clearRoomBackground(id),
}, IMAGE_MAX_BYTES)

// 横向堆叠卡片：桌面滚轮也能把纵向滚动转成卡片轨道横向滑动
function onHorizontalDeckWheel(e: WheelEvent) {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    el.scrollLeft += e.deltaY
    e.preventDefault()
  }
}

// ---- 手势映射 ----
function updateGestureBinding(gesture: GestureType, action: GestureAction) {
  configBridge.updateGestureBinding(gesture, action)
}

// ---- 动画设置 ----
const localTransitionDuration = ref(configRef.transitionDuration)

function applyTransitionDuration() {
  configBridge.updateTransitionDuration(localTransitionDuration.value)
}

// ---- 视觉强度（超级自定义 · 宪法第二条） ----
const appearance = useAppearance()
const {
  canvasAlpha,
  ambientGlowAlpha,
  ambientGrainAlpha,
  ambientDustAlpha,
  appBgAlpha,
  bgVeilTransparency,
  glassClearAlpha,
  glassBlur,
  glassSaturate,
  glassMulSurface,
  glassMulChip,
  glassMulWhite,
  wideContentWidth,
  bottomSafeSpace,
  companionSize,
  presetCardLayout,
  tileLiteMode,
  tileLiteBgAlpha,
  autoHideChrome,
  autoHideDelay,
  androidStatusBarHidden,
  advisorFloatOn,
  androidFloatPortrait,
  persistentHudOn,
  immersiveHint,
  sidebarWidth,
  sidebarGlass,
  sidebarBgMode,
  sidebarCollapseMode,
  sidebarDefaultCollapsed,
  sidebarDensity,
  sidebarBorderEnabled,
  sidebarBorderTone,
  sidebarBorderWidth,
  sidebarBorderRadius,
  sidebarEdgePeek,
  edgeBarAlpha,
  navMode,
  bgVideoRate,
  dialogueShape,
  crystalStyle,
  deskEnterAnim,
  widgetPeriodSwap,
  setCanvasAlpha,
  setAmbientGlowAlpha,
  setAmbientGrainAlpha,
  setAmbientDustAlpha,
  setAppBgAlpha,
  setBgVeilTransparency,
  setGlassClearAlpha,
  setGlassBlur,
  setGlassSaturate,
  setGlassMulSurface,
  setGlassMulChip,
  setGlassMulWhite,
  setWideContentWidth,
  setBottomSafeSpace,
  setCompanionSize,
  setPresetCardLayout,
  setTileLiteMode,
  setTileLiteBgAlpha,
  setSidebarWidth,
  setSidebarCollapseMode,
  setSidebarDensity,
  setSidebarBorderTone,
  setSidebarBorderWidth,
  setSidebarBorderRadius,
  setNavMode,
  setDialogueShape,
  setCrystalStyle,
  setDeskEnterAnim,
  setWidgetPeriodSwap,
  positiveFeedbackEnabled,
  setPositiveFeedbackEnabled,
} = appearance

// 首次体验引导（超级自定义 · 默认关）：toggle 写 KV 持久化，resetShown 供「重新看一次」
const onboarding = useHomeOnboarding()
const { softGlassEnabled, setSoftGlass } = useSoftGlass()
const { sceneSkeletonHold, setSceneSkeletonHold } = useSceneSkeletonHold()
const onboardingEnabled = onboarding.enabled

// 背景音频互斥 + 视频预览同步（逻辑见 modules/settings/use-settings-video-preview.ts）
const {
  previewVideoRef,
  previewSrc,
  previewOwnsAudio,
  previewFollowsGlobal,
  togglePreviewFollowsGlobal,
} = useSettingsVideoPreview(bgVideoRate, currentBackground)

onMounted(() => {
  // 设置分组导航锚点滚动高亮：进入视口的分组同步点亮左栏
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            const k = (e.target as HTMLElement).dataset.section
            if (k) activeKey.value = k
          }
        }
      },
      { rootMargin: '-15% 0px -75% 0px', threshold: 0 },
    )
    document.querySelectorAll('[data-section]').forEach((n) => io!.observe(n))
  }
})
onUnmounted(() => {
  io?.disconnect()
  io = null
})

// 外观选项与控制处理器（逻辑见 modules/settings/use-settings-appearance-controls.ts）
const {
  dialogueShapeOptions,
  crystalStyleOptions,
  sidebarWidthOptions,
  sidebarDensityOptions,
  tileLiteModeOptions,
  sidebarCollapseModeOptions,
  sidebarBorderToneOptions,
  sidebarBorderWidthOptions,
  sidebarBorderRadiusOptions,
  toggleAutoHide,
  toggleAndroidStatusBar,
  toggleAdvisorFloat,
  toggleAndroidFloatPortrait,
  togglePersistentHud,
  toggleImmersiveHint,
  onAutoHideDelay,
  toggleSidebarBgMode,
  onSidebarGlass,
  toggleSidebarBorderEnabled,
  toggleSidebarEdgePeek,
  onEdgeBarAlpha,
  onBgVideoRate,
  toggleSidebarDefaultCollapsed,
} = useSettingsAppearanceControls(appearance)

// 下拉快捷开关：只负责唤出系统添加入口，结果用一行文案反馈（不弹窗、不常驻）
const quickTileHint = ref('')
async function onAddQuickTile() {
  const res = await addQuickTile()
  quickTileHint.value = res.alreadyAdded
    ? '已在控制中心中，无需重复添加'
    : res.ok
      ? '已添加到下拉控制中心'
      : res.message || '未添加成功，可下拉控制中心点「编辑」手动添加'
}

// 快捷区不再放重复控件，只显示当前档位并跳转到对应深度分组。
const tileLiteModeLabel = computed(() => tileLiteModeOptions.find((o) => o.value === tileLiteMode.value)?.label ?? String(tileLiteMode.value))
const sidebarDensityLabel = computed(() => sidebarDensityOptions.find((o) => o.value === sidebarDensity.value)?.label ?? String(sidebarDensity.value))

// ---- 星图主题换肤器（宪法第2条「超级自定义」：用户自选背景星图 × 搜索栏造型，本地保存） ----
// 与 Astrolabe.vue 共享同一模块级单例，设置页写入、星图实时读取。
const {
  theme: astrolabeTheme,
  setScheme: setAstrolabeScheme,
  setSearchStyle: setAstrolabeSearchStyle,
  resetTheme: resetAstrolabeTheme,
} = useAstrolabeTheme()
const astrolabeSchemes = ASTROLABE_SCHEMES
const astrolabeSearchStyles = ASTROLABE_SEARCH_STYLES
</script>

<style scoped src="./Settings.css"></style>

<style scoped>
/* G 批：系统/设置内嵌视图 hub-nav + embedded-panel */
.st-hub-nav { display: flex; justify-content: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); flex-wrap: wrap; }
.st-hub-btn { display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); border: 1px solid rgba(var(--accent-rgb), 0.1); color: rgba(var(--accent-text-rgb), 0.85); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.st-hub-btn:hover { border-color: rgba(var(--accent-rgb), 0.25); color: var(--accent-text); }
.st-hub-btn.is-on { color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.5); background: rgba(var(--accent-rgb), 0.12); }
.st-hub-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.st-hub-icon { font-size: var(--hf-icon-sm); }
.st-embedded-panel { padding: var(--hf-s-lg) var(--hf-s-xl); margin: var(--hf-s-md) 0; border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.12); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); min-height: 320px; }
.st-embedded-bar { display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.st-embedded-back { padding: var(--hf-s-xxs) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); color: var(--accent-text); font: inherit; font-size: var(--hf-f-xs); cursor: pointer; }
.st-embedded-back:hover { border-color: rgba(var(--accent-rgb), 0.4); }
.st-embedded-back:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
