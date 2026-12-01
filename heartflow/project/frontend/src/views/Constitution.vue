<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance constitution-page">
    <!-- 氛围背景 -->
    <div data-enter class="constitution-atmosphere">
      <div class="atmos-glow"></div>
      <div class="atmos-parchment"></div>
    </div>

    <!-- 顶部标题 · 圣约卷轴（统一页头组件，竖排居中保仪式感） -->
    <RoomLayout
      class="constitution-room-header"
      data-enter
      :ornament="false"
      subtitle="世界的根基 · 不可动摇的契约"
    >
      <template #ornament>
        <div class="header-ornament">
          <span class="orn-line"></span>
          <span class="orn-diamond">✦</span>
          <span class="orn-line"></span>
        </div>
        <div class="header-seal">⚜</div>
      </template>
      <template #title>
        <span class="scroll-title">{{ store.name }}</span>
        <span class="scroll-version">v{{ store.version }}</span>
      </template>
      <template #meta>
        <div class="scroll-meta">
          <span>建立于 {{ formatDate(store.createdAt) }}</span>
          <span class="meta-dot">·</span>
          <span>最近修改 {{ formatDate(store.updatedAt) }}</span>
        </div>
        <div class="header-ornament">
          <span class="orn-line"></span>
          <span class="orn-diamond">✦</span>
          <span class="orn-line"></span>
        </div>
      </template>

    <!-- 序言 · 羊皮卷 -->
    <section data-enter class="parchment-section">
      <div class="parchment-inner">
        <div class="parchment-corner tl"></div>
        <div class="parchment-corner tr"></div>
        <div class="parchment-corner bl"></div>
        <div class="parchment-corner br"></div>
        <div class="parchment-glow"></div>
        <p class="parchment-text">{{ store.preamble }}</p>
        <div class="parchment-sigil">
          <span class="sigil-line"></span>
          <span class="sigil-mark">✧</span>
          <span class="sigil-line"></span>
        </div>
      </div>
    </section>

    <!-- 核心条款 · 基石四柱 -->
    <section data-enter class="core-section">
      <div class="section-header">
        <div class="section-header-icon">▣</div>
        <div>
          <h2 class="section-title">核心条款</h2>
          <span class="section-subtitle">不可动摇 · 硬编码于世界根基</span>
        </div>
      </div>
      <div class="pillars-grid">
        <div
          v-for="(rule, idx) in store.immutableRules"
          :key="rule.id"
          class="pillar-card"
          :style="{ '--pillar-delay': `${idx * 0.15}s` }"
        >
          <div class="pillar-number">{{ '第' + romanNumerals[idx] + '条' }}</div>
          <div class="pillar-icon">{{ rule.icon }}</div>
          <div class="pillar-content">
            <h3 class="pillar-title">{{ rule.title }}</h3>
            <p class="pillar-desc">{{ rule.description }}</p>
          </div>
          <div class="pillar-seal">
            <span class="seal-icon">⚜</span>
            <span>不可变</span>
          </div>
          <div class="pillar-base"></div>
        </div>
      </div>
    </section>

    <!-- 弹性宪法 · 戒律之书 -->
    <section class="mutable-section">
      <div class="section-header">
        <div class="section-header-icon">☰</div>
        <div>
          <h2 class="section-title">弹性宪法</h2>
          <span class="section-subtitle">
            {{ store.enabledMutableCount }} / {{ store.totalMutableCount }} 条生效
          </span>
        </div>
        <div class="section-header-actions">
          <RouterLink to="/constitution/editor" class="stylus-btn stylus-btn-primary" title="打开宪法编辑器，按条序编辑第3-52条定义">
            <span class="stylus-icon">✎</span>
            <span class="stylus-label">宪法编辑器</span>
          </RouterLink>
          <button class="stylus-btn" @click="handleExport" title="导出宪法">
            <span class="stylus-icon">↓</span>
            <span class="stylus-label">导出</span>
          </button>
          <button class="stylus-btn" @click="triggerImport" title="导入宪法">
            <span class="stylus-icon">↑</span>
            <span class="stylus-label">导入</span>
          </button>
          <input
            ref="importInputRef"
            type="file"
            accept=".json"
            class="hidden-input"
            @change="handleImport"
          />
          <button class="stylus-btn stylus-btn-primary" @click="openAddModal">
            <span class="stylus-icon">+</span>
            <span class="stylus-label">添加戒律</span>
          </button>
        </div>
      </div>

      <!-- 搜索与过滤 -->
      <div class="filter-bar">
        <div class="filter-search-wrap">
          <span class="filter-search-icon">🔍</span>
          <input
            v-model="searchQuery"
            class="filter-search"
            type="text"
            placeholder="搜索条款名称或描述…"
          />
        </div>
        <div class="filter-type-group">
          <button
            v-for="opt in filterTypeOptions"
            :key="opt.value"
            class="filter-chip"
            :class="{ active: filterType === opt.value }"
            @click="filterType = opt.value"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- 宪法效果概览 -->
      <div class="constitution-effect-summary">
        <div class="effect-summary-header">
          <span class="effect-summary-icon">⚡</span>
          <span class="effect-summary-text">{{ effectEngine.effectSummary.value }}</span>
        </div>
        <div class="effect-summary-detail" v-if="effectEngine.activeEffectCount.value > 0">
          <div
            v-for="item in effectEngine.activeEffectsByTarget.value"
            :key="item.target"
            class="effect-summary-item"
          >
            <span class="effect-target-label">{{ item.label }}</span>
            <span class="effect-target-sources">{{ item.sources.join('、') }}</span>
          </div>
        </div>
      </div>

      <!-- 规则列表 -->
      <div class="scroll-list">
        <div
          v-for="rule in filteredRules"
          :key="rule.id"
          class="scroll-item"
          :class="{ 'scroll-item--disabled': !rule.enabled }"
          draggable="true"
          @dragstart="onDragStart($event, rule.id)"
          @dragover.prevent="onDragOver($event, rule.id)"
          @dragend="onDragEnd"
        >
          <div class="scroll-item-left">
            <span class="scroll-item-number">第{{ rule.articleNumber ?? '-' }}条</span>
            <span class="scroll-item-type" :class="`type-${rule.type}`">
              {{ typeLabel(rule.type) }}
            </span>
            <div class="scroll-item-info">
              <div class="scroll-item-title">
                {{ rule.title }}
                <span v-if="rule.isDefault" class="badge-official">官方</span>
                <span
                  v-if="ruleRuntimeActive(rule.id)"
                  class="badge-runtime-active"
                  title="该条款的效果目标已被组件 / 合规覆盖 / CSS 变量消费，开关会改变产品行为"
                >生效中</span>
                <span
                  v-else
                  class="badge-runtime-declarative"
                  title="该条款的效果目标目前尚未被任何组件消费（多为待建设的特性），开关当前不改变运行时行为"
                >声明式·不影响运行时</span>
              </div>
              <div class="scroll-item-desc">{{ rule.description }}</div>
              <!-- 效果预览 -->
              <div
                v-if="effectPreviewMap[rule.id]?.hasEffects"
                class="scroll-item-effects"
              >
                <button
                  class="effect-toggle"
                  @click.stop="toggleEffectPreview(rule.id)"
                  :title="expandedEffects[rule.id] ? '收起效果预览' : '展开效果预览'"
                >
                  <span class="effect-toggle-icon">{{ expandedEffects[rule.id] ? '▾' : '▸' }}</span>
                  <span class="effect-toggle-label">{{ effectPreviewMap[rule.id]?.effectCount }} 项效果</span>
                </button>
                <Transition name="effect-slide">
                  <div v-if="expandedEffects[rule.id]" class="effect-preview-list">
                    <div
                      v-for="(effect, ei) in effectPreviewMap[rule.id]?.effects ?? []"
                      :key="ei"
                      class="effect-preview-item"
                    >
                      <span class="effect-preview-badge" :class="`badge-${effect.typeLabel.startsWith('禁用') ? 'disable' : effect.typeLabel.startsWith('启用') ? 'enable' : 'adjust'}`">
                        {{ effect.typeLabel }}
                      </span>
                      <span class="effect-preview-target">{{ effect.targetLabel }}</span>
                      <span class="effect-preview-desc">{{ effect.scope }}</span>
                    </div>
                  </div>
                </Transition>
              </div>
            </div>
          </div>
          <div class="scroll-item-right">
            <!-- 追踪指示器 -->
            <div
              v-if="rule.tracking"
              class="tracking-indicator"
              :title="`${trackingLabel(rule.tracking.period)}`"
            >
              <span class="tracking-count">{{ rule.tracking.count }}</span>
              <span class="tracking-sep">/</span>
              <span class="tracking-target">{{ rule.tracking.target }}</span>
              <span class="tracking-period">{{ trackingLabel(rule.tracking.period) }}</span>
              <button
                class="track-btn"
                title="记录一次"
                @click="store.trackOnce(rule.id)"
              >+</button>
            </div>
            <!-- 操作按钮 -->
            <button
              class="scroll-item-btn"
              :class="{ active: rule.enabled }"
              :title="rule.enabled ? '禁用' : '启用'"
              @click="store.toggleRule(rule.id)"
            >
              <span v-if="rule.enabled" class="btn-glow"></span>
              {{ rule.enabled ? '✓' : '○' }}
            </button>
            <button
              class="scroll-item-btn scroll-item-btn--edit"
              title="编辑"
              @click="openEditModal(rule)"
            >✎</button>
            <button
              v-if="!rule.isDefault"
              class="scroll-item-btn scroll-item-btn--delete"
              title="删除"
              @click="confirmDelete(rule)"
            >✕</button>
            <span class="drag-handle" title="拖拽排序">⠿</span>
          </div>
        </div>

        <EmptyState
          v-if="filteredRules.length === 0"
          icon="📜"
          title="没有找到匹配的戒律"
          hint="试试调整搜索词或筛选条件"
          :glow="false"
          cta-label=""
        />
      </div>
    </section>

    <!-- 合规守卫 · 宪法体检（INCR-282 补挂载孤儿组件 ConstitutionGuardianPanel：合规自查/审计日志/冲突检测，引擎 useComplianceBaseline 唯一，经 useConstitution 桥只读消费商店） -->
    <ConstitutionGuardianPanel />

    <!-- 宪法生效 · 实时变量（INCR-296 补挂载孤儿组件 ConstitutionLiveVars：读 isTargetActive + CSS 变量实时证据，引擎应用级唯一，零 props 自持读桥） -->
    <ConstitutionLiveVars />

    <!-- 宪法透明度账本 · 名实对照 -->
    <ConstitutionStatusPanel />

    <!-- 宪法·合规桥接总览（cbp- 桥接驾驶舱：合规基线/审计账本/核查清单/审查历史，INCR-381） -->
    <ConstitutionBridgePanel />

    <!-- A3-EXT · 系统通知审计 · 零推送合规证明 -->
    <OsNotificationAuditPanel />

    <!-- 超级自定义 · 合规覆盖 -->
    <section class="override-section">
      <div class="section-header">
        <div class="section-header-icon">⚙</div>
        <div>
          <h2 class="section-title">超级自定义</h2>
          <span class="section-subtitle">宪法第 II 条 · 合规覆盖层 — 开启后跳过对应合规检测</span>
        </div>
      </div>

      <div class="override-grid">
        <div class="override-card">
          <div class="override-info">
            <span class="override-label">文案中立性检测</span>
            <span class="override-desc">允许评价性指令性文案通过检测</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.forbiddenPatterns"
              @change="configStore.updateComplianceOverride('forbiddenPatterns', ($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>

        <div class="override-card">
          <div class="override-info">
            <span class="override-label">幕僚主动问候</span>
            <span class="override-desc">允许幕僚默认主动问候/推送</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.advisorEnabled"
              @change="configStore.updateComplianceOverride('advisorEnabled', ($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>

        <div class="override-card">
          <div class="override-info">
            <span class="override-label">比较性文案检测</span>
            <span class="override-desc">允许跨时段对比等比较性表达</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.comparativePhrases"
              @change="configStore.updateComplianceOverride('comparativePhrases', ($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>

        <div class="override-card">
          <div class="override-info">
            <span class="override-label">拟人化检测</span>
            <span class="override-desc">允许幕僚使用拟人化人称表达</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.personification"
              @change="configStore.updateComplianceOverride('personification', ($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>

        <div class="override-card">
          <div class="override-info">
            <span class="override-label">第4条·只给原材料</span>
            <span class="override-desc">关闭"只给原材料不给结论"检测，允许幕僚给出结论性表达</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.dataDriven"
              @change="configStore.updateComplianceOverride('dataDriven', ($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>

        <div class="override-card">
          <div class="override-info">
            <span class="override-label">计时器默认自动开始</span>
            <span class="override-desc">允许计时器默认自动开始（默认关闭）</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.autoStartOverwrite"
              @change="configStore.updateComplianceOverride('autoStartOverwrite', ($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>

        <div class="override-card">
          <div class="override-info">
            <span class="override-label">触觉反馈默认开启</span>
            <span class="override-desc">允许触觉反馈默认开启（默认关闭）</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.hapticFeedbackOverwrite"
              @change="configStore.updateComplianceOverride('hapticFeedbackOverwrite', ($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>

        <div class="override-card override-card--gate">
          <div class="override-info">
            <span class="override-label">允许远程 AI 端点</span>
            <span class="override-desc">宪法第 I 条·本地私有（fail-closed）。开启后才可向非 localhost 的远程 AI 端点发请求；本地推理（Ollama 等环回地址）始终放行，无需开启。</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.allowExternalAI"
              @change="configStore.updateComplianceOverride('allowExternalAI', ($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>

        <div class="override-card override-card--gate">
          <div class="override-info">
            <span class="override-label">允许远程字体加载</span>
            <span class="override-desc">宪法第 I 条·本地私有（fail-closed）。开启后才从 Google Fonts 拉取品牌 webfont（Poppins / Lora / Noto Serif SC / Noto Sans SC）；默认关闭，全部回落系统字体栈。离线、内网与桌面打包场景建议保持关闭。</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.allowRemoteFonts"
              @change="toggleRemoteFonts(($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>

        <div class="override-card override-card--gate">
          <div class="override-info">
            <span class="override-label">允许打开外部链接</span>
            <span class="override-desc">宪法第 I 条·本地私有（fail-closed）。开启后才可在系统浏览器打开外部 URL（Bookmarks / openExternal / 桌面通知点击跳转）；默认关闭，零外链。纯本地 deep-link、Ctrl+Shift+H 全局唤起、文件拖入、global-shortcut 不受此项影响。</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.allowExternalLinks"
              @change="configStore.updateComplianceOverride('allowExternalLinks', ($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>

        <div class="override-card override-card--gate">
          <div class="override-info">
            <span class="override-label">允许网页剪藏抓取</span>
            <span class="override-desc">宪法第 I 条·本地私有。允许剪藏公网网页的元信息（标题 / 描述 / 预览图）；每次抓取非本机地址前都会明示目标域名并请你确认。本机地址（127.0.0.1 / localhost / 私有网段）始终可剪藏，无需开启。默认开启（剪藏是用户粘贴 URL 后主动触发的取数动作，与「本地数据外发」不同）；关闭后零请求发出，剪藏功能不可用。</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.allowExternalClipFetch"
              @change="configStore.updateComplianceOverride('allowExternalClipFetch', ($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>

        <div class="override-card override-card--gate">
          <div class="override-info">
            <span class="override-label">守护室·开机自启</span>
            <span class="override-desc">对标夜间模式 RECEIVE_BOOT_COMPLETED / OpenWrite 开机自启恢复。开启后系统启动时自动拉起 Heartflow 并进入守护室模式（护眼层 + 白噪音，跳过主界面）。Windows 写注册表 HKCU\...\Run，macOS 写 launchd plist。默认关闭，零侵入。</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              :checked="configStore.config.complianceOverride.allowAutostartGuardian"
              @change="onAutostartToggle(($event.target as HTMLInputElement).checked)"
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
          </label>
        </div>
      </div>
    </section>

    <!-- 中性检测词表·本地扩展（C2-EXT · 第2条超级自定义 + 零外网） -->
    <section class="parchment-section neutral-ext-section" data-enter>
      <div class="section-header">
        <div class="section-header-icon">✶</div>
        <div>
          <h2 class="section-title">中性检测词表 · 本地扩展</h2>
          <span class="section-subtitle">第8条·中性呈现 — 在系统内置基线之上追加你的本地词，绝不触网</span>
        </div>
      </div>

      <div class="neutral-ext-coverage">
        <span class="coverage-pill">评价性 内置 {{ coverage.forbidden.builtin }} + 本地 {{ coverage.forbidden.extended }} = {{ coverage.forbidden.total }}</span>
        <span class="coverage-pill">比较性 内置 {{ coverage.comparative.builtin }} + 本地 {{ coverage.comparative.extended }} = {{ coverage.comparative.total }}</span>
        <span class="coverage-pill">拟人化 内置 {{ coverage.personification.builtin }} + 本地 {{ coverage.personification.extended }} = {{ coverage.personification.total }}</span>
        <span class="coverage-pill coverage-pill--threshold">
          触发阈值：命中 ≥
          <input
            class="threshold-input"
            aria-label="覆盖率标记阈值（命中条数）"
            type="number"
            min="1"
            step="1"
            :value="coverage.threshold"
            @change="onThresholdChange($event)"
          />
          条才标记
        </span>
      </div>

      <div class="neutral-ext-grid">
        <div
          v-for="cat in neutralCategories"
          :key="cat.key"
          class="neutral-ext-card"
        >
          <div class="neutral-ext-card-head">
            <span class="neutral-ext-card-label">{{ cat.label }}</span>
            <span class="neutral-ext-card-count">{{ extList[cat.key].length }} 条</span>
          </div>
          <p class="neutral-ext-card-hint">{{ cat.hint }}</p>
          <div class="neutral-ext-tags">
            <span
              v-for="w in extList[cat.key]"
              :key="w"
              class="neutral-tag"
            >
              {{ w }}
              <button
                class="neutral-tag-del"
                type="button"
                :aria-label="`移除 ${w}`"
                @click="removeExt(cat.key, w)"
              >×</button>
            </span>
            <EmptyState v-if="extList[cat.key].length === 0" icon="📝" title="暂无本地词" :glow="false" cta-label="" />
          </div>
          <form class="neutral-ext-add" @submit.prevent="addExt(cat.key)">
            <input
              class="neutral-ext-input"
              type="text"
              :placeholder="cat.placeholder"
              v-model="extInput[cat.key]"
            />
            <button class="neutral-ext-add-btn" type="submit">添加</button>
          </form>
        </div>
      </div>
    </section>

    <!-- 编辑弹窗 -->
    <Teleport to="body">
      <div v-if="showModal" class="modal-overlay" @click.self="closeModal">
        <div class="modal-panel" role="dialog" aria-modal="true" :aria-label="isEditing ? '编辑戒律' : '添加戒律'">
          <div class="modal-panel-ornament">
            <span class="orn-line"></span>
            <span class="orn-diamond">✦</span>
            <span class="orn-line"></span>
          </div>
          <h3 class="modal-title">{{ isEditing ? '编辑戒律' : '添加戒律' }}</h3>
          <form @submit.prevent="saveRule" class="modal-form">
            <div class="form-group">
              <label class="form-label">标题</label>
              <input
                v-model="form.title"
                class="form-input"
                placeholder="例如：每日冥想"
                required
              />
            </div>
            <div class="form-group">
              <label class="form-label">描述</label>
              <textarea
                v-model="form.description"
                class="form-textarea"
                placeholder="描述这条戒律的意义和具体要求"
                rows="3"
              />
            </div>
            <div class="form-group">
              <label class="form-label">类型</label>
              <div class="type-selector">
                <button
                  v-for="opt in typeOptions"
                  :key="opt.value"
                  type="button"
                  class="type-option"
                  :class="{ selected: form.type === opt.value }"
                  @click="form.type = opt.value"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>

            <div v-if="canShowTracking" class="tracking-config">
              <div class="form-row">
                <div class="form-group flex-1">
                  <label class="form-label">目标次数</label>
                  <input
                    v-model.number="form.trackingTarget"
                    type="number"
                    min="1"
                    max="999"
                    class="form-input"
                    placeholder="1"
                  />
                </div>
                <div class="form-group flex-1">
                  <label class="form-label">周期</label>
                  <select v-model="form.trackingPeriod" class="form-select">
                    <option value="daily">每天</option>
                    <option value="weekly">每周</option>
                    <option value="monthly">每月</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="modal-actions">
              <button type="button" class="stylus-btn" @click="closeModal">取消</button>
              <button type="submit" class="stylus-btn stylus-btn-primary">
                {{ isEditing ? '保存修改' : '添加戒律' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>

    <!-- 删除确认 -->
    <Teleport to="body">
      <div v-if="showDeleteConfirm" class="modal-overlay" @click.self="showDeleteConfirm = false">
        <div class="modal-panel modal-confirm" role="dialog" aria-modal="true" aria-label="确认删除">
          <div class="modal-panel-ornament">
            <span class="orn-line"></span>
            <span class="orn-diamond">⚠</span>
            <span class="orn-line"></span>
          </div>
          <h3 class="modal-title">确认删除</h3>
          <p class="confirm-text">
            确定要删除「<strong>{{ deletingRule?.title }}</strong>」吗？此操作不可撤销。
          </p>
          <div class="modal-actions">
            <button class="stylus-btn" @click="showDeleteConfirm = false">取消</button>
            <button class="stylus-btn stylus-btn-danger" @click="doDelete">删除</button>
          </div>
        </div>
      </div>
    </Teleport>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { getLocalDateKey } from '../utils/time'
import { useConstitutionStore } from '@/stores/constitution'
import { useConfigStore } from '@/stores/config'
import { showToast } from '@/modules/toast'
import { syncRemoteFonts } from '@/modules/guard/useRemoteFonts'
import type { MutableRule } from '@/types'
import { useConstitutionEffect, useRuleEffectPreview } from '@/composables/useConstitutionEffect'
import { ruleHasRuntimeEffect } from '@/engine/constitution-effects'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
// R1: 开机自启守护（对标夜间模式 RECEIVE_BOOT_COMPLETED）
import { useAutostart } from '../composables/useAutostart'
import ConstitutionStatusPanel from '@/components/ConstitutionStatusPanel.vue'
import ConstitutionBridgePanel from '@/components/ConstitutionBridgePanel.vue'
import OsNotificationAuditPanel from '@/components/OsNotificationAuditPanel.vue'
import ConstitutionGuardianPanel from '@/components/ConstitutionGuardianPanel.vue'
import ConstitutionLiveVars from '@/components/ConstitutionLiveVars.vue'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const store = useConstitutionStore()
const configStore = useConfigStore()
const effectEngine = useConstitutionEffect()

// R1: 开机自启守护 — 前端 toggle 变化时同步写系统启动项注册表
const autostart = useAutostart()
async function onAutostartToggle(v: boolean) {
  await autostart.isEnabled() === v ? null : (v ? autostart.enable() : autostart.disable())
  configStore.updateComplianceOverride('allowAutostartGuardian', v)
}

const romanNumerals = ['I', 'II', 'III', 'IV']

/**
 * 远程字体授权开关：写配置后立即同步 <head> 注入，无需重启。
 * 关 → 收回外链回落系统字体栈；开 → 注入 Google Fonts。
 */
function toggleRemoteFonts(enabled: boolean) {
  configStore.updateComplianceOverride('allowRemoteFonts', enabled)
  // 必须传入 store 内存态：updateComplianceOverride 只改内存不落盘，
  // 若 syncRemoteFonts 走读盘会拿到旧值（单测绿、真机不注入的根因）。
  syncRemoteFonts(enabled)
  showToast(
    enabled
      ? '已允许远程字体加载：将向 Google Fonts 发起请求'
      : '已收回远程字体：回落系统字体栈，恢复零外链',
  )
}

const typeLabels: Record<string, string> = {
  value: '价值观',
  behavior: '行为',
  limit: '限制',
  ritual: '仪式',
}
function typeLabel(t: string): string {
  return typeLabels[t] ?? t
}

// 该条款是否在运行时真正生效（其效果目标中至少有一个已被组件 / override / CSS 消费）
function ruleRuntimeActive(id: string): boolean {
  return ruleHasRuntimeEffect(id)
}

const typeOptions = [
  { value: 'behavior' as MutableRule['type'], label: '行为' },
  { value: 'ritual' as MutableRule['type'], label: '仪式' },
  { value: 'limit' as MutableRule['type'], label: '限制' },
  { value: 'value' as MutableRule['type'], label: '价值观' },
]

const sortedMutableRules = computed(() =>
  store.mutableRules.slice().sort((a, b) => a.order - b.order)
)

const searchQuery = ref('')
const filterType = ref('all')

const filterTypeOptions = [
  { value: 'all', label: '全部' },
  ...typeOptions,
]

const filteredRules = computed(() => {
  let list = sortedMutableRules.value
  if (filterType.value !== 'all') {
    list = list.filter(r => r.type === filterType.value)
  }
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.trim().toLowerCase()
    list = list.filter(
      r =>
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    )
  }
  return list
})

// ---- 效果预览 ----

const expandedEffects = ref<Record<string, boolean>>({})

function toggleEffectPreview(ruleId: string) {
  expandedEffects.value[ruleId] = !expandedEffects.value[ruleId]
}

const effectPreviewMap = computed(() => {
  const map: Record<string, { hasEffects: boolean; effectCount: number; effects: ReturnType<typeof useRuleEffectPreview>['effects']['value'] }> = {}
  for (const rule of sortedMutableRules.value) {
    const preview = useRuleEffectPreview(rule.id)
    map[rule.id] = {
      hasEffects: preview.hasEffects,
      effectCount: preview.effectCount,
      effects: preview.effects.value,
    }
  }
  return map
})

let dragId: string | null = null

function onDragStart(e: DragEvent, id: string) {
  dragId = id
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
  }
}

function onDragOver(_e: DragEvent, id: string) {
  if (!dragId || dragId === id) return
  const rules = sortedMutableRules.value
  const fromIdx = rules.findIndex(r => r.id === dragId)
  const toIdx = rules.findIndex(r => r.id === id)
  if (fromIdx === -1 || toIdx === -1) return
  const newOrder = rules.map(r => ({ id: r.id, order: r.order }))
  const [moved] = newOrder.splice(fromIdx, 1)
  newOrder.splice(toIdx, 0, moved)
  store.reorderRules(newOrder.map(r => r.id))
  dragId = id
}

function onDragEnd() {
  dragId = null
}

const importInputRef = ref<HTMLInputElement | null>(null)

function handleExport() {
  const json = store.exportConstitution()
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `constitution-${getLocalDateKey()}.json`
  a.click()
  URL.revokeObjectURL(url)
  showToast('宪法已导出', 'success')
}

function triggerImport() {
  importInputRef.value?.click()
}

function handleImport(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result as string)
      if (store.importConstitution(data)) {
        showToast('宪法已导入', 'success')
      } else {
        showToast('导入失败：格式不正确', 'error')
      }
    } catch {
      showToast('导入失败：无法解析文件', 'error')
    }
  }
  reader.readAsText(file)
  input.value = ''
}

const periodLabels: Record<string, string> = {
  day: '天',
  week: '周',
  month: '月',
}
function trackingLabel(p: string): string {
  return periodLabels[p] ?? p
}

const showModal = ref(false)
const isEditing = ref(false)
const editingId = ref<string | null>(null)

const form = ref({
  title: '',
  description: '',
  type: 'behavior' as MutableRule['type'],
  trackingTarget: 1,
  trackingPeriod: 'daily' as 'daily' | 'weekly' | 'monthly',
})

const canShowTracking = computed(() =>
  form.value.type === 'behavior' || form.value.type === 'ritual'
)

function resetForm(): void {
  form.value = {
    title: '',
    description: '',
    type: 'behavior',
    trackingTarget: 1,
    trackingPeriod: 'daily',
  }
  editingId.value = null
  isEditing.value = false
}

function openAddModal(): void {
  resetForm()
  showModal.value = true
}

function openEditModal(rule: MutableRule): void {
  isEditing.value = true
  editingId.value = rule.id
  form.value = {
    title: rule.title,
    description: rule.description,
    type: rule.type,
    trackingTarget: rule.tracking?.target ?? 1,
    trackingPeriod: rule.tracking?.period ?? 'daily',
  }
  showModal.value = true
}

function closeModal(): void {
  showModal.value = false
  resetForm()
}

// Esc 关闭契约：规则编辑浮层（删除确认在其声明后单独接入，避免闭包捕获早于声明）
useEscapeDismiss(() => showModal.value, closeModal)

function saveRule(): void {
  if (!form.value.title.trim()) return

  if (isEditing.value && editingId.value) {
    const updates: Partial<MutableRule> = {
      title: form.value.title.trim(),
      description: form.value.description.trim(),
      type: form.value.type,
    }
    store.updateRule(editingId.value, updates)

    if (canShowTracking.value) {
      store.initTracking(
        editingId.value,
        form.value.trackingTarget,
        form.value.trackingPeriod
      )
    }
  } else {
    store.addRule({
      title: form.value.title.trim(),
      description: form.value.description.trim(),
      type: form.value.type,
      enabled: true,
      tracking: canShowTracking.value
        ? {
            count: 0,
            target: form.value.trackingTarget,
            period: form.value.trackingPeriod,
            lastReset: null,
          }
        : undefined,
    })
  }

  closeModal()
}

const showDeleteConfirm = ref(false)
const deletingRule = ref<MutableRule | null>(null)

// Esc 关闭契约：删除确认（Esc = 取消删除）
useEscapeDismiss(() => showDeleteConfirm.value, () => { showDeleteConfirm.value = false })

function confirmDelete(rule: MutableRule): void {
  deletingRule.value = rule
  showDeleteConfirm.value = true
}

function doDelete(): void {
  if (deletingRule.value) {
    store.removeRule(deletingRule.value.id)
  }
  showDeleteConfirm.value = false
  deletingRule.value = null
}

function formatDate(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ---- C2-EXT · 中性检测词表本地扩展（零外网 / 本地 KV）----
import {
  getNeutralityCoverageReport,
  getUserNeutralityExtensions,
  addNeutralityExtension,
  removeNeutralityExtension,
  setNeutralityFlagThreshold,
} from '@/modules/constitution/neutrality-checker'

type NeutralCatKey = 'forbidden' | 'comparative' | 'personification'

const neutralCategories: { key: NeutralCatKey; label: string; hint: string; placeholder: string }[] = [
  { key: 'forbidden', label: '评价性 / 指令性', hint: '添加短语，命中即提示（如「务必」「赶紧」）', placeholder: '输入本地评价性短语…' },
  { key: 'comparative', label: '比较性（正则）', hint: '添加正则表达式 source，匹配比较性表达', placeholder: '输入正则，如 比.*强' },
  { key: 'personification', label: '拟人化（正则）', hint: '添加正则表达式 source，匹配拟人化人称', placeholder: '输入正则，如 它希望' },
]

const extInput = ref<Record<NeutralCatKey, string>>({ forbidden: '', comparative: '', personification: '' })

function buildExtList(): Record<NeutralCatKey, string[]> {
  const ext = getUserNeutralityExtensions()
  return { forbidden: ext.forbidden, comparative: ext.comparative, personification: ext.personification }
}

const extList = ref<Record<NeutralCatKey, string[]>>(buildExtList())
const coverage = ref(getNeutralityCoverageReport())

function refreshNeutralExt(): void {
  extList.value = buildExtList()
  coverage.value = getNeutralityCoverageReport()
}

function addExt(key: NeutralCatKey): void {
  const v = extInput.value[key].trim()
  if (!v) return
  addNeutralityExtension(key, v)
  extInput.value[key] = ''
  refreshNeutralExt()
  showToast('已添加本地词', 'success')
}

function removeExt(key: NeutralCatKey, value: string): void {
  removeNeutralityExtension(key, value)
  refreshNeutralExt()
}

function onThresholdChange(e: Event): void {
  const n = Number((e.target as HTMLInputElement).value)
  setNeutralityFlagThreshold(n)
  refreshNeutralExt()
}
</script>

<style scoped src="./Constitution.css"></style>