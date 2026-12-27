<template>
  <section class="pd-panel" aria-label="照片日记">
    <div class="hf-panel-head pd-panel-head">
      <span class="hf-panel-title pd-panel-title">📷 照片日记</span>
      <span class="hf-panel-sub pd-panel-sub">本地私有 · 图片降采样后不离开设备</span>
    </div>

    <!-- 概览 -->
    <div class="pd-block">
      <div class="pd-stats">
        <div class="pd-stat">
          <span class="pd-stat-num">{{ photoCount }}</span>
          <span class="pd-stat-label">照片</span>
        </div>
        <div class="pd-stat">
          <span class="pd-stat-num">{{ diary.entries.value.length }}</span>
          <span class="pd-stat-label">日期</span>
        </div>
        <div class="pd-stat">
          <span class="pd-stat-num">{{ voiceCount }}</span>
          <span class="pd-stat-label">语音</span>
        </div>
        <div class="pd-stat">
          <span class="pd-stat-num">{{ remaining }}</span>
          <span class="pd-stat-label">本日余量</span>
        </div>
      </div>
    </div>

    <!-- 上传 -->
    <div class="pd-block">
      <span class="pd-block-label">记录此刻</span>
      <div class="pd-upload-row">
        <input v-model="date" type="date" class="pd-input pd-date" aria-label="记录日期" />
        <button class="hf-btn pd-today" @click="date = todayKey()">今天</button>
        <input ref="fileInput" type="file" accept="image/*" multiple class="pd-file" aria-label="选择照片文件" @change="onFiles" />
        <input ref="folderInput" type="file" webkitdirectory directory multiple class="pd-file" aria-label="导入文件夹（递归）" data-test="pd-folder-input" @change="onFolderFiles" />
        <button class="hf-btn hf-btn--primary" :disabled="!pendingFiles.length || uploading" @click="confirmUpload">
          {{ uploading ? '处理中…' : '上传' }}
        </button>
      </div>

      <!-- A1：原图/压缩双轨 + 可视化压缩参数 + 可配置单日上限 -->
      <div class="pd-upload-settings" data-test="pd-upload-settings">
        <label class="pd-hint">导入方式
          <select class="pd-input pd-caption" data-test="pd-upload-mode" :value="settings.mode"
            @change="updateSettings({ mode: ($event.target as HTMLSelectElement).value as 'compressed' | 'original' })">
            <option value="compressed">压缩（默认）</option>
            <option value="original">原图保真</option>
          </select>
        </label>
        <template v-if="settings.mode === 'compressed'">
          <label class="pd-hint">展示图最长边
            <select class="pd-input pd-caption" data-test="pd-upload-dim" :value="settings.fullDim"
              @change="updateSettings({ fullDim: Number(($event.target as HTMLSelectElement).value) })">
              <option :value="960">960 px</option>
              <option :value="1280">1280 px</option>
              <option :value="1920">1920 px</option>
            </select>
          </label>
          <label class="pd-hint">质量 {{ Math.round(settings.fullQuality * 100) }}%
            <input class="pd-upload-quality" type="range" min="0.3" max="1" step="0.02"
              data-test="pd-upload-quality" :value="settings.fullQuality"
              @change="updateSettings({ fullQuality: Number(($event.target as HTMLInputElement).value) })" />
          </label>
        </template>
        <label class="pd-hint">单日上限
          <input class="pd-input pd-caption" type="number" min="1" max="30" data-test="pd-upload-limit"
            :value="settings.maxPerEntry"
            @change="updateSettings({ maxPerEntry: Number(($event.target as HTMLInputElement).value) })" />
        </label>
      </div>

      <!-- A3：第三方备份迁移（Takeout / Day One / Apple 导出），全部本地解析 -->
      <div class="pd-upload-settings" data-test="pd-migration">
        <label class="pd-hint">外部格式
          <select class="pd-input pd-caption" data-test="pd-migration-kind" v-model="migrationKind">
            <option value="takeout">Google Takeout</option>
            <option value="dayone">Day One</option>
            <option value="apple">Apple 照片导出</option>
          </select>
        </label>
        <input ref="migrationInput" type="file" webkitdirectory directory multiple class="pd-file"
          aria-label="选择第三方导出目录或 zip" data-test="pd-migration-input" @change="onMigrationFiles" />
        <button class="hf-btn pd-mini" data-test="pd-migration-zip" @click="migrationZipInput?.click()">选择导出 zip</button>
        <input ref="migrationZipInput" type="file" accept=".zip" class="pd-file-hidden"
          aria-label="选择第三方导出 zip" data-test="pd-migration-zip-input" @change="onMigrationFiles" />
      </div>
      <p v-if="migrationReport" class="pd-hint" data-test="pd-migration-report">{{ migrationReport }}</p>

      <!-- 录音：本地 MediaRecorder，dataURL 存本地，不上云（对标 Day One 语音日记） -->
      <div class="pd-record-row">
        <button v-if="!recording" class="hf-btn hf-btn--primary" :disabled="!audioSupported" data-test="pd-record" @click="startRecording">🎙 录音</button>
        <button v-else class="hf-btn pd-rec-stop" data-test="pd-stop" @click="stopRecording">⏹ 停止 {{ recLabel }}</button>
        <span v-if="!audioSupported" class="pd-hint">当前环境不支持录音</span>
      </div>

      <!-- 与逐日心锚的日期绑定：所选日期的心锚情况，以及可快速跳转的心锚日期 -->
      <p class="pd-anchor-hint">
        该日心锚：<b>{{ anchorsOnDate }}</b> 项
        <template v-if="recentAnchorDates.length">
          · 跳到
          <button
            v-for="d in recentAnchorDates"
            :key="d"
            class="pd-date-chip"
            :class="{ active: d === date }"
            @click="date = d"
          >{{ d.slice(5) }}</button>
        </template>
      </p>

      <input v-model="caption" class="pd-input pd-caption" placeholder="整条日记说明（可选）" />
      <p v-if="pendingFiles.length" class="pd-pending" :class="{ 'is-folder': folderImport }" data-test="pd-pending">
        已选 {{ pendingFiles.length }} 张 · 本日还可放 {{ remaining }} 张<template v-if="preview"> · 目录共 {{ preview.total }} 张 · 重复 {{ preview.duplicate }} · 新增 {{ preview.fresh }}</template> · {{ settings.mode === 'original' ? '原图保真' : `压缩至 ${settings.fullDim}px` }} 后本地保存
      </p>
      <p v-if="noticeMsg" class="pd-notice">{{ noticeMsg }}</p>
      <p v-if="errorMsg" class="pd-error">{{ errorMsg }}</p>
    </div>

    <!-- 叙事合集：只读聚合已有派生能力，点开复用放映组件 -->
    <PhotoStoryCollection :entries="diary.entries.value" @open="openStory" />

    <!-- B3：端侧相似照片分组（默认关、零网络） -->
    <FacialGroupPanel :photos="corridorPhotos" />

    <!-- C2：本地多字段检索（默认关，关闭时旧筛选行为不变） -->
    <LocalPhotoSearch :entries="diary.entries.value" :albums="albums" />
    <!-- B4：地点 / 旅行相册（默认关，派生视图，不复制照片） -->
    <PhotoTravelPanel :entries="diary.entries.value" @open="openTravel" />
    <!-- B5：事件 / 场景自动分组（默认关，纯派生，不覆盖手工相册） -->
    <PhotoEventPanel :entries="diary.entries.value" @open="openEvent" />
    <!-- B6：相似图聚类与最佳一张（默认关，软删除可撤销） -->
    <PhotoBestPickPanel :entries="diary.entries.value" @open="openBestPick" />
    <!-- C1：智能相册（默认关，只保存筛选条件，不复制照片） -->
    <SmartAlbumPanel :filter="photoFilter" :entries="diary.entries.value" @apply="onApplySmart" />
    <!-- B1：自定义视图顺序 + 默认视图记忆（默认关，零行为变化） -->
    <PhotoViewPrefsPanel @change="onViewPrefsChange" />
    <!-- A4：引用式附件（默认关，本体存 IndexedDB） -->
    <PhotoAttachmentsPanel :entries="diary.entries.value" :date="date" />
    <!-- A5：活动照片收集包（默认关，离线文件交换） -->
    <PhotoCollectionPanel :entries="diary.entries.value" />
    <!-- C4：属性检索（默认关，端侧启发式） -->
    <PhotoAttributesPanel :entries="diary.entries.value" />
    <!-- C5：语音搜索开关（默认关，出网路径需出口闸同意） -->
    <PhotoVoiceSearchPanel />
    <!-- D5：端侧增强面板（默认关，副本另存、不碰原图） -->
    <PhotoEnhancePanel :entries="diary.entries.value" />
    <!-- 扫描全能王：文档边缘检测 + 透视校正（默认关，校正图走增强/OCR/索引） -->
    <DocumentScanPanel :entries="diary.entries.value" />
    <!-- E1：回忆频率与排除项（默认关，只读派生过滤 + 页面内提醒） -->
    <PhotoMemoryPanel />
    <!-- E2：回忆故事页 / 静默 WebM 导出（默认关，全本地） -->
    <PhotoStoryExportPanel :entries="diary.entries.value" />
    <!-- E3：年度回顾 / 精选集（默认关，只读派生） -->
    <PhotoYearReviewPanel :entries="diary.entries.value" />
    <!-- E4：地图轨迹回放（默认关，纯本地 SVG，无定时器） -->
    <PhotoRouteReplayPanel :entries="diary.entries.value" />
    <!-- F1：多图一页排版打印 / PNG 拼版（默认关，选图为会话态） -->
    <PhotoPrintLayoutPanel :entries="diary.entries.value" :albums="albums" />
    <PhotoSharePackagePanel :entries="diary.entries.value" :albums="albums" />

    <!-- 备份 -->
    <div class="pd-block pd-backup">
      <button class="hf-btn" @click="exportBackup">导出备份</button>
      <button class="hf-btn" @click="pickImport">导入备份</button>
      <button class="hf-btn" data-test="pd-trash-open" @click="viewMode = 'trash'">🗑 回收站<span v-if="trashCount"> ({{ trashCount }})</span></button>
      <button
        class="hf-btn"
        data-test="pd-privacy-toggle"
        :aria-pressed="photoPrivacyEnabled"
        @click="onTogglePrivacy"
      >{{ photoPrivacyEnabled ? '私密相册：开' : '私密相册：关' }}</button>
      <button
        v-if="photoPrivacyEnabled && !privacyUnlocked"
        class="hf-btn"
        data-test="pd-privacy-unlock"
        @click="onUnlockPrivacy"
      >解锁 5 分钟</button>
      <span class="pd-backup-sep" />
      <button class="hf-btn" data-test="pd-export-zip" @click="onExportZip()">⬇ 导出 zip</button>
      <button class="hf-btn" data-test="pd-export-pdf" @click="onExportPdf()">🖨 导出 PDF</button>
      <span class="pd-backup-sep" />
      <button class="hf-btn" data-test="pd-sync-export" @click="onSyncExport">导出同步包</button>
      <button class="hf-btn" data-test="pd-sync-import" @click="pickSyncImport">导入同步包</button>
      <span v-if="syncReport" class="pd-sync-report" data-test="pd-sync-report">{{ syncReport }}</span>
      <input ref="importInput" type="file" accept="application/json,.json" class="pd-file" aria-label="导入相册数据" @change="onImport" />
      <input ref="syncInput" type="file" accept="application/json,.json" class="pd-file" aria-label="导入离线同步包" data-test="pd-sync-input" @change="onSyncImport" />
    </div>

    <!-- T05 生活的仪式感：四态提示卡（今日未记 / 已记 / 命中里程碑 / 长期未记） -->
    <div v-if="diary.entries.value.length || ritualCue.kind === 'record-now'" class="pd-block">
      <PhotoRitualCard :cue="ritualCue" />
    </div>

    <!-- 画廊：模式切换（长廊 / 按月 / 日历 / 收藏册 / 回收站） -->
    <div v-if="diary.entries.value.length || trashCount > 0" class="pd-block">
      <div class="pd-mode-bar">
        <button
          v-for="m in visibleModes"
          :key="m"
          class="pd-mode"
          :class="{ active: viewMode === m }"
          :data-test="'pd-mode-' + m"
          @click="setMode(m)"
        >{{ VIEW_MODE_LABELS[m] }}</button>
        <button class="hf-btn pd-mini" data-test="pd-slideshow-open" @click="openSlideshow">▶ 放映</button>
      </div>

      <!-- T05 筛选栏：只作用于长廊 / 按月 / 收藏册（A7） -->
      <div v-if="filterableView" class="pd-filter" data-test="pd-filter">
        <input
          v-model="photoFilter.keyword"
          class="pd-input pd-caption"
          data-test="pd-filter-keyword"
          placeholder="搜索说明 / 标签"
          aria-label="搜索说明或标签"
        />
        <input v-model="photoFilter.dateFrom" type="date" class="pd-input pd-caption" data-test="pd-filter-from" aria-label="起始日期" />
        <span class="pd-hint">至</span>
        <input v-model="photoFilter.dateTo" type="date" class="pd-input pd-caption" data-test="pd-filter-to" aria-label="结束日期" />
        <select v-model="photoFilter.albumId" class="pd-input pd-caption" data-test="pd-filter-album" aria-label="按相册筛选">
          <option :value="undefined">全部相册</option>
          <option :value="null">未分类</option>
          <option v-for="a in visibleAlbums" :key="a.id" :value="a.id">{{ a.name }}</option>
        </select>
        <label class="pd-filter-fav">
          <input v-model="photoFilter.favoriteOnly" type="checkbox" data-test="pd-filter-fav" />
          只看最爱
        </label>
        <button v-if="filterActive" class="hf-btn pd-mini" data-test="pd-filter-reset" @click="resetFilter">清除筛选</button>
        <span v-if="filterActive" class="pd-hint" data-test="pd-filter-count">命中 {{ filteredEntriesList.length }} 天</span>
      </div>

      <!-- 回收站：软删除的照片，可恢复 / 永久删除 / 清空 -->
      <template v-if="viewMode === 'trash'">
        <div class="pd-album-head">
          <button class="hf-btn pd-mini" data-test="pd-trash-back" @click="viewMode = 'month'">‹ 返回</button>
          <span class="pd-album-title">回收站 · {{ trashCount }} 项 · {{ retentionDays }} 天内可恢复</span>
          <label class="pd-retention">保留
            <input type="number" min="1" max="365" step="1" data-test="pd-trash-retention"
              :value="retentionDays" @change="onRetentionInput" />
            天</label>
          <button v-if="trashCount" class="hf-btn pd-mini pd-danger" data-test="pd-trash-empty" @click="emptyTrashAll">清空</button>
        </div>
        <div v-if="trashList.length" class="pd-album-grid">
          <div v-for="t in trashList" :key="t.id" class="pd-album-card" data-test="pd-trash-card">
            <div class="pd-album-cover">
              <PhotoTile v-if="t.thumbs[0] || t.images[0]" class="pd-img" :src="t.thumbs[0] || t.images[0]" alt="回收站照片" />
              <span v-else class="pd-album-cover-empty">📷</span>
            </div>
            <div class="pd-album-meta">
              <span class="pd-album-name">{{ t.date }}<small v-if="typeof t.originalIndex === 'number'"> · 单图</small></span>
              <span class="pd-album-count">{{ t.images.length }} 张</span>
            </div>
            <div class="pd-album-head">
              <button class="hf-btn pd-mini" data-test="pd-trash-restore" @click="restoreTrash(t.id)">恢复</button>
              <button class="hf-btn pd-mini pd-danger" data-test="pd-trash-purge" @click="purgeTrash(t.id)">删除</button>
            </div>
          </div>
        </div>
        <p v-else class="pd-hint">回收站是空的。删除的照片会在这里保留 {{ retentionDays }} 天。</p>
      </template>

      <!-- 长廊：全部照片扁平画廊（相册长廊）；支持多选批量操作 -->
      <div v-else-if="viewMode === 'corridor'" class="pd-corridor">
        <div class="pd-corridor-bar">
          <button
            class="hf-btn pd-mini"
            :class="{ 'is-active': multiSelect }"
            data-test="pd-multi-toggle"
            @click="toggleMultiSelect"
          >
            {{ multiSelect ? '退出多选' : '多选' }}
          </button>
          <template v-if="multiSelect">
            <span class="pd-hint" data-test="pd-sel-count">已选 {{ selectedCount }} / {{ corridorPhotos.length }}</span>
            <button class="hf-btn pd-mini" data-test="pd-sel-all" @click="selectAllCorridor">全选</button>
            <button class="hf-btn pd-mini" data-test="pd-sel-clear" @click="clearSelection">取消选择</button>
          </template>
        </div>

        <div v-if="multiSelect && selectedCount > 0" class="pd-sel-toolbar" data-test="pd-sel-toolbar">
          <button class="hf-btn pd-mini pd-danger" data-test="pd-batch-del" @click="batchDelete">批量删除</button>
          <select v-model="selAlbumId" class="pd-input pd-caption" data-test="pd-batch-album-select">
            <option value="">（不归入相册）</option>
            <option v-for="a in visibleAlbums" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
          <button class="hf-btn pd-mini" data-test="pd-batch-album" @click="batchAssignAlbum">按天归入相册</button>
          <input
            v-model="selCaptionText"
            class="pd-input pd-caption"
            data-test="pd-batch-caption-input"
            placeholder="批量说明"
          />
          <button class="hf-btn pd-mini" data-test="pd-batch-caption" @click="batchCaption">批量加说明</button>
        </div>

        <div
          v-for="p in corridorPhotos"
          :key="`${p.date}-${p.index}`"
          class="pd-corridor-item"
          :class="{ 'is-selected': multiSelect && isSelected(p.date, p.image) }"
          data-test="pd-corridor-item"
          role="button"
          tabindex="0"
          :aria-label="multiSelect ? `选择 ${p.date} 的照片` : `${p.date} 的照片`"
          @click="multiSelect ? toggleSelect(p.date, p.image) : openViewer(p.date, p.index)"
          @keydown.enter.prevent="multiSelect ? toggleSelect(p.date, p.image) : openViewer(p.date, p.index)"
          @keydown.space.prevent="multiSelect ? toggleSelect(p.date, p.image) : openViewer(p.date, p.index)"
        >
          <PhotoTile class="pd-img" :src="p.thumb" alt="照片" />
          <span v-if="multiSelect" class="pd-sel-badge" data-test="pd-sel-badge">{{
            isSelected(p.date, p.image) ? '✓' : ''
          }}</span>
        </div>
        <p v-if="!corridorPhotos.length" class="pd-hint">还没有照片。</p>
      </div>

      <!-- 最爱：收藏照片的智能相册（对标 Google Photos「精选」） -->
      <template v-else-if="viewMode === 'favorites'">
        <div v-if="favoritePhotos.length" class="pd-corridor" data-test="pd-favorites">
          <div
            v-for="p in favoritePhotos"
            :key="`${p.date}-${p.index}`"
            class="pd-corridor-item"
            data-test="pd-fav-item"
            role="button"
            tabindex="0"
            :aria-label="`${p.date} 的收藏照片`"
            @click="openViewer(p.date, p.index)"
            @keydown.enter.prevent="openViewer(p.date, p.index)"
            @keydown.space.prevent="openViewer(p.date, p.index)"
          >
            <PhotoTile class="pd-img" :src="p.thumb" alt="收藏照片" />
            <span class="pd-sel-badge">★</span>
          </div>
        </div>
        <p v-else class="pd-hint">还没有收藏照片。在全屏查看里点「★ 收藏」即可收藏。</p>
      </template>

      <!-- 每日一瞬：每天一张，正序横排；可把今天的一张设为今日一瞬 -->
      <template v-else-if="viewMode === 'daily'">
        <PhotoDailyStrip
          :moments="dailyMoments"
          :today-key="todayKeyStr"
          :today-entry="diary.getByDate(todayKeyStr)"
          data-test="pd-daily"
          @open="(d: string, i: number) => openViewer(d, i)"
          @set-pick="(d: string, i: number) => setDailyPickAt(d, i)"
        />
      </template>

      <!-- 标签：全部标签 + 计数；点标签即按该标签筛选长廊 -->
      <template v-else-if="viewMode === 'tags'">
        <div class="pd-tags" data-test="pd-tags">
          <div class="pd-album-head">
            <span class="pd-album-title">标签 · {{ allTagCounts.length }} 个</span>
          </div>
          <div v-if="tagGroups.length" class="pd-tag-groups">
            <div v-for="g in tagGroups" :key="g.tag" class="pd-tag-group">
              <button class="pd-tag-chip" :data-test="'pd-tag-' + g.tag" @click="filterByTag(g.tag)">
                #{{ g.tag }} <small>{{ g.slides.length }}</small>
              </button>
              <div class="pd-corridor pd-tag-slides">
                <div
                  v-for="s in g.slides"
                  :key="s.key"
                  class="pd-corridor-item"
                  :data-test="'pd-tag-slide-' + s.key"
                  role="button"
                  tabindex="0"
                  :aria-label="`${g.tag} 标签下的照片`"
                  @click="openViewer(s.date, s.index)"
                  @keydown.enter.prevent="openViewer(s.date, s.index)"
                  @keydown.space.prevent="openViewer(s.date, s.index)"
                >
                  <PhotoTile class="pd-img" :src="s.thumb || s.image" :alt="s.caption || g.tag" />
                </div>
              </div>
            </div>
          </div>
          <p v-else class="pd-hint">还没有标签。在全屏查看里给照片打上第一个标签。</p>
        </div>
      </template>

      <!-- 统计：按张 / 按天 / 按月 / 按年 / 自定义时间段（对标 Day One Insights） -->
      <template v-else-if="viewMode === 'stats'">
        <PhotoStatsView :entries="diary.entries.value" :streak="streak" :today-key="todayKeyStr" />
      </template>

      <!-- T06-2 重复照片清理：同内容多副本，保留 keep 其余软删进回收站 -->
      <template v-else-if="viewMode === 'dupes'">
        <PhotoDuplicatesView :entries="diary.entries.value" @purge="onPurgeDuplicates" />
      </template>

      <!-- T06-3 存储用量管理：占用分项 / 预算分档 / 备份引导 -->
      <template v-else-if="viewMode === 'storage'">
        <PhotoStorageView
          :usage="photoUsage"
          :detail="storageDetail"
          :trash-count="trashCount"
          @backup="onExportZip()"
          @empty-trash="emptyTrashAll()"
          @refresh="refreshStorageDetail()"
        />
      </template>

      <!-- 日历：连续记录 + 月历网格 + 近一年热力 + 那年今日（对标 Day One / 一本日记） -->
      <div v-else-if="viewMode === 'calendar'" class="pd-calendar" data-test="pd-calendar">
        <!-- 连续记录统计 -->
        <div class="pd-streak" data-test="pd-streak">
          <div class="pd-streak-item">
            <span class="pd-streak-num" data-test="pd-streak-current">{{ streak.current }}</span>
            <span class="pd-streak-label">当前连续 · 天</span>
          </div>
          <div class="pd-streak-item">
            <span class="pd-streak-num">{{ streak.best }}</span>
            <span class="pd-streak-label">最长连续 · 天</span>
          </div>
          <div class="pd-streak-item">
            <span class="pd-streak-num">{{ streak.totalDays }}</span>
            <span class="pd-streak-label">记录天数</span>
          </div>
          <div class="pd-streak-item">
            <span class="pd-streak-num">{{ photoCount }}</span>
            <span class="pd-streak-label">累计照片</span>
          </div>
        </div>

        <!-- 月历 -->
        <div class="pd-cal-head">
          <button aria-label="上个月" class="hf-btn pd-mini" data-test="pd-cal-prev" @click="shiftMonth(-1)">‹</button>
          <span class="pd-cal-title" data-test="pd-cal-title">{{ monthGrid.label }}</span>
          <button aria-label="下个月" class="hf-btn pd-mini" data-test="pd-cal-next" @click="shiftMonth(1)">›</button>
          <button class="hf-btn pd-mini pd-ghost" data-test="pd-cal-today" @click="gotoThisMonth">本月</button>
        </div>
        <div class="pd-cal-weekdays">
          <span v-for="w in WEEKDAYS" :key="w">{{ w }}</span>
        </div>
        <div class="pd-cal-grid">
          <button
            v-for="cell in monthGrid.cells"
            :key="cell.date"
            class="pd-cal-cell"
            :class="{ 'is-out': !cell.isCurrentMonth, 'is-today': cell.isToday, 'has-photo': cell.count > 0 }"
            :data-test="`pd-cal-cell-${cell.date}`"
            @click="onDayClick(cell)"
          >
            <span class="pd-cal-day">{{ cell.day }}</span>
            <PhotoTile v-if="cell.thumb" class="pd-cal-thumb" :src="cell.thumb" alt="缩略图" />
            <span v-if="cell.count > 0" class="pd-cal-count">{{ cell.count }}</span>
          </button>
        </div>
        <p class="pd-hint pd-cal-tip">点有照片的日期可全屏查看该日照片。</p>

        <!-- 近一年热力 -->
        <div class="pd-heat-block">
          <span class="pd-block-label">近一年记录热力</span>
          <div class="pd-heat-wrap">
            <div class="pd-heat-labels">
              <span
                v-for="l in heatmapLabels"
                :key="l.week"
                class="pd-heat-month"
                :style="{ left: `${l.week * 13}px` }"
              >{{ l.label }}</span>
            </div>
            <div class="pd-heat-grid">
              <div v-for="(wk, wi) in heatmapWeeks" :key="wi" class="pd-heat-col">
                <span
                  v-for="c in wk.cells"
                  :key="c.date"
                  class="pd-heat-cell"
                  :class="[`lv-${c.level}`, { future: c.future }]"
                  :title="`${c.date} · ${c.count} 张`"
                />
              </div>
            </div>
          </div>
          <div class="pd-heat-legend">
            <span>少</span>
            <i class="pd-heat-cell lv-0" />
            <i class="pd-heat-cell lv-1" />
            <i class="pd-heat-cell lv-2" />
            <i class="pd-heat-cell lv-3" />
            <i class="pd-heat-cell lv-4" />
            <span>多</span>
          </div>
        </div>

        <!-- 那年今日 -->
        <div v-if="onThisDay.length" class="pd-otd" data-test="pd-otd">
          <span class="pd-block-label">那年今日</span>
          <div class="pd-otd-list">
            <button
              v-for="o in onThisDay"
              :key="o.date"
              class="pd-otd-card"
              :data-test="`pd-otd-${o.date}`"
              @click="openViewer(o.date, 0)"
            >
              <PhotoTile class="pd-otd-thumb" :src="o.entry.thumbs[0] || o.entry.images[0]" alt="那年今日" />
              <span class="pd-otd-meta">{{ o.yearsAgo }} 年前 · {{ o.date }}</span>
              <span v-if="o.entry.caption" class="pd-otd-cap">{{ o.entry.caption }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 地图：照片按拍摄日期匹配地图室地点，落到本地正射地球（对标 Day One 照片地图） -->
      <div v-else-if="viewMode === 'map'" class="pd-map" data-test="pd-map">
        <div class="pd-streak" data-test="pd-map-stats">
          <div class="pd-streak-item">
            <span class="pd-streak-num" data-test="pd-map-place-count">{{ mapStats.placeCount }}</span>
            <span class="pd-streak-label">落点 · 地点</span>
          </div>
          <div class="pd-streak-item">
            <span class="pd-streak-num">{{ mapStats.cityCount }}</span>
            <span class="pd-streak-label">城市</span>
          </div>
          <div class="pd-streak-item">
            <span class="pd-streak-num">{{ mapStats.photoCount }}</span>
            <span class="pd-streak-label">照片</span>
          </div>
        </div>

        <PhotoGlobe
          v-if="mapPins.length"
          :pins="mapPins"
          :selected-id="selectedPinId"
          @select="onSelectPin"
        />
        <p v-else class="pd-hint" data-test="pd-map-empty">
          还没有可落点的照片 —— 在地图室记录「地点」的到访日期，与照片拍摄日期一致时即可在地球上看到。
        </p>

        <div v-if="selectedPin" class="pd-map-detail" data-test="pd-map-detail">
          <div class="pd-map-detail-head">
            <span class="pd-map-detail-name">{{ selectedPin.name }}</span>
            <span class="pd-map-detail-meta">
              {{ selectedPin.city }} · {{ selectedPin.visitDate }} · {{ selectedPin.photos.length }} 张
            </span>
          </div>
          <div class="pd-map-strip">
            <button
              v-for="(ph, i) in selectedPin.photos"
              :key="`${ph.entryId}-${i}`"
              class="pd-map-thumb"
              :aria-label="`查看 ${ph.date} 的照片`"
              @click="openViewer(ph.date, ph.index)"
            >
              <PhotoTile class="pd-img" :src="ph.thumb" alt="照片" />
            </button>
          </div>
        </div>
      </div>

      <!-- 按月 / 选中相册：条目墙 -->
      <template v-else-if="viewMode === 'month' || (viewMode === 'album' && selectedAlbumId)">
        <!-- 选中相册时的管理条 -->
        <div v-if="viewMode === 'album' && selectedAlbumId" class="pd-album-head">
          <button class="hf-btn pd-mini" data-test="pd-album-back" @click="selectedAlbumId = null">‹ 返回</button>
          <span class="pd-album-title">{{ currentAlbumName }}</span>
          <input v-model="renameAlbumName" class="pd-input pd-caption pd-album-rename-input" data-test="pd-album-rename-input" />
          <button class="hf-btn pd-mini" data-test="pd-album-rename" @click="renameCurrentAlbum">改名</button>
          <button class="hf-btn pd-mini pd-danger" data-test="pd-album-del" @click="deleteCurrentAlbum">删除相册</button>
          <span class="pd-backup-sep" />
          <button class="hf-btn pd-mini" data-test="pd-album-export-zip" @click="onExportZip(selectedAlbumId)">⬇ 导出 zip</button>
          <button class="hf-btn pd-mini" data-test="pd-album-export-pdf" @click="onExportPdf(selectedAlbumId)">🖨 导出 PDF</button>
        </div>
        <span class="pd-block-label">照片墙 <small class="pd-tip">拖动缩略图可排序 · 点击可写单图说明</small></span>
        <template v-for="group in visibleGroups" :key="group.key">
          <div class="pd-month">{{ group.label }}</div>
          <div v-for="entry in group.entries" :key="entry.id" class="pd-entry">
          <div class="pd-entry-head">
            <span class="pd-entry-date">{{ entry.date }}</span>
            <span class="pd-entry-count">{{ entry.images.length }} / {{ settings.maxPerEntry }} 张</span>
            <select class="pd-album-select" data-test="pd-album-select" :value="entry.albumId || ''" @change="onAssignAlbum(entry, $event)">
              <option value="">未分类</option>
              <option v-for="a in albums" :key="a.id" :value="a.id">{{ a.name }}</option>
            </select>
            <span class="pd-entry-actions">
              <button class="hf-btn pd-mini" data-test="pd-edit-cap" @click="startEditCaption(entry)">编辑说明</button>
              <button class="hf-btn pd-mini pd-danger" data-test="pd-del-day" @click="removeDay(entry)">删除本日</button>
            </span>
          </div>
          <p v-if="entry.audio" class="pd-entry-audio-row" data-test="pd-audio">
            <audio controls :src="entry.audio" class="pd-entry-audio" />
            <button class="hf-btn pd-mini pd-danger" @click="removeAudioDay(entry.date)">移除语音</button>
          </p>
          <p v-if="editingCaptionId === entry.id" class="pd-entry-cap-edit">
            <input v-model="editCaptionText" class="pd-input pd-caption" placeholder="整条日记说明" data-test="pd-cap-input" />
            <button class="hf-btn pd-mini" data-test="pd-cap-save" @click="saveCaption(entry)">保存</button>
            <button class="hf-btn pd-mini pd-ghost" data-test="pd-cap-cancel" @click="cancelEditCaption">取消</button>
          </p>
          <p v-else-if="entry.caption" class="pd-entry-caption">{{ entry.caption }}</p>
          <div class="pd-grid">
            <div
              v-for="(img, i) in entry.images"
              :key="`${entry.id}-${i}`"
              class="pd-img-wrap"
              :class="{
                'is-dragging': drag.date === entry.date && drag.from === i,
                'is-drop-target': drag.date === entry.date && drag.over === i && drag.from !== i,
              }"
              draggable="true"
              @dragstart="onDragStart(entry.date, i)"
              @dragover.prevent="onDragOver(entry.date, i)"
              @drop.prevent="onDrop(entry.date, i)"
              @dragend="onDragEnd"
            >
              <PhotoTile
                class="pd-img"
                :src="entry.thumbs[i] || img"
                alt="照片日记"
                @click="openViewer(entry.date, i)"
              />
              <span class="pd-img-order">{{ i + 1 }}</span>
              <button aria-label="移除图片" class="pd-img-remove" @click="removeImage(entry.date, i)"><UiIcon name="close" /></button>
              <p v-if="entry.captions[i]" class="pd-img-caption">{{ entry.captions[i] }}</p>
            </div>
          </div>
        </div>
        </template>
        <p v-if="viewMode === 'album' && selectedAlbumId && !visibleGroups.length" class="pd-hint">这个相册还没有照片。在照片上点「归入相册」即可加入。</p>
      </template>

      <!-- 收藏册列表 -->
      <template v-else>
        <!-- B2：开关本身常显（关着也能点开）；只有下方排序操作区受开关控制 -->
        <label class="pd-album-order-toggle" data-test="pd-album-order-toggle-row">
          <input type="checkbox" data-test="pd-album-order-toggle" :checked="albumOrderEnabled" @change="onAlbumOrderToggle" />
          自定义相册排序（置顶/拖拽/隐藏）
        </label>
        <div class="pd-album-new">
          <input v-model="newAlbumName" class="pd-input pd-caption" data-test="pd-new-album-input" placeholder="新建相册名称" />
          <button class="hf-btn hf-btn--primary" data-test="pd-new-album" @click="createAlbum">新建</button>
        </div>
        <div v-if="albumList.length" class="pd-album-grid">
          <div
            v-for="a in albumList"
            :key="a.id"
            class="pd-album-card"
            data-test="pd-album-card"
            role="button"
            tabindex="0"
            :aria-label="`打开相册 ${a.name}`"
            :draggable="albumOrderEnabled ? 'true' : 'false'"
            @click="openAlbum(a.id)"
            @keydown.enter.prevent="openAlbum(a.id)"
            @keydown.space.prevent="openAlbum(a.id)"
            @dragstart="onAlbumDragStart($event, a.id)"
            @dragover="onAlbumDragOver($event)"
            @drop="onAlbumDrop($event, a.id)"
          >
            <div class="pd-album-cover">
              <PhotoTile v-if="a.cover" class="pd-img" :src="a.cover" alt="封面" rounded="md" />
              <span v-else class="pd-album-cover-empty">📷</span>
            </div>
            <div class="pd-album-meta">
              <span class="pd-album-name">{{ a.name }}</span>
              <span class="pd-album-count">{{ a.count }} 张</span>
            </div>
            <!-- T5-4 自定义排序操作：仅开关开时出现；stop 防冒泡到卡片「打开相册」 -->
            <div v-if="albumOrderEnabled" class="pd-album-order" data-test="pd-album-order" @click.stop>
              <button
                class="hf-btn pd-mini"
                :class="{ 'is-on': a.pinned }"
                :data-test="'pd-album-pin-' + a.id"
                @click.stop="toggleAlbumPin(a.id, !!a.pinned)"
              >{{ a.pinned ? '取消置顶' : '置顶' }}</button>
              <button
                class="hf-btn pd-mini"
                :data-test="'pd-album-up-' + a.id"
                :disabled="visibleAlbums.findIndex(x => x.id === a.id) <= 0"
                @click.stop="diary.moveAlbum(a.id, 'up')"
                aria-label="上移相册"
              >↑</button>
              <button
                class="hf-btn pd-mini"
                :data-test="'pd-album-down-' + a.id"
                :disabled="visibleAlbums.findIndex(x => x.id === a.id) >= visibleAlbums.length - 1"
                @click.stop="diary.moveAlbum(a.id, 'down')"
                aria-label="下移相册"
              >↓</button>
              <button
                class="hf-btn pd-mini pd-danger"
                :data-test="'pd-album-hide-' + a.id"
                @click.stop="diary.setAlbumHidden(a.id, true)"
              >隐藏</button>
            </div>
          </div>
        </div>
        <!-- 已隐藏相册只给「取消隐藏」入口：避免隐藏后无法恢复（隐藏本身不删数据） -->
        <div v-if="albumOrderEnabled && hiddenAlbums.length" class="pd-album-hidden" data-test="pd-album-hidden">
          <span class="pd-hint">已隐藏相册（{{ hiddenAlbums.length }}）</span>
          <button
            v-for="a in hiddenAlbums"
            :key="a.id"
            class="hf-btn pd-mini"
            :data-test="'pd-album-unhide-' + a.id"
            @click="diary.setAlbumHidden(a.id, false)"
          >显示「{{ a.name }}」</button>
        </div>
        <p v-if="!albumList.length && !hiddenAlbums.length" class="pd-hint">还没有相册。新建一个，把照片归入收藏吧。</p>
      </template>
    </div>
    <p v-else class="pd-hint">还没有照片日记。选几张图片记录今天吧。</p>

    <!-- 全屏查看（含逐图说明编辑 / 排序 / 删除 / T06-1 缩放手势） -->
    <Teleport to="body">
      <div
        v-if="viewer.open && viewerEntry"
        ref="viewerEl"
        class="pd-viewer"
        :class="{ 'has-detail': viewerDetailOpen }"
        role="dialog"
        aria-modal="true"
        :aria-label="`照片查看器 · ${viewer.date}`"
        tabindex="-1"
        @click="closeViewer"
        @keydown.esc.stop="onViewerEsc"
      >
        <div
          ref="stageEl"
          class="pd-viewer-stage"
          data-test="pd-viewer-stage"
          :data-zoom="viewerZoom.scale.toFixed(2)"
          @wheel.prevent="onViewerWheel"
          @dblclick="onViewerDblClick"
          @pointerdown="onViewerPointerDown"
          @pointermove="onViewerPointerMove"
          @pointerup="onViewerPointerUp"
          @pointercancel="onViewerPointerUp"
          @click="onStageClick"
        >
          <img :src="viewerEntry.images[viewer.index]" class="pd-viewer-img" :style="viewerImgStyle" alt="照片日记全屏" />
          <span v-if="viewerZoom.scale > 1.01" class="pd-viewer-zoom-badge" data-test="pd-viewer-zoom-badge">{{ viewerZoom.scale.toFixed(1) }}× · 双击复位</span>
        </div>
        <div class="pd-viewer-bar" @click.stop>
          <span class="pd-viewer-idx">{{ viewer.index + 1 }} / {{ viewerEntry.images.length }}</span>
          <button class="hf-btn" :disabled="viewerEntry.images.length < 2" @click="step(-1)">‹ 上一张</button>
          <button class="hf-btn" :disabled="viewerEntry.images.length < 2" @click="step(1)">下一张 ›</button>
          <button class="hf-btn" :disabled="viewer.index === 0" @click="shift(-1)">前移</button>
          <button class="hf-btn" :disabled="viewer.index >= viewerEntry.images.length - 1" @click="shift(1)">后移</button>
          <button class="hf-btn" data-test="pd-edit-open" @click.stop="openEditor(viewer.date, viewer.index)">✎ 编辑</button>
          <button class="hf-btn" data-test="pd-export-single" @click.stop="onExportSingle(viewer.date, viewer.index)">⬇ 导出此张</button>
          <button class="hf-btn" data-test="pd-wallpaper-set" @click.stop="applyCurrentAsWallpaper">🖼 设为壁纸</button>
          <button v-if="wallpaperActive" class="hf-btn" data-test="pd-wallpaper-clear" @click.stop="clearWallpaper">取消壁纸</button>
          <span v-if="wallpaperStatus" class="pd-viewer-link-count" data-test="pd-wallpaper-status">{{ wallpaperStatus }}</span>
          <button class="hf-btn" data-test="pd-share-card" :disabled="cardBusy" @click.stop="onShareCard">
            {{ cardBusy ? '生成中…' : '🖼 生成分享卡' }}
          </button>
          <span v-if="cardStatus" class="pd-viewer-link-count" data-test="pd-card-status">{{ cardStatus }}</span>
          <button class="hf-btn" data-test="pd-detail-open" @click.stop="viewerDetailOpen = true">ⓘ 详情</button>
          <button
            class="hf-btn"
            :class="{ 'pd-fav-on': viewerFavorite }"
            data-test="pd-fav-toggle"
            @click="toggleViewerFavorite"
          >
            {{ viewerFavorite ? '★ 已收藏' : '☆ 收藏' }}
          </button>
          <button
            v-if="photoPrivacyEnabled"
            class="hf-btn"
            data-test="pd-private-toggle"
            :aria-pressed="viewerEntry.private === true"
            @click="toggleViewerPrivate"
          >{{ viewerEntry.private ? '🔒 取消私密' : '🔓 标为私密' }}</button>
          <button class="hf-btn pd-danger" @click="removeCurrent">删除此图</button>
          <button class="hf-btn pd-journal" data-test="pd-send-journal" @click.stop="sendToJournal(viewer.date, viewer.index)">📔 收入手札</button>
          <button class="hf-btn pd-link" data-test="pd-link-open" @click.stop="openLinkPicker">🔗 关联</button>
          <span class="pd-viewer-link-count" data-test="pd-link-count">相关记录 {{ viewerLinkCount }}</span>
          <button v-if="viewMode === 'album' && selectedAlbumId && !isCurrentCover" class="hf-btn pd-cover" data-test="pd-set-cover" @click.stop="setCurrentAsCover">⭐ 设为封面</button>
          <button v-if="viewMode === 'album' && selectedAlbumId && isCurrentCover" class="hf-btn pd-cover-clear" data-test="pd-clear-cover" @click.stop="clearAlbumCover">取消封面</button>
          <button class="hf-btn" @click="closeViewer">关闭</button>
        </div>
        <div class="pd-viewer-cap-row" @click.stop>
          <input
            :key="`cap-${viewer.date}-${viewer.index}`"
            :value="viewerEntry.captions[viewer.index]"
            class="pd-input pd-viewer-cap-input"
            placeholder="给这张照片写点说明（本地保存）"
            @change="onViewerCaption"
          />
        </div>
        <!-- T05 按图标签编辑 -->
        <div class="pd-viewer-tags" @click.stop data-test="pd-viewer-tags">
          <span
            v-for="t in viewerTags"
            :key="t"
            class="pd-tag-chip pd-tag-chip-on"
            :data-test="'pd-viewer-tag-' + t"
            role="button"
            tabindex="0"
            :aria-label="`移除标签 ${t}`"
            @click="removeTagFromViewer(t)"
            @keydown.enter.prevent="removeTagFromViewer(t)"
            @keydown.space.prevent="removeTagFromViewer(t)"
            title="点击移除"
          >
            #{{ t }} ✕
          </span>
          <input
            v-model="tagDraft"
            class="pd-input pd-caption pd-viewer-tag-input"
            data-test="pd-viewer-tag-input"
            placeholder="加标签后回车"
            @keyup.enter="addTagToViewer"
          />
          <button class="hf-btn pd-mini" data-test="pd-viewer-tag-add" @click="addTagToViewer">添加</button>
        </div>
        <PhotoEditToolbar
          v-if="editor.open"
          :date="editor.date"
          :index="editor.index"
          :image="editorImage"
          :thumb="''"
          :edit="editorEdit"
          @edit="onEdit"
          @edit-patch="onEditPatch"
          @close="editor.open = false"
        />
        <!-- T06-4 照片详情：覆盖在查看器右侧的抽屉，列出该张图全部元数据 -->
        <PhotoDetailPanel
          v-if="viewerDetailOpen && viewerEntry"
          :image="viewerEntry.images[viewer.index]"
          :date="viewerEntry.date"
          :created-at="viewerEntry.createdAt"
          :format="viewerImageMeta.format"
          :bytes="viewerImageMeta.bytes"
          :edits="viewerEntry.edits?.[viewer.index] ?? null"
          :tags="viewerTags"
          :album-name="viewerAlbumName"
          :caption="viewerEntry.captions[viewer.index] || ''"
          :favorite="viewerFavorite"
          @close="viewerDetailOpen = false"
        />
        <!-- T5-5 关联选择：用户显式点击才出现；@click.stop 防冒泡关闭灯箱 -->
        <div v-if="linkPickerOpen && viewerLinkRef" class="pd-link-picker-wrap" @click.stop>
          <RecordLinkPicker :from="viewerLinkRef" @linked="onLinked" @close="linkPickerOpen = false" />
        </div>
      </div>
    </Teleport>

    <!-- T05 幻灯片放映覆盖层（Teleport 到 body，零定时器泄漏） -->
    <PhotoSlideshowOverlay v-if="slideshowOpen" :open="slideshowOpen" :slides="slideshowSlides" @close="slideshowOpen = false" />
    <PhotoSlideshowOverlay v-if="storyOpen" :open="storyOpen" :slides="storySlides" @close="storyOpen = false" />
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, reactive, ref, onUnmounted, watch } from 'vue'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import {
  usePhotoDiary,
  todayKey,
  photoDiaryError,
  photoDiaryNotice,
} from '../modules/anchor/photo-diary'
import { usePhotoDiaryBatch } from '../modules/anchor/use-photo-diary-batch'
import { usePhotoDiaryViewerGesture } from '../modules/anchor/use-photo-diary-viewer-gesture'
import { usePhotoDiaryRecording } from '../modules/anchor/use-photo-diary-recording'
import { usePhotoDiaryTransfer } from '../modules/anchor/use-photo-diary-transfer'
import { usePhotoDiaryAlbums } from '../modules/anchor/use-photo-diary-albums'
import { usePhotoDiaryCalendar } from '../modules/anchor/use-photo-diary-calendar'
import { usePhotoDiaryStorage } from '../modules/anchor/use-photo-diary-storage'
import { usePhotoDiaryUpload } from '../modules/anchor/use-photo-diary-upload'
import {
  migrateThirdParty,
  type MigrationKind,
} from '../modules/anchor/photo-migration'
import { usePhotoDiaryMap } from '../modules/anchor/use-photo-diary-map'
import { usePhotoDiaryDrag } from '../modules/anchor/use-photo-diary-drag'
import { usePhotoDiaryEditor } from '../modules/anchor/use-photo-diary-editor'
import { usePhotoDiaryFilter } from '../modules/anchor/use-photo-diary-filter'
import { usePhotoDiaryHighlights } from '../modules/anchor/use-photo-diary-highlights'
import { usePhotoDiaryViewerDetail } from '../modules/anchor/use-photo-diary-viewer-detail'
import {
  photoPrivacyEnabled,
  isPrivateUnlocked,
  setPhotoPrivacyEnabled,
  unlockPrivateAlbum,
} from '../modules/anchor/photo-privacy'
import { usePhotoDiaryViewerOps } from '../modules/anchor/use-photo-diary-viewer-ops'
import { usePhotoDiaryEntryCaption } from '../modules/anchor/use-photo-diary-entry-caption'
import { usePhotoDiaryCaptureIntent } from '../modules/anchor/use-photo-diary-capture-intent'
import { usePhotoDiaryLists } from '../modules/anchor/use-photo-diary-lists'
import {
  clearPhotoWallpaper,
  loadPhotoWallpaper,
  setPhotoWallpaper,
} from '../modules/anchor/photo-wallpaper'
import { useLauncherSpace } from '../modules/launcher/spaceTheme'
import { downloadBlob } from '../modules/anchor/photo-diary-export'
import {
  buildSyncPackage,
  mergeSyncPackages,
  parseSyncPackage,
  type SyncEntry,
} from '../modules/anchor/photo-offline-sync'
import { renderPhotoShareCard } from '../modules/anchor/photo-share-card-canvas'
import PhotoStoryCollection from './PhotoStoryCollection.vue'
import { buildPhotoSlides } from '../modules/anchor/photo-diary-analytics'
import type { PhotoStoryCard } from '../modules/anchor/photo-story-collection'
import PhotoTile from './PhotoTile.vue'
import PhotoGlobe from './PhotoGlobe.vue'
import PhotoEditToolbar from './PhotoEditToolbar.vue'
import PhotoSlideshowOverlay from './PhotoSlideshowOverlay.vue'
import PhotoDailyStrip from './PhotoDailyStrip.vue'
import PhotoRitualCard from './PhotoRitualCard.vue'
import PhotoStatsView from './PhotoStatsView.vue'
import PhotoDuplicatesView from './PhotoDuplicatesView.vue'
import PhotoStorageView from './PhotoStorageView.vue'
import PhotoDetailPanel from './PhotoDetailPanel.vue'
import RecordLinkPicker from './RecordLinkPicker.vue'
import FacialGroupPanel from './FacialGroupPanel.vue'
import LocalPhotoSearch from './LocalPhotoSearch.vue'
import PhotoTravelPanel from './PhotoTravelPanel.vue'
import PhotoEventPanel from './PhotoEventPanel.vue'
import PhotoBestPickPanel from './PhotoBestPickPanel.vue'
import SmartAlbumPanel from './SmartAlbumPanel.vue'
import type { IPhotoFilter, IPhotoSlide } from '../modules/anchor/photo-diary-analytics'
import PhotoViewPrefsPanel from './PhotoViewPrefsPanel.vue'
import PhotoAttachmentsPanel from './PhotoAttachmentsPanel.vue'
import PhotoCollectionPanel from './PhotoCollectionPanel.vue'
import PhotoAttributesPanel from './PhotoAttributesPanel.vue'
import PhotoVoiceSearchPanel from './PhotoVoiceSearchPanel.vue'
import PhotoEnhancePanel from './PhotoEnhancePanel.vue'
import DocumentScanPanel from './DocumentScanPanel.vue'
import PhotoMemoryPanel from './PhotoMemoryPanel.vue'
import PhotoStoryExportPanel from './PhotoStoryExportPanel.vue'
import PhotoYearReviewPanel from './PhotoYearReviewPanel.vue'
import PhotoRouteReplayPanel from './PhotoRouteReplayPanel.vue'
import PhotoPrintLayoutPanel from './PhotoPrintLayoutPanel.vue'
import PhotoSharePackagePanel from './PhotoSharePackagePanel.vue'
import {
  DEFAULT_PHOTO_VIEW_PREFS,
  loadPhotoViewPrefs,
  setPhotoViewDefault,
  type PhotoViewPrefsData,
} from '../modules/anchor/photo-view-prefs'
import { useAlbumCustomOrder } from '../modules/anchor/anchor-feature-flags'

const props = defineProps<{
  /** 逐日心锚中「有心锚」的日期（YYYY-MM-DD），用于日期强绑定与快速跳转 */
  anchorDates?: string[]
}>()

const emit = defineEmits<{
  /** 把某日某张照片收入手札（由宿主按时写入锚点手札） */
  (e: 'send-to-journal', payload: { date: string; index: number }): void
}>()

const diary = usePhotoDiary()
diary.load()

const date = ref(todayKey())
const caption = ref('')
const importInput = ref<HTMLInputElement | null>(null)
const localError = ref<string | null>(null)

// ---- 上传簇（选文件 → 本地压缩 → 落盘，composable）----
const {
  fileInput,
  folderInput,
  pendingFiles,
  uploading,
  folderImport,
  preview,
  settings,
  updateSettings,
  remaining,
  onFiles,
  onFolderFiles,
  confirmUpload,
} = usePhotoDiaryUpload({
  diary,
  getDate: () => date.value,
  getCaption: () => caption.value,
  clearCaption: () => { caption.value = '' },
  setError: (msg) => { localError.value = msg },
})

// ---- A3 第三方格式迁移 ----
const migrationKind = ref<MigrationKind>('takeout')
const migrationInput = ref<HTMLInputElement | null>(null)
const migrationZipInput = ref<HTMLInputElement | null>(null)
const migrationReport = ref('')

async function onMigrationFiles(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const files = input.files ? Array.from(input.files) : []
  if (!files.length) return
  localError.value = null
  const report = await migrateThirdParty(migrationKind.value, files, date.value, (d, imgs, cap, thumbs) =>
    diary.addImages(d, imgs, cap, thumbs),
  )
  migrationReport.value = `已导入 ${report.imported} 张，分布 ${report.grouped} 天；跳过 ${report.failures.length} 项` +
    (report.failures.length ? `：${report.failures.slice(0, 3).join('；')}` : '')
  input.value = ''
}

// ---- 备份导入 / 多格式导出（全部本地完成，不触云）----
const {
  exportBackup,
  pickImport,
  onExportZip,
  onExportPdf,
  onExportSingle,
  onImport,
} = usePhotoDiaryTransfer({
  diary,
  importInput,
  setError: (msg) => { localError.value = msg },
})

// ---- G4 离线同步包（显式导出/导入，三方合并，不触网）----
const syncInput = ref<HTMLInputElement | null>(null)
const syncReport = ref('')

/** 数据层条目 → 同步包条目：updatedAt 缺失时回落 createdAt，保持跨设备新旧口径 */
function gatherSyncEntries(): SyncEntry[] {
  return diary.entries.value.map(e => ({
    id: e.id,
    date: e.date,
    images: e.images,
    thumbs: e.thumbs,
    captions: e.captions,
    tags: e.tags,
    edits: e.edits,
    favorites: e.favorites,
    dailyPick: e.dailyPick,
    caption: e.caption,
    albumId: e.albumId,
    private: e.private,
    audio: e.audio,
    locationId: e.locationId,
    locationName: e.locationName,
    latlng: e.latlng,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt || e.createdAt,
  }))
}

function onSyncExport(): void {
  const json = buildSyncPackage(gatherSyncEntries(), '本地设备')
  downloadBlob(new Blob([json], { type: 'application/json' }), `heartflow-photo-sync-${todayKey()}.json`)
  syncReport.value = `已导出 ${diary.entries.value.length} 条本地记录`
}

function pickSyncImport(): void {
  syncInput.value?.click()
}

async function onSyncImport(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  syncReport.value = ''
  localError.value = null
  try {
    const text = await file.text()
    const pkg = parseSyncPackage(text)
    if (!pkg) {
      localError.value = '同步包校验失败，文件可能已损坏'
      return
    }
    const merged = mergeSyncPackages(gatherSyncEntries(), pkg.entries)
    const applied = diary.mergeSyncEntries(merged.applied)
    if (applied.error) {
      localError.value = applied.error
      return
    }
    syncReport.value = `同步完成：新增 ${merged.added}，更新 ${merged.updated}，冲突副本 ${merged.conflicts}，保留 ${merged.kept}`
  } catch {
    localError.value = '同步包读取失败'
  } finally {
    input.value = ''
  }
}

// ---- 录音（本地 MediaRecorder，dataURL 存本地，不上云；对标 Day One 语音日记）----
const {
  recording,
  audioSupported,
  recLabel,
  stopRecTimer,
  startRecording,
  stopRecording,
  removeAudioDay,
} = usePhotoDiaryRecording({
  diary,
  getDate: () => date.value,
  setError: (msg) => { localError.value = msg },
})

const viewer = reactive({ open: false, date: '', index: 0 })
// ---- 按月视图拖拽排序（composable；移动端用全屏浮层的「前移 / 后移」）----
const { drag, onDragStart, onDragOver, onDrop, onDragEnd } = usePhotoDiaryDrag(diary)

// ---- 编辑工具条（T03；composable）----
const { editor, editorEdit, editorImage, openEditor, onEdit, onEditPatch } = usePhotoDiaryEditor(diary)

/** 叙事合集 → 放映：独立状态，复用同一放映组件，不覆盖当前视图的幻灯片来源 */
const storySlides = ref<IPhotoSlide[]>([])
const storyOpen = ref(false)
function openStory(card: PhotoStoryCard): void {
  const slides = buildPhotoSlides(card.entries)
  if (!slides.length) return
  storySlides.value = slides
  storyOpen.value = true
}

/** B4 旅行相册封面 → 灯箱（模板里不放 TS 类型标注，交由脚本层收口） */
function openTravel(payload: { date: string; index: number }): void {
  openViewer(payload.date, payload.index)
}

/** B5 事件集封面 → 灯箱（与旅行相册共用打开逻辑） */
function openEvent(payload: { date: string; index: number }): void {
  openTravel(payload)
}

/** B6 相似图缩略图 → 灯箱（与旅行相册 / 事件集共用打开逻辑） */
function openBestPick(payload: { date: string; index: number }): void {
  openTravel(payload)
}

/** C1 智能相册应用：重置后逐字段回填，保持 photoFilter 的 reactive 引用不变 */
function onApplySmart(filter: IPhotoFilter): void {
  resetFilter()
  photoFilter.keyword = filter.keyword ?? ''
  photoFilter.dateFrom = filter.dateFrom
  photoFilter.dateTo = filter.dateTo
  photoFilter.albumId = filter.albumId
  photoFilter.tags = filter.tags ? [...filter.tags] : undefined
  photoFilter.favoriteOnly = filter.favoriteOnly === true
  viewMode.value = 'corridor'
}

// ---- B2：收藏册自定义排序开关与拖拽（开关常显，排序区受开关控制）----
const albumDragId = ref('')

function onAlbumOrderToggle(e: Event): void {
  useAlbumCustomOrder().setEnabled((e.target as HTMLInputElement).checked)
}

function onAlbumDragStart(e: Event, id: string): void {
  if (!albumOrderEnabled.value) return
  albumDragId.value = id
  const transfer = (e as DragEvent).dataTransfer
  if (transfer) transfer.effectAllowed = 'move'
}

function onAlbumDragOver(e: Event): void {
  if (!albumOrderEnabled.value) return
  e.preventDefault()
}

function onAlbumDrop(e: Event, targetId: string): void {
  e.preventDefault()
  if (!albumOrderEnabled.value || !albumDragId.value) return
  if (albumDragId.value !== targetId) diary.reorderAlbums(albumDragId.value, targetId)
  albumDragId.value = ''
}

const errorMsg = computed(() => localError.value || photoDiaryError.value)
const noticeMsg = computed(() => photoDiaryNotice.value)

// ---- 查看器详情 / 关联 / 标签编辑 / 每日一瞬（composable；viewer 共享 reactive 传引用，
//      viewerEntry 后置声明，以 getter 延迟求值避 TDZ）----
const {
  viewerDetailOpen, linkPickerOpen,
  viewerLinkRef, viewerLinkCount, openLinkPicker, onLinked,
  viewerFavorite, viewerImageMeta, viewerAlbumName,
  tagDraft, viewerTags, addTagToViewer, removeTagFromViewer, setDailyPickAt,
} = usePhotoDiaryViewerDetail({
  diary, viewer,
  getViewerEntry: () => viewerEntry.value,
})

// ---- 派生列表（统计 / 排序 / 长廊 / 收藏 / 锚点；composable，filteredEntriesList 后置以 getter 注入）----
const {
  photoCount, voiceCount, sortedEntries, corridorPhotos, favoritePhotos,
  anchorsOnDate, recentAnchorDates,
} = usePhotoDiaryLists({
  diary,
  getFilteredEntries: () => filteredEntriesList.value,
  anchorDates: () => props.anchorDates,
  getDate: () => date.value,
})

// ---- 相册（收藏册）视图状态 ----
type TPhotoViewMode = 'corridor' | 'month' | 'calendar' | 'map' | 'album' | 'trash' | 'favorites' | 'tags' | 'daily' | 'stats' | 'dupes' | 'storage'

// B1：仅当开关开启且默认视图合法时才改变初始视图；关闭时严格保持原 'month'。
const initialViewPrefs = loadPhotoViewPrefs()
const viewPrefs = ref<PhotoViewPrefsData>(initialViewPrefs)
const viewMode = ref<TPhotoViewMode>(
  initialViewPrefs.enabled === true && DEFAULT_PHOTO_VIEW_PREFS.order.includes(initialViewPrefs.defaultView)
    ? initialViewPrefs.defaultView as TPhotoViewMode
    : 'month',
)
const VIEW_MODE_LABELS: Record<string, string> = {
  corridor: '长廊',
  month: '按月',
  calendar: '日历',
  map: '地图',
  album: '收藏册',
  favorites: '最爱 ★',
  daily: '每日一瞬',
  tags: '标签',
  stats: '统计',
  dupes: '查重',
  storage: '存储',
}
const visibleModes = computed(() =>
  viewPrefs.value.enabled === true ? viewPrefs.value.order : DEFAULT_PHOTO_VIEW_PREFS.order,
)

function setMode(mode: string): void {
  viewMode.value = mode as TPhotoViewMode
}

function onViewPrefsChange(next: PhotoViewPrefsData): void {
  viewPrefs.value = next
}

watch(viewMode, (mode) => {
  // 关闭时零写入；trash 等非常规按钮视图不覆盖已记住的默认视图。
  if (viewPrefs.value.enabled !== true) return
  if (!DEFAULT_PHOTO_VIEW_PREFS.order.includes(mode)) return
  viewPrefs.value = setPhotoViewDefault(mode)
})
const {
  selectedAlbumId,
  newAlbumName,
  renameAlbumName,
  albums,
  albumOrderEnabled,
  visibleAlbums,
  hiddenAlbums,
  visibleGroups,
  albumList,
  isCurrentCover,
  setCurrentAsCover,
  clearAlbumCover,
  currentAlbumName,
  openAlbum,
  toggleAlbumPin,
  createAlbum,
  renameCurrentAlbum,
  deleteCurrentAlbum,
  onAssignAlbum,
} = usePhotoDiaryAlbums({
  diary,
  getViewMode: () => viewMode.value,
  viewer,
  getSortedEntries: () => sortedEntries.value,
  getFilteredEntries: () => filteredEntriesList.value,
})

// ---- 回收站 / 查重清理 / 存储用量（composable；viewMode 后置无关，以 getter 注入）----
const {
  trashList,
  trashCount,
  retentionDays,
  onRetentionChange,
  restoreTrash,
  purgeTrash,
  emptyTrashAll,
  onPurgeDuplicates,
  photoUsage,
  storageDetail,
  refreshStorageDetail,
} = usePhotoDiaryStorage({ diary, getViewMode: () => viewMode.value })

function onRetentionInput(e: Event): void {
  onRetentionChange(Number((e.target as HTMLInputElement).value))
}

// ---- 批量操作（多选；长廊视图 → composable，逻辑零变化） ----
const {
  multiSelect,
  selCaptionText,
  selAlbumId,
  isSelected,
  toggleSelect,
  clearSelection,
  toggleMultiSelect,
  selectAllCorridor,
  selectedCount,
  batchDelete,
  batchAssignAlbum,
  batchCaption,
} = usePhotoDiaryBatch(diary, () => corridorPhotos.value)

// ---- 地图视图状态（composable；照片按拍摄日期匹配地图室地点，落到本地正射地球）----
const { mapPins, mapStats, selectedPinId, selectedPin, onSelectPin } = usePhotoDiaryMap()

// ---- T05 筛选栏（composable；只作用于长廊 / 按月 / 收藏册，地图 / 日历全量 A7）----
const {
  photoFilter, filterActive, resetFilter, filterableView, filteredEntriesList, filterByTag,
} = usePhotoDiaryFilter({
  getViewMode: () => viewMode.value,
  getSelectedAlbumId: () => selectedAlbumId.value,
  getSortedEntries: () => sortedEntries.value,
  setViewMode: (m) => { viewMode.value = m },
})

// ---- T05 每日相册 / 仪式感 / 幻灯片（composable）----
const {
  todayKeyStr, dailyMoments, ritualCue, tagGroups, allTagCounts,
  slideshowSlides, slideshowOpen, openSlideshow,
} = usePhotoDiaryHighlights({
  diary,
  getFilterActive: () => filterActive.value,
  getFilterableView: () => filterableView.value,
  getViewMode: () => viewMode.value,
  getSelectedAlbumId: () => selectedAlbumId.value,
  photoFilter,
  setError: (msg) => { localError.value = msg },
})

// ---- 跨房间「完成并留影」意图（composable；立即消费 + 取出即清）----
usePhotoDiaryCaptureIntent({
  setViewMode: (m) => { viewMode.value = m },
  setDate: (d) => { date.value = d },
})

// ---- 日历视图：连续记录 / 月历 / 近一年热力 / 那年今日（composable；openViewer 后置声明以箭头函数延迟绑定）----
const {
  WEEKDAYS,
  streak,
  monthGrid,
  heatmapWeeks,
  heatmapLabels,
  onThisDay,
  shiftMonth,
  gotoThisMonth,
  onDayClick,
} = usePhotoDiaryCalendar({ diary, openViewer: (d, i) => openViewer(d, i) })

const viewerEntry = computed(() => (viewer.open ? diary.getByDate(viewer.date) : undefined))
// 全屏照片查看器打开期间锁住背景滚动
useBodyScrollLock(() => viewer.open && !!viewerEntry.value)

// ---- I1 · 照片设为壁纸：显式点击才写 KV，取消即恢复 launcher 背景 ----
const launcherSpace = useLauncherSpace()
const wallpaperActive = ref(loadPhotoWallpaper().enabled)
const wallpaperStatus = ref('')

function applyCurrentAsWallpaper(): void {
  const entry = viewerEntry.value
  if (!entry) return
  const image = entry.images[viewer.index]
  if (!image) return
  const saved = setPhotoWallpaper(image, entry.date)
  if (!saved) {
    wallpaperStatus.value = '此图格式不支持设为壁纸，未写入任何数据。'
    return
  }
  launcherSpace.setBackground('image', image)
  wallpaperActive.value = true
  wallpaperStatus.value = `已设为启动空间壁纸（${saved.date || '未标日期'}）`
}

function clearWallpaper(): void {
  clearPhotoWallpaper()
  launcherSpace.setBackground('none', null)
  wallpaperActive.value = false
  wallpaperStatus.value = '已取消壁纸，恢复默认背景。'
}

// ---- F4 · 本地分享卡：只生成 PNG 供用户自行发送，零上传、零渠道 ---
const cardBusy = ref(false)
const cardStatus = ref('')

async function onShareCard(): Promise<void> {
  if (cardBusy.value) return
  const entry = viewerEntry.value
  if (!entry) return
  const image = entry.images[viewer.index]
  if (!image) return
  cardBusy.value = true
  cardStatus.value = ''
  try {
    const dataUrl = await renderPhotoShareCard({
      image,
      date: entry.date,
      caption: entry.captions?.[viewer.index] ?? '',
    })
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = `heartflow-share-card-${entry.date}.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
    cardStatus.value = '分享卡已在本机生成并下载，未上传。'
  } catch (e) {
    cardStatus.value = e instanceof Error ? e.message : '分享卡生成失败，未写入任何数据。'
  } finally {
    cardBusy.value = false
  }
}

// 卸载兜底：录音进行中离开组件时，计时器本会一直跑到页面关闭。
// 录音函数自身在 stopRecTimer 之外（用户主动停止）已覆盖，此处只补组件级清理。
onUnmounted(stopRecTimer)

// ---- 查看器开合 / 切图 / 单图操作（composable；resetViewerZoom 由后置 gesture 提供，getter 延迟）----
const {
  openViewer, closeViewer, sendToJournal, step, shift,
  removeCurrent, toggleViewerFavorite, onViewerCaption, removeImage,
} = usePhotoDiaryViewerOps({
  diary, viewer,
  getViewerEntry: () => viewerEntry.value,
  viewerDetailOpen, linkPickerOpen,
  getResetViewerZoom: () => resetViewerZoom,
  emit: (payload) => emit('send-to-journal', payload),
})

// ---- T06-1 查看器缩放 + 滑动手势（对标苹果照片 / Google Photos）----
// 规格：双击 1x↔2.5x（原点=双击点）；滚轮缩放（原点=光标，1–4x 钳制）；
// 双指 pinch 缩放（原点=两指中点）；1x 时单指/鼠标横拖切图（跟手平移 + 阈值 80px）；
// scale>1 时拖拽 = pan 看图且禁切图； Esc/切图/关闭 ⇒ 复位。
const {
  stageEl,
  viewerEl,
  viewerZoom,
  viewerImgStyle,
  resetViewerZoom,
  onViewerEsc,
  onViewerWheel,
  onViewerDblClick,
  onViewerPointerDown,
  onViewerPointerMove,
  onViewerPointerUp,
  onStageClick,
} = usePhotoDiaryViewerGesture({
  getViewerOpen: () => viewer.open,
  closeViewer: () => closeViewer(),
  step: (delta) => step(delta),
})

// ---- 整条说明 / 整日删除（composable）----
const {
  editingCaptionId, editCaptionText, startEditCaption, saveCaption, cancelEditCaption, removeDay,
} = usePhotoDiaryEntryCaption(diary)

// ---- H2/H3：私密相册开关 + 限时解锁（默认关，关闭时零 DOM 变化）----
const privacyUnlockTick = ref(0)
const privacyUnlocked = computed(() => {
  privacyUnlockTick.value
  return isPrivateUnlocked()
})
function onTogglePrivacy(): void {
  setPhotoPrivacyEnabled(!photoPrivacyEnabled.value)
  privacyUnlockTick.value++
}
function onUnlockPrivacy(): void {
  unlockPrivateAlbum()
  privacyUnlockTick.value++
}
function toggleViewerPrivate(): void {
  const entry = viewerEntry.value
  if (entry) diary.setEntryPrivate(entry.date, entry.private !== true)
}

</script>

<style scoped src="./PhotoDiaryPanel.css"></style>
