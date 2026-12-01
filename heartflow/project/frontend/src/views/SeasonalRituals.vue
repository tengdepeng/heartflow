<template>
  <!-- room-seasonal：房间级强调色轴作用域根。accentVars 只注 --sr-*-deep/light 数据属性，
       真正的取值交给 assets/seasonal-room.css 的 [data-bg="light"] 选择器（内联不得压过样式表） -->
  <div
    :class="[entranceClass, { compact }]"
    ref="entranceRef"
    class="view-entrance sr room-seasonal"
    :style="accentVars"
  >
    <!-- 氛围背景层：岁时阁 · 四季轮回 -->
    <div data-enter class="sr-ambient" aria-hidden="true">
      <div class="sr-glow sr-glow--top"></div>
      <div class="sr-glow sr-glow--bottom"></div>
      <!-- 岁时 SVG 装饰 -->
      <div class="sr-svg-decor" aria-hidden="true">
        <svg viewBox="0 0 600 800" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="srCoreGlow" cx="50%" cy="30%" r="50%">
              <stop offset="0%" stop-color="var(--sr-accent)" stop-opacity="0.06"/>
              <stop offset="100%" stop-color="var(--sr-accent)" stop-opacity="0"/>
            </radialGradient>
            <filter id="srStarGlow">
              <feGaussianBlur stdDeviation="1" result="blur"/>
              <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>
          <!-- 中心光晕 -->
          <circle cx="300" cy="250" r="280" fill="url(#srCoreGlow)"/>
          <!-- 岁时环装饰 -->
          <g opacity="0.04" stroke="var(--sr-accent)" stroke-width="0.6" fill="none" class="sr-ring-decor">
            <circle cx="300" cy="300" r="180"/>
            <circle cx="300" cy="300" r="140"/>
            <circle cx="300" cy="300" r="100"/>
            <line x1="300" y1="120" x2="300" y2="480"/>
            <line x1="120" y1="300" x2="480" y2="300"/>
            <line x1="173" y1="173" x2="427" y2="427"/>
            <line x1="173" y1="427" x2="427" y2="173"/>
          </g>
          <!-- 星辰光点 -->
          <g fill="var(--sr-accent)" opacity="0.06" filter="url(#srStarGlow)" class="sr-stars">
            <circle cx="80" cy="120" r="1.5" class="sr-star sr-star--1"/>
            <circle cx="520" cy="100" r="2" class="sr-star sr-star--2"/>
            <circle cx="150" cy="250" r="1.2" class="sr-star sr-star--3"/>
            <circle cx="450" cy="280" r="1.8" class="sr-star sr-star--4"/>
            <circle cx="100" cy="400" r="1.5" class="sr-star sr-star--5"/>
            <circle cx="500" cy="420" r="1.3" class="sr-star sr-star--6"/>
            <circle cx="200" cy="180" r="1" class="sr-star sr-star--7"/>
            <circle cx="400" cy="160" r="1.7" class="sr-star sr-star--8"/>
            <circle cx="280" cy="500" r="1.4" class="sr-star sr-star--9"/>
            <circle cx="350" cy="520" r="1.1" class="sr-star sr-star--10"/>
          </g>
          <!-- 春枝 -->
          <g opacity="0.04" stroke="var(--sr-accent)" stroke-width="0.7" fill="none" class="sr-season-branch sr-branch--spring">
            <path d="M50,150 Q60,130 70,140 Q80,150 75,165"/>
            <path d="M70,140 Q85,125 95,135"/>
            <path d="M75,165 Q90,170 100,160"/>
            <ellipse cx="60" cy="145" rx="4" ry="2.5" fill="var(--sr-accent)" transform="rotate(-20 60 145)"/>
            <ellipse cx="95" cy="130" rx="3.5" ry="2" fill="var(--sr-accent)" transform="rotate(15 95 130)"/>
            <ellipse cx="100" cy="155" rx="3" ry="2" fill="var(--sr-accent)" transform="rotate(-10 100 155)"/>
          </g>
          <!-- 秋叶 -->
          <g opacity="0.04" stroke="var(--sr-accent)" stroke-width="0.7" fill="none" class="sr-season-branch sr-branch--autumn">
            <path d="M550,200 Q540,180 530,190 Q520,200 525,215"/>
            <path d="M530,190 Q515,175 505,185"/>
            <ellipse cx="535" cy="195" rx="4" ry="2.5" fill="var(--sr-accent)" transform="rotate(20 535 195)"/>
            <ellipse cx="505" cy="180" rx="3.5" ry="2" fill="var(--sr-accent)" transform="rotate(-15 505 180)"/>
          </g>
          <!-- 风雪粒子 -->
          <g fill="var(--sr-accent)" opacity="0.03" class="sr-snow-particles">
            <circle cx="180" cy="550" r="2" class="sr-snow sr-snow--1"/>
            <circle cx="420" cy="580" r="1.5" class="sr-snow sr-snow--2"/>
            <circle cx="300" cy="620" r="1.8" class="sr-snow sr-snow--3"/>
            <circle cx="150" cy="650" r="1.3" class="sr-snow sr-snow--4"/>
            <circle cx="450" cy="670" r="2" class="sr-snow sr-snow--5"/>
          </g>
          <!-- 夏萤 -->
          <g fill="var(--sr-accent)" opacity="0.04" class="sr-fireflies">
            <circle cx="250" cy="350" r="1.5" class="sr-firefly sr-firefly--1"/>
            <circle cx="380" cy="380" r="1.2" class="sr-firefly sr-firefly--2"/>
            <circle cx="320" cy="420" r="1.8" class="sr-firefly sr-firefly--3"/>
            <circle cx="200" cy="400" r="1.3" class="sr-firefly sr-firefly--4"/>
          </g>
        </svg>
      </div>
      <!-- 中式水墨意境层（深化 第五波 · 节气意境背景） -->
      <SeasonMoodBackdrop
        v-if="showTraditional && showSeasonMood"
        :accent-rgb="moodAccentRgb"
        :motif="mood.motif"
      />
    </div>
    <!-- 统一房间头 + 统一内容区（RoomLayout） -->
    <RoomLayout title="岁时阁" kicker="岁时有序，仪式长存" align="center" data-enter>
    <!-- 定音四幕入口：四幕页此前只有路由无入口，挂到房间头 actions 使其可点可达 -->
    <template #actions>
      <button
        type="button"
        class="sr-dingyin-entry"
        data-test="dingyin-four-acts-entry"
        @click="goDingyinFourActs"
      >定音四幕</button>
    </template>

    <!-- 分区导航：吸顶常驻，一键直达；可随时切回单列旧版 -->
    <nav class="sr-zone-nav" aria-label="岁时阁分区导航" data-test="sr-zone-nav">
      <button
        v-for="z in zones"
        :key="z.id"
        type="button"
        class="sr-zone-chip"
        :class="{ active: activeZone === z.id }"
        :data-test="'sr-zone-' + z.id"
        :aria-current="activeZone === z.id ? 'true' : undefined"
        @click="gotoZone(z.id)"
      >{{ z.icon }} {{ z.label }}</button>
      <button
        type="button"
        class="sr-zone-mode"
        data-test="sr-zone-mode"
        :aria-pressed="compact ? 'true' : 'false'"
        :title="compact ? '切回单列布局' : '切回双栏分区布局'"
        @click="compact = !compact"
      >{{ compact ? '单列' : '双栏' }}</button>
      <button
        type="button"
        class="sr-zone-mode"
        data-test="sr-fold-all"
        :aria-pressed="allExpanded ? 'true' : 'false'"
        :title="allExpanded ? '收起历法全部面板' : '展开历法全部面板'"
        @click="toggleAllFolds"
      >{{ allExpanded ? '全部收起' : '全部展开' }}</button>
    </nav>

    <div class="sr-zone" id="sr-zone-today">
    <!-- 今日历面速览：把「七曜 / 二十八宿」作为每日联动卡挂到岁时阁顶部，
         复用 useLuminary()（跨房 composable），证明黄历核心字段可作为共享时序数据被其他房间消费。
         详情面板的「值宿双体系对照」仍保留，此处只放速览。 -->
    <DailyAlmanacChip margin="0 auto var(--hf-s-lg)" />

    <!-- 统计概览 -->
    <section data-enter class="sr-stats-section">
      <div class="sr-stats-row">
        <div class="sr-stat-card">
          <span class="sr-stat-label">总仪式</span>
          <strong class="sr-stat-value">{{ srStats.total }}</strong>
          <span class="sr-stat-note">全部已登记</span>
        </div>
        <div class="sr-stat-card">
          <span class="sr-stat-label">今年完成</span>
          <strong class="sr-stat-value">{{ srStats.thisYear }}</strong>
          <span class="sr-stat-note">本年度累计</span>
        </div>
        <div class="sr-stat-card">
          <span class="sr-stat-label">连续天数</span>
          <strong class="sr-stat-value">{{ srStats.streak }}</strong>
          <span class="sr-stat-note">持续打卡</span>
        </div>
      </div>
    </section>

    <!-- 季节完成统计 -->
    <section data-enter class="sr-season-stats-section">
      <h2 class="sr-h2">📊 季节完成统计</h2>
      <div class="sr-distribution-bar">
        <div v-for="sd in seasonDistribution" :key="sd.season" class="sr-dist-item">
          <span class="sr-dist-label">{{ sd.icon }} {{ sd.label }}</span>
          <div class="sr-dist-track">
            <div class="sr-dist-fill" :class="sd.season" :style="{ width: sd.pct + '%' }"></div>
          </div>
          <span class="sr-dist-count">{{ sd.count }}</span>
        </div>
      </div>
    </section>

    <!-- 岁时档案（INCR-15）档案概览/季节分布/岁时健康/温和洞察 -->
    <SeasonalArchivePanel :rituals="srCtx.rituals.value" />

    <!-- 岁时桥（INCR-374 补挂载孤儿引擎 seasonal/seasonal-bridge：季节进度/仪式节律/光茧蜕变/季节情绪/转换仪式/时节建议/年度回顾） -->
    <section data-enter class="sr-bridge-section">
      <SeasonalBridgePanel />
    </section>

    <!-- 岁时环 -->
    <div data-enter class="sr-ring-container">
      <div class="sr-season-ring">
        <div
          v-for="t in SOLAR_TERMS"
          :key="t.name"
          class="sr-ring-node"
          :class="{active:t===termCtx.currentTerm.value,upcoming:t===termCtx.upcomingTerm.value}"
          :style="termCtx.nodeAngle(t)"
          role="button"
          tabindex="0"
          :aria-pressed="t===termCtx.currentTerm.value"
          :aria-label="'查看节气 ' + t.name"
          @click="selectedTerm=t"
          @keydown.enter.prevent="selectedTerm=t"
          @keydown.space.prevent="selectedTerm=t"
          :title="t.name"
        >
          <span class="sr-rn-dot"/>
          <span class="sr-rn-label" v-if="t===termCtx.currentTerm.value||t===termCtx.upcomingTerm.value">{{t.name}}</span>
        </div>
        <div class="sr-ring-center">{{termCtx.currentTerm.value?.icon||'🌱'}}</div>
      </div>
    </div>

    <!-- 当前节气 -->
    <div data-enter class="sr-current-term" v-if="termCtx.currentTerm.value">
      <span class="sr-term-icon">{{termCtx.currentTerm.value.icon}}</span>
      <div><strong>{{termCtx.currentTerm.value.name}}</strong><p class="sr-term-desc">{{termCtx.currentTerm.value.desc}}</p></div>
    </div>

    <!-- 此刻时令 · 自动记录时辰/节气/天气/季节（zeitgeist 引擎，INCR-304 补挂载孤儿组件 DiaryAutoMeta：零 props 自持读桥，宿主内 zeitgeist 无第二消费方） -->
    <section data-enter class="sr-zeitgeist-section">
      <h2 class="sr-h2">⏱ 此刻时令</h2>
      <p class="sr-zeitgeist-desc">为日志自动附上时令上下文：时辰、节气、天气与季节，一笔记下。</p>
      <DiaryAutoMeta />
    </section>

    </div>

    <div class="sr-zone" id="sr-zone-rites">
    <!-- 四季仪式 -->
    <section data-enter class="sr-rituals-section">
      <h2 class="sr-h2">🌿 四季仪式</h2>

      <!-- 季节分类标签 -->
      <div class="sr-season-tabs">
        <button
          v-for="s in SEASON_META"
          :key="s.key"
          :class="['sr-season-tab', { active: srCtx.activeSeason.value === s.key }]"
          @click="srCtx.activeSeason.value = s.key"
        >
          <span class="sr-season-tab-icon">{{ s.icon }}</span>
          <span class="sr-season-tab-label">{{ s.label }}</span>
          <span class="sr-season-tab-count">{{ srCtx.seasonRituals(s.key).length }}</span>
        </button>
      </div>

      <!-- 排序 & 搜索 -->
      <div class="sr-sort-bar">
        <button
          v-for="opt in sortOptions"
          :key="opt.field"
          :class="['sr-sort-btn', { active: sortField === opt.field }]"
          @click="setSort(opt.field)"
        >
          <span>{{ opt.label }}</span>
          <span v-if="sortField === opt.field" class="sr-sort-arrow">{{ sortOrder === 'asc' ? '↑' : '↓' }}</span>
        </button>
      </div>
      <div class="sr-search-bar">
        <input v-model="searchQuery" placeholder="搜索仪式名称或描述..." class="sr-input sr-search-input" />
      </div>

      <!-- 仪式卡片列表 -->
      <div class="sr-ritual-cards" v-if="sortedRituals.length > 0">
        <div v-for="(r, index) in sortedRituals" :key="r.id" class="sr-ritual-card" :style="{ animationDelay: `${index * 0.05}s` }">
          <button class="sr-ritual-card-del" @click="srCtx.deleteRitual(r.id)" title="删除仪式">×</button>
          <div class="sr-ritual-card-body">
            <div class="sr-ritual-card-top">
              <span class="sr-ritual-card-name">{{ r.name }}</span>
              <span class="sr-season-tag" :class="r.season">{{ SEASON_META.find(s => s.key === r.season)?.label || r.season }}</span>
            </div>
            <div class="sr-ritual-card-meta">
              <span class="sr-ritual-count">已完成 <strong>{{ r.count }}</strong> 次</span>
              <span v-if="r.lastCompletedAt" class="sr-ritual-last">上次 {{ termCtx.formatDate(r.lastCompletedAt) }}</span>
              <span v-else class="sr-ritual-last never">尚未完成</span>
            </div>
            <p v-if="r.description" class="sr-ritual-desc">{{ r.description }}</p>
            <button class="sr-ritual-complete-btn" @click="srCtx.completeRitual(r.id)">
              <span class="sr-complete-icon">✓</span> 完成
            </button>
          </div>
        </div>
      </div>
      <EmptyState
        v-else
        icon="🕊"
        :title="searchQuery.trim() ? '没有匹配的仪式' : '暂无 ' + (SEASON_META.find(s => s.key === srCtx.activeSeason.value)?.label ?? '') + ' 仪式'"
        :hint="searchQuery.trim() ? '尝试其他关键词' : '在下方的表单中添加一个吧'"
        :glow="false"
        cta-label=""
      />
    </section>

    <!-- 添加仪式表单 -->
    <section data-enter class="sr-add-section">
      <h2 class="sr-h2">✚ 添加仪式</h2>
      <div class="sr-add-form">
        <input v-model="form.name" placeholder="仪式名称" class="sr-input" />
        <select v-model="form.season" class="sr-select">
          <option value="spring">🌸 春</option>
          <option value="summer">☀️ 夏</option>
          <option value="autumn">🍂 秋</option>
          <option value="winter">❄️ 冬</option>
        </select>
        <input v-model="form.description" placeholder="描述（可选）" class="sr-input" />
        <button @click="handleAddRitual" class="sr-btn" :disabled="!form.name">添加</button>
      </div>
    </section>

    <!-- 节日卡片 -->
    <section data-enter v-if="selectedTerm"><h2 class="sr-h2">📋 {{selectedTerm.name}} · 传统习俗</h2>
      <div class="sr-custom-card">
        <p>{{ getTermCustoms(selectedTerm.name) }}</p>
        <span class="sr-custom-source">—— 岁时阁 · 民俗文化</span>
      </div>
    </section>

    <!-- 最近节日 -->
    <section data-enter><h2 class="sr-h2">🎋 最近节日</h2>
      <div class="sr-festival-list" v-if="termCtx.upcomingFestivals.value.length">
        <div v-for="f in termCtx.upcomingFestivals.value" :key="f.name" class="sr-festival-card" role="button" tabindex="0" :aria-label="'查看节日 ' + f.name + ' 详情'" @click="selectedFestival=f" @keydown.enter.prevent="selectedFestival=f" @keydown.space.prevent="selectedFestival=f">
          <span>{{f.icon}}</span>
          <div><strong>{{f.name}}</strong> · {{f.date}}</div>
        </div>
        <div v-if="selectedFestival" class="sr-custom-card" style="margin-top:var(--hf-s-sm)">
          <p>{{ getFestivalInfo(selectedFestival.name) }}</p>
        </div>
      </div>
    </section>

    <!-- 人生仪礼 -->
    <section data-enter><h2 class="sr-h2">🕯 人生仪礼</h2>
      <div v-if="prCtx.lifeRituals.value.length" class="sr-ritual-list">
        <div v-for="r in prCtx.lifeRituals.value" :key="r.id" class="sr-ritual-card">
          <span>{{r.icon||'🕯'}}</span>
          <div class="sr-ritual-info"><span class="sr-ritual-name">{{r.name}}</span><span class="sr-ritual-date">{{r.date}}</span></div>
          <div class="sr-life-actions">
            <button v-if="!r.done" class="sr-life-complete-btn" @click="handleCompleteLifeRitual(r.id)" title="完成仪礼">🦋</button>
            <span v-else class="sr-life-done-badge">✓ 已蜕变</span>
            <button class="sr-del" @click="prCtx.removeLifeRitual(r.id)">×</button>
          </div>
        </div>
      </div>
      <div class="sr-add-row">
        <select v-model="lform.type" class="sr-select"><option value="诞生">👶 诞生</option><option value="成人礼">🎓 成人礼</option><option value="毕业">📜 毕业</option><option value="婚礼">💒 婚礼</option><option value="葬礼">🕊 葬礼</option><option value="other">✨ 其他</option></select>
        <input v-model="lform.date" type="date" class="sr-input" style="width:130px"/>
        <input v-model="lform.note" placeholder="备注" class="sr-input"/>
        <button @click="handleAddLifeRitual" class="sr-btn" :disabled="!lform.date">+</button>
      </div>
    </section>

    <!-- 蜕变光茧动画 -->
    <Teleport to="body">
      <!-- Teleport 后该浮层脱离 .room-seasonal 子树，必须单独绑同一份 accentVars -->
      <div
        v-if="cocoonState !== 'idle'"
        class="cocoon-overlay room-seasonal"
        :style="accentVars"
        @click="cocoonState = 'idle'; hatchingRitualId = null"
      >
        <div class="cocoon-container" @click.stop>
          <svg viewBox="0 0 200 200" class="cocoon-svg">
            <defs>
              <radialGradient id="cocoon-bg" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="rgba(var(--sr-accent-rgb), 0.5)" />
                <stop offset="100%" stop-color="rgba(var(--sr-accent-rgb), 0)" />
              </radialGradient>
              <radialGradient id="cocoon-hatch" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="rgba(var(--sr-glow-rgb),0.8)" />
                <stop offset="60%" stop-color="rgba(var(--sr-accent-rgb), 0.3)" />
                <stop offset="100%" stop-color="rgba(var(--sr-accent-rgb), 0)" />
              </radialGradient>
              <filter id="sparkleBlur">
                <feGaussianBlur stdDeviation="1.5" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
            </defs>

            <!-- 光晕背景 -->
            <circle cx="100" cy="100" r="70" fill="url(#cocoon-bg)" :class="['cocoon-glow', cocoonState]" />

            <!-- 茧组 -->
            <g :class="['cocoon-pupa', cocoonState]">
              <!-- 茧体 -->
              <ellipse cx="100" cy="100" rx="22" ry="40" class="cocoon-body" />
              <!-- 茧的纹理 -->
              <path d="M83,85 Q100,80 117,85" class="cocoon-line" />
              <path d="M80,100 Q100,95 120,100" class="cocoon-line" />
              <path d="M83,115 Q100,110 117,115" class="cocoon-line" />
              <!-- 顶部丝线 -->
              <path d="M100,60 Q105,55 108,50" class="cocoon-thread" />
              <!-- 丝线光点 -->
              <circle cx="108" cy="48" r="1.5" class="cocoon-thread-spark" filter="url(#sparkleBlur)" />
            </g>

            <!-- 蝴蝶组 -->
            <g :class="['cocoon-butterfly', cocoonState]">
              <!-- 左翅 -->
              <path d="M100,92 C70,60 35,55 50,82 C55,95 80,105 100,98" class="butterfly-wing butterfly-wing-left" />
              <!-- 右翅 -->
              <path d="M100,92 C130,60 165,55 150,82 C145,95 120,105 100,98" class="butterfly-wing butterfly-wing-right" />
              <!-- 左后翅 -->
              <path d="M100,98 C78,105 55,115 65,128 C72,135 90,118 100,105" class="butterfly-wing butterfly-wing-hl" />
              <!-- 右后翅 -->
              <path d="M100,98 C122,105 145,115 135,128 C128,135 110,118 100,105" class="butterfly-wing butterfly-wing-hr" />
              <!-- 身体 -->
              <ellipse cx="100" cy="105" rx="2.5" ry="13" class="butterfly-body" />
              <!-- 触角 -->
              <path d="M99,94 Q93,82 88,80" class="butterfly-antenna" />
              <path d="M101,94 Q107,82 112,80" class="butterfly-antenna" />
            </g>

            <!-- 蜕变星尘粒子 -->
            <g :class="['cocoon-sparkles', cocoonState]">
              <circle cx="75" cy="75" r="1.5" class="sparkle sparkle--1" filter="url(#sparkleBlur)"/>
              <circle cx="130" cy="70" r="1" class="sparkle sparkle--2" filter="url(#sparkleBlur)"/>
              <circle cx="65" cy="110" r="1.2" class="sparkle sparkle--3" filter="url(#sparkleBlur)"/>
              <circle cx="140" cy="105" r="1.5" class="sparkle sparkle--4" filter="url(#sparkleBlur)"/>
              <circle cx="90" cy="55" r="1" class="sparkle sparkle--5" filter="url(#sparkleBlur)"/>
              <circle cx="115" cy="50" r="1.3" class="sparkle sparkle--6" filter="url(#sparkleBlur)"/>
              <circle cx="55" cy="90" r="0.8" class="sparkle sparkle--7" filter="url(#sparkleBlur)"/>
              <circle cx="150" cy="85" r="1.1" class="sparkle sparkle--8" filter="url(#sparkleBlur)"/>
            </g>
          </svg>
          <div class="cocoon-state-label">{{ cocoonStateLabel }}</div>
        </div>
      </div>
    </Teleport>

    <!-- 私人仪式 -->
    <section data-enter><h2 class="sr-h2">🕯 私人仪式</h2>
      <div v-if="prCtx.rituals.value.length" class="sr-ritual-list">
        <div v-for="r in prCtx.rituals.value" :key="r.id" class="sr-ritual-card" role="button" tabindex="0" :aria-label="'编辑仪式 ' + r.name" @click="handleEditRitual(r)" @keydown.enter.prevent="handleEditRitual(r)" @keydown.space.prevent="handleEditRitual(r)">
          <span>{{r.icon||'🕯'}}</span>
          <div class="sr-ritual-info"><span class="sr-ritual-name">{{r.name}}</span><span class="sr-ritual-date">{{r.date}} · {{r.note||'待记录'}}</span></div>
          <button class="sr-del" @click.stop="prCtx.removeRitual(r.id)">×</button>
        </div>
      </div>
      <div class="sr-add-row">
        <input v-model="rform.name" placeholder="仪式名称" class="sr-input"/>
        <input v-model="rform.date" type="date" class="sr-input" style="width:130px"/>
        <button @click="handleAddRitualLegacy" class="sr-btn" :disabled="!rform.name">+</button>
      </div>
    </section>

    </div>

    <div class="sr-zone" id="sr-zone-almanac">
    <!-- 季节日志 -->
    <section class="sr-fold" :class="{ 'is-open': folds.journal }">
      <button type="button" class="sr-fold-head" :aria-expanded="folds.journal ? 'true' : 'false'" data-test="fold-journal" @click="toggleFold('journal')">
        <span class="sr-fold-icon">🗓</span><span class="sr-fold-title">季节日志</span><span class="sr-fold-chev" aria-hidden="true">▾</span>
      </button>
      <div v-show="folds.journal" class="sr-fold-body"><JournalPanel /></div>
    </section>

    <!-- 黄历月历（本地静态推算：干支 / 农历 / 值神 / 建除 / 冲煞 / 神煞 / 彭祖 / 胎神 / 时辰宜忌，只呈现不评判） -->
    <section class="sr-fold" :class="{ 'is-open': folds.calendar }">
      <button type="button" class="sr-fold-head" :aria-expanded="folds.calendar ? 'true' : 'false'" data-test="fold-calendar" @click="toggleFold('calendar')">
        <span class="sr-fold-icon">📜</span><span class="sr-fold-title">黄历月历</span><span class="sr-fold-chev" aria-hidden="true">▾</span>
      </button>
      <div v-show="folds.calendar" class="sr-fold-body"><AlmanacCalendar /></div>
    </section>

    <!-- 文明根系（星盘 / 星官表 / 历朝年表 / 择吉 / 家谱 / 财喜罗盘；本地静态数据） -->
    <section class="sr-fold" :class="{ 'is-open': folds.civilization }">
      <button type="button" class="sr-fold-head" :aria-expanded="folds.civilization ? 'true' : 'false'" data-test="fold-civilization" @click="toggleFold('civilization')">
        <span class="sr-fold-icon">✦</span><span class="sr-fold-title">文明根系</span><span class="sr-fold-chev" aria-hidden="true">▾</span>
      </button>
      <div v-show="folds.civilization" class="sr-fold-body"><CivilizationPanel /></div>
    </section>

    <!-- 年度俯瞰（seasonal/overview 引擎：月度分布热力/年度对比/温和洞察，INCR-196） -->
    <section class="sr-fold" :class="{ 'is-open': folds.overview }">
      <button type="button" class="sr-fold-head" :aria-expanded="folds.overview ? 'true' : 'false'" data-test="fold-overview" @click="toggleFold('overview')">
        <span class="sr-fold-icon">◫</span><span class="sr-fold-title">年度俯瞰</span><span class="sr-fold-chev" aria-hidden="true">▾</span>
      </button>
      <div v-show="folds.overview" class="sr-fold-body">
        <SeasonalYearOverviewPanel
          :rituals="srCtx.rituals.value"
          :lifeRituals="prCtx.lifeRituals.value"
          :privateRituals="prCtx.rituals.value"
        />
      </div>
    </section>

    <!-- 岁时气象（INCR-253 补挂载孤儿组件：seasonal/seasonal-analytics 岁时节气健康三轴圆环） -->
    <section class="sr-fold" :class="{ 'is-open': folds.health }">
      <button type="button" class="sr-fold-head" :aria-expanded="folds.health ? 'true' : 'false'" data-test="fold-health" @click="toggleFold('health')">
        <span class="sr-fold-icon">◎</span><span class="sr-fold-title">岁时气象</span><span class="sr-fold-chev" aria-hidden="true">▾</span>
      </button>
      <div v-show="folds.health" class="sr-fold-body">
        <SeasonalHealthPanel :rituals="srCtx.rituals.value" />
      </div>
    </section>

    <!-- 黄历术语词典（第六波：接线 explain-data 孤儿，356 条有释义术语上盘） -->
    <section class="sr-fold" :class="{ 'is-open': folds.glossary }">
      <button type="button" class="sr-fold-head" :aria-expanded="folds.glossary ? 'true' : 'false'" data-test="fold-glossary" @click="toggleFold('glossary')">
        <span class="sr-fold-icon">📖</span><span class="sr-fold-title">黄历术语</span><span class="sr-fold-chev" aria-hidden="true">▾</span>
      </button>
      <div v-show="folds.glossary" class="sr-fold-body"><AlmanacGlossaryPanel /></div>
    </section>

    <!-- 节气知识（第七波：接线 solar-term-data 孤儿，24 节气精确科普上盘） -->
    <section class="sr-fold" :class="{ 'is-open': folds.solarTerm }">
      <button type="button" class="sr-fold-head" :aria-expanded="folds.solarTerm ? 'true' : 'false'" data-test="fold-solarTerm" @click="toggleFold('solarTerm')">
        <span class="sr-fold-icon">❋</span><span class="sr-fold-title">节气知识</span><span class="sr-fold-chev" aria-hidden="true">▾</span>
      </button>
      <div v-show="folds.solarTerm" class="sr-fold-body"><SolarTermPanel /></div>
    </section>

    </div>

    <div class="sr-zone" id="sr-zone-tools">
    <!-- 奇门九宫盘（本地拆补法排盘；组件内开关默认关闭，开启才渲染盘面） -->
    <QimenPanel />

    <!-- 六爻 / 八卦（本地时间起卦 + 方位对照；双开关默认关闭） -->
    <DivinationPanel />

    <!-- 天气三源（手动 / 节气推演 / 联网；面板与联网源均默认关闭） -->
    <WeatherPanel />

    <!-- 黄历壁纸大屏（天气 + 时间 + 四柱 + 节气 + 九宫盘；默认关闭） -->
    <AlmanacWallpaper />
    </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { getLocalDateKey } from '../utils/time'
import { useSeasonalRituals, usePrivateRituals, useSolarTerms } from '../modules/seasonal'
import { SOLAR_TERMS, SEASON_META, getTermCustoms, getFestivalInfo } from '../modules/seasonal'
import type { SolarTerm, Festival } from '../modules/seasonal/types'
import { useViewEntrance } from '../composables/useViewEntrance'
import JournalPanel from '../components/JournalPanel.vue'
import AlmanacCalendar from '../components/AlmanacCalendar.vue'
import CivilizationPanel from '../components/CivilizationPanel.vue'
import DiaryAutoMeta from '../components/DiaryAutoMeta.vue'
import SeasonalArchivePanel from '../components/SeasonalArchivePanel.vue'
import SeasonalYearOverviewPanel from '../components/SeasonalYearOverviewPanel.vue'
import SeasonalHealthPanel from '../components/SeasonalHealthPanel.vue'
import SeasonalBridgePanel from '../components/SeasonalBridgePanel.vue'
import EmptyState from '../components/EmptyState.vue'
import RoomLayout from '../components/RoomLayout.vue'
import SeasonMoodBackdrop from '../components/SeasonMoodBackdrop.vue'
import { getKV, setKV } from '../engine/storage/kv'
import { seasonalMoodOf } from '../modules/almanac/seasonal-mood'
// 强调色轴单一真源（房间级 --sr-* 族）：中式氛围开关与调色板不再由本视图自行读 KV，
// 消除「本视图读一份 + AlmanacCalendar 读一份」的双重事实源与「切包要刷新」问题。
import { useSeasonalAccent } from '../modules/almanac/use-seasonal-accent'
import AlmanacGlossaryPanel from '../components/AlmanacGlossaryPanel.vue'
import SolarTermPanel from '../components/SolarTermPanel.vue'
import DailyAlmanacChip from '../components/DailyAlmanacChip.vue'
import QimenPanel from '../components/QimenPanel.vue'
import DivinationPanel from '../components/DivinationPanel.vue'
import WeatherPanel from '../components/WeatherPanel.vue'
import AlmanacWallpaper from '../components/AlmanacWallpaper.vue'

// ---- 模块化 composables ----
const { entranceRef, entranceClass } = useViewEntrance()
const router = useRouter()
const srCtx = useSeasonalRituals()
const prCtx = usePrivateRituals()
const termCtx = useSolarTerms()

// ---- 中式氛围 · 节气意境背景（第五波，与四包正交、零强制） ----
// showTraditional / tradPalette 与 accentVars 均来自单一真源 composable（持久化 +
// 跨标签页同步都在那里做），此处只保留本房间独有的「意境背景」开关。
const { tradOn: showTraditional, palette: tradPalette, accentVars } = useSeasonalAccent()
const showSeasonMood = ref(getKV<boolean>('hf:almanac:trad-mood', true))

// 随令意境：调色板选中「随节气」→ 主色跟随真实节气；固定调色板 → 跟随该色；母题恒按真实季节
const mood = computed(() => seasonalMoodOf(new Date(), tradPalette.value))
/**
 * 意境背景主色通道：theme（跟随大主题，默认）时用全局 --accent-rgb 变量引用，
 * 让水墨晕染随风格包实时联动；其余包沿用 mood 计算的该包 RGB（母题仍按真实季节）。
 * 注意 SeasonMoodBackdrop 用 RGB 通道串注入 SVG stop-color，var(--accent-rgb) 在此处
 * 作为 CSS 变量引用会被浏览器解析为全局通道值。
 */
const moodAccentRgb = computed(() =>
  tradPalette.value === 'theme' ? 'var(--accent-rgb)' : mood.value.accentRgb,
)

// ---- 房间排版：双栏分区 + 吸顶导航（默认开，可一键回退单列） ----
// 分区容器在单列模式下用 display:contents，DOM 保留但盒子消失 ⇒ 与旧版布局等价。
const COMPACT_KEY = 'hf:seasonal:compact-layout'
const compact = ref(getKV<boolean>(COMPACT_KEY, true))
watch(compact, (v) => setKV(COMPACT_KEY, v))

// ---- 历法分区折叠（超级自定义 · 零强制）----
// 历法分区堆 7 个大组件全展开时高达 4103px（全页 61%），是「一直下滑太多次」的主因。
// 默认只展开月历，其余收起 ⇒ 首屏大幅缩短；用户可逐块或一键全展开，状态持久化。
// 用 v-show 而非 v-if：折叠只隐藏 DOM，子组件内部开关/输入状态不丢。
const FOLD_KEY = 'hf:seasonal:almanac-folds'
type TFoldKey = 'journal' | 'calendar' | 'civilization' | 'overview' | 'health' | 'glossary' | 'solarTerm'
const FOLD_KEYS: TFoldKey[] = ['journal', 'calendar', 'civilization', 'overview', 'health', 'glossary', 'solarTerm']
const DEFAULT_FOLDS: Record<TFoldKey, boolean> = {
  journal: false, calendar: true, civilization: false, overview: false,
  health: false, glossary: false, solarTerm: false,
}
function readFolds(): Record<TFoldKey, boolean> {
  const saved = getKV<Partial<Record<TFoldKey, boolean>>>(FOLD_KEY, {})
  // 逐键合并默认值：老用户无该 KV / 新增块 ⇒ 回落默认，不整体覆盖。
  const out = { ...DEFAULT_FOLDS }
  for (const k of FOLD_KEYS) if (typeof saved?.[k] === 'boolean') out[k] = saved[k] as boolean
  return out
}
const folds = ref<Record<TFoldKey, boolean>>(readFolds())
watch(folds, (v) => setKV(FOLD_KEY, v), { deep: true })
const allExpanded = computed(() => FOLD_KEYS.every((k) => folds.value[k]))
function toggleFold(k: TFoldKey): void { folds.value[k] = !folds.value[k] }
function toggleAllFolds(): void {
  const next = !allExpanded.value
  for (const k of FOLD_KEYS) folds.value[k] = next
}
const zones = [
  { id: 'today', label: '今日', icon: '◉' },
  { id: 'rites', label: '仪式', icon: '❋' },
  { id: 'almanac', label: '历法', icon: '☷' },
  { id: 'tools', label: '术数工具', icon: '◇' },
] as const
const activeZone = ref<string>('today')
function gotoZone(id: string): void {
  activeZone.value = id
  const zone = document.getElementById('sr-zone-' + id)
  // 单列模式下分区容器是 display:contents（无盒子），退到首个子元素滚动。
  const target = zone && getComputedStyle(zone).display === 'contents' ? zone.firstElementChild : zone
  target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function goDingyinFourActs(): void {
  router.push('/dingyin-four-acts')
}

// kv 走 schema 单键存储，同标签页 setKV 不触发 storage 事件；跨标签页可同步。
// 注：trad-on / trad-palette 的跨标签页同步已由 use-seasonal-accent 模块级监听接管，
//     这里只同步本房间独有的 trad-mood，避免重复读取。
function syncTradState(): void {
  showSeasonMood.value = getKV<boolean>('hf:almanac:trad-mood', true)
}
onMounted(() => window.addEventListener('storage', syncTradState))
onBeforeUnmount(() => {
  window.removeEventListener('storage', syncTradState)
  clearCocoonTimers()
})

// ---- 节气/节日选中状态 ----
const selectedTerm = ref<SolarTerm | null>(null)
const selectedFestival = ref<Festival | null>(null)

// ---- 四季仪式表单 ----
const form = reactive({
  name: '',
  season: 'spring' as 'spring' | 'summer' | 'autumn' | 'winter',
  description: '',
})

function handleAddRitual(): void {
  srCtx.addRitual(form.name, form.season, form.description)
  form.name = ''
  form.season = 'spring'
  form.description = ''
}

// ---- 排序 & 搜索状态 ----
const sortField = ref<'name' | 'count' | 'lastCompleted'>('count')
const sortOrder = ref<'asc' | 'desc'>('desc')
const searchQuery = ref('')

const sortOptions = [
  { field: 'name' as const, label: '名称' },
  { field: 'count' as const, label: '完成次数' },
  { field: 'lastCompleted' as const, label: '最近完成' },
]

function setSort(field: 'name' | 'count' | 'lastCompleted'): void {
  if (sortField.value === field) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortField.value = field
    sortOrder.value = 'desc'
  }
}

/** 排序 & 过滤后的仪式列表 */
const sortedRituals = computed(() => {
  let list = srCtx.currentSeasonRituals.value
  // 搜索过滤
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.trim().toLowerCase()
    list = list.filter(r =>
      r.name.toLowerCase().includes(q) ||
      (r.description && r.description.toLowerCase().includes(q))
    )
  }
  // 排序
  const order = sortOrder.value === 'asc' ? 1 : -1
  return [...list].sort((a, b) => {
    if (sortField.value === 'name') {
      return order * a.name.localeCompare(b.name)
    }
    if (sortField.value === 'count') {
      return order * (a.count - b.count)
    }
    // lastCompleted
    const aVal = a.lastCompletedAt ? new Date(a.lastCompletedAt).getTime() : 0
    const bVal = b.lastCompletedAt ? new Date(b.lastCompletedAt).getTime() : 0
    return order * (aVal - bVal)
  })
})

/** 季节分布统计 */
const seasonDistribution = computed(() => {
  const seasons = ['spring', 'summer', 'autumn', 'winter'] as const
  const total = srCtx.rituals.value.length || 1
  return seasons.map(s => {
    const count = srCtx.rituals.value.filter(r => r.season === s).length
    return {
      season: s,
      label: SEASON_META.find(m => m.key === s)?.label || s,
      icon: SEASON_META.find(m => m.key === s)?.icon || '',
      count,
      pct: Math.round((count / total) * 100),
    }
  })
})

// ---- 私人仪式表单 ----
const rform = reactive({ name: '', date: '' })
const lform = reactive({ type: '诞生', date: '', note: '' })

function handleAddRitualLegacy(): void {
  // ⚠️ 落库日期按本地日历日（与 seasonal-store 的 date 日键口径一致）
  prCtx.addRitual(rform.name, rform.date || getLocalDateKey())
  rform.name = ''
  rform.date = ''
}

function handleEditRitual(r: { id: string; note: string }): void {
  const n = prompt('记录感受', r.note)
  if (n !== null) {
    prCtx.editRitual(r.id, n)
  }
}

function handleAddLifeRitual(): void {
  prCtx.addLifeRitual(lform.type, lform.date || getLocalDateKey(), lform.note)
  lform.note = ''
}

// ---- 蜕变光茧动画 ----
const cocoonState = ref<'idle' | 'cocooning' | 'hatching' | 'emerged'>('idle')
const hatchingRitualId = ref<string | null>(null)

// 保存 timer ID 用于卸载时清理，防止组件销毁后异步回调触发 Vue patch 到已分离 DOM
let cocoonTimers: ReturnType<typeof setTimeout>[] = []

function clearCocoonTimers(): void {
  for (const t of cocoonTimers) clearTimeout(t)
  cocoonTimers = []
}

function scheduleCocoonTransition(fn: () => void, delay: number): void {
  const id = setTimeout(() => {
    cocoonTimers = cocoonTimers.filter(t => t !== id)
    fn()
  }, delay)
  cocoonTimers.push(id)
}

const cocoonStateLabel = computed(() => {
  const labels: Record<string, string> = {
    cocooning: '蜕变中...',
    hatching: '破茧而出',
    emerged: '化蝶飞去',
  }
  return labels[cocoonState.value] || ''
})

function handleCompleteLifeRitual(id: string): void {
  const ritual = prCtx.lifeRituals.value.find(r => r.id === id)
  if (!ritual) return

  // 标记为已完成
  prCtx.completeLifeRitual(id)

  // 清掉上一轮未完成的动画 timer（防止连续触发时叠加）
  clearCocoonTimers()

  // 触发光茧动画序列
  hatchingRitualId.value = id
  cocoonState.value = 'cocooning'

  scheduleCocoonTransition(() => { cocoonState.value = 'hatching' }, 1000)
  scheduleCocoonTransition(() => { cocoonState.value = 'emerged' }, 2000)
  scheduleCocoonTransition(() => {
    cocoonState.value = 'idle'
    hatchingRitualId.value = null
  }, 3000)
}

// 对外暴露统计（兼容模板引用）
const srStats = srCtx.stats
</script>

<style scoped>
/* ===== 暖琥珀主题 ===== */
.sr {
  position: relative;
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  /* 左右/顶部内边距交给 RoomLayout 统一内容区，根仅保留底部浮层避让 */
  padding: 0 0 var(--hf-bottom-safe, 80px);
  min-height: 100%;
  background: transparent;
  color: var(--text-primary);
  overflow-y: auto;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .sr { max-width: var(--hf-content-width-wide, 860px); }
}

/* ===== 分区排版：单列（旧版）为默认盒子，双栏模式下分区容器退化为 display:contents ===== */
.sr-zone { display: contents; }
.sr.compact { max-width: min(1120px, 100%); }
.sr.compact .sr-zone {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hf-s-lg);
  align-items: start;
}
.sr.compact .sr-zone > * { min-width: 0; }
/* 整月历 / 文明根系 / 节气知识是宽表，跨双列避免挤压 */
.sr.compact #sr-zone-almanac > :nth-child(2),
.sr.compact #sr-zone-almanac > :nth-child(3),
.sr.compact #sr-zone-almanac > :nth-child(7) { grid-column: 1 / -1; }

/* ===== 历法分区折叠卡片：默认只展开月历，其余收起，零强制可全部展开 ===== */
.sr-fold { min-width: 0; border: 1px solid var(--card-border, var(--border-color)); border-radius: var(--hf-r-lg, 12px); background: var(--bg-surface); overflow: hidden; }
.sr-fold-head {
  display: flex; align-items: center; gap: var(--hf-s-sm, 8px); width: 100%;
  padding: 10px 14px; border: 0; background: transparent; cursor: pointer;
  font: inherit; font-size: var(--hf-f-sm, 13px); font-weight: 600; color: var(--text-primary); text-align: left;
}
.sr-fold-head:hover { background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.06); }
.sr-fold-head:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.sr-fold-icon { font-size: 15px; line-height: 1; }
.sr-fold-title { flex: 1; }
.sr-fold-chev { font-size: var(--hf-f-xs, 12px); color: var(--text-secondary); transition: transform var(--hf-motion-sm, 150ms) ease; }
.sr-fold.is-open .sr-fold-chev { transform: rotate(180deg); }
.sr-fold-body { padding: 0 var(--hf-s-md, 12px) var(--hf-s-md, 12px); }
/* 折叠态：header 保留，body 由 v-show 隐藏；压低视觉权重但保持可点 */
.sr-fold:not(.is-open) .sr-fold-head { color: var(--text-secondary); }

.sr-zone-nav {
  position: sticky;
  top: 0;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.14);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
}
.sr-zone-chip,
.sr-zone-mode {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid transparent;
  border-radius: var(--hf-r-pill);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease;
}
.sr-zone-chip:hover,
.sr-zone-mode:hover { background: rgba(var(--sr-accent-rgb), 0.08); color: var(--text-primary); }
.sr-zone-chip.active {
  background: rgba(var(--sr-accent-rgb), 0.16);
  border-color: rgba(var(--sr-accent-rgb), 0.26);
  color: var(--sr-accent-text);
}
.sr-zone-mode {
  margin-left: auto;
  border-color: rgba(var(--sr-accent-rgb), 0.18);
}
.sr-zone-chip:focus-visible,
.sr-zone-mode:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

@media (max-width: 1180px) {
  .sr.compact { max-width: 600px; }
  .sr.compact .sr-zone { display: contents; }
}

/* 氛围背景层 */
.sr-ambient {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
}

/* 光晕层 */
.sr-glow {
  position: absolute;
  pointer-events: none;
  transition: opacity 30s ease;
}

.sr-glow--top {
  top: -200px;
  left: 50%;
  transform: translateX(-50%);
  width: 600px;
  height: 400px;
  background: radial-gradient(ellipse at center, rgba(var(--sr-accent-rgb), 0.08) 0%, transparent 70%);
}

.sr-glow--bottom {
  bottom: -200px;
  left: 50%;
  transform: translateX(-50%);
  width: 500px;
  height: 300px;
  background: radial-gradient(ellipse at center, rgba(var(--sr-accent-rgb), 0.05) 0%, transparent 70%);
}

/* SVG 装饰层 */
.sr-svg-decor {
  position: absolute;
  inset: 0;
  z-index: var(--hf-z-base);
  overflow: hidden;
}
.sr-svg-decor svg {
  width: 100%;
  height: 100%;
  opacity: 0.7;
}

/* 岁时环装饰动画 */
.sr-ring-decor {
  animation: sr-ring-rotate 60s linear infinite;
  transform-origin: 300px 300px;
}
@keyframes sr-ring-rotate {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* 星辰闪烁 */
.sr-star {
  animation: sr-star-twinkle 3s ease-in-out infinite;
}
.sr-star--1 { animation-delay: 0s; }
.sr-star--2 { animation-delay: -0.5s; }
.sr-star--3 { animation-delay: -1s; }
.sr-star--4 { animation-delay: -1.5s; }
.sr-star--5 { animation-delay: -2s; }
.sr-star--6 { animation-delay: -2.5s; }
.sr-star--7 { animation-delay: -0.8s; }
.sr-star--8 { animation-delay: -1.8s; }
.sr-star--9 { animation-delay: -0.3s; }
.sr-star--10 { animation-delay: -1.3s; }
@keyframes sr-star-twinkle {
  0%, 100% { opacity: 0.06; }
  50% { opacity: 0.15; }
}

/* 春枝微动 */
.sr-season-branch {
  animation: sr-branch-sway 8s ease-in-out infinite;
}
.sr-branch--autumn {
  animation-delay: -4s;
}
@keyframes sr-branch-sway {
  0%, 100% { transform: translateX(0) rotate(0deg); }
  25% { transform: translateX(2px) rotate(0.5deg); }
  75% { transform: translateX(-2px) rotate(-0.5deg); }
}

/* 风雪飘落 */
.sr-snow {
  animation: sr-snow-fall 10s linear infinite;
}
.sr-snow--1 { animation-delay: 0s; }
.sr-snow--2 { animation-delay: -2s; }
.sr-snow--3 { animation-delay: -4s; }
.sr-snow--4 { animation-delay: -6s; }
.sr-snow--5 { animation-delay: -8s; }
@keyframes sr-snow-fall {
  0% { transform: translateY(-20px) translateX(0); opacity: 0.03; }
  50% { transform: translateY(10px) translateX(10px); opacity: 0.06; }
  100% { transform: translateY(-20px) translateX(0); opacity: 0.03; }
}

/* 夏萤飞舞 */
.sr-firefly {
  animation: sr-firefly-dance 6s ease-in-out infinite;
}
.sr-firefly--1 { animation-delay: 0s; }
.sr-firefly--2 { animation-delay: -1.5s; }
.sr-firefly--3 { animation-delay: -3s; }
.sr-firefly--4 { animation-delay: -4.5s; }
@keyframes sr-firefly-dance {
  0%, 100% { transform: translate(0, 0); opacity: 0.04; }
  25% { transform: translate(15px, -10px); opacity: 0.08; }
  50% { transform: translate(-5px, -20px); opacity: 0.03; }
  75% { transform: translate(-15px, -5px); opacity: 0.07; }
}

/* 统计概览 */
.sr-stats-section {
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

/* 今日历面速览：放在房间头与统计区之间，独立 section 不侵入任何既有块 */
.sr-stats-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}

.sr-stat-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-sm);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.08);
  text-align: center;
  position: relative;
  overflow: hidden;
}

.sr-stat-card::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: var(--hf-r-lg);
  background: linear-gradient(135deg, rgba(var(--sr-accent-rgb), 0.05) 0%, transparent 50%);
  pointer-events: none;
}

.sr-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--sr-accent-text);
  letter-spacing: 1px;
}

.sr-stat-value {
  font-size: var(--hf-f-2xl);
  font-weight: 600;
  color: var(--sr-accent-text);
  line-height: 1.2;
  text-shadow: 0 0 20px rgba(var(--sr-accent-rgb), 0.2);
}

.sr-stat-note {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}

/* 岁时环 */
.sr-ring-container {
  display: flex;
  justify-content: center;
  margin-bottom: var(--hf-s-xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.sr-season-ring {
  position: relative;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  border: 1px solid rgba(var(--sr-accent-rgb), 0.1);
  background: rgba(var(--bg-card-rgb), 0.2);
}

.sr-ring-node {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 20px;
  height: 20px;
  margin: -10px;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;

  min-height: var(--hf-ctrl-mini);
  min-width: 24px;
}

.sr-ring-node:hover {
  transform: scale(1.3);
}

.sr-ring-node:focus-visible {
  outline: 2px solid var(--sr-accent);
  outline-offset: 1px;
  border-radius: 50%;
}

.sr-ring-node.active .sr-rn-dot {
  background: var(--sr-accent);
  box-shadow: 0 0 10px rgba(var(--sr-accent-rgb), 0.5);
}

.sr-ring-node.upcoming .sr-rn-dot {
  background: rgba(var(--sr-accent-rgb), 0.4);
}

.sr-rn-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: rgba(var(--sr-accent-rgb), 0.15);
  display: block;
}

.sr-rn-label {
  position: absolute;
  font-size: var(--hf-f-micro);
  white-space: nowrap;
  top: -14px;
  opacity: 0.5;
  color: var(--text-primary);
}

.sr-ring-center {
  position: absolute;
  inset: 30%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-5xl);
  border-radius: 50%;
  background: rgba(var(--bg-card-rgb), 0.3);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.06);
}

/* 当前节气 */
.sr-current-term {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.08);
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.sr-term-icon {
  font-size: var(--hf-icon-xl);
}

.sr-term-desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); /* W2: 0.45 deep 3.65 -> 0.6; light override below unchanged */
  margin-top: var(--hf-s-xs);
}

/* 四季仪式 */
.sr-rituals-section {
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

/* 此刻时令 */
.sr-zeitgeist-section {
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}
.sr-zeitgeist-desc {
  margin: var(--hf-s-xs) 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  opacity: 0.62;
}

.sr-season-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
}

.sr-season-tab {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.08);
  background: var(--card-bg);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all 0.2s;
}

.sr-season-tab:hover {
  background: var(--bg-card);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7);
}

.sr-season-tab.active {
  background: rgba(var(--sr-accent-rgb), 0.12);
  border-color: rgba(var(--sr-accent-rgb), 0.25);
  color: var(--sr-accent-text);
}

.sr-season-tab-icon {
  font-size: var(--hf-icon-sm);
}

.sr-season-tab-label {
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}

.sr-season-tab-count {
  margin-left: auto;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--sr-accent-rgb), 0.06);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}

.sr-season-tab.active .sr-season-tab-count {
  background: rgba(var(--sr-accent-rgb), 0.15);
  color: var(--sr-accent-text);
}

.sr-ritual-cards {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.sr-ritual-card {
  position: relative;
  padding: var(--hf-s-md) var(--hf-s-md) var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.08);
  border-left: 2px solid rgba(var(--sr-accent-rgb), 0.15);
  transition: all 0.2s;
}

.sr-ritual-card:hover {
  background: var(--bg-card);
  border-color: rgba(var(--sr-accent-rgb), 0.15);
  border-left-color: rgba(var(--sr-accent-rgb), 0.3);
}
.sr-ritual-card:focus-visible {
  outline: 2px solid var(--sr-accent);
  outline-offset: 1px;
  background: var(--bg-card);
}

.sr-ritual-card-del {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.15);
  cursor: pointer;
  font-size: var(--hf-f-base);
  opacity: 0;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-raised);
}

.sr-ritual-card:hover .sr-ritual-card-del {
  opacity: 1;
}

.sr-ritual-card-del:hover {
  background: rgba(var(--danger-rgb), 0.15);
  color: var(--danger);
}

.sr-ritual-card-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.sr-ritual-card-top {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.sr-ritual-card-name {
  font-size: var(--hf-f-base);
  font-weight: 500;
  color: var(--text-primary);
}

.sr-season-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-weight: 500;
}

/* 季节标记：全部走 --sr-season-* 语义位（D6 白名单）。
   修正前：春吃强调色、夏借 --danger、秋硬编码 #cf8b6b、冬用天蓝 #7cb8ff —— 四处语义错误。 */
.sr-season-tag.spring {
  background: rgba(var(--sr-season-spring-rgb), 0.12);
  color: var(--sr-season-spring);
}

.sr-season-tag.summer {
  background: rgba(var(--sr-season-summer-rgb), 0.12);
  color: var(--sr-season-summer);
}

.sr-season-tag.autumn {
  background: rgba(var(--sr-season-autumn-rgb), 0.12);
  color: var(--sr-season-autumn);
}

.sr-season-tag.winter {
  background: rgba(var(--sr-season-winter-rgb), 0.12);
  color: var(--sr-season-winter);
}

.sr-ritual-card-meta {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
}

.sr-ritual-count {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
}

.sr-ritual-count strong {
  color: var(--sr-accent-text);
}

.sr-ritual-last {
  font-size: var(--hf-f-xs);
  color: rgba(var(--sr-accent-rgb), 0.5);
}

.sr-ritual-last.never {
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.25);
}

.sr-ritual-desc {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45);
  margin: 0;
}

.sr-ritual-complete-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.2);
  background: rgba(var(--sr-accent-rgb), 0.08);
  color: var(--sr-accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all 0.2s;
  align-self: flex-start;
}

.sr-ritual-complete-btn:hover {
  background: rgba(var(--sr-accent-rgb), 0.15);
  border-color: rgba(var(--sr-accent-rgb), 0.35);
  /* 原为硬编码暖白 #f0ddd0：浅底下几乎不可读 ⇒ 改走主题主文本色，深浅两底均达标 */
  color: var(--text-primary);
}

.sr-complete-icon {
  font-size: var(--hf-icon-micro);
  font-weight: 700;
}


/* 添加仪式表单 */
.sr-add-section {
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.sr-add-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.08);
}

.sr-add-form .sr-input,
.sr-add-form .sr-select {
  width: 100%;
  box-sizing: border-box;
}

.sr-add-form .sr-btn {
  align-self: flex-end;
}

/* 通用卡片 */
.sr-custom-card {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.08);
  margin-top: var(--hf-s-sm);
}

.sr-custom-card p {
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  margin: 0;
  color: var(--text-primary);
}

.sr-custom-source {
  font-size: var(--hf-f-micro);
  opacity: 0.25;
  margin-top: var(--hf-s-xs);
  display: block;
  text-align: right;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
}

/* 通用 section 标题 */
section {
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

/* 原标题规则 `section h3` 已移除：
   ① h3 已升为 h2（页面此前无 h1/h2，标题层级从 h3 起跳，语义越级）；
   ② 旧规则用裸 rgba(232,221,208,0.7)，浅底下近乎不可读；
   ③ 标题样式改由全局 .sr-h2 承担（方案 §2.7：描金竖线 + var(--text-primary)），
      深浅两底均达标，且与岁时阁房间级令牌同源。 */

/* 节日列表 */
.sr-festival-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.sr-festival-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.08);
  cursor: pointer;
  font-size: var(--hf-f-base);
  transition: all 0.2s;
  color: var(--text-primary);
}

.sr-festival-card:hover {
  background: var(--bg-card);
  border-color: rgba(var(--sr-accent-rgb), 0.15);
}
.sr-festival-card:focus-visible {
  outline: 2px solid var(--sr-accent);
  outline-offset: 1px;
  background: var(--bg-card);
}

/* 仪式列表 */
.sr-ritual-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}

.sr-ritual-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.sr-ritual-name {
  font-size: var(--hf-f-base);
  font-weight: 500;
  color: var(--text-primary);
}

.sr-ritual-date {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4);
}

/* 删除按钮 */
.sr-del {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.15);
  cursor: pointer;
  opacity: 0;
  font-size: var(--hf-f-xs);
  display: flex;
  align-items: center;
  justify-content: center;
}

.sr-ritual-card:hover .sr-del {
  opacity: 1;
}

.sr-del:hover {
  color: var(--danger);
}

/* 添加行 */
.sr-add-row {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

/* 表单控件 */
.sr-input {
  flex: 1;
  min-width: 80px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.1);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color 0.2s;
}

.sr-input:focus {
  border-color: rgba(var(--sr-accent-rgb), 0.25);
}

.sr-input::placeholder {
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.25);
}

.sr-select {
  padding: var(--hf-s-sm);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.1);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color 0.2s;
}

.sr-select:focus {
  border-color: rgba(var(--sr-accent-rgb), 0.25);
}

/* 定音四幕入口与普通按钮共用同一组主题令牌声明（不新增色值/渐变/阴影），
   单独类名避免与表单 `.sr-btn` 撞选择器而改变既有测试/行为。 */
.sr-btn,
.sr-dingyin-entry {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.3);
  background: rgba(var(--sr-accent-rgb), 0.1);
  color: var(--sr-accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s;
}

.sr-btn:hover:not(:disabled),
.sr-dingyin-entry:hover {
  background: rgba(var(--sr-accent-rgb), 0.18);
  border-color: rgba(var(--sr-accent-rgb), 0.45);
}

.sr-btn:disabled,
.sr-dingyin-entry:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* 时段指示器 — 氛围增强 */
.sr-season-ring {
  animation: ring-pulse 6s ease-in-out infinite;
}

@keyframes ring-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(var(--sr-accent-rgb), 0.05); }
  50% { box-shadow: 0 0 20px 4px rgba(var(--sr-accent-rgb), 0.08); }
}

.sr-stat-card {
  animation: card-fade-in 0.6s ease-out both;
}

.sr-stat-card:nth-child(1) { animation-delay: 0.1s; }
.sr-stat-card:nth-child(2) { animation-delay: 0.2s; }
.sr-stat-card:nth-child(3) { animation-delay: 0.3s; }

@keyframes card-fade-in {
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: translateY(0); }
}

.sr-ritual-card {
  animation: ritual-card-in 0.4s ease-out both;
}

@keyframes ritual-card-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ===== 排序按钮 ===== */
.sr-sort-bar {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}

.sr-sort-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.08);
  background: var(--card-bg);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all 0.25s ease;
}

.sr-sort-btn:hover {
  background: var(--bg-card);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7);
  border-color: rgba(var(--sr-accent-rgb), 0.15);
}

.sr-sort-btn.active {
  background: rgba(var(--sr-accent-rgb), 0.12);
  border-color: rgba(var(--sr-accent-rgb), 0.25);
  color: var(--sr-accent-text);
}

.sr-sort-arrow {
  font-size: var(--hf-f-micro);
  opacity: 0.7;
  transition: transform 0.2s ease;
}

/* ===== 搜索栏 ===== */
.sr-search-bar {
  margin-bottom: var(--hf-s-md);
}

.sr-search-input {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.08);
  background: var(--card-bg);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.sr-search-input:focus {
  border-color: rgba(var(--sr-accent-rgb), 0.25);
  box-shadow: 0 0 12px rgba(var(--sr-accent-rgb), 0.06);
}

.sr-search-input::placeholder {
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.2);
}

/* ===== 季节分布柱状图 ===== */
.sr-distribution-bar {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--sr-accent-rgb), 0.08);
}

.sr-dist-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.sr-dist-label {
  width: 48px;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
  flex-shrink: 0;
}

.sr-dist-track {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-pill);
  background: var(--bg-card);
  overflow: hidden;
}

.sr-dist-fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  transition: width 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
  min-width: 4px;
}

.sr-dist-fill.spring {
  background: linear-gradient(90deg, rgba(var(--sr-season-spring-rgb, var(--sr-accent-rgb)), 0.6), rgba(var(--sr-season-spring-rgb, var(--sr-accent-rgb)), 0.4));
}

.sr-dist-fill.summer {
  background: linear-gradient(90deg, rgba(var(--sr-season-summer-rgb, 255, 107, 107), 0.6), rgba(var(--sr-season-summer-rgb, 255, 107, 107), 0.4));
}

.sr-dist-fill.autumn {
  background: linear-gradient(90deg, rgba(var(--sr-season-autumn-rgb, 251, 146, 60), 0.6), rgba(var(--sr-season-autumn-rgb, 251, 146, 60), 0.4));
}

.sr-dist-fill.winter {
  background: linear-gradient(90deg, rgba(var(--sr-season-winter-rgb, 124, 184, 255), 0.6), rgba(var(--sr-season-winter-rgb, 124, 184, 255), 0.4));
}

.sr-dist-count {
  width: 24px;
  text-align: right;
  font-size: var(--hf-f-xs);
  font-weight: 500;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
  flex-shrink: 0;
}

/* ===== 增强仪式卡片悬停效果 ===== */
.sr-ritual-card {
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.sr-ritual-card:hover {
  background: var(--bg-card);
  border-color: rgba(var(--sr-accent-rgb), 0.15);
  border-left-color: rgba(var(--sr-accent-rgb), 0.3);
  transform: translateY(-1px);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
}

/* ===== 节气节点动画 ===== */
.sr-ring-node {
  animation: node-fade-in 0.6s ease-out both;
}

@keyframes node-fade-in {
  from { opacity: 0; transform: scale(0.5); }
  to { opacity: 1; transform: scale(1); }
}

.sr-ring-node.active .sr-rn-dot {
  animation: node-pulse 2s ease-in-out infinite;
}

@keyframes node-pulse {
  0%, 100% { box-shadow: 0 0 4px rgba(var(--sr-accent-rgb), 0.4); }
  50% { box-shadow: 0 0 12px rgba(var(--sr-accent-rgb), 0.7); }
}

.sr-ring-node:hover .sr-rn-dot {
  box-shadow: 0 0 8px rgba(var(--sr-accent-rgb), 0.4);
}

/* ===== 仪式卡片过渡 ===== */
.sr-ritual-cards {
  transition: opacity 0.3s ease;
}

/* ===== 季节统计区域进场动画 ===== */
.sr-season-stats-section {
  animation: card-fade-in 0.6s ease-out 0.15s both;
}

/* ===== 排序/搜索栏进场动画 ===== */
.sr-sort-bar {
  animation: card-fade-in 0.4s ease-out 0.1s both;
}

.sr-search-bar {
  animation: card-fade-in 0.4s ease-out 0.15s both;
}

/* ===== 生命仪礼操作按钮 ===== */
.sr-life-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.sr-life-complete-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid rgba(var(--sr-accent-rgb), 0.25);
  background: rgba(var(--sr-accent-rgb), 0.1);
  color: var(--sr-accent-text);
  cursor: pointer;
  font-size: var(--hf-f-base);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.25s ease;
  padding: 0;
  line-height: 1;
}

.sr-life-complete-btn:hover {
  background: rgba(var(--sr-accent-rgb), 0.2);
  border-color: rgba(var(--sr-accent-rgb), 0.5);
  transform: scale(1.15);
  box-shadow: 0 0 16px rgba(var(--sr-accent-rgb), 0.2);
}

.sr-life-done-badge {
  font-size: var(--hf-f-micro);
  color: rgba(var(--sr-accent-rgb), 0.5);
  letter-spacing: 1px;
  white-space: nowrap;
}

/* ===== 蜕变光茧动画 ===== */

/* Overlay */
.cocoon-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  z-index: calc(var(--hf-z-toast) - 1);
  animation: cocoon-overlay-in 0.4s ease-out;
}

@keyframes cocoon-overlay-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.cocoon-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-lg);
}

.cocoon-svg {
  width: 240px;
  height: 240px;
  overflow: visible;
}

/* === 光晕动画 === */
.cocoon-glow.cocooning {
  animation: glow-pulse 1.5s ease-in-out infinite;
}

.cocoon-glow.hatching {
  transition: all 0.3s;
  fill: url(#cocoon-hatch);
  animation: glow-flash 0.6s ease-in-out 3;
}

.cocoon-glow.emerged {
  opacity: 0;
  transition: opacity 0.5s ease;
}

@keyframes glow-pulse {
  0%, 100% { opacity: 0.5; transform: scale(1); }
  50% { opacity: 0.9; transform: scale(1.1); }
}

@keyframes glow-flash {
  0%, 100% { opacity: 0.6; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.25); }
}

/* === 茧呼吸动画 === */
.cocoon-pupa {
  transform-origin: 100px 100px;
}

.cocoon-pupa.cocooning {
  animation: cocoon-breathe 1.5s ease-in-out infinite;
}

.cocoon-pupa.hatching {
  animation: cocoon-crack 0.8s ease-in-out forwards;
}

.cocoon-pupa.emerged {
  opacity: 0;
  transition: opacity 0.4s ease;
}

@keyframes cocoon-breathe {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.06); }
}

@keyframes cocoon-crack {
  0% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.08); opacity: 0.8; }
  100% { transform: scale(1.12); opacity: 0; }
}

.cocoon-body {
  fill: rgba(var(--sr-accent-rgb), 0.12);
  stroke: rgba(var(--sr-accent-rgb), 0.5);
  stroke-width: 1.5;
  filter: drop-shadow(0 0 8px rgba(var(--sr-accent-rgb), 0.15));
}

.cocoon-line {
  fill: none;
  stroke: rgba(var(--sr-accent-rgb), 0.15);
  stroke-width: 0.8;
}

.cocoon-thread {
  fill: none;
  stroke: rgba(var(--sr-accent-rgb), 0.2);
  stroke-width: 1;
}

/* === 蝴蝶动画 === */
.cocoon-butterfly {
  opacity: 0;
  transform-origin: 100px 105px;
}

.cocoon-butterfly.emerged {
  opacity: 1;
  animation: butterfly-flyaway 1.2s ease-in-out forwards;
}

@keyframes butterfly-flyaway {
  0% { transform: translate(0, 0) scale(0.3); opacity: 0; }
  15% { transform: translate(0, 0) scale(1); opacity: 1; }
  30% { transform: translate(10px, -15px) scale(1.05); opacity: 1; }
  60% { transform: translate(30px, -45px) scale(0.95); opacity: 0.8; }
  100% { transform: translate(60px, -80px) scale(0.7); opacity: 0; }
}

.butterfly-wing {
  fill: rgba(var(--sr-accent-rgb), 0.55);
  stroke: rgba(var(--sr-accent-rgb), 0.7);
  stroke-width: 0.8;
  transform-origin: 100px 98px;
}

.cocoon-butterfly.emerged .butterfly-wing-left {
  animation: wing-flap-l 0.15s ease-in-out infinite alternate;
}

.cocoon-butterfly.emerged .butterfly-wing-right {
  animation: wing-flap-r 0.15s ease-in-out infinite alternate;
}

.cocoon-butterfly.emerged .butterfly-wing-hl {
  animation: wing-flap-l 0.15s ease-in-out 0.03s infinite alternate;
}

.cocoon-butterfly.emerged .butterfly-wing-hr {
  animation: wing-flap-r 0.15s ease-in-out 0.03s infinite alternate;
}

@keyframes wing-flap-l {
  from { transform: rotate(0deg); }
  to { transform: rotate(-20deg); }
}

@keyframes wing-flap-r {
  from { transform: rotate(0deg); }
  to { transform: rotate(20deg); }
}

.butterfly-body {
  fill: rgba(var(--sr-accent-rgb), 0.85);
}

.butterfly-antenna {
  fill: none;
  stroke: rgba(var(--sr-accent-rgb), 0.6);
  stroke-width: 0.8;
  stroke-linecap: round;
}

/* === 状态标签 === */
.cocoon-state-label {
  font-size: var(--hf-f-sm);
  color: var(--sr-accent-text);
  letter-spacing: 2px;
  text-shadow: 0 0 20px rgba(var(--sr-accent-rgb), 0.3);
  animation: cocoon-label-in 0.4s ease-out;
}
@keyframes cocoon-label-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

/* 丝线光点 */
.cocoon-thread-spark {
  fill: rgba(var(--sr-glow-rgb), 0.8);
  animation: thread-sparkle 1s ease-in-out infinite;
}
@keyframes thread-sparkle {
  0%, 100% { opacity: 0.3; }
  50% { opacity: 1; }
}

/* 蜕变星尘 */
.cocoon-sparkles {
  opacity: 0;
}
.cocoon-sparkles.hatching {
  opacity: 1;
  animation: sparkles-burst 0.8s ease-out forwards;
}
.cocoon-sparkles.emerged {
  opacity: 1;
  animation: sparkles-fade 1s ease-out forwards;
}
@keyframes sparkles-burst {
  0% { opacity: 0; transform: scale(0.3); }
  50% { opacity: 1; transform: scale(1.2); }
  100% { opacity: 0.8; transform: scale(1); }
}
@keyframes sparkles-fade {
  0% { opacity: 0.8; }
  100% { opacity: 0; }
}

.sparkle {
  fill: rgba(var(--sr-glow-rgb), 0.9);
  animation: sparkle-twinkle 0.8s ease-in-out infinite;
}
.sparkle--1 { animation-delay: 0s; }
.sparkle--2 { animation-delay: -0.1s; }
.sparkle--3 { animation-delay: -0.2s; }
.sparkle--4 { animation-delay: -0.3s; }
.sparkle--5 { animation-delay: -0.4s; }
.sparkle--6 { animation-delay: -0.5s; }
.sparkle--7 { animation-delay: -0.6s; }
.sparkle--8 { animation-delay: -0.7s; }
@keyframes sparkle-twinkle {
  0%, 100% { opacity: 0.3; }
  50% { opacity: 1; }
}

@keyframes cocoon-label-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (max-width: 860px) {
  .sr { padding: 0 0 var(--hf-s-6xl); }
  .sr-stats-row { grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-sm); }
  .sr-ritual-card-body { gap: var(--hf-s-xs); }
}

@media (max-width: 639px) {
  .sr { padding: 0 0 var(--hf-s-5xl); }
  .sr-stats-row { grid-template-columns: 1fr; gap: var(--hf-s-sm); }
  .sr-season-tabs { flex-wrap: wrap; }
  .sr-season-tab { flex: 1 1 calc(50% - 4px); min-width: 0; }
  .sr-ritual-card-top { flex-direction: row; align-items: center; }
  .sr-ritual-card-meta { flex-direction: row; gap: var(--hf-s-sm); }
}


/* ==== 浅底可读性覆写（只动浅底；深底逐字节不变）====
 * 二分反解：暖墨 62,52,40 压浅卡底达 4.6:1 需 alpha ≥ 0.712 ⇒ 统一 0.72。
 * 依据探针 audit/_hf_seasonal_light_alpha_solve.mjs，勿凭观感调值。 */
[data-bg='light'] .sr-stat-note,
[data-bg='light'] .sr-dist-label,
[data-bg='light'] .sr-dist-count,
[data-bg='light'] .sr-term-desc,
[data-bg='light'] .sr-season-tab-icon,
[data-bg='light'] .sr-season-tab-label,
[data-bg='light'] .sr-season-tab-count,
[data-bg='light'] .sr-sort-btn > span {
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.74);
}

/* 统计标签：原以「边框/底纹通道 --sr-accent-rgb」作文字色且带 0.5 alpha ⇒ 浅底 2.14:1。
   文字应走文字通道：改为实色 --sr-accent-text ⇒ 浅底 4.89:1。 */
[data-bg='light'] .sr-stat-label {
  color: var(--sr-accent-text, var(--accent-text));
}


/* 排序箭头：自身 opacity:0.7 会把 alpha 折减 ⇒ 0.74 仍只有 2.66:1。
   反解 alpha=1 时（opacity 折减后）可达 4.6:1 ⇒ 浅底用实色。 */
[data-bg='light'] .sr-sort-btn > .sr-sort-arrow {
  opacity: 1;
}
</style>