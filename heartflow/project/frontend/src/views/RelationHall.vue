<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance relation-hall">
    <!-- 氛围背景 -->
    <div data-enter class="rh-ambient">
      <div class="rh-glow-left" />
      <div class="rh-glow-right" />
    </div>

    <RoomLayout title="羁绊之厅" subtitle="记录你生命中重要的人" size="hero" data-enter>
      <template #meta>
        <div class="overview-row" v-if="rel.persons.value.length > 0">
          <div class="overview-card">
            <span class="ov-label">总人数</span>
            <strong class="ov-value">{{ rel.persons.value.length }}</strong>
            <span class="ov-note">已记录的重要的人</span>
          </div>
          <div class="overview-card">
            <span class="ov-label">最高亲密度</span>
            <strong class="ov-value">{{ rel.persons.value.length ? Math.round(Math.max(...rel.persons.value.map(p => p.closeness || 0)) * 100) + '%' : '—' }}</strong>
            <span class="ov-note">最亲近的关系</span>
          </div>
          <div class="overview-card">
            <span class="ov-label">最近联系</span>
            <strong class="ov-value">{{ rel.persons.value.length ? (rel.persons.value.reduce((a,b) => (a.lastContact||'') > (b.lastContact||'') ? a : b).name || '—') : '—' }}</strong>
            <span class="ov-note">最近活跃的关系</span>
          </div>
        </div>
        <!-- 众生象：room-graph 中 branchFrom=relations 的派生房间，补可见入口（2026-12-14 可达性走查） -->
        <RouterLink class="rh-subroom-link" to="/all-selves" title="多重自我 · 镜像观察（羁绊的深处房间）">
          <span aria-hidden="true">🪞</span> 众生象 <span class="rh-subroom-arrow" aria-hidden="true">→</span>
        </RouterLink>
      </template>

    <!-- 羁绊档案（INCR-13）档案概览/健康/类型/节律/洞察 -->
    <BondArchivePanel :persons="rel.persons.value" />

    <!-- 纪念日与羁绊健康（INCR-277 补挂载孤儿组件 AnniversaryHealthPanel，relation/interaction-journal 引擎完备） -->
    <AnniversaryHealthPanel :persons="rel.persons.value" />

    <!-- 关系可视化洞察（INCR-367 补挂载孤儿引擎 relation-visualization.ts，薄委托直引） -->
    <RelationInsightPanel v-if="rel.persons.value.length > 0" :persons="rel.persons.value" />

    <!-- 选项卡导航 -->
    <nav class="rh-tabs">
      <button
        v-for="tab in RELATION_TABS"
        :key="tab.key"
        class="rh-tab"
        :class="{ active: activeRelationTab === tab.key }"
        @click="activeRelationTab = tab.key"
      >
        <span class="tab-icon">{{ tab.icon }}</span>
        <span class="tab-label">{{ tab.label }}</span>
      </button>
    </nav>

    <!-- ============================================================
         关系网 Tab
         ============================================================ -->
    <template v-if="activeRelationTab === 'network'">
    <!-- 联系节奏提醒（INCR-540） -->
    <div v-if="cadenceSummary.overdue > 0" class="rh-cadence-alert">
      <span class="rca-icon">&#x1F514;</span>
      <span class="rca-text">
        有 {{ cadenceSummary.overdue }} 位联系人该联系了
        <template v-if="cadenceSummary.mostOverdue">，最久的是「{{ cadenceSummary.mostOverdue.name }}」（逾期 {{ cadenceSummary.mostOverdue.overdueDays }} 天）</template>
      </span>
    </div>

    <!-- 今日触达（INCR-541）只读清单：节奏逾期/到点 + 纪念日临近 + 长期疏远 -->
    <section class="rh-reachout" aria-label="今日触达">
      <div class="ro-head">
        <span class="ro-title">&#x1F4E8; 今日触达</span>
        <span class="ro-sub">该联系谁 · 只读提醒</span>
        <span v-if="reachOutBoard.total > 0" class="ro-count">{{ reachOutBoard.total }}</span>
      </div>

      <template v-if="reachOutBoard.total > 0">
        <div class="ro-chips">
          <span
            v-for="chip in reachOutChips"
            :key="chip.reason"
            class="ro-chip"
            :style="{ color: chip.color, borderColor: chip.color + '33' }"
          >{{ chip.label }} {{ chip.count }}</span>
        </div>
        <div class="ro-list">
          <button
            v-for="item in reachOutBoard.items"
            :key="item.personId"
            type="button"
            class="ro-item"
            :aria-label="'查看 ' + item.personName"
            @click="focusReachOut(item.personId)"
          >
            <span
              class="ro-avatar"
              :style="{
                background: REACHOUT_REASON_META[item.primaryReason].color + '22',
                color: REACHOUT_REASON_META[item.primaryReason].color,
              }"
            >{{ item.personName[0] }}</span>
            <span class="ro-info">
              <span class="ro-name">{{ item.personName }}</span>
              <span class="ro-reason">{{ item.reasonText }}</span>
            </span>
            <span
              class="ro-tag"
              :style="{
                color: REACHOUT_REASON_META[item.primaryReason].color,
                borderColor: REACHOUT_REASON_META[item.primaryReason].color + '33',
              }"
            >{{ reachOutReasonLabel(item.primaryReason) }}</span>
          </button>
        </div>
      </template>

      <p v-else class="ro-empty">今天没有需要特别联系的人，关系维护得很好。</p>
    </section>

    <!-- 添加按钮 -->
    <div class="rh-actions">
      <button class="btn-new" @click="openCreate">+ 添加羁绊</button>
    </div>

    <!-- 搜索与筛选 -->
    <div class="rh-controls" v-if="rel.persons.value.length > 0">
      <div class="rh-control-row">
        <input v-model="searchQuery" class="rh-search-input" aria-label="搜索联系人" placeholder="搜索姓名、备注、标签..." />
        <select v-model="sortOrder" class="rh-sort-select" aria-label="联系人排序方式">
          <option value="closeness-desc">亲密度降序</option>
          <option value="closeness-asc">亲密度升序</option>
        </select>
      </div>
      <div class="rh-rel-filters">
        <button
          v-for="opt in relationFilterOptions"
          :key="opt.value"
          class="rh-rel-filter"
          :class="{ active: activeRelationFilter === opt.value }"
          @click="activeRelationFilter = opt.value"
        >{{ opt.label }}</button>
      </div>
      <!-- 圈子筛选（INCR-545）：至少有一个真实圈子时才出现 -->
      <div
        v-if="circleBoard.groups.length > 0"
        class="rh-circle-filters"
        data-test="circle-filters"
      >
        <button
          v-for="opt in circleFilterOptions"
          :key="opt.value"
          class="rh-circle-filter"
          :class="{ active: activeCircleFilter === opt.value }"
          @click="activeCircleFilter = opt.value"
        >{{ opt.label }}<span class="rcf-n">{{ opt.count }}</span></button>
      </div>
    </div>

    <!-- 可能的重复（INCR-549）：同名 / 姓名相近 / 联系方式相同的联系人，确认后合并 -->
    <section
      v-if="duplicateCandidates.length > 0"
      class="rh-dupes"
      data-test="dupe-section"
      aria-label="可能的重复联系人"
    >
      <div class="rd-head">
        <span class="rd-title">&#x1F50D; 可能的重复</span>
        <span class="rd-sub">同名或资料相近，确认后合并</span>
        <span class="rd-count">{{ duplicateCandidates.length }}</span>
      </div>
      <div class="rd-list">
        <div
          v-for="c in duplicateCandidates"
          :key="c.aId + '-' + c.bId"
          class="rd-item"
          data-test="dupe-item"
        >
          <span
            class="rd-level"
            :style="{ color: DUP_LEVEL_META[c.level].color, borderColor: DUP_LEVEL_META[c.level].color + '33' }"
          >{{ DUP_LEVEL_META[c.level].label }}</span>
          <span class="rd-names">{{ c.aName }} · {{ c.bName }}</span>
          <span class="rd-reasons">{{ c.reasons.join(' / ') }}</span>
          <span class="rd-score">{{ c.score }}</span>
          <button
            type="button"
            class="rd-merge"
            data-test="dupe-merge"
            @click="confirmMerge(c)"
          >合并</button>
        </div>
      </div>
    </section>

    <!-- 关系网络图 SVG 径向布局 -->
    <div class="rh-network" v-if="rel.persons.value.length > 0">
      <div class="net-center-label">羁绊之网</div>
      <svg viewBox="0 0 400 400" class="net-svg" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id="net-center-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="rgba(var(--accent-rgb), 0.3)" />
            <stop offset="60%" stop-color="rgba(var(--accent-rgb), 0.08)" />
            <stop offset="100%" stop-color="rgba(var(--accent-rgb), 0)" />
          </radialGradient>
          <filter id="net-glow-filter">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        <!-- 中心光晕 -->
        <circle cx="200" cy="200" r="80" fill="url(#net-center-glow)">
          <animate attributeName="r" values="75;85;75" dur="4s" repeatCount="indefinite" />
        </circle>

        <!-- 连接线 -->
        <g v-for="(p, i) in networkLayout" :key="'nl'+p.id">
          <line
            :x1="200" :y1="200"
            :x2="p.x" :y2="p.y"
            :stroke="p.color"
            stroke-opacity="0.15"
            stroke-width="1"
            stroke-dasharray="3,4"
          >
            <animate attributeName="stroke-dashoffset" :from="i * 10" :to="i * 10 - 100" dur="20s" repeatCount="indefinite" />
          </line>
        </g>

        <!-- 外围轨道 -->
        <circle cx="200" cy="200" :r="networkLayout.length > 0 ? 140 : 0" fill="none" stroke="rgba(var(--accent-rgb), 0.05)" stroke-width="0.5" stroke-dasharray="2,6" />

        <!-- 人物节点 -->
        <g v-for="p in networkLayout" :key="p.id" class="net-node-group" role="button" tabindex="0" :aria-label="`编辑联系人 ${p.person.name}`" @click="editPerson(p.person)" @keydown.enter.prevent="editPerson(p.person)" @keydown.space.prevent="editPerson(p.person)" @mouseenter="hoveredPerson = p" @mouseleave="hoveredPerson = null">
          <!-- 节点光晕 -->
          <circle :cx="p.x" :cy="p.y" r="16" :fill="p.color" opacity="0.08" filter="url(#net-glow-filter)">
            <animate attributeName="r" values="14;18;14" dur="3s" repeatCount="indefinite" />
          </circle>
          <!-- 节点主体 -->
          <circle :cx="p.x" :cy="p.y" r="12" :fill="p.color" opacity="0.25" stroke="rgba(232,224,216,0.2)" stroke-width="1" />
          <!-- 内圈 -->
          <circle :cx="p.x" :cy="p.y" r="7" :fill="p.color" opacity="0.4" />
          <!-- 亲密度弧 -->
          <circle :cx="p.x" :cy="p.y" r="14" fill="none" :stroke="p.color" :stroke-opacity="0.5" stroke-width="1.5"
            :stroke-dasharray="p.closeness * 88 + ' ' + (1 - p.closeness) * 88"
            :stroke-dashoffset="-22"
            :transform="`rotate(-90, ${p.x}, ${p.y})`"
          />
          <!-- 姓名标签 -->
          <text :x="p.x" :y="p.y + 28" text-anchor="middle" class="net-node-label" :fill="p.color">{{ p.name }}</text>
          <!-- 关系标签 -->
          <text :x="p.x" :y="p.y + 41" text-anchor="middle" class="net-rel-label" fill="rgba(232,224,216,0.35)">{{ p.relLabel }}</text>
        </g>

        <!-- 中心节点 -->
        <circle cx="200" cy="200" r="18" fill="rgba(var(--accent-rgb), 0.2)" stroke="rgba(var(--accent-rgb), 0.4)" stroke-width="1.5" />
        <circle cx="200" cy="200" r="10" fill="rgba(var(--accent-rgb), 0.35)" />
        <text x="200" y="205" text-anchor="middle" class="net-center-text" fill="#0d0b09" font-size="10" font-weight="700">你</text>
        <!-- 中心呼吸 -->
        <circle cx="200" cy="200" r="22" fill="none" stroke="rgba(var(--accent-rgb), 0.2)" stroke-width="0.8">
          <animate attributeName="r" values="20;26;20" dur="3s" repeatCount="indefinite" />
          <animate attributeName="stroke-opacity" values="0.2;0.05;0.2" dur="3s" repeatCount="indefinite" />
        </circle>
      </svg>

      <!-- 悬浮提示 -->
      <div v-if="hoveredPerson" class="net-tooltip">
        <span class="nt-name">{{ hoveredPerson.name }}</span>
        <span class="nt-rel">{{ hoveredPerson.relLabel }}</span>
        <span class="nt-closeness">亲密度 {{ Math.round(hoveredPerson.closeness * 100) }}%</span>
      </div>
    </div>

    <!-- 人物卡片列表 -->
    <div class="person-grid" v-if="rel.persons.value.length > 0">
      <div
        v-for="card in personCards"
        :key="card.person.id"
        class="person-card"
        :style="{ borderColor: card.person.color + '33' }"
        role="button"
        tabindex="0"
        :aria-label="'编辑羁绊 ' + card.person.name"
        @click="editPerson(card.person)"
        @keydown.enter.prevent="editPerson(card.person)"
        @keydown.space.prevent="editPerson(card.person)"
      >
        <div class="card-top">
          <span class="card-avatar" :style="{ background: card.person.color + '22', color: card.person.color }">
            {{ card.person.name[0] }}
          </span>
          <div class="card-info">
            <span class="card-name">{{ card.person.name }}</span>
            <span class="card-rel">{{ RELATION_LABELS[card.person.relation] }}</span>
          </div>
          <span class="closeness" :style="{ opacity: 0.3 + card.person.closeness * 0.7 }">
            {{ Math.round(card.person.closeness * 100) }}%
          </span>
        </div>
        <!-- 联系节奏徽标（INCR-540） -->
        <div v-if="card.cadence" class="card-cadence" :class="'cadence-' + card.cadence.state">
          <span class="cc-dot" />
          <span class="cc-text">{{ cadenceStateLabel(card.cadence) }}</span>
          <span class="cc-cycle">{{ card.cadence.label }}</span>
        </div>
        <div class="card-body" v-if="card.person.notes">
          <p>{{ card.person.notes.slice(0, 80) }}{{ card.person.notes.length > 80 ? '…' : '' }}</p>
        </div>
        <!-- 档案摘要（INCR-544） -->
        <div v-if="card.profile.length > 0" class="card-profile" data-test="card-profile">
          <span v-for="line in card.profile" :key="line.key" class="profile-chip">
            <span class="pc-icon">{{ line.icon }}</span>{{ line.value }}
          </span>
        </div>
        <!-- 圈子（INCR-545） -->
        <div v-if="card.circles.length > 0" class="card-circles" data-test="card-circles">
          <span v-for="c in card.circles.slice(0, 3)" :key="c" class="circle-chip">{{ c }}</span>
          <span v-if="card.circles.length > 3" class="circle-more">+{{ card.circles.length - 3 }}</span>
        </div>
        <div class="card-dates" v-if="card.person.importantDates.length > 0">
          <span v-for="d in card.person.importantDates.slice(0,2)" :key="d.label" class="date-chip">
            {{ d.label }}: {{ d.date }}
          </span>
        </div>
        <!-- 聊点什么（INCR-546）：本地模板化开场/话题/跟进，非联网 AI -->
        <button
          type="button"
          class="card-prompt-toggle"
          data-test="prompt-toggle"
          :aria-expanded="promptOpenId === card.person.id"
          @click.stop="togglePrompt(card.person.id)"
        >
          <span class="cpt-icon">&#x1F4A1;</span>
          <span class="cpt-text">聊点什么</span>
        </button>
        <div v-if="promptOpenId === card.person.id" class="card-prompts" data-test="card-prompts">
          <div v-if="card.followUp" class="cp-followup" data-test="prompt-followup">
            <span class="cp-tag">{{ card.followUp.source }}</span>
            <span class="cp-line">{{ card.followUp.text }}</span>
          </div>
          <div v-if="card.openers.length > 0" class="cp-group">
            <span class="cp-group-title">开场</span>
            <span v-for="(o, i) in card.openers" :key="'o' + i" class="cp-line" data-test="prompt-opener">
              <span class="cp-tag">{{ o.source }}</span>{{ o.text }}
            </span>
          </div>
          <div v-if="card.topics.length > 0" class="cp-group">
            <span class="cp-group-title">话题</span>
            <span v-for="(t, i) in card.topics" :key="'t' + i" class="cp-chip" data-test="prompt-topic">{{ t.text }}</span>
          </div>
        </div>
        <button aria-label="删除联系人" class="card-del" @click.stop="rel.remove(card.person.id)"><UiIcon name="close" /></button>
      </div>
    </div>

    <EmptyState v-else icon="👥" title="还没有记录任何人" hint="点击上方「添加羁绊」开始记录" :glow="false" cta-label="" />
    </template>

    <!-- ============================================================
         家脉树 Tab
         ============================================================ -->
    <template v-if="activeRelationTab === 'family'">
      <div class="rh-family-tree">
        <svg :viewBox="`0 0 ${svgWidth} 220`" class="ft-svg">
          <!-- 根节点 -->
          <circle :cx="svgWidth / 2" cy="40" r="22" class="ft-root-circle" />
          <text :x="svgWidth / 2" y="45" text-anchor="middle" class="ft-root-text">你</text>

          <!-- 分支连线 -->
          <line
            v-for="(m, i) in familyMembers"
            :key="'l-' + m.id"
            :x1="svgWidth / 2"
            :y1="62"
            :x2="memberX(i)"
            :y2="128"
            class="ft-branch"
          />

          <!-- 成员节点 -->
          <g
            v-for="(m, i) in familyMembers"
            :key="m.id"
            :transform="`translate(${memberX(i)}, 150)`"
          >
            <circle r="18" class="ft-member-circle" :style="{ stroke: m.color }" />
            <text y="5" text-anchor="middle" class="ft-member-initial">{{ m.name[0] }}</text>
            <text y="28" text-anchor="middle" class="ft-member-name">{{ m.name }}</text>
          </g>
        </svg>
        <EmptyState v-if="familyMembers.length === 0" icon="" title="暂无家人记录，请先在「关系网」中添加家人" :glow="false" cta-label="" />
      </div>
    </template>

    <!-- ============================================================
         留座 Tab
         ============================================================ -->
    <template v-if="activeRelationTab === 'memorial'">
      <div class="rh-memorial">
        <!-- 已留座列表 -->
        <div class="ms-list" v-if="memorialSeats.length > 0">
          <div
            v-for="seat in memorialSeats"
            :key="seat.id"
            class="ms-card"
            :class="'ms-' + seat.reason"
          >
            <div class="ms-card-top">
              <span class="ms-reason-icon">
                <template v-if="seat.reason === 'passed'">&#x1F342;</template>
                <template v-else-if="seat.reason === 'lost'">&#x1F338;</template>
                <template v-else>&#x1F30D;</template>
              </span>
              <div class="ms-card-info">
                <strong class="ms-card-name">{{ seat.name }}</strong>
                <span class="ms-card-rel">{{ seat.relation }}</span>
              </div>
              <span class="ms-reason-tag" :class="'ms-reason-' + seat.reason">
                {{ seat.reason === 'passed' ? '已故' : seat.reason === 'lost' ? '失联' : '远行' }}
              </span>
            </div>
            <p v-if="seat.message" class="ms-card-msg">{{ seat.message }}</p>
            <span class="ms-card-date">{{ new Date(seat.createdAt).toLocaleDateString('zh-CN') }}</span>
          </div>
        </div>

        <!-- 添加留座 -->
        <div class="ms-form">
          <h3 class="ms-form-title">添加留座</h3>
          <input v-model="newMemorial.name" class="ms-input" placeholder="姓名" aria-label="留座联系人姓名" />
          <input v-model="newMemorial.relation" class="ms-input" placeholder="关系（如：好友、导师）" aria-label="留座联系人与你的关系" />
          <div class="ms-reason-pick">
            <button
              v-for="opt in MEMORIAL_REASONS"
              :key="opt.value"
              class="ms-reason-btn"
              :class="{ active: newMemorial.reason === opt.value }"
              @click="newMemorial.reason = opt.value"
            >{{ opt.label }}</button>
          </div>
          <textarea v-model="newMemorial.message" class="ms-textarea" aria-label="想对 ta 说的话" placeholder="想对ta说的话…" rows="3" />
          <button class="ms-submit" @click="addMemorial" :disabled="!newMemorial.name.trim()">留下座位</button>
        </div>
      </div>
    </template>

    <!-- 编辑弹窗 -->
    <Teleport to="body"><Transition name="modal">
      <div v-if="showModal" class="modal-overlay" @click.self="showModal=false">
        <div class="modal-card" role="dialog" aria-modal="true" :aria-label="editing ? '编辑联系人' : '添加联系人'">
          <h3>{{ editing ? '编辑' : '添加' }}</h3>
          <input v-model="form.name" class="form-input" placeholder="姓名" aria-label="联系人姓名" />
          <div class="rel-pick">
            <button v-for="(label, key) in RELATION_LABELS" :key="key"
              :class="['rel-btn', { active: form.relation === key }]"
              @click="form.relation = key as Person['relation']">{{ label }}</button>
          </div>
          <textarea v-model="form.notes" class="form-textarea" placeholder="关于ta…" aria-label="关于 ta 的备注" rows="3" />
          <div class="form-row">
            <label>亲密度</label>
            <input v-model.number="form.closeness" type="range" min="0" max="1" step="0.1" aria-label="亲密度" />
            <span>{{ Math.round(form.closeness * 100) }}%</span>
          </div>
          <div class="form-block">
            <label class="form-block-label">联系节奏</label>
            <div class="cadence-pick">
              <button
                class="cadence-btn"
                :class="{ active: form.contactCadenceDays === 0 }"
                @click="form.contactCadenceDays = 0"
              >不设</button>
              <button
                v-for="preset in CADENCE_PRESETS"
                :key="preset.days"
                class="cadence-btn"
                :class="{ active: form.contactCadenceDays === preset.days }"
                @click="form.contactCadenceDays = preset.days"
              >{{ preset.label }}</button>
            </div>
            <span class="form-block-hint">设定后会在该联系时提醒你，不设则不打扰</span>
          </div>
          <!-- 档案字段（INCR-544）本地手填，不联网补全 -->
          <div class="form-block">
            <label class="form-block-label">档案</label>
            <div class="profile-grid">
              <label v-for="f in PROFILE_FIELDS" :key="f.key" class="profile-field">
                <span class="pf-label">{{ f.icon }} {{ f.label }}</span>
                <input
                  v-model="form.profile[f.key]"
                  class="form-input pf-input"
                  :placeholder="f.placeholder"
                  :data-test="'profile-' + f.key"
                />
              </label>
            </div>
            <span class="form-block-hint">本地手填，随时可改；不联网补全</span>
          </div>
          <!-- 圈子（INCR-545） -->
          <div class="form-block">
            <label class="form-block-label">圈子</label>
            <div class="circle-pick">
              <button
                v-for="c in CIRCLE_PRESETS"
                :key="c"
                class="circle-preset"
                :class="{ active: form.circles.includes(c) }"
                @click="toggleCircle(c)"
              >{{ c }}</button>
            </div>
            <div class="circle-input-row">
              <input
                v-model="newCircle"
                class="form-input circle-input"
                placeholder="自定义圈子，回车添加"
                aria-label="自定义圈子，回车添加"
                data-test="circle-input"
                @keydown.enter.prevent="addCircle"
              />
              <button class="circle-add" data-test="circle-add" @click="addCircle">添加</button>
            </div>
            <div v-if="form.circles.length > 0" class="circle-chips" data-test="circle-chips">
              <span v-for="c in form.circles" :key="c" class="circle-chip">
                {{ c }}<button class="circle-chip-x" :aria-label="'移除 ' + c" @click="removeCircle(c)"><UiIcon name="close" /></button>
              </span>
            </div>
          </div>
          <div class="modal-actions">
            <button class="btn-cancel" @click="showModal=false">取消</button>
            <button class="btn-save" @click="savePerson" :disabled="!form.name.trim()">保存</button>
          </div>
        </div>
      </div>
    </Transition></Teleport>

    <!-- 低摩擦速记（INCR-548）：悬浮入口 + 「选人 · 类型 · 一句话」三步面板 -->
    <button
      v-if="rel.persons.value.length > 0"
      type="button"
      class="ql-fab"
      data-test="quicklog-fab"
      aria-label="快速记录互动"
      @click="openQuickLog"
    >
      <span class="ql-fab-icon">&#x270D;&#xFE0F;</span>
      <span class="ql-fab-text">速记</span>
    </button>

    <Teleport to="body"><Transition name="modal">
      <div v-if="showQuickLog" class="modal-overlay" data-test="quicklog-overlay" @click.self="closeQuickLog">
        <div class="modal-card ql-card" role="dialog" aria-modal="true" aria-label="快速记录">
          <h3>快速记录</h3>
          <p class="ql-sub">选人 · 选类型 · 一句话，十秒记完</p>

          <div class="ql-block">
            <label class="ql-label">记录谁</label>
            <div class="ql-persons" data-test="quicklog-persons">
              <button
                v-for="p in quickCandidates"
                :key="p.id"
                type="button"
                class="ql-person"
                :class="{ active: quickDraft.personId === p.id }"
                :data-test="'quicklog-person-' + p.id"
                @click="pickQuickPerson(p.id)"
              >
                <span class="ql-avatar" :style="{ background: p.color || '#d4a574' }">{{ p.name.slice(0, 1) }}</span>
                <span class="ql-person-name">{{ p.name }}</span>
              </button>
            </div>
            <button
              v-if="quickHasMore"
              type="button"
              class="ql-more"
              data-test="quicklog-more"
              @click="quickShowAll = true"
            >展开全部（{{ rel.persons.value.length }}）</button>
          </div>

          <div class="ql-block">
            <label class="ql-label">怎么联系</label>
            <div class="ql-kinds" data-test="quicklog-kinds">
              <button
                v-for="k in QUICK_LOG_KINDS"
                :key="k"
                type="button"
                class="ql-kind"
                :class="{ active: quickDraft.kind === k }"
                :data-test="'quicklog-kind-' + k"
                @click="pickQuickKind(k)"
              >{{ quickLogKindIcon(k) }} {{ quickLogKindLabel(k) }}</button>
            </div>
          </div>

          <div class="ql-block">
            <label class="ql-label">一句话</label>
            <textarea
              v-model="quickDraft.summary"
              class="ql-summary"
              data-test="quicklog-summary"
              rows="2"
              aria-label="一句话记录本次互动"
              placeholder="聊了些什么？（例如：聊到最近换了工作）"
              @input="quickSaved = false"
            />
          </div>

          <div class="ql-actions">
            <span v-if="quickSaved" class="ql-saved" data-test="quicklog-saved">&#x2713; 已记录</span>
            <button type="button" class="btn-cancel" @click="closeQuickLog">关闭</button>
            <button type="button" class="btn-save" data-test="quicklog-save" :disabled="!quickCanSave" @click="saveQuickLog">记下</button>
          </div>

          <div v-if="quickRecent.length > 0" class="ql-recent" data-test="quicklog-recent">
            <span class="ql-recent-title">最近记录</span>
            <div v-for="r in quickRecent" :key="r.id" class="ql-recent-item" data-test="quicklog-recent-item">
              <span class="ql-recent-kind">{{ r.kindIcon }}</span>
              <span class="ql-recent-name">{{ r.personName }}</span>
              <span class="ql-recent-summary">{{ r.summary }}</span>
              <span class="ql-recent-day">{{ r.dayLabel }}</span>
            </div>
          </div>
        </div>
      </div>
    </Transition></Teleport>

    <!-- 合并确认（INCR-549）：先展示保留方与并入方，用户确认后再迁移 -->
    <Teleport to="body"><Transition name="modal">
      <div v-if="mergeTarget && mergePlan" class="modal-overlay" data-test="merge-overlay" @click.self="mergeTarget = null">
        <div class="modal-card rd-merge-card" role="dialog" aria-modal="true" aria-label="合并联系人">
          <h3>合并联系人</h3>
          <p class="rd-merge-sub">将「{{ mergePlan.drop.name }}」并入「{{ mergePlan.keep.name }}」，互动与纪念日一并迁移。</p>
          <div class="rd-merge-row">
            <span class="rd-merge-tag keep">保留</span>
            <span class="rd-merge-name">{{ mergePlan.keep.name }}</span>
            <span class="rd-merge-note">资料更完整</span>
          </div>
          <div class="rd-merge-row">
            <span class="rd-merge-tag drop">并入</span>
            <span class="rd-merge-name">{{ mergePlan.drop.name }}</span>
            <span class="rd-merge-note">合并后删除</span>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn-cancel" @click="mergeTarget = null">取消</button>
            <button type="button" class="btn-save" data-test="merge-confirm" @click="doMerge">确认合并</button>
          </div>
        </div>
      </div>
    </Transition></Teleport>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { ref, computed, onMounted } from 'vue'
import { useRelation } from '../modules/relation'
import { useMemorialSeats } from '../modules/relation/memorial-seats'
import { RELATION_LABELS } from '../modules/relation/types'
import type { Person } from '../modules/relation/types'
import { PROFILE_FIELDS } from '../modules/relation/relation-profile'
import { CIRCLE_PRESETS } from '../modules/relation/relation-circles'
import {
  QUICK_LOG_KINDS,
  quickLogKindLabel,
  quickLogKindIcon,
} from '../modules/relation/relation-quick-log'
import { useInteractionJournal, useAnniversaries } from '../modules/relation/interaction-journal'
import { DUP_LEVEL_META } from '../modules/relation/relation-dedupe'
import { CADENCE_PRESETS, cadenceStateLabel } from '../modules/relation/relation-cadence'
import { REACHOUT_REASON_META, reachOutReasonLabel } from '../modules/relation/relation-reachout'
import { useRelationHallFilters } from '../modules/relation/use-relation-hall-filters'
import { useRelationHallCadence } from '../modules/relation/use-relation-hall-cadence'
import { useRelationHallQuickLog } from '../modules/relation/use-relation-hall-quick-log'
import { useRelationHallDedupe } from '../modules/relation/use-relation-hall-dedupe'
import { useRelationHallReachOut } from '../modules/relation/use-relation-hall-reachout'
import { useRelationHallNetwork } from '../modules/relation/use-relation-hall-network'
import { useRelationHallMemorial } from '../modules/relation/use-relation-hall-memorial'
import { useRelationHallProfileForm } from '../modules/relation/use-relation-hall-profile-form'
import BondArchivePanel from '../components/BondArchivePanel.vue'
import AnniversaryHealthPanel from '../components/AnniversaryHealthPanel.vue'
import RelationInsightPanel from '../components/RelationInsightPanel.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'

const { entranceRef, entranceClass } = useViewEntrance()
type RelationTab = 'network' | 'family' | 'memorial'

const RELATION_TABS: { key: RelationTab; icon: string; label: string }[] = [
  { key: 'network', icon: '\u{1F465}', label: '关系网' },
  { key: 'family', icon: '\u{1F333}', label: '家脉树' },
  { key: 'memorial', icon: '\u{1F339}', label: '留座' },
]

const activeRelationTab = ref<RelationTab>('network')

// 关系数据 + 四个模块的本地载入
const rel = useRelation()
const memorial = useMemorialSeats()
const journal = useInteractionJournal()
const anniversaries = useAnniversaries()
onMounted(() => {
  rel.load()
  memorial.load()
  journal.loadInteractions()
  anniversaries.loadAnniversaries()
})

// 搜索 / 关系 / 圈子 / 排序
const {
  searchQuery,
  activeRelationFilter,
  activeCircleFilter,
  sortOrder,
  relationFilterOptions,
  circleBoard,
  circleFilterOptions,
  filteredPersons,
} = useRelationHallFilters(rel.persons)

// 联系节奏 + 人物卡片
const {
  cadenceSummary,
  personCards,
  promptOpenId,
  togglePrompt,
} = useRelationHallCadence(rel.persons, journal.interactions, anniversaries.anniversaries, filteredPersons)

// 低摩擦互动速记
const {
  showQuickLog,
  quickDraft,
  quickShowAll,
  quickSaved,
  quickCandidates,
  quickHasMore,
  quickRecent,
  quickCanSave,
  openQuickLog,
  closeQuickLog,
  pickQuickPerson,
  pickQuickKind,
  saveQuickLog,
} = useRelationHallQuickLog(rel.persons, journal.interactions, {
  record: (personId, kind, mood, summary) => {
    journal.recordInteraction(personId, kind, mood, summary)
  },
  syncLastContact: (personId) => {
    rel.update(personId, { lastContact: new Date().toISOString() })
  },
})

// 重复联系人检测 / 合并
const {
  duplicateCandidates,
  mergeTarget,
  mergePlan,
  confirmMerge,
  doMerge,
} = useRelationHallDedupe(rel.persons, {
  reassignJournal: (fromId, toId) => { journal.reassignPersonId(fromId, toId) },
  reassignAnniversaries: (fromId, toId) => { anniversaries.reassignPersonId(fromId, toId) },
  replace: (person) => { rel.replace(person) },
  remove: (id) => { rel.remove(id) },
})

// 网络图径向布局 + 家脉树
const {
  hoveredPerson,
  networkLayout,
  familyMembers,
  svgWidth,
  memberX,
} = useRelationHallNetwork(rel.persons)

// 留座
const {
  MEMORIAL_REASONS,
  memorialSeats,
  newMemorial,
  addMemorial,
} = useRelationHallMemorial(memorial)

// 羁绊档案编辑弹窗
const {
  showModal,
  editing,
  form,
  newCircle,
  toggleCircle,
  addCircle,
  removeCircle,
  openCreate,
  editPerson,
  savePerson,
} = useRelationHallProfileForm({
  persons: rel.persons,
  create: (name, relation) => { rel.create(name, relation) },
  update: (id, data) => { rel.update(id, data) },
})

// 三张浮层共用一份「是否有浮层打开」状态：Esc 关闭（合并确认 → 快速记录 → 编辑弹窗）+ 背景滚动锁
const overlayOpen = computed(() => !!mergeTarget.value || showQuickLog.value || showModal.value)
useEscapeDismiss(() => overlayOpen.value, () => {
  if (mergeTarget.value) mergeTarget.value = null
  else if (showQuickLog.value) closeQuickLog()
  else if (showModal.value) showModal.value = false
})
useBodyScrollLock(overlayOpen)

// 今日触达（点击后打开该人档案）
const { reachOutBoard, reachOutChips, focusReachOut } = useRelationHallReachOut(
  rel.persons,
  journal.interactions,
  anniversaries.anniversaries,
  (person: Person) => { editPerson(person) },
)
</script>

<style scoped src="./RelationHall.css"></style>