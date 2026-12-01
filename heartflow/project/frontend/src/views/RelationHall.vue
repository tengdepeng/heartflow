<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance relation-hall">
    <!-- 氛围背景 -->
    <div data-enter class="rh-ambient">
      <div class="rh-glow-left" />
      <div class="rh-glow-right" />
    </div>

    <RoomLayout title="羁绊之厅" subtitle="记录你生命中重要的人" data-enter>
      <template #meta>
        <div class="overview-row" v-if="rel.persons.value.length > 0">
          <div class="overview-card">
            <span class="ov-label">总人数</span>
            <strong class="ov-value">{{ rel.persons.value.length }}</strong>
            <span class="ov-note">已记录的重要的人</span>
          </div>
          <div class="overview-card">
            <span class="ov-label">最高亲密度</span>
            <strong class="ov-value">{{ rel.persons.value.length ? Math.round(Math.max(...rel.persons.value.map(p => p.closeness || 0)) * 100) + '%%' : '—' }}</strong>
            <span class="ov-note">最亲近的关系</span>
          </div>
          <div class="overview-card">
            <span class="ov-label">最近联系</span>
            <strong class="ov-value">{{ rel.persons.value.length ? (rel.persons.value.reduce((a,b) => (a.lastContact||'') > (b.lastContact||'') ? a : b).name || '—') : '—' }}</strong>
            <span class="ov-note">最近活跃的关系</span>
          </div>
        </div>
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
        <input v-model="searchQuery" class="rh-search-input" placeholder="搜索姓名、备注、标签..." />
        <select v-model="sortOrder" class="rh-sort-select">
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
        <g v-for="p in networkLayout" :key="p.id" class="net-node-group" @click="editPerson(p.person)" @mouseenter="hoveredPerson = p" @mouseleave="hoveredPerson = null">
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
            transform="rotate(-90, p.x, p.y)"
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
        <button class="card-del" @click.stop="rel.remove(card.person.id)">×</button>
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
          <input v-model="newMemorial.name" class="ms-input" placeholder="姓名" />
          <input v-model="newMemorial.relation" class="ms-input" placeholder="关系（如：好友、导师）" />
          <div class="ms-reason-pick">
            <button
              v-for="opt in MEMORIAL_REASONS"
              :key="opt.value"
              class="ms-reason-btn"
              :class="{ active: newMemorial.reason === opt.value }"
              @click="newMemorial.reason = opt.value"
            >{{ opt.label }}</button>
          </div>
          <textarea v-model="newMemorial.message" class="ms-textarea" placeholder="想对ta说的话…" rows="3" />
          <button class="ms-submit" @click="addMemorial" :disabled="!newMemorial.name.trim()">留下座位</button>
        </div>
      </div>
    </template>

    <!-- 编辑弹窗 -->
    <Teleport to="body"><Transition name="modal">
      <div v-if="showModal" class="modal-overlay" @click.self="showModal=false">
        <div class="modal-card">
          <h3>{{ editing ? '编辑' : '添加' }}</h3>
          <input v-model="form.name" class="form-input" placeholder="姓名" />
          <div class="rel-pick">
            <button v-for="(label, key) in RELATION_LABELS" :key="key"
              :class="['rel-btn', { active: form.relation === key }]"
              @click="form.relation = key as Person['relation']">{{ label }}</button>
          </div>
          <textarea v-model="form.notes" class="form-textarea" placeholder="关于ta…" rows="3" />
          <div class="form-row">
            <label>亲密度</label>
            <input v-model.number="form.closeness" type="range" min="0" max="1" step="0.1" />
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
                data-test="circle-input"
                @keydown.enter.prevent="addCircle"
              />
              <button class="circle-add" data-test="circle-add" @click="addCircle">添加</button>
            </div>
            <div v-if="form.circles.length > 0" class="circle-chips" data-test="circle-chips">
              <span v-for="c in form.circles" :key="c" class="circle-chip">
                {{ c }}<button class="circle-chip-x" :aria-label="'移除 ' + c" @click="removeCircle(c)">×</button>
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
        <div class="modal-card ql-card">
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
        <div class="modal-card rd-merge-card">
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
import { ref, reactive, computed, onMounted } from 'vue'
import { useRelation } from '../modules/relation'
import { useMemorialSeats } from '../modules/relation/memorial-seats'
import { RELATION_LABELS } from '../modules/relation/types'
import type { Person, PersonProfile } from '../modules/relation/types'
import {
  PROFILE_FIELDS,
  normalizeProfile,
  profileLines,
} from '../modules/relation/relation-profile'
import type { ProfileLine } from '../modules/relation/relation-profile'
import {
  CIRCLE_PRESETS,
  UNCIRCLED_KEY,
  buildCircleBoard,
  filterByCircle,
  normalizeCircles,
} from '../modules/relation/relation-circles'
import { promptsFor } from '../modules/relation/relation-prompts'
import type { PromptLine } from '../modules/relation/relation-prompts'
import {
  QUICK_LOG_KINDS,
  emptyQuickLogDraft,
  normalizeQuickLogDraft,
  quickLogValid,
  quickLogKindLabel,
  quickLogKindIcon,
  recentLogPersons,
  recentLogEntries,
} from '../modules/relation/relation-quick-log'
import { useInteractionJournal, useAnniversaries } from '../modules/relation/interaction-journal'
import {
  DUP_LEVEL_META,
  findDuplicates,
  suggestKeeper,
  mergePersons,
} from '../modules/relation/relation-dedupe'
import type { DuplicateCandidate } from '../modules/relation/relation-dedupe'
import {
  CADENCE_PRESETS,
  computeCadenceStatus,
  buildCadenceBoard,
  summarizeCadence,
  cadenceStateLabel,
} from '../modules/relation/relation-cadence'
import type { CadenceStatus } from '../modules/relation/relation-cadence'
import {
  REACHOUT_REASON_META,
  buildReachOutList,
  summarizeReachOut,
  reachOutReasonLabel,
} from '../modules/relation/relation-reachout'
import type { ReachOutBoard, ReachOutReason } from '../modules/relation/relation-reachout'
import BondArchivePanel from '../components/BondArchivePanel.vue'
import AnniversaryHealthPanel from '../components/AnniversaryHealthPanel.vue'
import RelationInsightPanel from '../components/RelationInsightPanel.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'

// ============================================================
// Tab 切换
// ============================================================
const { entranceRef, entranceClass } = useViewEntrance()
type RelationTab = 'network' | 'family' | 'memorial'

const RELATION_TABS: { key: RelationTab; icon: string; label: string }[] = [
  { key: 'network', icon: '\u{1F465}', label: '关系网' },
  { key: 'family', icon: '\u{1F333}', label: '家脉树' },
  { key: 'memorial', icon: '\u{1F339}', label: '留座' },
]

const activeRelationTab = ref<RelationTab>('network')

// ============================================================
// 关系数据
// ============================================================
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

const searchQuery = ref('')
const activeRelationFilter = ref('all')
/** 圈子筛选（INCR-545）：'all' = 全部；UNCIRCLED_KEY = 未归圈；其余为圈子名 */
const activeCircleFilter = ref<string>('all')
const sortOrder = ref('closeness-desc')

const relationFilterOptions = [
  { value: 'all', label: '全部' },
  { value: 'family', label: '家人' },
  { value: 'lover', label: '伴侣' },
  { value: 'friend', label: '朋友' },
  { value: 'colleague', label: '同事' },
  { value: 'mentor', label: '导师' },
  { value: 'other', label: '其他' },
]

// ============================================================
// 圈子（INCR-545）
// ============================================================
const circleBoard = computed(() => buildCircleBoard(rel.persons.value))

/** 圈子筛选选项：全部 + 各圈子（含人数）+ 未归圈（有人时才出） */
const circleFilterOptions = computed(() => {
  const opts: { value: string; label: string; count: number }[] = [
    { value: 'all', label: '全部', count: rel.persons.value.length },
  ]
  for (const g of circleBoard.value.groups) {
    opts.push({ value: g.name, label: g.name, count: g.count })
  }
  if (circleBoard.value.uncircled > 0) {
    opts.push({ value: UNCIRCLED_KEY, label: '未归圈', count: circleBoard.value.uncircled })
  }
  return opts
})

const filteredPersons = computed(() => {
  let list = [...rel.persons.value]
  // 搜索过滤
  if (searchQuery.value) {
    const q = searchQuery.value.toLowerCase()
    list = list.filter(p =>
      p.name.toLowerCase().includes(q) ||
      (p.notes || '').toLowerCase().includes(q) ||
      (p.tags || []).some(t => t.toLowerCase().includes(q))
    )
  }
  // 关系筛选
  if (activeRelationFilter.value !== 'all') {
    list = list.filter(p => p.relation === activeRelationFilter.value)
  }
  // 圈子筛选
  list = filterByCircle(list, activeCircleFilter.value)
  // 排序
  if (sortOrder.value === 'closeness-desc') {
    list.sort((a, b) => (b.closeness || 0) - (a.closeness || 0))
  } else if (sortOrder.value === 'closeness-asc') {
    list.sort((a, b) => (a.closeness || 0) - (b.closeness || 0))
  }
  return list
})

// ============================================================
// 联系节奏（INCR-540）
// ============================================================
/** 各人联系节奏状态（含未设节奏者，state='none'） */
const cadenceByPerson = computed<Map<string, CadenceStatus>>(() => {
  const map = new Map<string, CadenceStatus>()
  for (const p of rel.persons.value) {
    map.set(p.id, computeCadenceStatus(p, journal.interactions.value))
  }
  return map
})

/** 节奏汇总：仅统计设了节奏的人 */
const cadenceSummary = computed(() =>
  summarizeCadence(buildCadenceBoard(rel.persons.value, journal.interactions.value)),
)

/** 卡片视图模型：人物 + 已设节奏的状态（未设节奏为 null）+ 档案摘要行 + 圈子 + 会话建议 */
interface PersonCardVM {
  person: Person
  cadence: CadenceStatus | null
  profile: ProfileLine[]
  circles: string[]
  openers: PromptLine[]
  topics: PromptLine[]
  followUp: PromptLine | null
}

const personCards = computed<PersonCardVM[]>(() =>
  filteredPersons.value.map((person) => {
    const status = cadenceByPerson.value.get(person.id)
    const prompts = promptsFor(person, {
      interactions: journal.interactions.value,
      anniversaries: anniversaries.anniversaries.value,
    })
    return {
      person,
      cadence: status && status.state !== 'none' ? status : null,
      profile: profileLines(person.profile).slice(0, 3),
      circles: normalizeCircles(person.circles),
      openers: prompts.openers,
      topics: prompts.topics,
      followUp: prompts.followUp,
    }
  }),
)

/** 「聊点什么」展开的卡片 id（同一时刻只展开一张） */
const promptOpenId = ref<string | null>(null)
function togglePrompt(id: string) {
  promptOpenId.value = promptOpenId.value === id ? null : id
}

// ============================================================
// 低摩擦互动速记（INCR-548）
// 「选人 + 类型 + 一句话」三步；本地记录，不联网、不预设情绪。
// ============================================================
const showQuickLog = ref(false)
const quickDraft = reactive(emptyQuickLogDraft())
const quickShowAll = ref(false)
/** 刚保存成功的提示（再次操作即清除） */
const quickSaved = ref(false)

/** 速记候选：最近互动过的在前，其余按亲密度；默认 8 个，可展开全部 */
const quickCandidates = computed(() =>
  recentLogPersons(rel.persons.value, journal.interactions.value, quickShowAll.value ? rel.persons.value.length : 8),
)

/** 候选是否被截断（用于「展开全部」按钮） */
const quickHasMore = computed(() => rel.persons.value.length > 8 && !quickShowAll.value)

/** 最近记录回显（最多 5 条，带人物名与相对日） */
const quickRecent = computed(() =>
  recentLogEntries(journal.interactions.value, rel.persons.value, new Date(), 5),
)

const quickCanSave = computed(() => quickLogValid(quickDraft))

function openQuickLog() {
  Object.assign(quickDraft, emptyQuickLogDraft())
  quickShowAll.value = false
  quickSaved.value = false
  showQuickLog.value = true
}

function closeQuickLog() {
  showQuickLog.value = false
}

function pickQuickPerson(id: string) {
  quickDraft.personId = quickDraft.personId === id ? null : id
  quickSaved.value = false
}

function pickQuickKind(kind: (typeof QUICK_LOG_KINDS)[number]) {
  quickDraft.kind = kind
  quickSaved.value = false
}

function saveQuickLog() {
  const norm = normalizeQuickLogDraft(quickDraft)
  if (!norm) return
  journal.recordInteraction(norm.personId, norm.kind, 'neutral', norm.summary)
  // 同步 lastContact，保持概览「最近联系」与节奏/触达口径一致
  rel.update(norm.personId, { lastContact: new Date().toISOString() })
  Object.assign(quickDraft, emptyQuickLogDraft())
  quickShowAll.value = false
  quickSaved.value = true
}

// ============================================================
// 重复联系人检测 / 合并（INCR-549）
// 检测同名 / 姓名相近 / 联系方式相同；须用户确认后才合并。
// ============================================================
/** 可能的重复候选（按相似度降序） */
const duplicateCandidates = computed<DuplicateCandidate[]>(() =>
  findDuplicates(rel.persons.value),
)

/** 待确认合并的候选 */
const mergeTarget = ref<DuplicateCandidate | null>(null)

/** 合并计划：保留方 / 并入方（资料更丰富者保留） */
const mergePlan = computed(() => {
  if (!mergeTarget.value) return null
  const a = rel.persons.value.find((p) => p.id === mergeTarget.value!.aId)
  const b = rel.persons.value.find((p) => p.id === mergeTarget.value!.bId)
  if (!a || !b) return null
  return suggestKeeper(a, b)
})

function confirmMerge(c: DuplicateCandidate) {
  mergeTarget.value = c
}

function doMerge() {
  const plan = mergePlan.value
  if (!plan) {
    mergeTarget.value = null
    return
  }
  const { keep, drop } = plan
  journal.reassignPersonId(drop.id, keep.id)
  anniversaries.reassignPersonId(drop.id, keep.id)
  rel.replace(mergePersons(keep, drop))
  rel.remove(drop.id)
  mergeTarget.value = null
}

// ============================================================
// 今日触达（INCR-541）
// ============================================================
/** 「今日该联系谁」只读清单：节奏逾期/到点 + 纪念日临近 + 长期疏远 */
const reachOutBoard = computed<ReachOutBoard>(() =>
  summarizeReachOut(
    buildReachOutList(
      rel.persons.value,
      journal.interactions.value,
      anniversaries.anniversaries.value,
    ),
  ),
)

/** 各来源命中人数（仅显示命中的来源） */
const reachOutChips = computed(() =>
  (Object.keys(REACHOUT_REASON_META) as ReachOutReason[])
    .filter((r) => reachOutBoard.value.byReason[r] > 0)
    .map((r) => ({
      reason: r,
      label: REACHOUT_REASON_META[r].label,
      color: REACHOUT_REASON_META[r].color,
      count: reachOutBoard.value.byReason[r],
    })),
)

/** 点击触达项 → 打开该人编辑弹窗 */
function focusReachOut(personId: string) {
  const person = rel.persons.value.find((p) => p.id === personId)
  if (person) editPerson(person)
}

// ============================================================
// 网络图径向布局
// ============================================================
const hoveredPerson = ref<any>(null)

interface NetworkNode {
  id: string
  person: any
  x: number
  y: number
  name: string
  color: string
  closeness: number
  relLabel: string
}

const networkLayout = computed<NetworkNode[]>(() => {
  const persons = rel.persons.value
  if (!persons.length) return []
  const count = persons.length
  const cx = 200
  const cy = 200
  const radius = 140
  return persons.map((p, i) => {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2
    return {
      id: p.id,
      person: p,
      x: Number((cx + Math.cos(angle) * radius).toFixed(1)),
      y: Number((cy + Math.sin(angle) * radius).toFixed(1)),
      name: p.name,
      color: p.color || '#d4a574',
      closeness: p.closeness || 0.5,
      relLabel: RELATION_LABELS[p.relation] || '未知',
    }
  })
})

// ============================================================
// 家脉树
// ============================================================
const familyMembers = computed(() => {
  return rel.persons.value.filter(p => p.relation === 'family')
})

const svgWidth = 600

function memberX(index: number): number {
  const count = familyMembers.value.length
  if (count === 0) return svgWidth / 2
  const spacing = Math.min(80, (svgWidth - 80) / Math.max(count - 1, 1))
  const totalWidth = (count - 1) * spacing
  const startX = (svgWidth - totalWidth) / 2
  return startX + index * spacing
}

// ============================================================
// 留座 · 纪念座位
// ============================================================
interface MemorialSeat {
  id: string
  name: string
  relation: string
  reason: 'passed' | 'lost' | 'far'
  message: string
  createdAt: number
}

const MEMORIAL_REASONS: { value: MemorialSeat['reason']; label: string }[] = [
  { value: 'passed', label: '已故' },
  { value: 'lost', label: '失联' },
  { value: 'far', label: '远行' },
]

const memorialSeats = memorial.seats

const newMemorial = reactive<Omit<MemorialSeat, 'id' | 'createdAt'>>({
  name: '',
  relation: '',
  reason: 'passed',
  message: '',
})

function addMemorial() {
  if (!newMemorial.name.trim()) return
  const seat: MemorialSeat = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: newMemorial.name.trim(),
    relation: newMemorial.relation.trim(),
    reason: newMemorial.reason,
    message: newMemorial.message.trim(),
    createdAt: Date.now(),
  }
  memorial.add(seat)
  // 重置表单
  newMemorial.name = ''
  newMemorial.relation = ''
  newMemorial.reason = 'passed'
  newMemorial.message = ''
}

const showModal = ref(false)
const editing = ref(false)
const editingId = ref<string | null>(null)

/** 空白档案（表单用；保存时经 normalizeProfile 丢弃空值） */
function emptyProfile(): PersonProfile {
  return { title: '', company: '', location: '', birthday: '', metVia: '', contact: '', social: '' }
}

const form = reactive({
  name: '',
  relation: 'friend' as Person['relation'],
  notes: '',
  closeness: 0.3,
  contactCadenceDays: 0,
  profile: emptyProfile(),
  circles: [] as string[],
})

/** 圈子编辑：自定义输入缓冲 */
const newCircle = ref('')

function toggleCircle(name: string) {
  const idx = form.circles.indexOf(name)
  if (idx >= 0) form.circles.splice(idx, 1)
  else form.circles.push(name)
}

function addCircle() {
  const name = newCircle.value.trim()
  if (!name) return
  if (!form.circles.includes(name)) form.circles.push(name)
  newCircle.value = ''
}

function removeCircle(name: string) {
  const idx = form.circles.indexOf(name)
  if (idx >= 0) form.circles.splice(idx, 1)
}

function openCreate() {
  editing.value = false; editingId.value = null
  form.name = ''; form.relation = 'friend'; form.notes = ''; form.closeness = 0.3; form.contactCadenceDays = 0
  form.profile = emptyProfile()
  form.circles = []
  newCircle.value = ''
  showModal.value = true
}

function editPerson(p: Person) {
  editing.value = true; editingId.value = p.id
  form.name = p.name; form.relation = p.relation; form.notes = p.notes; form.closeness = p.closeness
  form.contactCadenceDays = p.contactCadenceDays ?? 0
  form.profile = { ...emptyProfile(), ...(p.profile ?? {}) }
  form.circles = normalizeCircles(p.circles)
  newCircle.value = ''
  showModal.value = true
}

function savePerson() {
  if (!form.name.trim()) return
  const cadence = form.contactCadenceDays > 0 ? form.contactCadenceDays : undefined
  const profile = normalizeProfile(form.profile)
  const circles = normalizeCircles(form.circles)
  if (editing.value && editingId.value) {
    rel.update(editingId.value, { name: form.name, relation: form.relation, notes: form.notes, closeness: form.closeness, contactCadenceDays: cadence, profile, circles })
  } else {
    rel.create(form.name, form.relation)
    const p = rel.persons.value[rel.persons.value.length - 1]
    if (p) rel.update(p.id, { notes: form.notes, closeness: form.closeness, contactCadenceDays: cadence, profile, circles })
  }
  showModal.value = false
}
</script>

<style scoped>
/* ============================================================
   容器 & 氛围
   ============================================================ */
.relation-hall {
  position: relative;
  max-width: 640px;
  margin: 0 auto;
  min-height: 100%;
}

/* Desktop content width customization: narrow screens keep original 640px, wide screens follow user setting */
@media (min-width: 1024px) {
  .relation-hall { max-width: var(--hf-content-width-wide, 860px); }
}

.rh-ambient {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  background: transparent;
}

.rh-glow-left {
  position: absolute;
  top: 0;
  left: -5%;
  width: 35%;
  height: 55%;
  background: radial-gradient(ellipse at 30% 20%, rgba(var(--accent-rgb), 0.04), transparent 60%);
}

.rh-glow-right {
  position: absolute;
  bottom: 0;
  right: -5%;
  width: 40%;
  height: 45%;
  background: radial-gradient(ellipse at 70% 80%, rgba(var(--accent-rgb), 0.03), transparent 60%);
}

/* ---- 概览卡片 ---- */
.overview-row {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--hf-s-md);
  margin-top: var(--hf-s-sm);
}

.overview-card {
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  text-align: left;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.overview-card:hover {
  background: rgba(55, 48, 40, 0.5);
  border-color: rgba(var(--accent-rgb), 0.15);
}

.ov-label {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  letter-spacing: 0.5px;
}

.ov-value {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.85);
}

.ov-note {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-secondary);
}

/* ============================================================
   操作按钮
   ============================================================ */
.rh-actions {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  justify-content: center;
  margin-bottom: var(--hf-s-xl);
}

.btn-new {
  padding: var(--hf-s-sm) var(--hf-s-2xl);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  letter-spacing: 1px;
}

.btn-new:hover {
  background: rgba(var(--accent-rgb), 0.14);
  border-color: rgba(var(--accent-rgb), 0.3);
}

/* ---- 联系节奏提醒（INCR-540） ---- */
.rh-cadence-alert {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(240, 192, 64, 0.08);
  border: 1px solid rgba(240, 192, 64, 0.2);
}

.rca-icon {
  font-size: var(--hf-icon-sm);
  flex-shrink: 0;
}

.rca-text {
  font-size: var(--hf-f-sm);
  line-height: 1.5;
  color: rgba(var(--text-primary-rgb), 0.75);
}

/* ---- 今日触达（INCR-541） ---- */
.rh-reachout {
  position: relative;
  z-index: var(--hf-z-raised);
  margin-bottom: var(--hf-s-lg);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.35);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.ro-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.ro-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.85);
}

.ro-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}

.ro-count {
  margin-left: auto;
  min-width: 22px;
  height: 22px;
  padding: 0 var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  font-variant-numeric: tabular-nums;
  color: var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
}

.ro-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-md);
}

.ro-chip {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid transparent;
  background: transparent;
}

.ro-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-md);
}

.ro-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  background: rgba(var(--accent-rgb), 0.03);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.ro-item:hover {
  background: rgba(var(--accent-rgb), 0.07);
  border-color: rgba(var(--accent-rgb), 0.14);
  transform: translateY(-1px);
}

.ro-item:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.ro-avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  flex-shrink: 0;
}

.ro-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.ro-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.85);
}

.ro-reason {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ro-tag {
  flex-shrink: 0;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid transparent;
}

.ro-empty {
  margin: var(--hf-s-md) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-low);
  text-align: center;
}

/* ============================================================
   关系网络图 SVG 径向布局
   ============================================================ */
.rh-network {
  position: relative;
  z-index: var(--hf-z-raised);
  text-align: center;
  padding: var(--hf-s-xl);
  margin-bottom: var(--hf-s-2xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.3);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.net-center-label {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  letter-spacing: 3px;
  margin-bottom: var(--hf-s-md);
  text-transform: uppercase;
}

.net-svg {
  width: 100%;
  max-width: 400px;
  height: auto;
}

.net-node-group {
  cursor: pointer;
}

.net-node-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
}

.net-rel-label {
  font-size: var(--hf-f-micro);
}

.net-tooltip {
  position: absolute;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  background: rgba(20, 18, 15, 0.9);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  pointer-events: none;
  z-index: var(--hf-z-local);
}

.nt-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

.nt-rel {
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}

.nt-closeness {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-rgb), 0.85);
}

.net-node {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--conn-color, rgba(var(--accent-rgb), 0.2));
  background: var(--card-bg);
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.net-node:hover {
  background: rgba(55, 48, 40, 0.6);
  transform: translateY(-1px);
  box-shadow: 0 0 20px rgba(var(--accent-rgb), 0.06);
}

.node-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.node-name {
  font-size: var(--hf-f-sm);
  color: rgba(var(--text-primary-rgb), 0.72);
}

.node-rel {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}

/* ============================================================
   人物卡片列表
   ============================================================ */
.person-grid {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.person-card {
  position: relative;
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid;
  background: rgba(var(--bg-card-rgb), 0.35);
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.person-card:hover {
  background: rgba(55, 48, 40, 0.45);
  transform: translateY(-1px);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.2);
}

.person-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  border-color: var(--accent);
}

.card-top {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}

.card-avatar {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  flex-shrink: 0;
}

.card-info {
  flex: 1;
  min-width: 0;
}

.card-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  display: block;
  color: var(--text-high);
}

.card-rel {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}

.closeness {
  font-size: var(--hf-f-xs);
  color: var(--accent);
  font-weight: var(--hf-fw-medium);
  font-variant-numeric: tabular-nums;
}

.card-body {
  margin-top: var(--hf-s-sm);
  padding-top: var(--hf-s-sm);
  border-top: 1px solid rgba(var(--accent-rgb), 0.06);
}

.card-body p {
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  line-height: 1.6;
  margin: 0;
}

.card-dates {
  display: flex;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  flex-wrap: wrap;
}

.date-chip {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--text-dim);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

/* ---- 档案摘要（INCR-544） ---- */
.card-profile {
  display: flex;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  flex-wrap: wrap;
}

.profile-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.05);
  color: var(--text-dim);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pc-icon {
  font-size: var(--hf-f-micro);
  line-height: 1;
}

/* ---- 圈子（INCR-545） ---- */
.card-circles {
  display: flex;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  flex-wrap: wrap;
  align-items: center;
}

.circle-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  white-space: nowrap;
}

.circle-more {
  font-size: var(--hf-f-micro);
  color: var(--text-faint);
}

/* ---- 聊点什么（INCR-546） ---- */
.card-prompt-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: rgba(var(--accent-rgb), 0.04);
  color: var(--text-dim);
  font-size: var(--hf-f-micro);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.card-prompt-toggle:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--accent);
}

.card-prompt-toggle[aria-expanded='true'] {
  background: rgba(var(--accent-rgb), 0.1);
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--accent);
}

.cpt-icon {
  font-size: var(--hf-icon-micro);
  line-height: 1;
}

.card-prompts {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}

.cp-followup {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--hf-s-xs);
  padding-bottom: var(--hf-s-sm);
  border-bottom: 1px dashed rgba(var(--accent-rgb), 0.14);
}

.cp-group {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--hf-s-xs);
}

.cp-group-title {
  font-size: var(--hf-f-micro);
  color: var(--accent);
  opacity: 0.8;
  min-width: 24px;
}

.cp-tag {
  display: inline-block;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  margin-right: var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
  white-space: nowrap;
}

.cp-line {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary, var(--text-dim));
}

.cp-chip {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--text-primary-rgb), 0.05);
  color: var(--text-dim);
  border: 1px solid rgba(var(--text-primary-rgb), 0.06);
}

.card-del {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.15);
  cursor: pointer;
  opacity: 0;
  transition: all var(--hf-motion-md);
  font-size: var(--hf-f-base);
  display: flex;
  align-items: center;
  justify-content: center;
}

.person-card:hover .card-del {
  opacity: 1;
}

.card-del:hover {
  background: rgba(255, 107, 107, 0.15);
  color: var(--danger);
}

/* ---- 联系节奏徽标（INCR-540） ---- */
.card-cadence {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid transparent;
  font-size: var(--hf-f-xs);
}

.cc-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: currentColor;
}

.cc-text {
  font-weight: var(--hf-fw-medium);
}

.cc-cycle {
  color: var(--text-low);
}

.cadence-overdue {
  color: var(--warning);
  background: rgba(240, 192, 64, 0.1);
  border-color: rgba(240, 192, 64, 0.22);
}

.cadence-due-soon {
  color: #d98c7a;
  background: rgba(217, 140, 122, 0.1);
  border-color: rgba(217, 140, 122, 0.22);
}

.cadence-ok {
  color: var(--accent-text);
  background: rgba(107, 159, 196, 0.08);
  border-color: rgba(107, 159, 196, 0.18);
}


/* ============================================================
   模态弹窗
   ============================================================ */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-dialog);
}

.modal-card {
  background: linear-gradient(180deg, rgba(30, 26, 22, 0.98), rgba(18, 15, 12, 0.98));
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-2xl);
  width: 380px;
  max-width: 90vw;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  max-height: 86vh;
  overflow-y: auto;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.4), 0 0 40px rgba(var(--accent-rgb), 0.03);
}

.modal-card h3 {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
  margin: 0;
  text-align: center;
  letter-spacing: 1px;
}

.form-input,
.form-textarea {
  padding: var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  color: rgba(var(--text-primary-rgb), 0.75);
  font-family: inherit;
  font-size: var(--hf-f-base);
  outline: none;
  transition: border-color var(--hf-motion-md);
}

.form-input:focus,
.form-textarea:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}

.form-input::placeholder,
.form-textarea::placeholder {
  color: rgba(var(--text-primary-rgb), 0.18);
}

.form-textarea {
  resize: vertical;
}

.rel-pick {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.rel-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md);
}

.rel-btn:hover {
  color: rgba(var(--text-primary-rgb), 0.65);
  border-color: rgba(var(--accent-rgb), 0.15);
}

.rel-btn.active {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
}

.form-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
}

.form-row input[type=range] {
  flex: 1;
  accent-color: var(--accent);
  height: 4px;
}

.form-row span {
  font-variant-numeric: tabular-nums;
  min-width: 32px;
  text-align: right;
  color: var(--accent);
}

/* ---- 联系节奏选择（INCR-540） ---- */
.form-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.form-block-label {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
}

.cadence-pick {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.cadence-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.cadence-btn:hover {
  color: rgba(var(--text-primary-rgb), 0.65);
  border-color: rgba(var(--accent-rgb), 0.15);
}

.cadence-btn.active {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
}

.form-block-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
}

/* ---- 档案录入（INCR-544） ---- */
.profile-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hf-s-sm);
}

.profile-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.pf-label {
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
}

.pf-input {
  font-size: var(--hf-f-xs);
}

/* ---- 圈子录入（INCR-545） ---- */
.circle-pick {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.circle-preset {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.circle-preset:hover {
  border-color: rgba(var(--accent-rgb), 0.15);
  color: rgba(var(--text-primary-rgb), 0.65);
}

.circle-preset.active {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
}

.circle-input-row {
  display: flex;
  gap: var(--hf-s-xs);
}

.circle-input {
  flex: 1;
}

.circle-add {
  padding: 0 var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--accent);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.circle-add:hover {
  background: rgba(var(--accent-rgb), 0.12);
}

.circle-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.circle-chip-x {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: var(--hf-f-xs);
  line-height: 1;
  padding: 0;
  opacity: 0.6;
}

.circle-chip-x:hover {
  opacity: 1;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xs);
}

.btn-cancel {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: transparent;
  color: var(--text-dim);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.btn-cancel:hover {
  border-color: rgba(var(--accent-rgb), 0.15);
  color: rgba(var(--text-primary-rgb), 0.6);
}

.btn-save {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-pill);
  border: none;
  background: var(--accent);
  color: var(--bg-primary);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.btn-save:hover {
  background: #dbb48a;
}

.btn-save:disabled {
  opacity: 0.35;
  cursor: default;
}

/* ============================================================
   过渡动画
   ============================================================ */
.modal-enter-active {
  transition: all var(--hf-motion-md) var(--hf-ease-out);
}

.modal-leave-active {
  transition: all var(--hf-motion-sm) var(--hf-ease-in);
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

/* ============================================================
   Tab 导航栏
   ============================================================ */
.rh-tabs {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  justify-content: center;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.35);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.rh-tab {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: none;
  background: transparent;
  color: var(--text-low);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  letter-spacing: 0.5px;
}

.rh-tab:hover {
  color: rgba(var(--text-primary-rgb), 0.6);
  background: rgba(var(--accent-rgb), 0.04);
}

.rh-tab.active {
  color: rgba(var(--text-primary-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.1);
  box-shadow: 0 0 12px rgba(var(--accent-rgb), 0.03);
}

.tab-icon {
  font-size: var(--hf-icon-micro);
}

.tab-label {
  font-weight: 450;
}

/* ============================================================
   家脉树 SVG
   ============================================================ */
.rh-family-tree {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.3);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.ft-svg {
  width: 100%;
  max-width: var(--hf-content-width, 600px);
  height: auto;
}

.ft-root-circle {
  fill: var(--accent);
  opacity: 0.9;
}

.ft-root-text {
  fill: var(--bg-primary);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  dominant-baseline: central;
}

.ft-branch {
  stroke: rgba(var(--accent-rgb), 0.15);
  stroke-width: 1.5;
  stroke-linecap: round;
}

.ft-member-circle {
  fill: var(--bg-card);
  stroke-width: 2;
  stroke-opacity: 0.6;
}

.ft-member-initial {
  fill: rgba(var(--text-primary-rgb), 0.75);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  dominant-baseline: central;
}

.ft-member-name {
  fill: rgba(var(--text-primary-rgb), 0.45);
  font-size: var(--hf-f-xs);
}


/* ============================================================
   留座 · 纪念座位
   ============================================================ */
.rh-memorial {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xl);
}

/* ---- 留座卡片列表 ---- */
.ms-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.ms-card {
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.35);
  border: 1px solid;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.ms-card:hover {
  background: rgba(55, 48, 40, 0.45);
  transform: translateY(-1px);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.2);
}

/* 已故 - 暖色边框 */
.ms-passed {
  border-color: rgba(255, 152, 67, 0.15);
}

.ms-passed:hover {
  border-color: rgba(255, 152, 67, 0.25);
}

/* 失联 - 粉色边框 */
.ms-lost {
  border-color: rgba(236, 64, 122, 0.15);
}

.ms-lost:hover {
  border-color: rgba(236, 64, 122, 0.25);
}

/* 远行 - 蓝色边框 */
.ms-far {
  border-color: rgba(66, 165, 245, 0.15);
}

.ms-far:hover {
  border-color: rgba(66, 165, 245, 0.25);
}

.ms-card-top {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.ms-reason-icon {
  font-size: var(--hf-icon-lg);
  flex-shrink: 0;
}

.ms-card-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.ms-card-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.85);
}

.ms-card-rel {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}

.ms-reason-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-weight: 450;
  flex-shrink: 0;
}

.ms-reason-passed {
  background: rgba(255, 152, 67, 0.1);
  color: #ffb74d;
  border: 1px solid rgba(255, 152, 67, 0.15);
}

.ms-reason-lost {
  background: rgba(236, 64, 122, 0.1);
  color: #f48fb1;
  border: 1px solid rgba(236, 64, 122, 0.15);
}

.ms-reason-far {
  background: rgba(66, 165, 245, 0.1);
  color: #90caf9;
  border: 1px solid rgba(66, 165, 245, 0.15);
}

.ms-card-msg {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-medium);
  padding-top: var(--hf-s-sm);
  border-top: 1px solid rgba(var(--accent-rgb), 0.06);
}

.ms-card-date {
  display: block;
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-micro);
  color: var(--text-faint);
}

/* ---- 添加留座表单 ---- */
.ms-form {
  padding: var(--hf-s-2xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.35);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.ms-form-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.8);
  margin: 0;
  text-align: center;
  letter-spacing: 1px;
}

.ms-input,
.ms-textarea {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  color: rgba(var(--text-primary-rgb), 0.75);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  outline: none;
  transition: border-color var(--hf-motion-md);
}

.ms-input:focus,
.ms-textarea:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}

.ms-input::placeholder,
.ms-textarea::placeholder {
  color: rgba(var(--text-primary-rgb), 0.18);
}

.ms-textarea {
  resize: vertical;
}

.ms-reason-pick {
  display: flex;
  gap: var(--hf-s-xs);
}

.ms-reason-btn {
  flex: 1;
  padding: var(--hf-s-sm) 0;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ms-reason-btn:hover {
  color: rgba(var(--text-primary-rgb), 0.6);
  border-color: rgba(var(--accent-rgb), 0.15);
}

.ms-reason-btn.active {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
}

.ms-submit {
  padding: var(--hf-s-sm) 0;
  border-radius: var(--hf-r-md);
  border: none;
  background: var(--accent);
  color: var(--bg-primary);
  font-family: inherit;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  letter-spacing: 1px;
}

.ms-submit:hover {
  background: #dbb48a;
}

.ms-submit:disabled {
  opacity: 0.35;
  cursor: default;
}

/* ============================================================
   响应式
   ============================================================ */

/* 860px: 平板过渡 — 紧凑重排 */
@media (max-width: 860px) {
  .overview-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .rh-network {
    padding: var(--hf-s-xl);
  }
}

@media (max-width: 680px) {
  .overview-row {
    grid-template-columns: 1fr;
  }

  .rh-network {
    padding: var(--hf-s-xl);
  }

  .person-card {
    padding: var(--hf-s-md);
  }
}

.rh-controls { position: relative; z-index: var(--hf-z-raised); display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-lg); }
.rh-control-row { display: flex; gap: var(--hf-s-sm); }
.rh-search-input { flex: 1; padding: var(--hf-s-sm) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.1); border-radius: var(--hf-r-sm); background: var(--card-bg); color: rgba(var(--text-primary-rgb), 0.75); font-size: var(--hf-f-sm); font-family: inherit; outline: none; }
.rh-search-input:focus { border-color: rgba(var(--accent-rgb), 0.25); }
.rh-sort-select { padding: var(--hf-s-sm) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.1); border-radius: var(--hf-r-sm); background: var(--card-bg); color: var(--text-secondary); font-size: var(--hf-f-xs); font-family: inherit; outline: none; cursor: pointer; }
.rh-sort-select:focus { border-color: rgba(var(--accent-rgb), 0.25); }
.rh-rel-filters { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.rh-rel-filter {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb), 0.08); background: transparent; color: var(--text-dim); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); 
  min-height: var(--hf-ctrl-mini);
}
.rh-rel-filter:hover { border-color: rgba(var(--accent-rgb), 0.2); color: rgba(var(--text-primary-rgb), 0.6); }
.rh-rel-filter.active { background: rgba(var(--accent-rgb), 0.1); border-color: rgba(var(--accent-rgb), 0.3); color: var(--accent); }

/* 圈子筛选（INCR-545） */
.rh-circle-filters { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-top: var(--hf-s-xs); }
.rh-circle-filter {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  min-height: var(--hf-ctrl-mini);
}
.rh-circle-filter:hover { border-color: rgba(var(--accent-rgb), 0.2); color: rgba(var(--text-primary-rgb), 0.6); }
.rh-circle-filter.active { background: rgba(var(--accent-rgb), 0.1); border-color: rgba(var(--accent-rgb), 0.3); color: var(--accent); }
.rcf-n { font-size: var(--hf-f-micro); opacity: 0.7; }

/* ============================================================
   重复联系人检测 / 合并（INCR-549）
   ============================================================ */
.rh-dupes {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--accent-rgb), 0.03);
}
.rd-head { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.rd-title { font-size: var(--hf-f-sm); color: var(--text-primary); }
.rd-sub { font-size: var(--hf-f-xs); color: var(--text-dim); }
.rd-count {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent);
}
.rd-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.rd-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(255, 255, 255, 0.02);
  font-size: var(--hf-f-xs);
}
.rd-level {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid;
  flex-shrink: 0;
}
.rd-names { color: var(--text-primary); }
.rd-reasons { color: var(--text-dim); font-size: var(--hf-f-xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rd-score { margin-left: auto; font-size: var(--hf-f-xs); color: var(--text-dim); }
.rd-merge {
  flex-shrink: 0;
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: transparent;
  color: var(--accent);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  min-height: var(--hf-ctrl-mini);
}
.rd-merge:hover { background: rgba(var(--accent-rgb), 0.12); }
.rd-merge-card { max-width: 380px; }
.rd-merge-sub { font-size: var(--hf-f-xs); color: var(--text-dim); margin: var(--hf-s-xs) 0 var(--hf-s-md); line-height: 1.5; }
.rd-merge-row { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) 0; font-size: var(--hf-f-sm); }
.rd-merge-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  flex-shrink: 0;
}
.rd-merge-tag.keep { background: rgba(52, 211, 153, 0.15); color: var(--success); }
.rd-merge-tag.drop { background: rgba(148, 163, 184, 0.15); color: #94a3b8; }
.rd-merge-name { color: var(--text-primary); }
.rd-merge-note { margin-left: auto; font-size: var(--hf-f-xs); color: var(--text-dim); }

/* 480px: 极紧凑 — 窄屏 */
@media (max-width: 480px) {
  .overview-row {
    grid-template-columns: 1fr;
    gap: var(--hf-s-sm);
  }

  .overview-card {
    flex-direction: row;
    align-items: center;
    padding: var(--hf-s-md) var(--hf-s-md);
    gap: var(--hf-s-sm);
  }

  .overview-card .ov-label {
    font-size: var(--hf-f-xs);
    min-width: 60px;
}

  .overview-card .ov-value {
    font-size: var(--hf-f-lg);
  }

  .overview-card .ov-note {
    display: none;
  }

  .rh-network {
    display: none;
  }

  .person-card {
    padding: var(--hf-s-md);
  }
}
:deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}

/* ============================================================
   低摩擦速记（INCR-548）
   ============================================================ */
.ql-fab {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: calc(var(--hf-z-dialog) - 100);
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: linear-gradient(180deg, rgba(46, 38, 30, 0.98), rgba(28, 23, 18, 0.98));
  color: var(--accent);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  letter-spacing: 1px;
  cursor: pointer;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4);
  transition: transform var(--hf-motion-md), box-shadow var(--hf-motion-md);
}

.ql-fab:hover {
  transform: translateY(-2px);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
}

.ql-fab-icon {
  font-size: var(--hf-icon-micro);
}

.ql-card {
  width: 420px;
}

.ql-sub {
  margin: -6px 0 0;
  text-align: center;
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
  letter-spacing: 0.5px;
}

.ql-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.ql-label {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
  letter-spacing: 1px;
}

.ql-persons {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.ql-person {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm) var(--hf-s-xs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: transparent;
  color: var(--text-dim);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ql-person:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
  color: rgba(var(--text-primary-rgb), 0.7);
}

.ql-person.active {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent);
}

.ql-avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-xs);
  color: #fff;
}

.ql-more {
  align-self: flex-start;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: none;
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.ql-more:hover {
  color: var(--accent);
}

.ql-kinds {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.ql-kind {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: transparent;
  color: var(--text-dim);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ql-kind:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
}

.ql-kind.active {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent);
}

.ql-summary {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  color: rgba(var(--text-primary-rgb), 0.75);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  outline: none;
  resize: vertical;
  transition: border-color var(--hf-motion-md);
}

.ql-summary:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}

.ql-summary::placeholder {
  color: rgba(var(--text-primary-rgb), 0.18);
}

.ql-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xs);
}

.ql-saved {
  margin-right: auto;
  font-size: var(--hf-f-xs);
  color: var(--success);
}

.ql-recent {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  border-top: 1px solid rgba(var(--accent-rgb), 0.08);
  padding-top: var(--hf-s-md);
}

.ql-recent-title {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
  letter-spacing: 1px;
}

.ql-recent-item {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.ql-recent-kind {
  flex: none;
}

.ql-recent-name {
  flex: none;
  color: rgba(var(--text-primary-rgb), 0.7);
}

.ql-recent-summary {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-dim);
}

.ql-recent-day {
  flex: none;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.35);
}
</style>