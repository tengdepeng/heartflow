<template>
  <div ref="entranceRef" class="view-entrance emotion-garden" :class="[entranceClass, ambientClass]">
    <!-- 氛围背景层：花房 · 温室花园 -->
    <div data-enter class="garden-ambient" aria-hidden="true">
      <div class="garden-glow garden-glow--top"></div>
      <div class="garden-glow garden-glow--mid"></div>
      <div class="garden-glow garden-glow--bottom"></div>
      <!-- 花房 SVG 装饰 -->
      <div class="garden-svg-decor" aria-hidden="true">
        <svg viewBox="0 0 600 800" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="gardenCoreGlow" cx="50%" cy="40%" r="50%">
              <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.05"/>
              <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="vineGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.06"/>
              <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <!-- 中心光晕 -->
          <circle cx="300" cy="300" r="280" fill="url(#gardenCoreGlow)"/>
          <!-- 藤蔓左 -->
          <g opacity="0.06" stroke="var(--accent)" stroke-width="0.8" fill="none" class="garden-vine garden-vine--left">
            <path d="M40,100 Q60,80 55,130 Q50,180 70,210 Q90,240 65,280 Q40,320 60,360 Q80,400 55,450 Q30,500 50,550 Q70,600 45,650"/>
            <path d="M55,130 Q80,120 85,155 Q90,190 80,200" class="vine-branch"/>
            <path d="M65,280 Q100,270 95,310 Q90,340 75,330" class="vine-branch"/>
            <path d="M55,450 Q90,440 85,480 Q80,510 60,500" class="vine-branch"/>
          </g>
          <!-- 藤蔓右 -->
          <g opacity="0.06" stroke="var(--accent)" stroke-width="0.8" fill="none" class="garden-vine garden-vine--right">
            <path d="M560,150 Q540,130 545,180 Q550,230 530,260 Q510,290 535,330 Q560,370 540,420 Q520,470 545,520 Q570,570 550,620 Q530,670 555,720"/>
            <path d="M545,180 Q520,170 515,205 Q510,240 525,250" class="vine-branch"/>
            <path d="M535,330 Q500,320 505,360 Q510,390 525,380" class="vine-branch"/>
            <path d="M545,520 Q510,510 515,550 Q520,580 540,570" class="vine-branch"/>
          </g>
          <!-- 叶片 -->
          <g fill="var(--accent)" opacity="0.04" class="garden-leaves">
            <ellipse cx="80" cy="150" rx="8" ry="4" transform="rotate(-30 80 150)"/>
            <ellipse cx="90" cy="240" rx="7" ry="3.5" transform="rotate(20 90 240)"/>
            <ellipse cx="75" cy="330" rx="8" ry="4" transform="rotate(-15 75 330)"/>
            <ellipse cx="85" cy="480" rx="7" ry="3.5" transform="rotate(25 85 480)"/>
            <ellipse cx="70" cy="600" rx="8" ry="4" transform="rotate(-20 70 600)"/>
            <ellipse cx="520" cy="180" rx="8" ry="4" transform="rotate(30 520 180)"/>
            <ellipse cx="510" cy="290" rx="7" ry="3.5" transform="rotate(-20 510 290)"/>
            <ellipse cx="525" cy="380" rx="8" ry="4" transform="rotate(15 525 380)"/>
            <ellipse cx="515" cy="550" rx="7" ry="3.5" transform="rotate(-25 515 550)"/>
          </g>
          <!-- 漂浮花瓣/花粉 -->
          <g fill="var(--accent)" opacity="0.05" class="garden-particles">
            <circle cx="150" cy="120" r="2" class="garden-particle garden-particle--1"/>
            <circle cx="450" cy="180" r="1.5" class="garden-particle garden-particle--2"/>
            <circle cx="100" cy="350" r="2.5" class="garden-particle garden-particle--3"/>
            <circle cx="500" cy="400" r="1.8" class="garden-particle garden-particle--4"/>
            <circle cx="200" cy="500" r="2" class="garden-particle garden-particle--5"/>
            <circle cx="400" cy="550" r="1.5" class="garden-particle garden-particle--6"/>
            <circle cx="120" cy="650" r="2" class="garden-particle garden-particle--7"/>
            <circle cx="480" cy="700" r="1.8" class="garden-particle garden-particle--8"/>
            <circle cx="300" cy="100" r="1.2" class="garden-particle garden-particle--9"/>
            <circle cx="350" cy="250" r="1.5" class="garden-particle garden-particle--10"/>
          </g>
          <!-- 蝴蝶 -->
          <g opacity="0.04" class="garden-butterfly garden-butterfly--1">
            <path d="M250,180 Q240,165 232,172 Q238,178 250,180" fill="var(--accent)"/>
            <path d="M250,180 Q260,165 268,172 Q262,178 250,180" fill="var(--accent)"/>
            <path d="M250,180 Q242,190 234,192 Q240,184 250,180" fill="var(--accent)"/>
            <path d="M250,180 Q258,190 266,192 Q260,184 250,180" fill="var(--accent)"/>
          </g>
          <g opacity="0.03" class="garden-butterfly garden-butterfly--2">
            <path d="M380,420 Q370,408 362,414 Q368,420 380,420" fill="var(--accent)"/>
            <path d="M380,420 Q390,408 398,414 Q392,420 380,420" fill="var(--accent)"/>
            <path d="M380,420 Q372,428 364,430 Q370,424 380,420" fill="var(--accent)"/>
            <path d="M380,420 Q388,428 396,430 Q390,424 380,420" fill="var(--accent)"/>
          </g>
          <!-- 温室拱形结构 -->
          <g opacity="0.03" stroke="var(--accent)" stroke-width="0.5" fill="none" class="greenhouse-arch">
            <path d="M200,200 Q300,80 400,200"/>
            <path d="M180,220 Q300,100 420,220"/>
            <path d="M160,240 Q300,120 440,240"/>
            <line x1="150" y1="250" x2="450" y2="250"/>
            <line x1="150" y1="250" x2="150" y2="700"/>
            <line x1="450" y1="250" x2="450" y2="700"/>
            <line x1="300" y1="110" x2="300" y2="700"/>
          </g>
        </svg>
      </div>
    </div>

    <RoomLayout
      class="garden-room-header"
      data-enter
      :ornament="false"
      subtitle="每一种情绪都先有位置，再谈理解。你不需要解释自己为什么这样，只需要把这一朵花放下。"
    >
      <template #ornament>
        <div class="header-ornament">
          <span class="orn-line" />
          <span class="orn-diamond">✦</span>
          <span class="orn-line" />
        </div>
      </template>
      <template #kicker>
        <span class="garden-kicker">只记录，不裁判</span>
      </template>
      <template #title>
        <span class="garden-title">情绪花房</span>
      </template>

      <!-- 概览卡片 -->
      <template #meta>
      <div class="garden-overview">
        <article v-for="item in overviewCards" :key="item.label" class="overview-card">
          <span class="ov-label">{{ item.label }}</span>
          <strong class="ov-value">{{ item.value }}</strong>
          <span class="ov-note">{{ item.note }}</span>
        </article>
      </div>

      <!-- 统计概览 -->
      <section class="stats-section">
        <div class="stats-grid">
          <div class="stat-box">
            <span class="stat-num">{{ todayEmotions.length }}</span>
            <span class="stat-desc">今日情绪</span>
          </div>
          <div class="stat-box">
            <span class="stat-num">{{ weekEmotions.length }}</span>
            <span class="stat-desc">本周情绪</span>
          </div>
          <div class="stat-box">
            <span class="stat-num">{{ mostFrequentLabel }}</span>
            <span class="stat-desc">最常情绪</span>
          </div>
          <div class="stat-box">
            <span class="stat-num">{{ weekAvg }}</span>
            <span class="stat-desc">本周均值</span>
          </div>
        </div>
      </section>
      </template>

      <!-- 安全岛光路（蓝图心理安全机制：持续低落时温和引向圣所，不弹窗不推送） -->
      <transition name="safety-fade">
        <section v-if="showSafetyPath" class="safety-path" data-enter>
          <span class="sp-icon">♢</span>
          <div class="sp-body">
            <p class="sp-line">最近花房有些收暗。那里有一处没有灯、也没有人催你说话的地方。</p>
            <p class="sp-scroll">如果此刻很难熬，点一下，会有人陪着你——这里不会报警，也不会把你的话告诉任何人。</p>
            <button class="sp-btn" @click="goSanctuary">去安全岛走走</button>
          </div>
        </section>
      </transition>

      <!-- 关怀提示：连续负面情绪时温和浮现 -->
      <transition name="care-fade">
        <div v-if="showCare" class="emotion-care" :class="{ 'emotion-care--show': showCare }">
          <div class="care-icon">💬</div>
          <div class="care-body">
            <p class="care-message">{{ careMessage }}</p>
            <p class="care-sub">花房会一直在这里，不急</p>
          </div>
          <button class="care-close" type="button" @click="showCare = false" aria-label="关闭关怀提示">×</button>
        </div>
      </transition>

      <!-- INCR-554：思维陷阱温和提示（保存备注后检测，仅提供换视角，不评判不评分） -->
      <transition name="care-fade">
        <div v-if="showThinkingTraps && thinkingTraps.length" class="thinking-traps">
          <div class="tt-head">
            <span class="tt-icon">🪞</span>
            <span class="tt-title">刚才那句话里，似乎有几种常见的思维习惯</span>
            <button class="tt-close" type="button" @click="showThinkingTraps = false" aria-label="关闭提示">×</button>
          </div>
          <ul class="tt-list">
            <li v-for="t in thinkingTraps" :key="t.id" class="tt-item">
              <span class="tt-name">{{ t.name }}</span>
              <span class="tt-prompt">{{ t.reframePrompt }}</span>
            </li>
          </ul>
          <p class="tt-note">只是换个角度看，不评对错。</p>
        </div>
      </transition>

      <!-- 花园状态面板（接线 useEmotionBridge · 图鉴/健康度/季节/品种，任务①体验闭环） -->
      <GardenHealthPanel />

      <!-- 花丛分布（INCR-283 补挂载孤儿组件 FlowerClusterArchivePanel：按情绪品种统计花丛/健康分，经 useEmotionGarden 桥只读聚合记录，引擎与宿主同源但无归档等价物） -->
      <FlowerClusterArchivePanel />

      <!-- 花园叙事（INCR-368 补挂载孤儿引擎 garden-narrative：花语故事/成长日记/季节相册/分享留言） -->
      <GardenNarrativePanel />

      <!-- 花园社交（INCR-370 补挂载孤儿引擎 garden-social：好友/访园/礼物/动态） -->
      <GardenSocialPanel />

      <!-- 筛选 -->
      <section class="filter-section">
        <div class="filter-group">
          <button
            :class="['filter-pill', 'hf-press', { active: filterType === 'all' }]"
            @click="filterType = 'all'"
          >全部</button>
          <button
            v-for="opt in EMOTION_OPTIONS"
            :key="opt.type"
            :class="['filter-pill', 'hf-press', { active: filterType === opt.type }]"
            :style="filterType === opt.type ? { borderColor: EMOTION_FLOWERS[opt.type].color, color: EMOTION_FLOWERS[opt.type].color } : {}"
            @click="filterType = opt.type"
          >
            <span class="filter-icon">{{ opt.icon }}</span>
            {{ opt.label }}
          </button>
        </div>
      </section>

      <!-- 情绪选择器 -->
      <div class="emotion-picker">
        <button
          v-for="opt in EMOTION_OPTIONS"
          :key="opt.type"
          :class="['emo-btn', 'hf-press', { active: selectedType === opt.type }]"
          :style="selectedType === opt.type ? { borderColor: EMOTION_FLOWERS[opt.type].color, background: EMOTION_FLOWERS[opt.type].color + '14' } : {}"
          @click="selectedType = opt.type"
        >
          <span class="emo-icon">{{ opt.icon }}</span>
          <span class="emo-label">{{ opt.label }}</span>
        </button>
      </div>

      <!-- 情绪强度（INCR-550，可选）：只描述强弱，不表达好坏 -->
      <div
        class="intensity-picker"
        :style="{ '--intensity-color': EMOTION_FLOWERS[selectedType].color }"
        title="强度只描述强弱，不代表好坏"
      >
        <span class="intensity-hint">强度</span>
        <button
          v-for="lv in INTENSITY_LEVELS"
          :key="lv.value"
          :class="['intensity-btn', { active: selectedIntensity === lv.value }]"
          :title="lv.label"
          @click="selectedIntensity = lv.value"
        >
          <span
            class="intensity-dot"
            :style="{ width: (3 + lv.value * 2) + 'px', height: (3 + lv.value * 2) + 'px' }"
          />
        </button>
        <span class="intensity-label">{{ intensityLabel }}</span>
      </div>

      <!-- 天气第二轴（可选） -->
      <div class="weather-picker" title="天气是可选项，可叠加在情绪之上">
        <span class="weather-hint">天气（可选）</span>
        <button
          v-for="opt in WEATHER_OPTIONS"
          :key="opt.type"
          :class="['weather-btn', { active: selectedWeather === opt.type }]"
          :title="`天气：${opt.label}`"
          @click="toggleWeather(opt.type)"
        >{{ opt.icon }}</button>
      </div>

      <!-- INCR-551：活动多选（可叠加在情绪之上，用于活动↔情绪关联） -->
      <div class="activity-picker" title="活动是可选项，可叠加在情绪之上，用来观察哪些情境常伴某些情绪">
        <span class="activity-hint">活动（可选）</span>
        <button
          v-for="a in ACTIVITY_PRESETS"
          :key="a.id"
          :class="['activity-btn', 'hf-press', { active: selectedActivities.includes(a.id) }]"
          @click="toggleActivity(a.id)"
        >{{ a.icon }} {{ a.label }}</button>
      </div>

      <!-- INCR-552：心情格（能量 × 愉悦两轴，可选叠加；不评分不评判，花朵体系零破坏） -->
      <div class="mood-meter" title="心情格是可选的附加维度：能量描述激活度、愉悦描述舒服度，都不代表好坏">
        <span class="activity-hint">心情格（可选）</span>
        <div class="mm-row">
          <label class="mm-label">能量</label>
          <input class="mm-slider" type="range" min="1" max="5" step="1" v-model.number="selectedEnergy" />
          <span class="mm-val">{{ selectedEnergy }}</span>
        </div>
        <div class="mm-row">
          <label class="mm-label">愉悦</label>
          <input class="mm-slider" type="range" min="1" max="5" step="1" v-model.number="selectedPleasantness" />
          <span class="mm-val">{{ selectedPleasantness }}</span>
        </div>
        <p class="mm-quadrant" v-if="moodQuadrantLabel">此刻定位：{{ moodQuadrantLabel }}</p>
        <div class="fine-words">
          <button
            v-for="w in EMOTION_FINE_WORDS[selectedType]"
            :key="w"
            :class="['fine-word-btn', 'hf-press']"
            @click="pickFineWord(w)"
          >{{ w }}</button>
        </div>
        <p class="mm-hint">点细分词会归到对应花朵类型；能量 / 愉悦只作参考，不评分。</p>
      </div>

      <!-- INCR-553：身体感受多选（可叠加在情绪之上，用于情绪×身体地图） -->
      <div class="body-picker" title="身体感受是可选项，用来观察情绪常伴哪些身体信号">
        <span class="activity-hint">身体感受（可选）</span>
        <button
          v-for="b in BODY_SENSATION_PRESETS"
          :key="b.id"
          :class="['body-btn', 'hf-press', { active: selectedBody.includes(b.id) }]"
          @click="toggleBody(b.id)"
        >{{ b.icon }} {{ b.label }}</button>
      </div>

      <!-- INCR-555：舒缓策略卡（按当前所选情绪 + 强度，温和呈现，不评判） -->
      <transition name="care-fade">
        <div v-if="copingSuggestions.length" class="coping-cards">
          <span class="coping-hint">此刻或许可以试试</span>
          <div class="coping-list">
            <span v-for="(c, i) in copingSuggestions" :key="i" class="coping-chip">{{ c }}</span>
          </div>
        </div>
      </transition>

      <!-- INCR-556：低情绪急救包（复用安全岛光路语义，温和浮现，不弹窗不推送） -->
      <transition name="safety-fade">
        <section v-if="firstAid" class="first-aid" data-enter>
          <span class="fa-icon">❀</span>
          <div class="fa-body">
            <p class="fa-line">这一刻有点沉，这里有几件可以慢慢做的小事。</p>
            <ul class="fa-list">
              <li v-for="(s, i) in firstAid.coping" :key="'c'+i">{{ s }}</li>
            </ul>
            <p v-if="firstAid.happyBox.length" class="fa-sub">快乐盒子：{{ firstAid.happyBox.join('、') }}</p>
            <p v-if="firstAid.soundscape" class="fa-sub">可以听听：{{ firstAid.soundscape.name }}</p>
            <button class="fa-btn" @click="goSanctuary">{{ firstAid.sanctuary.label }}，去走走</button>
          </div>
        </section>
      </transition>

      <!-- INCR-557：温和状态自评（主动触发、非诊断、必挂安全岛） -->
      <section class="self-check-wrap">
        <button v-if="!selfCheckOpen" class="sc-entry" @click="openSelfCheck">
          <span class="sc-entry-icon">🍃</span>
          <span class="sc-entry-text">给自己做一个温和的状态留意</span>
        </button>

        <div v-else class="self-check" data-enter>
          <header class="sc-head">
            <strong>过去两周的感受</strong>
            <button class="sc-close" @click="selfCheckOpen = false">×</button>
          </header>

          <!-- 表单 -->
          <div v-if="!selfCheckResult" class="sc-form">
            <div v-for="item in SELF_CHECK_ITEMS" :key="item.id" class="sc-q">
              <p class="sc-q-text">{{ item.question }}</p>
              <div class="sc-opts">
                <button
                  v-for="(opt, idx) in item.options"
                  :key="idx"
                  :class="['sc-opt', selfCheckAnswers[item.id] === idx ? 'is-sel' : '']"
                  @click="selfCheckAnswers[item.id] = idx"
                >{{ opt }}</button>
              </div>
            </div>
            <div class="sc-actions">
              <button class="sc-submit" @click="submitSelfCheck">看看结果</button>
              <button class="sc-cancel" @click="selfCheckOpen = false">取消</button>
            </div>
          </div>

          <!-- 结果卡 -->
          <div v-else class="sc-result">
            <div class="sc-band">
              <span class="sc-band-label">{{ selfCheckResult.bandLabel }}</span>
              <span class="sc-score">参考区间 {{ selfCheckResult.total }} / 15</span>
            </div>
            <p class="sc-advice">{{ selfCheckResult.advice }}</p>
            <div v-if="selfCheckResult.sanctuaryEntry" class="sc-sanctuary">
              <button class="sc-sanctuary-btn" @click="goSanctuary">去安全岛静静</button>
            </div>
            <p class="sc-disclaimer">{{ selfCheckResult.disclaimer }}</p>
            <button class="sc-reset" @click="resetSelfCheck">重新做一次</button>
          </div>
        </div>
      </section>

      <!-- 输入行 -->
      <div class="input-row">
        <input
          v-model="noteText"
          class="note-input"
          placeholder="如果想留一句话，可以放在这里…"
          @keyup.enter="plantFlower"
        />
        <button
          class="plant-btn"
          :style="{ background: EMOTION_FLOWERS[selectedType].color }"
          @click="plantFlower"
        >种下</button>
      </div>

      <!-- 选中预览 -->
      <div class="selected-preview">
        <span class="preview-dot" :style="{ background: EMOTION_FLOWERS[selectedType].color }" />
        <span>正在安放：{{ EMOTION_FLOWERS[selectedType].label }}</span>
        <span class="preview-intensity">强度 {{ intensityLabel }}</span>
        <span v-if="selectedWeather" class="preview-weather">{{ weatherLabel }}</span>
        <span class="preview-note">{{ previewNote }}</span>
      </div>

      <!-- 汇总 -->
      <div class="garden-summary" v-if="garden.records.value.length > 0">
        <span
          v-for="opt in EMOTION_OPTIONS"
          :key="opt.type"
          class="summary-chip"
          v-show="garden.counts.value[opt.type]"
        >{{ opt.icon }} {{ garden.counts.value[opt.type] || 0 }}</span>
      </div>

      <!-- LOD 状态指示 -->
      <div class="lod-indicator">
        <span class="lod-label">渲染品质</span>
        <span class="lod-level" :class="`lod-badge-${currentLOD}`">{{ lodInfo.label }}</span>
        <span class="lod-desc">{{ lodInfo.desc }}</span>
        <span class="lod-count">({{ garden.records.value.length }} 朵)</span>
      </div>

      <!-- 温室环境控制 -->
      <div class="env-controls">
        <div class="env-item">
          <span class="env-label">🌡️ 温度</span>
          <button class="env-btn" @click="adjustParam('temperature', -1)">−</button>
          <span class="env-value">{{ greenhouseParams.temperature }}°C</span>
          <button class="env-btn" @click="adjustParam('temperature', 1)">+</button>
        </div>
        <div class="env-item">
          <span class="env-label">💧 湿度</span>
          <button class="env-btn" @click="adjustParam('humidity', -5)">−</button>
          <span class="env-value">{{ greenhouseParams.humidity }}%</span>
          <button class="env-btn" @click="adjustParam('humidity', 5)">+</button>
        </div>
        <div class="env-item">
          <span class="env-label">☀️ 光照</span>
          <button class="env-btn" @click="adjustParam('light', -10)">−</button>
          <span class="env-value">{{ greenhouseParams.light }}%</span>
          <button class="env-btn" @click="adjustParam('light', 10)">+</button>
        </div>
      </div>

      <!-- 环境评分 -->
      <div class="env-status" :data-env-mood="ambientMoodByEnv">
        <div class="env-status-bar">
          <div
            class="env-status-fill"
            :style="{
              width: envScore + '%',
              background: envScore >= 70 ? '#7CB68E' : envScore >= 30 ? '#F5C94A' : '#6B8E9B',
            }"
          />
        </div>
        <span class="env-status-text">{{ envScore >= 70 ? '环境适宜，花朵绽放' : envScore >= 30 ? '环境一般，状态正常' : '环境恶劣，花朵枯萎' }}</span>
      </div>
    </RoomLayout>

    <!-- 灵犀标记 -->
    <div class="lingxi-mark" v-if="lingxiVisited" title="灵犀来过">
      <span class="lingxi-dew">💧</span>
      <span>有人浇过水</span>
    </div>

    <div class="garden-floor">
      <!-- 趋势图 -->
      <section class="trend-section" v-if="emotionViz.active.value && last7Days.length > 0">
        <h3 class="section-title">近 7 天情绪趋势</h3>
        <div class="trend-chart">
          <div class="trend-y-axis">
            <span v-for="n in 5" :key="n" class="trend-y-label">{{ n * 2 }}</span>
          </div>
          <div class="trend-bars">
            <div v-for="(day, idx) in last7Days" :key="idx" class="trend-bar-col">
              <div class="trend-bar-stack" :style="{ height: barHeight(day.total) }">
                <div
                  v-for="type in emotionTypes"
                  :key="type"
                  v-show="day.typeCounts[type]"
                  class="trend-bar-segment"
                  :style="{ height: segmentHeight(day.total, day.typeCounts[type] || 0), background: EMOTION_FLOWERS[type].color }"
                  :title="`${EMOTION_FLOWERS[type].label}: ${day.typeCounts[type]||0}`"
                />
              </div>
              <span class="trend-bar-label">{{ day.dayName }}</span>
              <span class="trend-bar-date">{{ day.label }}</span>
            </div>
          </div>
        </div>
        <div class="trend-legend">
          <span v-for="type in emotionTypes" :key="type" class="trend-legend-item">
            <span class="trend-legend-dot" :style="{ background: EMOTION_FLOWERS[type].color }" />
            {{ EMOTION_FLOWERS[type].label }}
          </span>
        </div>
      </section>

      <!-- 情绪趋势深度分析（emotion/emotion-trends 引擎：概览6指标/趋势折线/分布/模式识别/未来预测，INCR-201） -->
      <EmotionTrendsPanel :records="allEmotionRecords" />

      <!-- 情绪日历 -->
      <section class="calendar-section" v-if="emotionViz.active.value">
        <h3 class="section-title">月度情绪日历</h3>
        <div class="calendar-nav">
          <button class="cal-nav-btn" @click="prevMonth">‹</button>
          <span class="cal-nav-title">{{ currentYear }} 年 {{ currentMonth }} 月</span>
          <button class="cal-nav-btn" @click="nextMonth">›</button>
        </div>
        <div class="calendar-grid">
          <span v-for="w in weekDays" :key="w" class="cal-weekday">{{ w }}</span>
          <div
            v-for="(day, idx) in calendarDays"
            :key="idx"
            :class="['cal-day', {
              'cal-day-empty': day.empty,
              'cal-day-today': day.isToday,
              'cal-day-has': day.hasRecord,
            }]"
          >
            <span v-if="!day.empty" class="cal-day-num">{{ day.day }}</span>
            <span v-if="!day.empty && day.hasRecord" class="cal-day-dot">●</span>
          </div>
        </div>
      </section>

      <!-- INCR-551：活动↔情绪关联（基于全部记录只读聚合） -->
      <section class="assoc-section" v-if="hasActivityData">
        <h3 class="section-title">活动与情绪</h3>
        <p class="assoc-hint">只是看看哪些情境常伴某些情绪，不评好坏。</p>
        <div class="assoc-cols">
          <div class="assoc-col">
            <h4 class="assoc-col-title">常伴好状态</h4>
            <ul class="assoc-list">
              <li v-for="s in activityRankUp.slice(0,5)" :key="s.activity" class="assoc-item">
                <span class="assoc-icon">{{ s.icon }}</span>
                <span class="assoc-label">{{ s.label }}</span>
                <span class="assoc-count">{{ s.count }} 次</span>
                <span class="assoc-val" :class="s.avgValence >= 0 ? 'val-up' : 'val-down'">{{ s.avgValence >= 0 ? '+' : '' }}{{ s.avgValence.toFixed(1) }}</span>
              </li>
            </ul>
          </div>
          <div class="assoc-col">
            <h4 class="assoc-col-title">常伴低落</h4>
            <ul class="assoc-list">
              <li v-for="s in activityRankDown.slice(0,5)" :key="s.activity" class="assoc-item">
                <span class="assoc-icon">{{ s.icon }}</span>
                <span class="assoc-label">{{ s.label }}</span>
                <span class="assoc-count">{{ s.count }} 次</span>
                <span class="assoc-val" :class="s.avgValence >= 0 ? 'val-up' : 'val-down'">{{ s.avgValence >= 0 ? '+' : '' }}{{ s.avgValence.toFixed(1) }}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <!-- INCR-558：跨域因素关联（只读桥接 body / timer，按本地日键） -->
      <section class="factor-section" v-if="hasFactorData">
        <h3 class="section-title">生活方式与情绪</h3>
        <p class="assoc-hint">在你记了情绪的日子里，看看睡眠 / 运动 / 专注是否和情绪有些关联（仅供参考）。</p>
        <ul class="factor-list">
          <li v-for="f in factorImpacts" :key="f.factor" class="factor-item">
            <span class="factor-label">{{ f.label }}</span>
            <span class="factor-detail">
              有{{ f.label }}的日子均价态 {{ f.withFactor.toFixed(2) }}，没{{ f.label }}的日子 {{ f.withoutFactor.toFixed(2) }}
            </span>
            <span class="factor-delta" :class="f.delta >= 0 ? 'val-up' : 'val-down'">
              {{ f.delta >= 0 ? '更明朗' : '更收暗' }} {{ Math.abs(f.delta).toFixed(2) }}
            </span>
            <span class="factor-days">{{ f.presentDays }} 天</span>
          </li>
        </ul>
      </section>

      <!-- INCR-553：情绪 × 身体共现地图（基于全部记录只读聚合） -->
      <section class="body-section" v-if="hasBodyData">
        <h3 class="section-title">情绪与身体</h3>
        <p class="assoc-hint">只是看看某些情绪常伴哪些身体信号，不评好坏。</p>
        <table class="body-table">
          <thead>
            <tr>
              <th class="bt-name">身体信号</th>
              <th v-for="t in CORE_TYPES" :key="t">{{ coreLabel(t) }}</th>
              <th class="bt-total">合计</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="cell in bodyMatrix.slice(0,8)" :key="cell.sensation">
              <td class="bt-name"><span class="body-icon">{{ cell.icon }}</span> {{ cell.label }}</td>
              <td
                v-for="t in CORE_TYPES"
                :key="t"
                :class="cell.byEmotion[t] > 0 ? 'cell-on' : 'cell-off'"
              >{{ cell.byEmotion[t] }}</td>
              <td class="bt-total">{{ cell.total }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- INCR-560：情绪节律 · 呈现（规格情绪池 #9/#23/#30/#31/#32/#33；中性呈现，不评分不评判） -->
      <section class="dynamics-section" v-if="hasDynamicsData" data-enter>
        <h3 class="section-title">情绪节律 · 呈现</h3>
        <p class="assoc-hint">只是把你记录里的节律摊开看看，不评好坏、不给建议。</p>
        <div class="dyn-grid">
          <article class="dyn-card">
            <span class="dyn-label">情绪基线</span>
            <strong class="dyn-value">{{ baselineTrendLabel(baseline.trend) }}</strong>
            <span class="dyn-note">均价态 {{ baseline.mean.toFixed(2) }}（仅参考）</span>
          </article>
          <article class="dyn-card">
            <span class="dyn-label">压力累积 / 释放</span>
            <strong class="dyn-value">{{ stress.current }} / {{ stress.peak }}</strong>
            <span class="dyn-note">当前累积 / 峰值；释放 {{ stress.releases }} 次</span>
            <svg class="dyn-spark" viewBox="0 0 120 28" preserveAspectRatio="none" v-if="stress.points.length > 1">
              <polyline :points="sparkPoints(stress.points.map(p => p.cumulative))" fill="none" stroke="var(--accent)" stroke-width="1.5" />
            </svg>
          </article>
          <article class="dyn-card">
            <span class="dyn-label">情绪惯性</span>
            <strong class="dyn-value" v-if="inertia.longestRunType">{{ EMOTION_FLOWERS[inertia.longestRunType].label }} ×{{ inertia.longestRunLength }}</strong>
            <span class="dyn-note">最常连续保持的情绪段</span>
          </article>
          <article class="dyn-card">
            <span class="dyn-label">情绪资源占用</span>
            <strong class="dyn-value">{{ resourceShare.positivePct.toFixed(0) }}% / {{ resourceShare.negativePct.toFixed(0) }}%</strong>
            <span class="dyn-note">偏明 / 偏暗 占比（中性分割）</span>
          </article>
          <article class="dyn-card">
            <span class="dyn-label">情绪切换频率</span>
            <strong class="dyn-value">{{ (switching.rate * 100).toFixed(0) }}%</strong>
            <span class="dyn-note" v-if="switching.mostFrequentTransition">最常 {{ EMOTION_FLOWERS[switching.mostFrequentTransition[0]].label }}→{{ EMOTION_FLOWERS[switching.mostFrequentTransition[1]].label }}</span>
            <span class="dyn-note" v-else>切换较少</span>
          </article>
          <article class="dyn-card">
            <span class="dyn-label">情绪疲劳累积</span>
            <strong class="dyn-value">{{ fatigue.current.toFixed(1) }}</strong>
            <span class="dyn-note">负向负荷累计（中性观察）</span>
            <svg class="dyn-spark" viewBox="0 0 120 28" preserveAspectRatio="none" v-if="fatigue.points.length > 1">
              <polyline :points="sparkPoints(fatigue.points.map(p => p.cumulative))" fill="none" stroke="var(--accent)" stroke-width="1.5" />
            </svg>
          </article>
        </div>
      </section>

      <!-- INCR-559：年度情绪像素（对标 Daylio Year in Pixels） -->
      <section class="year-pixels-section">
        <div class="yp-head">
          <h3 class="section-title">年度情绪像素</h3>
          <button class="yp-toggle" @click="showYearPixels = !showYearPixels">{{ showYearPixels ? '收起' : '展开' }}</button>
        </div>
        <div class="yp-summary" v-if="yearPixels.stats.totalDays > 0">
          本年已记 <strong>{{ yearPixels.stats.totalDays }}</strong> 天 · 连续记录 <strong>{{ yearPixels.stats.streak }}</strong> 天
          <button class="yp-copy" @click="copyYearPixels">复制年度概览</button>
        </div>
        <div class="yp-empty" v-else>还没有足够记录生成年度像素。</div>
        <transition name="export-fade">
          <div v-if="showYearPixels && yearPixels.stats.totalDays > 0" class="yp-grid-wrap">
            <div class="yp-months" :style="{ gridTemplateColumns: 'repeat(' + yearPixels.weeks.length + ', 1fr)' }">
              <span
                v-for="m in yearPixelMonthLabels"
                :key="m.index"
                class="yp-month"
                :style="{ gridColumn: (m.index + 1) }"
              >{{ m.label }}</span>
            </div>
            <div class="yp-grid" :style="{ gridTemplateColumns: 'repeat(' + yearPixels.weeks.length + ', 1fr)' }">
              <template v-for="(week, wi) in yearPixels.weeks" :key="wi">
                <span
                  v-for="(p, di) in week"
                  :key="wi + '-' + di"
                  class="yp-pixel"
                  :style="{ background: p.color || 'rgba(255,255,255,0.04)' }"
                  :title="p.dateKey + (p.type ? ' · ' + EMOTION_FLOWERS[p.type].label : '')"
                />
              </template>
            </div>
            <div class="yp-legend">
              <span v-for="opt in EMOTION_OPTIONS" :key="opt.type" class="yp-legend-item">
                <span class="yp-legend-dot" :style="{ background: EMOTION_FLOWERS[opt.type].color }" />
                {{ opt.label }}
              </span>
            </div>
          </div>
        </transition>
      </section>

      <!-- 导出 -->
      <section class="export-section">
        <button class="export-btn" @click="toggleExport">
          <span class="export-icon">📋</span>
          导出数据
        </button>
        <Transition name="export-fade">
          <div v-if="showExport" class="export-panel">
            <pre class="export-text">{{ exportText }}</pre>
            <button class="export-close-btn" @click="showExport = false">收起</button>
          </div>
        </Transition>
      </section>

      <!-- 视图切换 -->
      <div class="view-toggle" v-if="displayRecords.length > 0">
        <button
          :class="['toggle-btn', { active: viewMode === 'grid' }]"
          @click="viewMode = 'grid'"
        >🌺 花海</button>
        <button
          :class="['toggle-btn', { active: viewMode === 'layout' }]"
          @click="viewMode = 'layout'"
        >🏡 花房布局</button>
      </div>

      <!-- 花海（网格视图） -->
      <section class="flower-section" v-if="viewMode === 'grid'">
        <EmptyState
          v-if="displayRecords.length === 0"
          icon="🌱"
          title="这里还是一片安静的土壤"
          hint="标记你此刻的情绪，种下第一朵花"
          cta-label=""
        />
        <div v-else :class="['flower-grid', `lod-${currentLOD}`]">
          <div v-for="r in displayRecords" :key="r.id" :class="['flower-item', 'hf-press', `lod-${currentLOD}`]">
            <button
              class="flower-delete-btn"
              :style="{ '--del-color': EMOTION_FLOWERS[r.type].color }"
              @click="deleteRecord(r.id)"
              title="删除此记录"
            >✕</button>
            <GardenFlower
              :type="r.type"
              :note="r.note"
              :createdAt="r.createdAt"
              :envScore="envScore"
              :intensity="r.intensity"
              @dblclick="garden.remove(r.id)"
            />
          </div>
        </div>
      </section>

      <!-- 花房布局（空间布局视图） -->
      <section class="layout-section" v-if="viewMode === 'layout'">
        <div class="greenhouse-plan">
          <!-- 阳光区 -->
          <div class="gh-zone gh-zone-sun">
            <div class="zone-label">
              <span class="zone-icon">☀️</span>
              <span class="zone-name">阳光区</span>
              <span class="zone-count">{{ zoneData.sun.count }} 朵</span>
            </div>
            <div class="zone-desc">轻快、兴奋在这里生长，温暖明亮</div>
            <div class="zone-flowers" v-if="zoneData.sun.flowers.length > 0">
              <div
                v-for="f in zoneData.sun.flowers"
                :key="f.id"
                class="zf-item"
                :style="{
                  '--x': f.x + '%',
                  '--y': f.y + '%',
                  '--color': EMOTION_FLOWERS[f.type].color,
                  '--delay': f.delay + 's',
                }"
                @click="deleteRecord(f.id)"
                :title="zoneFlowerTitle(f)"
              >
                <span class="zf-dot" :style="{ background: EMOTION_FLOWERS[f.type].color }" />
              </div>
            </div>
            <EmptyState v-else icon="🌸" title="暂无花朵" :glow="false" cta-label="" />
          </div>

          <!-- 草甸区 -->
          <div class="gh-zone gh-zone-meadow">
            <div class="zone-label">
              <span class="zone-icon">🌿</span>
              <span class="zone-name">草甸区</span>
              <span class="zone-count">{{ zoneData.meadow.count }} 朵</span>
            </div>
            <div class="zone-desc">平静、低落在这里栖息，自然安宁</div>
            <div class="zone-flowers" v-if="zoneData.meadow.flowers.length > 0">
              <div
                v-for="f in zoneData.meadow.flowers"
                :key="f.id"
                class="zf-item"
                :style="{
                  '--x': f.x + '%',
                  '--y': f.y + '%',
                  '--color': EMOTION_FLOWERS[f.type].color,
                  '--delay': f.delay + 's',
                }"
                @click="deleteRecord(f.id)"
                :title="zoneFlowerTitle(f)"
              >
                <span class="zf-dot" :style="{ background: EMOTION_FLOWERS[f.type].color }" />
              </div>
            </div>
            <EmptyState v-else icon="🌸" title="暂无花朵" :glow="false" cta-label="" />
          </div>

          <!-- 阴凉区 -->
          <div class="gh-zone gh-zone-shade">
            <div class="zone-label">
              <span class="zone-icon">🌑</span>
              <span class="zone-name">阴凉区</span>
              <span class="zone-count">{{ zoneData.shade.count }} 朵</span>
            </div>
            <div class="zone-desc">紧绷、烦躁在这里安放，不必自责</div>
            <div class="zone-flowers" v-if="zoneData.shade.flowers.length > 0">
              <div
                v-for="f in zoneData.shade.flowers"
                :key="f.id"
                class="zf-item"
                :style="{
                  '--x': f.x + '%',
                  '--y': f.y + '%',
                  '--color': EMOTION_FLOWERS[f.type].color,
                  '--delay': f.delay + 's',
                }"
                @click="deleteRecord(f.id)"
                :title="zoneFlowerTitle(f)"
              >
                <span class="zf-dot" :style="{ background: EMOTION_FLOWERS[f.type].color }" />
              </div>
            </div>
            <EmptyState v-else icon="🌸" title="暂无花朵" :glow="false" cta-label="" />
          </div>
        </div>
      </section>
    </div>

    <!-- 快乐盒子（emotion/happy-box 模块） -->
    <HappyBoxPanel />

    <!-- 环境音景（emotion/flower-season 模块，INCR-181） -->
    <SoundscapePanel />

    <!-- 访客足迹（INCR-248 补挂载孤儿组件 VisitorFootprintsPanel：访客对花朵的点赞/浇水/留言/礼物/欣赏与回访，引擎 useVisitorFootprints 唯一、零 props 直驱，同属 emotion/flower-season 域与音景/花园稳定共存） -->
    <VisitorFootprintsPanel />

    <!-- 花种杂交（emotion/flower-season·useCrossBreeding，INCR-267 补挂载孤儿组件，零 props 直驱） -->
    <FlowerHybridPanel />

    <!-- 电子水族箱（INCR-513，借鉴 96 APK 组件岛 ocean_fish/ocean_4_feeding：纯本地放养·投食·成长，零 props 直驱） -->
    <AquariumPanel />

    <!-- 漂流瓶（INCR-514，借鉴 96 APK 生辰 ic_drift_bottle / 小组件盒子 ic_fishbowl_ship_bottle：投递·漂浮·随机捞取，零 props 直驱） -->
    <DriftBottlePanel />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue'
import { } from 'vue-router'
import { useEmotionGarden } from '../modules/emotion'
import { EMOTION_OPTIONS, EMOTION_FLOWERS, WEATHER_OPTIONS, INTENSITY_LEVELS, DEFAULT_INTENSITY, normalizeIntensity } from '../modules/emotion/types'
import type { EmotionType, EmotionWeather } from '../modules/emotion/types'
// INCR-551/554/555/556/558/559：市面借鉴反哺引擎（Daylio 线）
import {
  ACTIVITY_PRESETS,
  activityMoodStats,
  rankActivities,
  detectThinkingTraps,
  reframePrompts,
  suggestCoping,
  buildFirstAid,
  isLowMood,
  collectDayFactors,
  collectDayFactorsFromModules,
  buildYearPixels,
  pixelMonthLabels,
  // INCR-552：情绪粒度 / 心情格
  EMOTION_FINE_WORDS,
  DEFAULT_AXIS,
  moodMeterQuadrant,
  MOOD_QUADRANT_LABELS,
  mapToCoreEmotion,
  // INCR-553：身体感受
  BODY_SENSATION_PRESETS,
  emotionBodyMatrix,
  CORE_TYPES,
  // INCR-557：温和状态自评（非诊断，必挂安全岛）
  SELF_CHECK_ITEMS,
  scoreSelfCheck,
} from '../modules/emotion'
// INCR-560：呈现式情绪动力学（规格情绪池 #9/#23/#30/#31/#32/#33，呈现式不评判）
import {
  valenceBaseline,
  stressAccumulation,
  emotionInertia,
  emotionResourceShare,
  emotionSwitching,
  emotionFatigue,
} from '../modules/emotion'
import type { FirstAid, ThinkingTrap, SelfCheckResult } from '../modules/emotion'
import { useAdvisor } from '../resonance/bridges/advisor'
import GardenFlower from '../components/GardenFlower.vue'
import GardenHealthPanel from '../components/GardenHealthPanel.vue'
import HappyBoxPanel from '../components/HappyBoxPanel.vue'
import SoundscapePanel from '../components/SoundscapePanel.vue'
import EmotionTrendsPanel from '../components/EmotionTrendsPanel.vue'
import VisitorFootprintsPanel from '../components/VisitorFootprintsPanel.vue'
import FlowerHybridPanel from '../components/FlowerHybridPanel.vue'
import AquariumPanel from '../components/AquariumPanel.vue'
import DriftBottlePanel from '../components/DriftBottlePanel.vue'
import FlowerClusterArchivePanel from '../components/FlowerClusterArchivePanel.vue'
import GardenNarrativePanel from '../components/GardenNarrativePanel.vue'
import GardenSocialPanel from '../components/GardenSocialPanel.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEffect } from '../modules/constitution/use-effect'
import { useRoomResonance } from '../modules/room-resonance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { navigateToRoom } from '../composables/useRoomNavigation'

// A2.3 批3：情绪可视化是否展示受宪法「情绪可视化」条款门控
// （emotion:visualization，enable 型默认开启＝默认显示；关闭条款即隐藏趋势图与日历）。
const emotionViz = useEffect('emotion:visualization')
// 任务②：情绪中性呈现受宪法「情绪中性呈现」条款门控（emotion:neutral）。
// 启用后根容器切到 ambient-neutral，去除 warm/bright/dim 倾向性辉光，落实第4条「只呈现不评判」。
const emotionNeutral = useEffect('emotion:neutral')

const { entranceRef, entranceClass } = useViewEntrance()
const garden = useEmotionGarden()
const advisor = useAdvisor()
// 跨房间共鸣联动：情绪花房发射 mood 信号（守本地私有，零外发）
const { emitRoomSignal } = useRoomResonance()
const selectedType = ref<EmotionType>('calm')
const selectedWeather = ref<EmotionWeather | null>(null)
// INCR-550：情绪强度（1-5，缺省 3 中性），仅描述强弱不代表好坏
const selectedIntensity = ref<number>(DEFAULT_INTENSITY)
const noteText = ref('')

// ============================================================
// INCR-551：活动多选（可叠加在情绪之上，用于活动↔情绪关联分析）
// ============================================================
const selectedActivities = ref<string[]>([])
function toggleActivity(a: string) {
  selectedActivities.value = selectedActivities.value.includes(a)
    ? selectedActivities.value.filter(x => x !== a)
    : [...selectedActivities.value, a]
}

// INCR-552：心情格（能量 × 愉悦两轴，可选附加维度；不评分、不评判，花朵体系零破坏）
const selectedEnergy = ref<number>(DEFAULT_AXIS)
const selectedPleasantness = ref<number>(DEFAULT_AXIS)
// 点细分词：把它归到对应花朵类型（细分词始终回映射 5 类，花朵体系零破坏）
function pickFineWord(word: string) {
  const core = mapToCoreEmotion(word)
  if (core) selectedType.value = core
}
const moodQuadrantLabel = computed(() =>
  MOOD_QUADRANT_LABELS[moodMeterQuadrant(selectedEnergy.value, selectedPleasantness.value)],
)

// INCR-553：身体感受多选（可叠加在情绪之上，用于情绪×身体共现地图）
const selectedBody = ref<string[]>([])
function toggleBody(b: string) {
  selectedBody.value = selectedBody.value.includes(b)
    ? selectedBody.value.filter(x => x !== b)
    : [...selectedBody.value, b]
}
// INCR-553：情绪 × 身体共现地图（基于全部记录只读聚合）
const bodyMatrix = computed(() => emotionBodyMatrix(garden.records.value))
const hasBodyData = computed(() => bodyMatrix.value.length > 0)
function coreLabel(t: EmotionType): string {
  return EMOTION_FLOWERS[t].label
}

// INCR-560：呈现式情绪动力学（规格情绪池，中性呈现，不评分不评判）
const baseline = computed(() => valenceBaseline(garden.records.value))
const stress = computed(() => stressAccumulation(garden.records.value))
const inertia = computed(() => emotionInertia(garden.records.value))
const resourceShare = computed(() => emotionResourceShare(garden.records.value))
const switching = computed(() => emotionSwitching(garden.records.value))
const fatigue = computed(() => emotionFatigue(garden.records.value))
const hasDynamicsData = computed(() => garden.records.value.length >= 2)
function baselineTrendLabel(t: 'rising' | 'falling' | 'flat'): string {
  return t === 'rising' ? '整体走高' : t === 'falling' ? '整体走低' : '大致平稳'
}
// 迷你折线点串（压力/疲劳累积曲线呈现用）
function sparkPoints(values: number[], width = 120, height = 28): string {
  if (values.length < 2) return ''
  const max = Math.max(...values, 1)
  const step = width / (values.length - 1)
  return values
    .map((v, i) => `${(i * step).toFixed(1)},${(height - (v / max) * height).toFixed(1)}`)
    .join(' ')
}

// INCR-554：思维陷阱温和提示（保存备注后检测，仅提供换视角，不评判）
const showThinkingTraps = ref(false)
const thinkingTraps = ref<ThinkingTrap[]>([])
const thinkingReframes = ref<string[]>([])

// INCR-555：舒缓策略卡（按当前所选情绪 + 强度）
const copingSuggestions = computed(() => suggestCoping(selectedType.value, selectedIntensity.value))

// INCR-556：低情绪急救包（复用安全岛光路语义，不弹窗不推送）
const firstAidDeps = {
  happyBoxItems: ['一段想重温的旧照片', '一首让自己放松的歌', '一句写给自己的话'],
  soundscapes: [
    { id: 'rain', name: '雨声' },
    { id: 'wave', name: '海浪' },
    { id: 'white', name: '白噪音' },
  ],
  sanctuaryRoute: 'sanctuary',
  sanctuaryLabel: '安全岛',
}
const firstAid = computed<FirstAid | null>(() =>
  isLowMood(selectedType.value, selectedIntensity.value) ? buildFirstAid(selectedType.value, firstAidDeps) : null,
)

// INCR-557：温和状态自评（非诊断，必挂安全岛入口）
const selfCheckOpen = ref(false)
const selfCheckAnswers = ref<Record<string, number>>({})
const selfCheckResult = ref<SelfCheckResult | null>(null)
function openSelfCheck() {
  selfCheckAnswers.value = {}
  selfCheckResult.value = null
  selfCheckOpen.value = true
}
function submitSelfCheck() {
  selfCheckResult.value = scoreSelfCheck(selfCheckAnswers.value)
}
function resetSelfCheck() {
  selfCheckAnswers.value = {}
  selfCheckResult.value = null
}

// INCR-551：活动↔情绪关联（基于全部记录只读聚合）
const activityStats = computed(() => activityMoodStats(garden.records.value))
const activityRankUp = computed(() => rankActivities(activityStats.value, 'up'))
const activityRankDown = computed(() => rankActivities(activityStats.value, 'down'))
const hasActivityData = computed(() => activityStats.value.length > 0)

// INCR-558：跨域因素关联（只读桥接 body / timer，按本地日键对齐）
const dayFactors = computed(() => collectDayFactorsFromModules(garden.records.value))
const factorResult = computed(() => collectDayFactors(dayFactors.value, garden.records.value))
const factorImpacts = computed(() => factorResult.value.impacts.filter(i => i.presentDays > 0))
const hasFactorData = computed(() => factorImpacts.value.length > 0)

// INCR-559：年度像素视图（53×7 网格 + 连续天数）
const showYearPixels = ref(false)
const yearPixels = computed(() => buildYearPixels(garden.records.value, new Date().getFullYear()))
const yearPixelMonthLabels = computed(() => pixelMonthLabels(yearPixels.value.weeks))
// INCR-559：年度像素导出（Markdown 概览，复制到剪贴板）
const yearPixelsExportText = computed(() => {
  const s = yearPixels.value.stats
  const lines = [`=== 情绪年度像素 ${new Date().getFullYear()} ===`, `记录天数：${s.totalDays}`, `连续记录：${s.streak} 天`, '']
  for (const opt of EMOTION_OPTIONS) {
    const c = s.byType[opt.type] || 0
    if (c) lines.push(`${opt.icon} ${opt.label}：${c} 天`)
  }
  return lines.join('\n')
})
function copyYearPixels() {
  navigator.clipboard?.writeText(yearPixelsExportText.value).catch(() => {})
}

// 情绪趋势深度分析入参：garden.records 为模块级 ref，模板需解包后传入
const allEmotionRecords = computed(() => garden.records.value)

// ---- 温和情感反馈：连续负面情绪检测 + 关怀提示 ----
const showCare = ref(false)

const consecutiveNegative = computed(() => {
  const recent = garden.records.value.slice(-3)
  if (recent.length < 3) return false
  return recent.every(r => ['sad', 'anxious', 'angry'].includes(r.type))
})

const careMessages = [
  '最近似乎有些低落，让花房陪你待一会儿吧',
  '连续几天心情不太好呢，需要一个虚拟的拥抱吗？',
  '负面情绪像乌云，总会散去的，花房的光还亮着',
  '这里没有催促，也没有评判，只是陪着你',
  '每一朵暗色的花，也会被花房温柔地收下',
]

const careMessage = computed(() => {
  if (!consecutiveNegative.value) return ''
  const idx = Math.floor(Math.random() * careMessages.length)
  return careMessages[idx]
})

// 连续负面时自动弹出关怀提示
watch(consecutiveNegative, (val) => {
  if (val) showCare.value = true
})

onMounted(() => {
  garden.load()
  emitGardenSignal()
})

const weatherLabel = computed(
  () => WEATHER_OPTIONS.find(o => o.type === selectedWeather.value)?.label || '',
)

// INCR-550：当前强度档位文案
const intensityLabel = computed(
  () => INTENSITY_LEVELS.find(l => l.value === selectedIntensity.value)?.label || '',
)

function toggleWeather(type: EmotionWeather) {
  selectedWeather.value = selectedWeather.value === type ? null : type
}

function plantFlower() {
  const note = noteText.value
  // INCR-551/552/553：透传活动标签、能量/愉悦轴、身体感受（第五/六/七参）
  garden.add(selectedType.value, note, selectedWeather.value ?? undefined, selectedIntensity.value, selectedActivities.value, selectedEnergy.value, selectedPleasantness.value, selectedBody.value)
  advisor.onEmotionLogged(selectedType.value, note)
  // INCR-554：保存后温和检测思维陷阱（仅当备注非空），提供换视角而非评判
  const traps = note.trim() ? detectThinkingTraps(note) : []
  if (traps.length) {
    thinkingTraps.value = traps
    thinkingReframes.value = reframePrompts(traps)
    showThinkingTraps.value = true
  } else {
    showThinkingTraps.value = false
  }
  noteText.value = ''
  selectedWeather.value = null
  selectedIntensity.value = DEFAULT_INTENSITY
  selectedActivities.value = []
  // INCR-552/553：重置心情格与身体感受（仅记录时一次性取值，不累积）
  selectedEnergy.value = DEFAULT_AXIS
  selectedPleasantness.value = DEFAULT_AXIS
  selectedBody.value = []
}

// 花房氛围自动回应
const lingxiVisited = ref(false)
const ambientMood = ref<'normal' | 'warm' | 'dim' | 'bright'>(garden.getAmbientMood())
// 任务② 情绪中性呈现：emotion:neutral 启用时强制 ambient-neutral（均匀中性，
// 去除 warm/bright/dim 倾向性辉光），落实第4条「只呈现不评判」。
const ambientClass = computed(() =>
  emotionNeutral.active.value ? 'ambient-neutral' : `ambient-${ambientMood.value}`,
)

// 蓝图心理安全机制（蓝图13:1233）：持续低落（ambientMood='dim'）时，
// 以温和的"安全岛光路"内嵌卡片引向圣所——不弹窗、不推送、不报警、不泄露。
const showSafetyPath = computed(() => ambientMood.value === 'dim')
function goSanctuary() { navigateToRoom('sanctuary') }
const previewHints: Record<EmotionType, string> = {
  happy: '轻快先留在这里，不需要额外证明什么。',
  calm: '平静就这样放着，也是一种此刻状态。',
  sad: '低落先放在这里，暂时不用把它解释清楚。',
  anxious: '紧绷先被看见，不急着把它立刻处理掉。',
  angry: '烦躁也可以被安放，它只是此刻的一种感受。',
}

const previewNote = computed(() => previewHints[selectedType.value])
const latestRecord = computed(() => garden.records.value[0])
const overviewCards = computed(() => [
  {
    label: '花房总数',
    value: `${garden.records.value.length} 朵`,
    note: garden.records.value.length > 0 ? '它们都在，不会催你解释' : '还没有第一朵花落地',
  },
  {
    label: '最近一朵',
    value: latestRecord.value ? EMOTION_FLOWERS[latestRecord.value.type].label : '未记录',
    note: latestRecord.value?.note || '最近还没有留下新的心情',
  },
  {
    label: '花房气候',
    value: ambientMood.value === 'normal' ? '安静' : ambientMood.value === 'warm' ? '偏暖' : ambientMood.value === 'bright' ? '微亮' : '收暗',
    note: lingxiVisited.value ? '灵犀来过，悄悄浇过一次水' : '这里目前由你自己照看',
  },
])

watch(() => garden.records.value.length, (next, prev) => {
  if (next > prev) {
    ambientMood.value = garden.getAmbientMood()
    if (ambientMood.value === 'warm') lingxiVisited.value = true
    window.setTimeout(() => { ambientMood.value = garden.getAmbientMood() }, 8000)
  }
})

onMounted(() => {
  const sad = garden.records.value.filter(r => r.type === 'sad').slice(-3).length
  if (sad >= 2) lingxiVisited.value = true
  ambientMood.value = garden.getAmbientMood()
})

// ============================================================
// 1. 情绪统计概览
// ============================================================
const todayEmotions = computed(() => {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth() + 1
  const d = now.getDate()
  return garden.records.value.filter(r => {
    const rd = new Date(r.createdAt)
    return rd.getFullYear() === y && rd.getMonth() + 1 === m && rd.getDate() === d
  })
})

const weekEmotions = computed(() => garden.recent(7))

const mostFrequentType = computed<EmotionType | null>(() => {
  const counts = garden.counts.value
  let max = 0
  let maxType: EmotionType | null = null
  for (const key of Object.keys(counts)) {
    const type = key as EmotionType
    if (counts[type] > max) {
      max = counts[type]
      maxType = type
    }
  }
  return maxType
})

const mostFrequentLabel = computed(() => {
  if (!mostFrequentType.value) return '—'
  return EMOTION_FLOWERS[mostFrequentType.value].label
})

// 跨房间共鸣联动：情绪花房发射 mood 信号（守本地私有，零外发）
function gardenMoodLabel(): string {
  const count = garden.records.value.length
  if (count === 0) return '花房待第一朵花'
  const top = mostFrequentLabel.value !== '—' ? mostFrequentLabel.value : '情绪'
  const moodText =
    ambientMood.value === 'normal' ? '安静'
    : ambientMood.value === 'warm' ? '偏暖'
    : ambientMood.value === 'bright' ? '微亮'
    : '收暗'
  return `${top} · ${moodText} · ${count}朵`
}

function emitGardenSignal() {
  emitRoomSignal({
    room: 'emotion-garden',
    kind: 'mood',
    label: gardenMoodLabel(),
    detail: '本地私有情绪记录',
    ts: Date.now(),
  })
}

// 种下 / 删除花朵后，花房气候随之变化，重新发射信号
watch(() => garden.records.value.length, emitGardenSignal)

const weekAvg = computed(() => {
  const total = weekEmotions.value.length
  return total > 0 ? (total / 7).toFixed(1) : '0'
})

// ============================================================
// 2. 情绪趋势图（近 7 天）
// ============================================================
const emotionTypes: EmotionType[] = ['happy', 'calm', 'sad', 'anxious', 'angry']

const last7Days = computed(() => {
  const days: {
    date: string
    label: string
    dayName: string
    total: number
    typeCounts: Record<string, number>
  }[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const y = d.getFullYear()
    const m = d.getMonth() + 1
    const day = d.getDate()
    const dateStr = `${y}-${m}-${day}`
    const dayRecords = garden.records.value.filter(r => {
      const rd = new Date(r.createdAt)
      return rd.getFullYear() === y && rd.getMonth() + 1 === m && rd.getDate() === day
    })
    const typeCounts: Record<string, number> = {}
    for (const r of dayRecords) {
      typeCounts[r.type] = (typeCounts[r.type] || 0) + 1
    }
    days.push({
      date: dateStr,
      label: `${m}/${day}`,
      dayName: ['日', '一', '二', '三', '四', '五', '六'][d.getDay()],
      total: dayRecords.length,
      typeCounts,
    })
  }
  return days
})

const MAX_BAR_PX = 120
const PX_PER_UNIT = 20

function barHeight(total: number): string {
  const h = Math.min(total * PX_PER_UNIT, MAX_BAR_PX)
  return h > 0 ? `${Math.max(h, 4)}px` : '2px'
}

function segmentHeight(total: number, count: number): string {
  if (total === 0) return '0px'
  const pct = (count / total) * 100
  return `${pct}%`
}

// ============================================================
// 3. 情绪日历
// ============================================================
const weekDays = ['日', '一', '二', '三', '四', '五', '六']
const currentYear = ref(new Date().getFullYear())
const currentMonth = ref(new Date().getMonth() + 1)

function prevMonth() {
  if (currentMonth.value === 1) {
    currentMonth.value = 12
    currentYear.value--
  } else {
    currentMonth.value--
  }
}

function nextMonth() {
  if (currentMonth.value === 12) {
    currentMonth.value = 1
    currentYear.value++
  } else {
    currentMonth.value++
  }
}

const calendarDays = computed(() => {
  const year = currentYear.value
  const month = currentMonth.value
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay()
  const daysInMonth = new Date(year, month, 0).getDate()
  const today = new Date()
  const todayY = today.getFullYear()
  const todayM = today.getMonth() + 1
  const todayD = today.getDate()

  const days: { day: number; empty: boolean; hasRecord: boolean; isToday: boolean }[] = []

  for (let i = 0; i < firstDayOfWeek; i++) {
    days.push({ day: 0, empty: true, hasRecord: false, isToday: false })
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const hasRecord = garden.records.value.some(r => {
      const rd = new Date(r.createdAt)
      return rd.getFullYear() === year && rd.getMonth() + 1 === month && rd.getDate() === d
    })
    const isToday = year === todayY && month === todayM && d === todayD
    days.push({ day: d, empty: false, hasRecord, isToday })
  }
  return days
})

// ============================================================
// 4. 情绪导出
// ============================================================
const showExport = ref(false)
const exportText = ref('')

function toggleExport() {
  if (showExport.value) {
    showExport.value = false
    return
  }
  const records = garden.records.value
  if (records.length === 0) {
    exportText.value = '暂无情绪记录。'
    showExport.value = true
    return
  }
  const lines = records.map(r => {
    const d = new Date(r.createdAt)
    const pad = (n: number) => n.toString().padStart(2, '0')
    const dateStr = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    const typeLabel = EMOTION_FLOWERS[r.type]?.label || r.type
    const icon = EMOTION_OPTIONS.find(o => o.type === r.type)?.icon || ''
    const weatherPart = r.weather ? ` 天气：${WEATHER_OPTIONS.find(o => o.type === r.weather)?.label || ''}` : ''
    const intensityPart = r.intensity !== undefined
      ? ` 强度：${INTENSITY_LEVELS.find(l => l.value === normalizeIntensity(r.intensity))?.label || ''}`
      : ''
    const notePart = r.note ? ` 备注：${r.note}` : ''
    return `${icon} [${dateStr}] ${typeLabel}${intensityPart}${weatherPart}${notePart}`
  })
  exportText.value = `=== 情绪花房导出 ===\n总记录数：${records.length}\n\n${lines.join('\n')}`
  showExport.value = true
}

// ============================================================
// 5. 删除情绪
// ============================================================
function deleteRecord(id: string) {
  garden.remove(id)
}

// ============================================================
// 6. 情绪分类筛选
// ============================================================
const filterType = ref<EmotionType | 'all'>('all')

// 视图模式：网格花海 / 花房布局
const viewMode = ref<'grid' | 'layout'>('grid')

const displayRecords = computed(() => {
  if (filterType.value === 'all') return garden.records.value
  return garden.records.value.filter(r => r.type === filterType.value)
})

// ============================================================
// 6a. 花房空间布局数据
// ============================================================
// 情绪类型 → 空间区域映射
const FLOWER_ZONES: Record<string, 'sun' | 'meadow' | 'shade'> = {
  happy: 'sun',
  excited: 'sun',
  calm: 'meadow',
  sad: 'meadow',
  anxious: 'shade',
  angry: 'shade',
}

interface ZoneFlower {
  id: string
  type: EmotionType
  note: string
  x: number
  y: number
  delay: number
  /** 情绪强度 1-5（INCR-550，可选） */
  intensity?: number
}

interface ZoneData {
  sun: { count: number; flowers: ZoneFlower[] }
  meadow: { count: number; flowers: ZoneFlower[] }
  shade: { count: number; flowers: ZoneFlower[] }
}

const zoneData = computed<ZoneData>(() => {
  const sun: ZoneFlower[] = []
  const meadow: ZoneFlower[] = []
  const shade: ZoneFlower[] = []

  const records = garden.records.value

  // 按区域分配花朵
  for (const r of records) {
    const zone = FLOWER_ZONES[r.type] || 'meadow'
    // 在该区域内随机位置（使用 id 哈希确保稳定）
    const hash = r.id.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)
    const x = 5 + ((hash * 13) % 90)
    const y = 5 + ((hash * 7) % 80)
    const delay = (hash % 20) * 0.3
    const flower: ZoneFlower = { id: r.id, type: r.type, note: r.note || '', x, y, delay, intensity: r.intensity }
    if (zone === 'sun') sun.push(flower)
    else if (zone === 'shade') shade.push(flower)
    else meadow.push(flower)
  }

  return {
    sun: { count: sun.length, flowers: sun },
    meadow: { count: meadow.length, flowers: meadow },
    shade: { count: shade.length, flowers: shade },
  }
})

// INCR-550：布局视图花朵悬浮文案（含强度档位）
function zoneFlowerTitle(f: ZoneFlower): string {
  const parts = [EMOTION_FLOWERS[f.type].label]
  if (f.intensity !== undefined) {
    const label = INTENSITY_LEVELS.find(l => l.value === normalizeIntensity(f.intensity))?.label || ''
    if (label) parts.push(`强度${label}`)
  }
  if (f.note) parts.push(f.note)
  return parts.join(' · ')
}

// ============================================================
// 7. LOD 降级系统
// ============================================================
const LOD_THRESHOLDS = [
  { level: 'full', max: 50, label: '完整', desc: '花瓣级渲染' },
  { level: 'simplified', max: 100, label: '简化', desc: '圆形替代' },
  { level: 'dot', max: 200, label: '光点', desc: '点状显示' },
  { level: 'blur', max: Infinity, label: '模糊', desc: '模糊块' },
] as const

const currentLOD = computed(() => {
  const count = garden.records.value.length
  if (count <= 50) return 'full'
  if (count <= 100) return 'simplified'
  if (count <= 200) return 'dot'
  return 'blur'
})

const lodInfo = computed(() => {
  const level = currentLOD.value
  return LOD_THRESHOLDS.find(t => t.level === level)!
})

// ============================================================
// 8. 温室环境参数
// ============================================================
const ENV_OPTIMAL = {
  temperature: { min: 20, max: 26, ideal: 23 },
  humidity: { min: 50, max: 75, ideal: 60 },
  light: { min: 40, max: 85, ideal: 65 },
} as const

const greenhouseParams = ref({
  temperature: 22,
  humidity: 60,
  light: 70,
})

function scoreParam(value: number, optimal: { min: number; max: number; ideal: number }): number {
  if (value >= optimal.min && value <= optimal.max) {
    return 100
  }
  const distBelow = Math.abs(value - optimal.min)
  const distAbove = Math.abs(value - optimal.max)
  const dist = Math.min(distBelow, distAbove)
  return Math.max(0, 100 - dist * 5)
}

const envScore = computed(() => {
  const tScore = scoreParam(greenhouseParams.value.temperature, ENV_OPTIMAL.temperature)
  const hScore = scoreParam(greenhouseParams.value.humidity, ENV_OPTIMAL.humidity)
  const lScore = scoreParam(greenhouseParams.value.light, ENV_OPTIMAL.light)
  return Math.round((tScore + hScore + lScore) / 3)
})

const ambientMoodByEnv = computed(() => {
  if (envScore.value >= 70) return 'bright'
  if (envScore.value >= 30) return 'normal'
  return 'dim'
})

function adjustParam(param: 'temperature' | 'humidity' | 'light', delta: number) {
  const limits: Record<string, { min: number; max: number }> = {
    temperature: { min: 18, max: 30 },
    humidity: { min: 30, max: 90 },
    light: { min: 0, max: 100 },
  }
  const { min, max } = limits[param]
  greenhouseParams.value[param] = Math.max(min, Math.min(max, greenhouseParams.value[param] + delta))
}
</script>

<style scoped src="./EmotionGarden.css"></style>
