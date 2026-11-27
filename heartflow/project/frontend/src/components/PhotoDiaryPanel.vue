<template>
  <section class="pd-panel" aria-label="照片日记">
    <div class="pd-panel-head">
      <span class="pd-panel-title">📷 照片日记</span>
      <span class="pd-panel-sub">本地私有 · 图片降采样后不离开设备</span>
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
        <button class="pd-btn pd-today" @click="date = todayKey()">今天</button>
        <input ref="fileInput" type="file" accept="image/*" multiple class="pd-file" aria-label="选择照片文件" @change="onFiles" />
        <button class="pd-btn pd-btn-primary" :disabled="!pendingFiles.length || uploading" @click="confirmUpload">
          {{ uploading ? '处理中…' : '上传' }}
        </button>
      </div>

      <!-- 录音：本地 MediaRecorder，dataURL 存本地，不上云（对标 Day One 语音日记） -->
      <div class="pd-record-row">
        <button v-if="!recording" class="pd-btn pd-btn-primary" :disabled="!audioSupported" data-test="pd-record" @click="startRecording">🎙 录音</button>
        <button v-else class="pd-btn pd-rec-stop" data-test="pd-stop" @click="stopRecording">⏹ 停止 {{ recLabel }}</button>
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
      <p v-if="pendingFiles.length" class="pd-pending">
        已选 {{ pendingFiles.length }} 张 · 本日还可放 {{ remaining }} 张 · 压缩至 {{ PHOTO_FULL_DIM }}px 后本地保存
      </p>
      <p v-if="noticeMsg" class="pd-notice">{{ noticeMsg }}</p>
      <p v-if="errorMsg" class="pd-error">{{ errorMsg }}</p>
    </div>

    <!-- 备份 -->
    <div class="pd-block pd-backup">
      <button class="pd-btn" @click="exportBackup">导出备份</button>
      <button class="pd-btn" @click="pickImport">导入备份</button>
      <button class="pd-btn" data-test="pd-trash-open" @click="viewMode = 'trash'">🗑 回收站<span v-if="trashCount"> ({{ trashCount }})</span></button>
      <span class="pd-backup-sep" />
      <button class="pd-btn" data-test="pd-export-zip" @click="onExportZip()">⬇ 导出 zip</button>
      <button class="pd-btn" data-test="pd-export-pdf" @click="onExportPdf()">🖨 导出 PDF</button>
      <input ref="importInput" type="file" accept="application/json,.json" class="pd-file" aria-label="导入相册数据" @change="onImport" />
    </div>

    <!-- T05 生活的仪式感：四态提示卡（今日未记 / 已记 / 命中里程碑 / 长期未记） -->
    <div v-if="diary.entries.value.length || ritualCue.kind === 'record-now'" class="pd-block">
      <PhotoRitualCard :cue="ritualCue" />
    </div>

    <!-- 画廊：模式切换（长廊 / 按月 / 日历 / 收藏册 / 回收站） -->
    <div v-if="diary.entries.value.length || trashCount > 0" class="pd-block">
      <div class="pd-mode-bar">
        <button class="pd-mode" :class="{ active: viewMode === 'corridor' }" data-test="pd-mode-corridor" @click="viewMode = 'corridor'">长廊</button>
        <button class="pd-mode" :class="{ active: viewMode === 'month' }" data-test="pd-mode-month" @click="viewMode = 'month'">按月</button>
        <button class="pd-mode" :class="{ active: viewMode === 'calendar' }" data-test="pd-mode-calendar" @click="viewMode = 'calendar'">日历</button>
        <button class="pd-mode" :class="{ active: viewMode === 'map' }" data-test="pd-mode-map" @click="viewMode = 'map'">地图</button>
        <button class="pd-mode" :class="{ active: viewMode === 'album' }" data-test="pd-mode-album" @click="viewMode = 'album'">收藏册</button>
        <button class="pd-mode" :class="{ active: viewMode === 'favorites' }" data-test="pd-mode-favorites" @click="viewMode = 'favorites'">最爱 ★</button>
        <button class="pd-mode" :class="{ active: viewMode === 'daily' }" data-test="pd-mode-daily" @click="viewMode = 'daily'">每日一瞬</button>
        <button class="pd-mode" :class="{ active: viewMode === 'tags' }" data-test="pd-mode-tags" @click="viewMode = 'tags'">标签</button>
        <button class="pd-mode" :class="{ active: viewMode === 'stats' }" data-test="pd-mode-stats" @click="viewMode = 'stats'">统计</button>
        <button class="pd-mode" :class="{ active: viewMode === 'dupes' }" data-test="pd-mode-dupes" @click="viewMode = 'dupes'">查重</button>
        <button class="pd-mode" :class="{ active: viewMode === 'storage' }" data-test="pd-mode-storage" @click="viewMode = 'storage'">存储</button>
        <button class="pd-btn pd-mini" data-test="pd-slideshow-open" @click="openSlideshow">▶ 放映</button>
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
        <button v-if="filterActive" class="pd-btn pd-mini" data-test="pd-filter-reset" @click="resetFilter">清除筛选</button>
        <span v-if="filterActive" class="pd-hint" data-test="pd-filter-count">命中 {{ filteredEntriesList.length }} 天</span>
      </div>

      <!-- 回收站：软删除的照片，可恢复 / 永久删除 / 清空 -->
      <template v-if="viewMode === 'trash'">
        <div class="pd-album-head">
          <button class="pd-btn pd-mini" data-test="pd-trash-back" @click="viewMode = 'month'">‹ 返回</button>
          <span class="pd-album-title">回收站 · {{ trashCount }} 项 · {{ retentionDays }} 天内可恢复</span>
          <button v-if="trashCount" class="pd-btn pd-mini pd-danger" data-test="pd-trash-empty" @click="emptyTrashAll">清空</button>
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
              <button class="pd-btn pd-mini" data-test="pd-trash-restore" @click="restoreTrash(t.id)">恢复</button>
              <button class="pd-btn pd-mini pd-danger" data-test="pd-trash-purge" @click="purgeTrash(t.id)">删除</button>
            </div>
          </div>
        </div>
        <p v-else class="pd-hint">回收站是空的。删除的照片会在这里保留 {{ retentionDays }} 天。</p>
      </template>

      <!-- 长廊：全部照片扁平画廊（相册长廊）；支持多选批量操作 -->
      <div v-else-if="viewMode === 'corridor'" class="pd-corridor">
        <div class="pd-corridor-bar">
          <button
            class="pd-btn pd-mini"
            :class="{ 'is-active': multiSelect }"
            data-test="pd-multi-toggle"
            @click="toggleMultiSelect"
          >
            {{ multiSelect ? '退出多选' : '多选' }}
          </button>
          <template v-if="multiSelect">
            <span class="pd-hint" data-test="pd-sel-count">已选 {{ selectedCount }} / {{ corridorPhotos.length }}</span>
            <button class="pd-btn pd-mini" data-test="pd-sel-all" @click="selectAllCorridor">全选</button>
            <button class="pd-btn pd-mini" data-test="pd-sel-clear" @click="clearSelection">取消选择</button>
          </template>
        </div>

        <div v-if="multiSelect && selectedCount > 0" class="pd-sel-toolbar" data-test="pd-sel-toolbar">
          <button class="pd-btn pd-mini pd-danger" data-test="pd-batch-del" @click="batchDelete">批量删除</button>
          <select v-model="selAlbumId" class="pd-input pd-caption" data-test="pd-batch-album-select">
            <option value="">（不归入相册）</option>
            <option v-for="a in visibleAlbums" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
          <button class="pd-btn pd-mini" data-test="pd-batch-album" @click="batchAssignAlbum">按天归入相册</button>
          <input
            v-model="selCaptionText"
            class="pd-input pd-caption"
            data-test="pd-batch-caption-input"
            placeholder="批量说明"
          />
          <button class="pd-btn pd-mini" data-test="pd-batch-caption" @click="batchCaption">批量加说明</button>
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
          <button class="pd-btn pd-mini" data-test="pd-cal-prev" @click="shiftMonth(-1)">‹</button>
          <span class="pd-cal-title" data-test="pd-cal-title">{{ monthGrid.label }}</span>
          <button class="pd-btn pd-mini" data-test="pd-cal-next" @click="shiftMonth(1)">›</button>
          <button class="pd-btn pd-mini pd-ghost" data-test="pd-cal-today" @click="gotoThisMonth">本月</button>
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
          <button class="pd-btn pd-mini" data-test="pd-album-back" @click="selectedAlbumId = null">‹ 返回</button>
          <span class="pd-album-title">{{ currentAlbumName }}</span>
          <input v-model="renameAlbumName" class="pd-input pd-caption pd-album-rename-input" data-test="pd-album-rename-input" />
          <button class="pd-btn pd-mini" data-test="pd-album-rename" @click="renameCurrentAlbum">改名</button>
          <button class="pd-btn pd-mini pd-danger" data-test="pd-album-del" @click="deleteCurrentAlbum">删除相册</button>
          <span class="pd-backup-sep" />
          <button class="pd-btn pd-mini" data-test="pd-album-export-zip" @click="onExportZip(selectedAlbumId)">⬇ 导出 zip</button>
          <button class="pd-btn pd-mini" data-test="pd-album-export-pdf" @click="onExportPdf(selectedAlbumId)">🖨 导出 PDF</button>
        </div>
        <span class="pd-block-label">照片墙 <small class="pd-tip">拖动缩略图可排序 · 点击可写单图说明</small></span>
        <template v-for="group in visibleGroups" :key="group.key">
          <div class="pd-month">{{ group.label }}</div>
          <div v-for="entry in group.entries" :key="entry.id" class="pd-entry">
          <div class="pd-entry-head">
            <span class="pd-entry-date">{{ entry.date }}</span>
            <span class="pd-entry-count">{{ entry.images.length }} / {{ PHOTO_MAX_PER_ENTRY }} 张</span>
            <select class="pd-album-select" data-test="pd-album-select" :value="entry.albumId || ''" @change="onAssignAlbum(entry, $event)">
              <option value="">未分类</option>
              <option v-for="a in albums" :key="a.id" :value="a.id">{{ a.name }}</option>
            </select>
            <span class="pd-entry-actions">
              <button class="pd-btn pd-mini" data-test="pd-edit-cap" @click="startEditCaption(entry)">编辑说明</button>
              <button class="pd-btn pd-mini pd-danger" data-test="pd-del-day" @click="removeDay(entry)">删除本日</button>
            </span>
          </div>
          <p v-if="entry.audio" class="pd-entry-audio-row" data-test="pd-audio">
            <audio controls :src="entry.audio" class="pd-entry-audio" />
            <button class="pd-btn pd-mini pd-danger" @click="removeAudioDay(entry.date)">移除语音</button>
          </p>
          <p v-if="editingCaptionId === entry.id" class="pd-entry-cap-edit">
            <input v-model="editCaptionText" class="pd-input pd-caption" placeholder="整条日记说明" data-test="pd-cap-input" />
            <button class="pd-btn pd-mini" data-test="pd-cap-save" @click="saveCaption(entry)">保存</button>
            <button class="pd-btn pd-mini pd-ghost" data-test="pd-cap-cancel" @click="cancelEditCaption">取消</button>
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
              <button class="pd-img-remove" @click="removeImage(entry.date, i)">×</button>
              <p v-if="entry.captions[i]" class="pd-img-caption">{{ entry.captions[i] }}</p>
            </div>
          </div>
        </div>
        </template>
        <p v-if="viewMode === 'album' && selectedAlbumId && !visibleGroups.length" class="pd-hint">这个相册还没有照片。在照片上点「归入相册」即可加入。</p>
      </template>

      <!-- 收藏册列表 -->
      <template v-else>
        <div class="pd-album-new">
          <input v-model="newAlbumName" class="pd-input pd-caption" data-test="pd-new-album-input" placeholder="新建相册名称" />
          <button class="pd-btn pd-btn-primary" data-test="pd-new-album" @click="createAlbum">新建</button>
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
            @click="openAlbum(a.id)"
            @keydown.enter.prevent="openAlbum(a.id)"
            @keydown.space.prevent="openAlbum(a.id)"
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
                class="pd-btn pd-mini"
                :class="{ 'is-on': a.pinned }"
                :data-test="'pd-album-pin-' + a.id"
                @click.stop="toggleAlbumPin(a.id, !!a.pinned)"
              >{{ a.pinned ? '取消置顶' : '置顶' }}</button>
              <button
                class="pd-btn pd-mini"
                :data-test="'pd-album-up-' + a.id"
                :disabled="visibleAlbums.findIndex(x => x.id === a.id) <= 0"
                @click.stop="diary.moveAlbum(a.id, 'up')"
                aria-label="上移相册"
              >↑</button>
              <button
                class="pd-btn pd-mini"
                :data-test="'pd-album-down-' + a.id"
                :disabled="visibleAlbums.findIndex(x => x.id === a.id) >= visibleAlbums.length - 1"
                @click.stop="diary.moveAlbum(a.id, 'down')"
                aria-label="下移相册"
              >↓</button>
              <button
                class="pd-btn pd-mini pd-danger"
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
            class="pd-btn pd-mini"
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
          <button class="pd-btn" :disabled="viewerEntry.images.length < 2" @click="step(-1)">‹ 上一张</button>
          <button class="pd-btn" :disabled="viewerEntry.images.length < 2" @click="step(1)">下一张 ›</button>
          <button class="pd-btn" :disabled="viewer.index === 0" @click="shift(-1)">前移</button>
          <button class="pd-btn" :disabled="viewer.index >= viewerEntry.images.length - 1" @click="shift(1)">后移</button>
          <button class="pd-btn" data-test="pd-edit-open" @click.stop="openEditor(viewer.date, viewer.index)">✎ 编辑</button>
          <button class="pd-btn" data-test="pd-export-single" @click.stop="onExportSingle(viewer.date, viewer.index)">⬇ 导出此张</button>
          <button class="pd-btn" data-test="pd-detail-open" @click.stop="viewerDetailOpen = true">ⓘ 详情</button>
          <button
            class="pd-btn"
            :class="{ 'pd-fav-on': viewerFavorite }"
            data-test="pd-fav-toggle"
            @click="toggleViewerFavorite"
          >
            {{ viewerFavorite ? '★ 已收藏' : '☆ 收藏' }}
          </button>
          <button class="pd-btn pd-danger" @click="removeCurrent">删除此图</button>
          <button class="pd-btn pd-journal" data-test="pd-send-journal" @click.stop="sendToJournal(viewer.date, viewer.index)">📔 收入手札</button>
          <button class="pd-btn pd-link" data-test="pd-link-open" @click.stop="openLinkPicker">🔗 关联</button>
          <span class="pd-viewer-link-count" data-test="pd-link-count">相关记录 {{ viewerLinkCount }}</span>
          <button v-if="viewMode === 'album' && selectedAlbumId && !isCurrentCover" class="pd-btn pd-cover" data-test="pd-set-cover" @click.stop="setCurrentAsCover">⭐ 设为封面</button>
          <button v-if="viewMode === 'album' && selectedAlbumId && isCurrentCover" class="pd-btn pd-cover-clear" data-test="pd-clear-cover" @click.stop="clearAlbumCover">取消封面</button>
          <button class="pd-btn" @click="closeViewer">关闭</button>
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
          <button class="pd-btn pd-mini" data-test="pd-viewer-tag-add" @click="addTagToViewer">添加</button>
        </div>
        <PhotoEditToolbar
          v-if="editor.open"
          :date="editor.date"
          :index="editor.index"
          :image="editorImage"
          :thumb="''"
          :edit="editorEdit"
          @edit="onEdit"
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
  </section>
</template>

<script setup lang="ts">
import { getLocalMonthKey, getLocalDateKey } from '../utils/time'
import { computed, reactive, ref, watch, onUnmounted } from 'vue'
import {
  usePhotoDiary,
  todayKey,
  photoDiaryError,
  photoDiaryNotice,
  clearPhotoDiaryMessages,
  PHOTO_FULL_DIM,
  PHOTO_MAX_PER_ENTRY,
  PHOTO_THUMB_DIM,
  PHOTO_TRASH_RETENTION_DAYS,
  type PhotoEntry,
  type PhotoTrashItem,
} from '../modules/anchor/photo-diary'
import {
  computePhotoStreak,
  buildPhotoMonthGrid,
  buildPhotoHeatmap,
  heatmapMonthLabels,
  findPhotosOnThisDay,
  isPhotoFilterEmpty,
  filterPhotoEntries,
  collectPhotoTags,
  buildTagGroups,
  buildDailyMoments,
  dailyRitualCue,
  buildSlideshowPlaylist,
  photoDiaryUsage,
  parseDataUrlMeta,
  sortAlbums,
  type PhotoDayCell,
  type IPhotoFilter,
  type IPhotoSlide,
  type IPhotoDuplicateGroup,
  type IPhotoUsageBreakdown,
  type TPhotoSlideSource,
} from '../modules/anchor/photo-diary-analytics'
import { fileToDownscaledDataUrl } from '../utils/image'
import { usePhotoMap, type PhotoMapPin } from '../modules/anchor/photo-map'
import { useAlbumCustomOrder } from '../modules/anchor/anchor-feature-flags'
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
import { rebakeThumb } from '../modules/anchor/photo-diary-edit'
import { photoCaptureIntent, consumePhotoCaptureIntent } from '../modules/anchor/photo-diary-bridge'
import { normalizeEdit } from '../modules/anchor/photo-edit'
import {
  buildAlbumZip,
  buildPrintHtml,
  openPrintWindow,
  downloadBlob,
  type IExportEntry,
} from '../modules/anchor/photo-diary-export'
import type { IPhotoImageEdit, IPhotoStorageDetail, TPhotoEditOp } from '../modules/anchor/photo-diary'
import { buildPhotoImageKey } from '../modules/anchor/photo-diary-ref'
import { photoRecordId, linksOf, type IRecordRef } from '../modules/anchor/record-links'
import RecordLinkPicker from './RecordLinkPicker.vue'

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
const fileInput = ref<HTMLInputElement | null>(null)
const importInput = ref<HTMLInputElement | null>(null)
const pendingFiles = ref<File[]>([])
const uploading = ref(false)
const localError = ref<string | null>(null)

const recording = ref(false)
const recSeconds = ref(0)
const recTimer = ref<number | null>(null)
const mediaRecorder = ref<any>(null)
const audioChunks = ref<BlobPart[]>([])

const viewer = reactive({ open: false, date: '', index: 0 })
/** T06-4 查看器内详情抽屉开关 */
const viewerDetailOpen = ref(false)
/** T5-5 关联选择弹层 + 手动刷新计数（KV 非响应式，加版本 ref 触发重算） */
const linkPickerOpen = ref(false)
const linkVersion = ref(0)
const drag = reactive({ date: '', from: -1, over: -1 })

// ---- 编辑工具条（T03）：与 viewer 共用当前照片；编辑参数由本面板写回 store ----
const editor = reactive({ open: false, date: '', index: 0 })
const editorEdit = computed<IPhotoImageEdit>(() => {
  const e = diary.getByDate(editor.date)
  return normalizeEdit(e?.edits[editor.index])
})
const editorImage = computed(() => diary.getByDate(editor.date)?.images[editor.index] ?? '')
function openEditor(d: string, i: number) {
  editor.date = d
  editor.index = i
  editor.open = true
}
function onEdit(payload: { date: string; index: number; op: TPhotoEditOp; filter?: string }) {
  const ok = diary.applyImageEdit(payload.date, payload.index, payload.op, payload.filter)
  if (!ok) return
  const e = diary.getByDate(payload.date)
  if (!e) return
  // 参数已落库（可逆）；缩略图重烘是 fire-and-forget（A9：只烘这一张），
  // 用 void 满足 no-floating-promises。
  const edit = normalizeEdit(e.edits[payload.index])
  const img = e.images[payload.index]
  void rebakeThumb(img, edit).then(t => {
    if (t && t !== img) diary.refreshThumb(payload.date, payload.index, t)
  })
}

const errorMsg = computed(() => localError.value || photoDiaryError.value)
const noticeMsg = computed(() => photoDiaryNotice.value)

// ---- T05 标签编辑（查看器内按图打标签；复用 store setImageTags / toggleImageTag）----
const tagDraft = ref('')
const viewerTags = computed<string[]>(() => diary.getByDate(viewer.date)?.tags[viewer.index] ?? [])
function addTagToViewer() {
  const t = tagDraft.value.trim()
  if (!t) return
  diary.setImageTags(viewer.date, viewer.index, [...viewerTags.value, t])
  tagDraft.value = ''
}
function removeTagFromViewer(tag: string) {
  diary.setImageTags(viewer.date, viewer.index, viewerTags.value.filter(t => t !== tag))
}
/** 标签视图里点某标签：只筛选该标签 */
function filterByTag(tag: string) {
  photoFilter.tags = photoFilter.tags?.[0] === tag ? undefined : [tag]
  viewMode.value = 'corridor'
}

// ---- T05 每日一瞬：把某一天的一张设为「今日一瞬」----
function setDailyPickAt(d: string, i: number) {
  diary.setDailyPick(d, i)
}

const photoCount = computed(() => diary.entries.value.reduce((s, e) => s + e.images.length, 0))
const voiceCount = computed(() => diary.entries.value.filter(e => e.audio).length)
const remaining = computed(() => PHOTO_MAX_PER_ENTRY - (diary.getByDate(date.value)?.images.length ?? 0))

const audioSupported = computed(
  () => typeof window !== 'undefined' && typeof (window as any).MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
)
const recLabel = computed(() => {
  const s = recSeconds.value
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
})

const sortedEntries = computed(() => [...diary.entries.value].sort((a, b) => b.date.localeCompare(a.date)))

// 按月份分组（续13）：抽为可复用 helper，按月模式与选中相册共用
function groupByMonth(list: PhotoEntry[]): { key: string; label: string; entries: PhotoEntry[] }[] {
  const byMonth = new Map<string, PhotoEntry[]>()
  for (const e of list) {
    const ym = getLocalMonthKey(new Date(e.date))
    if (!byMonth.has(ym)) byMonth.set(ym, [])
    byMonth.get(ym)!.push(e)
  }
  return [...byMonth.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, entries]) => ({ key, label: formatMonthLabel(key), entries }))
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-')
  return `${y} 年 ${Number(m)} 月`
}

// ---- 相册（收藏册）视图状态 ----
const viewMode = ref<'corridor' | 'month' | 'calendar' | 'map' | 'album' | 'trash' | 'favorites' | 'tags' | 'daily' | 'stats' | 'dupes' | 'storage'>('month')
const selectedAlbumId = ref<string | null>(null)
const newAlbumName = ref('')
const renameAlbumName = ref('')
const albums = diary.albums
/** T5-4 收藏册自定义排序开关：关 ⇒ 原顺序逐字节不变；开 ⇒ 置顶/排序/隐藏生效 */
const albumOrderEnabled = useAlbumCustomOrder().enabled
/**
 * 相册的「可见集合」单一真相源：卡片列表、筛选下拉、归入下拉共用同一序列。
 * 关时 sortAlbums 直接返回原顺序拷贝（零行为变化），隐藏项照常出现。
 */
const visibleAlbums = computed(() => sortAlbums(albums.value, albumOrderEnabled.value))
/** 已隐藏相册：仅在开关开且有隐藏项时给出「取消隐藏」入口，避免隐藏后无法恢复 */
const hiddenAlbums = computed(() => (albumOrderEnabled.value ? albums.value.filter(a => a.hidden === true) : []))

// ---- 回收站（软删除）----
const trash = diary.trash
const trashList = computed<PhotoTrashItem[]>(() => trash.value)
const trashCount = computed(() => trash.value.length)
const retentionDays = PHOTO_TRASH_RETENTION_DAYS
function restoreTrash(id: string) {
  diary.restoreTrashItem(id)
}
function purgeTrash(id: string) {
  diary.purgeTrashItem(id)
}
function emptyTrashAll() {
  if (typeof window !== 'undefined' && !window.confirm('清空回收站将永久删除其中的照片，确定？')) return
  diary.emptyTrash()
}

// ---- T06-2 重复照片清理：保留每组 keep，其余批量软删进回收站 ----
function onPurgeDuplicates(groups: IPhotoDuplicateGroup[]) {
  diary.purgeDuplicates(groups)
}

// ---- T06-3 存储用量管理：用量分项（纯函数）+ 实测快照（store action）----
const photoUsage = computed<IPhotoUsageBreakdown>(() => photoDiaryUsage(diary.entries.value))
const storageDetail = ref<IPhotoStorageDetail>(diary.photoStorageDetail())
function refreshStorageDetail() {
  storageDetail.value = diary.photoStorageDetail()
}
// 进入 storage 模式 / entries 变化（在 storage 模式下）时自动刷新实测值。
// ⚠️ trash 一并监听：清空回收站只改 trash 不改 entries，不监听则「回收站占用」
//    在用户点完清理后仍是旧值（本视图自己引导的操作，不能不刷新）。
watch(viewMode, (m) => {
  if (m === 'storage') refreshStorageDetail()
})
watch(
  () => diary.entries.value,
  () => {
    if (viewMode.value === 'storage') refreshStorageDetail()
  },
)
watch(
  () => diary.trash.value,
  () => {
    if (viewMode.value === 'storage') refreshStorageDetail()
  },
)

// ---- 批量操作（多选；长廊视图）----
const multiSelect = ref(false)
const selectedKeys = ref<Set<string>>(new Set())
const selCaptionText = ref('')
const selAlbumId = ref('')
function selKey(date: string, image: string): string {
  return `${date}::${image}`
}
function isSelected(date: string, image: string): boolean {
  return selectedKeys.value.has(selKey(date, image))
}
function toggleSelect(date: string, image: string) {
  const next = new Set(selectedKeys.value)
  const k = selKey(date, image)
  if (next.has(k)) next.delete(k)
  else next.add(k)
  selectedKeys.value = next
}
function clearSelection() {
  selectedKeys.value = new Set()
}
function toggleMultiSelect() {
  multiSelect.value = !multiSelect.value
  if (!multiSelect.value) clearSelection()
}
function selectAllCorridor() {
  selectedKeys.value = new Set(corridorPhotos.value.map(p => selKey(p.date, p.image)))
}
const selectedCount = computed(() => selectedKeys.value.size)
/** 选中的照片引用（date + 稳定身份 image） */
function selectedRefs(): { date: string; image: string }[] {
  return [...selectedKeys.value].map(k => {
    const i = k.indexOf('::')
    return { date: k.slice(0, i), image: k.slice(i + 2) }
  })
}
/** 按日期把选中的 image 归组 */
function selectedByDate(): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>()
  for (const r of selectedRefs()) {
    if (!m.has(r.date)) m.set(r.date, new Set())
    m.get(r.date)!.add(r.image)
  }
  return m
}
function batchDelete() {
  const refs = selectedRefs()
  if (!refs.length) return
  if (typeof window !== 'undefined' && !window.confirm(`将 ${refs.length} 张照片移入回收站，确定？`)) return
  for (const [date, imgSet] of selectedByDate()) {
    const e = diary.getByDate(date)
    if (!e) continue
    // 索引从大到小删除，避免前面删图导致后面索引漂移
    const idxs = e.images
      .map((im, i) => (imgSet.has(im) ? i : -1))
      .filter(i => i >= 0)
      .sort((a, b) => b - a)
    for (const i of idxs) diary.trashImage(date, i)
  }
  clearSelection()
}
function batchAssignAlbum() {
  const refs = selectedRefs()
  if (!refs.length) return
  // 相册归属按天（PhotoEntry 级），选中任一即把当天整组归入
  for (const date of new Set(refs.map(r => r.date))) {
    diary.setEntryAlbum(date, selAlbumId.value || null)
  }
  clearSelection()
}
function batchCaption() {
  const text = selCaptionText.value.trim()
  if (!text) return
  for (const [date, imgSet] of selectedByDate()) {
    const e = diary.getByDate(date)
    if (!e) continue
    e.images.forEach((im, i) => {
      if (imgSet.has(im)) diary.setImageCaption(date, i, text)
    })
  }
  clearSelection()
  selCaptionText.value = ''
}

// ---- 地图视图状态（照片按拍摄日期匹配地图室地点，落到本地正射地球）----
const photoMap = usePhotoMap()
photoMap.refresh()
const mapPins = photoMap.pins
const mapStats = photoMap.stats
const selectedPinId = ref<string | null>(null)
const selectedPin = computed<PhotoMapPin | null>(
  () => mapPins.value.find(p => p.placeId === selectedPinId.value) ?? null,
)

function onSelectPin(placeId: string): void {
  selectedPinId.value = selectedPinId.value === placeId ? null : placeId
}

// ---- T05 筛选栏（按需求只作用于长廊 / 按月 / 收藏册；地图 / 日历保持全量，A7）----
const photoFilter = reactive<IPhotoFilter>({ keyword: '', favoriteOnly: false })
const filterActive = computed(() => !isPhotoFilterEmpty(photoFilter))
function resetFilter() {
  photoFilter.keyword = ''
  photoFilter.dateFrom = undefined
  photoFilter.dateTo = undefined
  photoFilter.albumId = undefined
  photoFilter.tags = undefined
  photoFilter.favoriteOnly = false
}
/** 是否处于「筛选可生效」的视图 */
const filterableView = computed(
  () => viewMode.value === 'corridor' || viewMode.value === 'month' || viewMode.value === 'album',
)
/** 当前视图的候选条目（相册视图先按相册收窄） */
const filterBaseEntries = computed(() =>
  viewMode.value === 'album' && selectedAlbumId.value
    ? sortedEntries.value.filter(e => e.albumId === selectedAlbumId.value)
    : sortedEntries.value,
)
/** 筛选后的条目（筛选仅在可生效视图生效；其它视图原样返回） */
const filteredEntriesList = computed(() =>
  filterableView.value && filterActive.value
    ? filterPhotoEntries(filterBaseEntries.value, photoFilter)
    : filterBaseEntries.value,
)

// ---- T05 每日相册 / 仪式感 / 幻灯片 ----
const todayKeyStr = computed(() => getLocalDateKey())
const dailyMoments = computed(() => buildDailyMoments(diary.entries.value, todayKeyStr.value))
const ritualCue = computed(() => dailyRitualCue(diary.entries.value, todayKeyStr.value))
const tagGroups = computed(() => buildTagGroups(diary.entries.value))
const allTagCounts = computed(() => collectPhotoTags(diary.entries.value))

/** 幻灯片来源：跟随当前视图；筛选生效时优先播筛选结果（A5：不跨视图拼接） */
const slideshowSource = computed<TPhotoSlideSource>(() => {
  if (filterActive.value && filterableView.value) return 'filter'
  if (viewMode.value === 'favorites') return 'favorites'
  if (viewMode.value === 'daily') return 'daily'
  if (viewMode.value === 'album' && selectedAlbumId.value) return `album:${selectedAlbumId.value}`
  return 'corridor'
})
const slideshowSlides = computed<IPhotoSlide[]>(() =>
  buildSlideshowPlaylist(diary.entries.value, slideshowSource.value, photoFilter),
)
const slideshowOpen = ref(false)
function openSlideshow() {
  if (!slideshowSlides.value.length) {
    localError.value = '当前视图没有可放映的照片。'
    return
  }
  localError.value = null
  slideshowOpen.value = true
}

/**
 * 跨房间「完成并留影」意图：被其它房间请求时，跳到当天录入区。
 * ⚠️ 必须 `immediate: true`：Dock 的流程是「先 requestPhotoCapture() 再 router.push 跳 /anchor」，
 *    面板是在跳转**之后**才挂载的 ⇒ 若不加 immediate，watch 建立时意图已存在，回调永不触发。
 * ⚠️ 必须**取出即清除**：否则同一次请求会在面板重复挂载（切房再回）时被反复响应。
 */
watch(
  () => photoCaptureIntent.value,
  (v) => {
    if (!v) return
    consumePhotoCaptureIntent()
    viewMode.value = 'month'
    date.value = v.date
  },
  { immediate: true },
)

// 长廊：全部照片扁平画廊（相册长廊），点击开灯箱
const corridorPhotos = computed(() => {
  const out: { date: string; index: number; thumb: string; image: string; caption: string }[] = []
  for (const e of filteredEntriesList.value) {
    for (let i = 0; i < e.images.length; i++) {
      out.push({ date: e.date, index: i, thumb: e.thumbs[i] || e.images[i], image: e.images[i], caption: e.captions[i] || '' })
    }
  }
  return out
})

// 最爱：收藏照片的智能相册（A1 按图粒度：favorites?.[i] === true，逐张展开）
const favoritePhotos = computed(() => {
  const out: { date: string; index: number; thumb: string; image: string }[] = []
  for (const e of sortedEntries.value) {
    for (let i = 0; i < e.images.length; i++) {
      if (e.favorites?.[i] !== true) continue
      out.push({ date: e.date, index: i, thumb: e.thumbs[i] || e.images[i], image: e.images[i] })
    }
  }
  return out
})

// 选中相册时的月份分组（否则用全量按月）
const visibleGroups = computed(() =>
  viewMode.value === 'album' && selectedAlbumId.value
    ? groupByMonth(filteredEntriesList.value.filter(e => e.albumId === selectedAlbumId.value))
    : groupByMonth(filteredEntriesList.value),
)

// 相册卡片列表（封面优先取自定义封面，否则首张缩略图 + 数量）
// T5-4：走 visibleAlbums（开关开时已排序、已过滤隐藏），与两处下拉同一序列
const albumList = computed(() =>
  visibleAlbums.value.map(a => {
    const ents = sortedEntries.value.filter(e => e.albumId === a.id)
    const count = ents.reduce((s, e) => s + e.images.length, 0)
    let cover = ''
    // 自定义封面：coverDate + coverIndex 同时有效
    if (a.coverDate && typeof a.coverIndex === 'number') {
      const target = diary.getByDate(a.coverDate)
      const img = target?.images[a.coverIndex]
      if (img) cover = target!.thumbs[a.coverIndex] || img
    }
    // 回退：该相册首张照片
    if (!cover) {
      const first = ents[0]
      if (first) cover = first.thumbs[0] || first.images[0]
    }
    return { ...a, count, cover }
  }),
)

// 当前全屏查看的照片是否为所选相册的封面（用于切换按钮文案）
const isCurrentCover = computed(() => {
  if (viewMode.value !== 'album' || !selectedAlbumId.value) return false
  const a = albums.value.find(x => x.id === selectedAlbumId.value)
  return !!a && !!a.coverDate && typeof a.coverIndex === 'number' && a.coverDate === viewer.date && a.coverIndex === viewer.index
})
function setCurrentAsCover() {
  if (viewMode.value !== 'album' || !selectedAlbumId.value) return
  diary.setAlbumCover(selectedAlbumId.value, viewer.date, viewer.index)
}
function clearAlbumCover() {
  if (selectedAlbumId.value) diary.setAlbumCover(selectedAlbumId.value, null, null)
}
const currentAlbumName = computed(() => albums.value.find(a => a.id === selectedAlbumId.value)?.name ?? '')

function openAlbum(id: string) {
  selectedAlbumId.value = id
  renameAlbumName.value = currentAlbumName.value
}
/** T5-4 置顶开关：按钮已传当前状态，这里取反后写回（仅相册元数据） */
function toggleAlbumPin(id: string, current: boolean) {
  diary.setAlbumPinned(id, !current)
}
function createAlbum() {
  const a = diary.addAlbum(newAlbumName.value)
  if (a) {
    newAlbumName.value = ''
    selectedAlbumId.value = a.id
    renameAlbumName.value = a.name
  }
}
function renameCurrentAlbum() {
  if (selectedAlbumId.value) diary.renameAlbum(selectedAlbumId.value, renameAlbumName.value)
}
function deleteCurrentAlbum() {
  if (!selectedAlbumId.value) return
  if (typeof window !== 'undefined' && !window.confirm('删除相册会将其下照片归为「未分类」，确定？')) return
  diary.removeAlbum(selectedAlbumId.value)
  selectedAlbumId.value = null
  renameAlbumName.value = ''
}
function onAssignAlbum(entry: PhotoEntry, e: Event) {
  const val = (e.target as HTMLSelectElement).value
  diary.setEntryAlbum(entry.date, val || null)
}

// ---- 日历视图：连续记录 / 月历 / 近一年热力 / 那年今日 ----
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
const calYear = ref(Number(todayKey().slice(0, 4)))
const calMonth = ref(Number(todayKey().slice(5, 7)) - 1)

const streak = computed(() => computePhotoStreak(diary.entries.value, todayKey()))
const monthGrid = computed(() =>
  buildPhotoMonthGrid(diary.entries.value, calYear.value, calMonth.value, todayKey()),
)
const heatmapWeeks = computed(() => buildPhotoHeatmap(diary.entries.value, todayKey()))
const heatmapLabels = computed(() => heatmapMonthLabels(heatmapWeeks.value))
const onThisDay = computed(() => findPhotosOnThisDay(diary.entries.value, todayKey()))

function shiftMonth(delta: number) {
  const d = new Date(calYear.value, calMonth.value + delta, 1)
  calYear.value = d.getFullYear()
  calMonth.value = d.getMonth()
}
function gotoThisMonth() {
  const t = todayKey()
  calYear.value = Number(t.slice(0, 4))
  calMonth.value = Number(t.slice(5, 7)) - 1
}
function onDayClick(cell: PhotoDayCell) {
  if (cell.count > 0) openViewer(cell.date, 0)
}

const anchorDateSet = computed(() => new Set(props.anchorDates ?? []))
const anchorsOnDate = computed(() => (anchorDateSet.value.has(date.value) ? '有' : 0))
const recentAnchorDates = computed(() =>
  [...new Set(props.anchorDates ?? [])].sort((a, b) => b.localeCompare(a)).slice(0, 4),
)

const viewerEntry = computed(() => (viewer.open ? diary.getByDate(viewer.date) : undefined))

// ---- T5-5 照片关联（显式按钮，非自动呈现）----
const viewerLinkRef = computed<IRecordRef | null>(() => {
  const e = viewerEntry.value
  const img = e?.images[viewer.index]
  if (!e || !img) return null
  return { kind: 'photo', id: photoRecordId(e.date, buildPhotoImageKey(img)) }
})
const viewerLinkCount = computed(() => {
  linkVersion.value
  return viewerLinkRef.value ? linksOf(viewerLinkRef.value).length : 0
})
function openLinkPicker() {
  if (viewerLinkRef.value) linkPickerOpen.value = true
}
function onLinked() {
  linkVersion.value += 1
  linkPickerOpen.value = false
}

// A1 按图收藏：查看器当前这张的收藏态（diary.toggleFavorite 切换后 entries 响应式刷新）
const viewerFavorite = computed(() => viewerEntry.value?.favorites?.[viewer.index] === true)

// T06-4 照片详情：当前图的格式/体积（dataURL 静态解析）+ 所属相册名
// ⚠️ 勿与上面的 currentAlbumName（当前选中相册）混淆：这里是「这张图所属的相册」
const viewerImageMeta = computed(() => parseDataUrlMeta(viewerEntry.value?.images[viewer.index] ?? ''))
const viewerAlbumName = computed(() => {
  const e = viewerEntry.value
  if (!e || !e.albumId) return null
  return diary.albums.value.find(a => a.id === e.albumId)?.name ?? null
})

function onFiles(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files) pendingFiles.value = Array.from(input.files)
  localError.value = null
  clearPhotoDiaryMessages()
}

async function confirmUpload() {
  if (pendingFiles.value.length === 0) return
  uploading.value = true
  localError.value = null
  clearPhotoDiaryMessages()

  // 先按剩余额度裁掉多余的，避免白做 canvas 压缩
  const room = Math.max(0, remaining.value)
  const picked = pendingFiles.value.slice(0, room)
  if (picked.length < pendingFiles.value.length) {
    localError.value = `单日上限 ${PHOTO_MAX_PER_ENTRY} 张，本日还可放 ${room} 张，多余已忽略`
  }

  const fulls: string[] = []
  const thumbs: string[] = []
  let skipped = 0
  for (const f of picked) {
    try {
      // 展示图 + 缩略图，均本地 canvas 完成
      fulls.push(await fileToDownscaledDataUrl(f, PHOTO_FULL_DIM, 0.82))
      thumbs.push(await fileToDownscaledDataUrl(f, PHOTO_THUMB_DIM, 0.72))
    } catch {
      skipped++
    }
  }
  if (fulls.length > 0) {
    diary.addImages(date.value, fulls, caption.value.trim() || undefined, thumbs)
  }
  if (skipped > 0) localError.value = `${skipped} 张图片无法读取，已跳过`
  pendingFiles.value = []
  caption.value = ''
  uploading.value = false
  if (fileInput.value) fileInput.value.value = ''
}

// ---- 录音（本地 MediaRecorder，dataURL 存本地，不上云；对标 Day One 语音日记）----
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(new Error('读取录音失败'))
    r.readAsDataURL(blob)
  })
}
function startRecTimer(): void {
  stopRecTimer()
  recTimer.value = window.setInterval(() => { recSeconds.value += 1 }, 1000)
}
function stopRecTimer(): void {
  if (recTimer.value !== null) {
    clearInterval(recTimer.value)
    recTimer.value = null
  }
}
// 卸载兜底：录音进行中离开组件时，计时器本会一直跑到页面关闭。
// 录音函数自身在 stopRecTimer 之外（用户主动停止）已覆盖，此处只补组件级清理。
onUnmounted(stopRecTimer)
async function startRecording(): Promise<void> {
  if (!audioSupported.value) {
    localError.value = '当前环境不支持录音（需在 HTTPS 或桌面端）。'
    return
  }
  try {
    const stream = await navigator.mediaDevices!.getUserMedia({ audio: true })
    const MR = (window as any).MediaRecorder
    const mime = MR.isTypeSupported?.('audio/webm') ? 'audio/webm' : (MR.isTypeSupported?.('audio/mp4') ? 'audio/mp4' : '')
    const rec: any = new MR(mime ? { mimeType: mime } : undefined)
    audioChunks.value = []
    rec.ondataavailable = (e: any) => { if (e.data && e.data.size > 0) audioChunks.value.push(e.data) }
    rec.onstop = async () => {
      const blob = new Blob(audioChunks.value as BlobPart[], { type: mime || 'audio/webm' })
      try {
        const url = await blobToDataUrl(blob)
        diary.addAudio(date.value, url)
      } catch {
        localError.value = '录音保存失败'
      }
      stopRecTimer()
      recording.value = false
      mediaRecorder.value = null
      stream.getTracks().forEach(t => t.stop())
    }
    rec.start()
    mediaRecorder.value = rec
    recording.value = true
    recSeconds.value = 0
    startRecTimer()
  } catch (err: any) {
    recording.value = false
    localError.value = err?.name === 'NotAllowedError' ? '麦克风权限被拒绝，无法录音。' : '无法启动录音。'
  }
}
function stopRecording(): void {
  mediaRecorder.value?.stop()
}
function removeAudioDay(d: string): void {
  diary.removeAudio(d)
}

// ---- 拖拽排序（桌面）；移动端可用全屏浮层的「前移 / 后移」 ----
function onDragStart(d: string, i: number) {
  drag.date = d
  drag.from = i
}
function onDragOver(d: string, i: number) {
  if (drag.date === d) drag.over = i
}
function onDrop(d: string, i: number) {
  if (drag.date === d && drag.from >= 0 && drag.from !== i) diary.moveImage(d, drag.from, i)
  onDragEnd()
}
function onDragEnd() {
  drag.date = ''
  drag.from = -1
  drag.over = -1
}

// ---- 全屏查看 ----
function openViewer(d: string, i: number) {
  viewer.date = d
  viewer.index = i
  viewer.open = true
  resetViewerZoom()
}
function closeViewer() {
  viewer.open = false
  viewerDetailOpen.value = false
  linkPickerOpen.value = false
  resetViewerZoom()
}

// ---- T06-1 查看器缩放 + 滑动手势（对标苹果照片 / Google Photos）----
// 规格：双击 1x↔2.5x（原点=双击点）；滚轮缩放（原点=光标，1–4x 钳制）；
// 双指 pinch 缩放（原点=两指中点）；1x 时单指/鼠标横拖切图（跟手平移 + 阈值 80px）；
// scale>1 时拖拽 = pan 看图且禁切图； Esc/切图/关闭 ⇒ 复位。
const viewerZoom = reactive({ scale: 1, tx: 0, ty: 0 })
const ZOOM_MIN = 1
const ZOOM_MAX = 4
const ZOOM_DBL = 2.5
const SWIPE_THRESHOLD = 80
const viewerImgStyle = computed(() => ({
  transform: `translate(${viewerZoom.tx}px, ${viewerZoom.ty}px) scale(${viewerZoom.scale})`,
}))
function resetViewerZoom() {
  viewerZoom.scale = 1
  viewerZoom.tx = 0
  viewerZoom.ty = 0
}
function clampZoom(s: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, s))
}
/** 以 (ox, oy)（相对 stage 的坐标）为原点缩放到 next，保持该点下的图像内容不动 */
function zoomAt(ox: number, oy: number, next: number) {
  const stage = stageEl.value
  const w = stage?.clientWidth ?? 1
  const h = stage?.clientHeight ?? 1
  const prev = viewerZoom.scale
  const k = next / prev
  // 原点相对 stage 中心的偏移量随缩放等比放大
  viewerZoom.tx = (viewerZoom.tx + (ox - w / 2)) * k - (ox - w / 2)
  viewerZoom.ty = (viewerZoom.ty + (oy - h / 2)) * k - (oy - h / 2)
  viewerZoom.scale = next
}
const stageEl = ref<HTMLElement | null>(null)
/** 全屏查看器容器（role="dialog"）：打开时接收焦点，Esc 才能关闭 */
const viewerEl = ref<HTMLElement | null>(null)
let viewerOpener: HTMLElement | null = null
/**
 * 打开全屏查看器 ⇒ 焦点移入对话框；关闭 ⇒ 焦点还给触发元素。
 * 修复键盘陷阱：此前查看器只有「点图 / 点背景」能关闭，键盘用户进入后无法退出
 * （工具栏虽有上一张/下一张，但无关闭路径）。flush:'post' 保证 DOM 已更新，
 * 此时 document.activeElement 仍是触发元素，正好记作还焦点目标。
 */
watch(
  () => viewer.open,
  (open) => {
    if (open) {
      viewerOpener = (document.activeElement as HTMLElement) || null
      viewerEl.value?.focus()
    } else if (viewerOpener) {
      viewerOpener.focus()
      viewerOpener = null
    }
  },
  { flush: 'post' }
)

/**
 * Esc 行为（对齐 T06-1 规格「Esc/切图/关闭 ⇒ 复位」）：
 * 有缩放时 Esc 先复位缩放；未缩放时关闭全屏查看器。
 * 此前规格注释写了「Esc 复位」，但组件并无任何 Esc 处理 ⇒ 规格与实现不一致。
 */
function onViewerEsc() {
  if (viewerZoom.scale > 1.01) {
    resetViewerZoom()
    return
  }
  closeViewer()
}
function onViewerWheel(e: WheelEvent) {
  const stage = stageEl.value
  if (!stage) return
  const r = stage.getBoundingClientRect()
  const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
  zoomAt(e.clientX - r.left, e.clientY - r.top, clampZoom(viewerZoom.scale * factor))
}
function onViewerDblClick(e: MouseEvent) {
  const stage = stageEl.value
  if (!stage) return
  const r = stage.getBoundingClientRect()
  if (viewerZoom.scale > 1.01) resetViewerZoom()
  else zoomAt(e.clientX - r.left, e.clientY - r.top, ZOOM_DBL)
}

// pointer 统一鼠标 / 触摸 / 笔：单点横拖=切图或 pan，双指=pinch
const pointers = new Map<number, { x: number; y: number }>()
let pinchDist = 0
let dragMoved = false
let swipeDraftX = 0
function onViewerPointerDown(e: PointerEvent) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  dragMoved = false
  swipeDraftX = 0
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y)
  }
}
function onViewerPointerMove(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return
  const prev = pointers.get(e.pointerId)!
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  const dx = e.clientX - prev.x
  const dy = e.clientY - prev.y
  if (Math.abs(dx) + Math.abs(dy) > 2) dragMoved = true
  if (pointers.size >= 2) {
    // 双指 pinch：距离比 ⇒ 缩放；中点固定为原点
    const [a, b] = [...pointers.values()]
    const dist = Math.hypot(a.x - b.x, a.y - b.y)
    const stage = stageEl.value
    if (stage && pinchDist > 0 && dist > 0) {
      const r = stage.getBoundingClientRect()
      zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, clampZoom(viewerZoom.scale * (dist / pinchDist)))
    }
    pinchDist = dist
    swipeDraftX = 0
    return
  }
  if (viewerZoom.scale > 1.01) {
    // 缩放态：拖拽 = pan
    viewerZoom.tx += dx
    viewerZoom.ty += dy
  } else {
    // 1x 态：横向跟手（松手达阈值才切图；纵向不管，避免与系统手势打架）
    swipeDraftX += dx
  }
}
function onViewerPointerUp(e: PointerEvent) {
  pointers.delete(e.pointerId)
  if (pointers.size < 2) pinchDist = 0
  if (pointers.size === 0 && viewerZoom.scale <= 1.01 && Math.abs(swipeDraftX) >= SWIPE_THRESHOLD) {
    step(swipeDraftX < 0 ? 1 : -1)
  }
  swipeDraftX = 0
}
/** stage 单击：吞掉拖拽后的合成 click（防误关闭），其余交给关闭；stop 防冒泡到 .pd-viewer 的关闭 */
function onStageClick(e: MouseEvent) {
  e.stopPropagation()
  if (dragMoved) {
    dragMoved = false
    return
  }
  closeViewer()
}

/** 把当前查看的照片收入手札（不直接写锚点，交由宿主按时写入） */
function sendToJournal(d: string, i: number) {
  emit('send-to-journal', { date: d, index: i })
}
function step(delta: number) {
  const total = viewerEntry.value?.images.length ?? 0
  if (total < 2) return
  viewer.index = (viewer.index + delta + total) % total
  resetViewerZoom()
}
function shift(delta: number) {
  const to = viewer.index + delta
  if (diary.moveImage(viewer.date, viewer.index, to)) viewer.index = to
}
function removeCurrent() {
  const total = viewerEntry.value?.images.length ?? 0
  diary.trashImage(viewer.date, viewer.index)
  const left = total - 1
  if (left <= 0) closeViewer()
  else viewer.index = Math.min(viewer.index, left - 1)
}
function toggleViewerFavorite() {
  diary.toggleFavorite(viewer.date, viewer.index)
}
function onViewerCaption(e: Event) {
  const input = e.target as HTMLInputElement
  diary.setImageCaption(viewer.date, viewer.index, input.value)
}

function removeImage(d: string, index: number) {
  diary.trashImage(d, index)
}

// ---- 整条（按日）日记说明：编辑孤儿 API setEntryCaption ----
const editingCaptionId = ref<string | null>(null)
const editCaptionText = ref('')
function startEditCaption(entry: PhotoEntry) {
  editingCaptionId.value = entry.id
  editCaptionText.value = entry.caption ?? ''
}
function saveCaption(entry: PhotoEntry) {
  diary.setEntryCaption(entry.date, editCaptionText.value)
  editingCaptionId.value = null
  editCaptionText.value = ''
}
function cancelEditCaption() {
  editingCaptionId.value = null
  editCaptionText.value = ''
}

// ---- 整日删除：孤儿 API removeEntry ----
function removeDay(entry: PhotoEntry) {
  diary.trashEntry(entry.id)
}

function exportBackup() {
  const json = diary.exportJson()
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `photo-diary-backup-${todayKey()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function pickImport() {
  importInput.value?.click()
}

// ---- T04 导出（zip + 打印 PDF）：全部本地完成，不触云（§8.1-5）----
/** 把数据层条目映射为导出层结构化条目（本面板负责桥接，导出模块不感知数据层） */
function gatherEntries(albumId?: string | null): IExportEntry[] {
  const list = albumId ? diary.entries.value.filter(e => e.albumId === albumId) : diary.entries.value
  return list.map(e => ({
    date: e.date,
    images: e.images,
    captions: e.captions,
    tags: e.tags,
    edits: e.edits,
    favorites: e.favorites,
    caption: e.caption,
  }))
}

/** 导出整组（或某相册）为 zip 并下载 */
async function onExportZip(albumId?: string | null) {
  try {
    const blob = await buildAlbumZip(gatherEntries(albumId))
    const tag = albumId ? 'album' : 'full'
    downloadBlob(blob, `heartflow-photos-${getLocalDateKey()}-${tag}.zip`)
  } catch {
    localError.value = '导出 zip 失败，请稍后重试。'
  }
}

/** 生成自包含打印 HTML 并唤起打印窗口；被拦截则降级提示 */
async function onExportPdf(albumId?: string | null) {
  const html = buildPrintHtml(gatherEntries(albumId))
  const ok = openPrintWindow(html)
  if (!ok) localError.value = '打印窗口被浏览器拦截，请允许弹出窗口后重试。'
}

/** 查看器「导出此张」：只导出当前这一张 */
async function onExportSingle(date: string, index: number) {
  const e = diary.getByDate(date)
  if (!e || !e.images[index]) return
  try {
    const single: IExportEntry[] = [
      {
        date: e.date,
        images: [e.images[index]],
        captions: [e.captions[index] ?? ''],
        tags: [e.tags[index] ?? []],
        edits: [e.edits[index] ?? null],
        favorites: [e.favorites?.[index] === true],
        caption: e.caption,
      },
    ]
    const blob = await buildAlbumZip(single)
    downloadBlob(blob, `heartflow-photo-${e.date}-${String(index + 1).padStart(2, '0')}.zip`)
  } catch {
    localError.value = '导出此张失败，请稍后重试。'
  }
}

async function onImport(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  localError.value = null
  clearPhotoDiaryMessages()
  try {
    const text = await file.text()
    const r = diary.importJson(text)
    if (r.error) localError.value = r.error
    else if (r.added === 0) localError.value = '没有新的条目可导入'
  } catch {
    localError.value = '备份文件读取失败'
  }
  input.value = ''
}
</script>

<style scoped>
.pd-panel {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  margin: var(--hf-s-md) 0;
}
.pd-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.pd-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
}
.pd-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
}
.pd-block { margin-bottom: var(--hf-s-md); }
.pd-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-bottom: var(--hf-s-sm);
}
.pd-tip {
  font-size: var(--hf-f-xs);
  color: #6d7a90;
}
.pd-stats {
  display: flex;
  gap: var(--hf-s-sm);
}
.pd-stat {
  flex: 1;
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-5);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm);
  text-align: center;
}
.pd-stat-num {
  display: block;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.pd-stat-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-top: var(--hf-s-xxs);
}
.pd-upload-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pd-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: rgba(20, 26, 38, 0.6);
  color: #c6d0e0;
  font-size: var(--hf-f-sm);
}
.pd-date { width: 150px; }
.pd-caption { width: 100%; margin-bottom: var(--hf-s-sm); box-sizing: border-box; }
.pd-file {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: #8a97ad;
}
.pd-anchor-hint {
  font-size: var(--hf-f-xs);
  color: #8a97ad;
  margin: 0 0 var(--hf-s-sm);
}
.pd-anchor-hint b { color: #9fc4e8; }
.pd-date-chip {
  margin-left: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(140, 170, 220, 0.35);
  background: transparent;
  color: #9fc4e8;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.pd-date-chip.active {
  background: rgba(120, 150, 200, 0.25);
  color: #dce4f0;
}
.pd-backup {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}
.pd-backup-sep {
  width: 1px;
  align-self: stretch;
  background: rgba(140, 160, 190, 0.18);
  margin: 0 var(--hf-s-xxs);
}
.pd-backup .pd-file { display: none; }
.pd-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: #aab6c9;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.pd-btn-primary {
  background: rgba(120, 150, 200, 0.2);
  border-color: rgba(140, 170, 220, 0.5);
  color: #dce4f0;
}
.pd-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.pd-danger { color: #ff9b8a; border-color: rgba(255, 155, 138, 0.35); }
.pd-pending {
  font-size: var(--hf-f-xs);
  color: #9fc4e8;
  margin: var(--hf-s-xs) 0 0;
}
.pd-notice {
  font-size: var(--hf-f-xs);
  color: #f0c040;
  margin: var(--hf-s-xs) 0 0;
}
.pd-error {
  font-size: var(--hf-f-xs);
  color: #ff9b8a;
  margin: var(--hf-s-xs) 0 0;
}
.pd-record-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pd-rec-stop {
  background: rgba(196, 106, 90, 0.18);
  border-color: rgba(196, 106, 90, 0.5);
  color: #e89a8a;
}
.pd-entry-audio-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-xs) 0 0;
  flex-wrap: wrap;
}
.pd-entry-audio {
  height: 34px;
  max-width: 260px;
}
.pd-entry {
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-5);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
}
.pd-month {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: #9fc4e8;
  margin: var(--hf-s-md) 0 var(--hf-s-xs);
  padding-bottom: var(--hf-s-xs);
  border-bottom: 1px solid rgba(140, 160, 190, 0.12);
  letter-spacing: 0.5px;
}
.pd-month:first-child { margin-top: 0; }
.pd-entry-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-xs);
}
.pd-entry-actions {
  display: flex;
  gap: var(--hf-s-xs);
  margin-left: auto;
}
.pd-mini {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.pd-ghost {
  background: transparent;
  color: #8a97ad;
  border-color: rgba(140, 160, 190, 0.18);
}
.pd-entry-cap-edit {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
  margin: 0 0 var(--hf-s-sm);
}
.pd-entry-cap-edit .pd-caption { margin-bottom: 0; }
.pd-entry-date {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #9fc4e8;
}
.pd-entry-count {
  font-size: var(--hf-f-xs);
  color: #7a879c;
}
.pd-entry-caption {
  font-size: var(--hf-f-xs);
  color: #aab6c9;
  margin: 0 0 var(--hf-s-sm);
}
.pd-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
  gap: var(--hf-s-sm);
}
.pd-img-wrap {
  position: relative;
  border-radius: var(--hf-r-sm);
  overflow: hidden;
  background: rgba(255, 255, 255, 0.03);
  cursor: grab;
}
.pd-img-wrap.is-dragging { opacity: 0.45; }
.pd-img-wrap.is-drop-target { outline: 2px solid rgba(140, 190, 255, 0.8); outline-offset: -2px; }
.pd-img {
  width: 100%;
  height: 90px;
  object-fit: cover;
  display: block;
  cursor: zoom-in;
}
.pd-img-order {
  position: absolute;
  left: var(--hf-s-xs);
  bottom: var(--hf-s-xs);
  min-width: 16px;
  padding: 0 var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(0, 0, 0, 0.55);
  color: #e6ecf6;
  font-size: var(--hf-f-micro);
  text-align: center;
}
.pd-img-caption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  margin: 0;
  padding: var(--hf-s-xxs) var(--hf-s-xs) var(--hf-s-xxs) var(--hf-s-2xl);
  font-size: var(--hf-f-micro);
  color: #e6ecf6;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.72), transparent);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
}
.pd-img-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;

  position: absolute;
  top: var(--hf-s-xs);
  right: var(--hf-s-xs);
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: var(--hf-overlay-black-13);
  color: var(--hf-white);
  font-size: var(--hf-f-base);
  line-height: 1;
  cursor: pointer;

  min-height: 24px;
  min-width: 24px;
}
.pd-hint {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  margin: var(--hf-s-sm) 0 0;
}
.pd-viewer {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-overlay) + 1000);
  background: rgba(8, 10, 14, 0.92);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-2xl);
  /* 移动端避让系统栏，桌面 env=0 渲染不变 */
  padding-top: calc(24px + env(safe-area-inset-top, 0px));
  padding-bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  transition: padding-right var(--hf-duration-sm) var(--hf-ease-base);
}
/* T06-4：详情抽屉打开时把查看器内容区让出右侧空间，避免工具条「关闭」/说明输入框被抽屉盖住。
   ⚠️ 抽屉是 position:absolute right:0，其包含块是 .pd-viewer 的 padding box，
   给 .pd-viewer 加 padding-right 只收缩内容区（工具条/画面），抽屉仍贴右，二者不再重叠。 */
.pd-viewer.has-detail {
  padding-right: min(380px, 92vw);
}
/* 窄屏（≤640px）：抽屉改为全屏接管（见 PhotoDetailPanel.vue），
   此时再让出右侧空间会把画面/工具条压成 ~40px 残条 ⇒ 取消右侧让位。
   ⚠️ 全屏接管后抽屉（z = var(--hf-z-local) - 5）会盖住工具条 ⇒ 把工具条提到抽屉之上；
   .pd-btn 本身 background: transparent，浮在详情正文上不可辨识 ⇒ 补与查看器同色底衬。 */
@media (max-width: 640px) {
  .pd-viewer.has-detail {
    padding-right: 0;
  }
  .pd-viewer.has-detail .pd-viewer-bar {
    position: relative;
    z-index: var(--hf-z-local);
    padding: var(--hf-s-xs);
    border-radius: var(--hf-r-sm);
    background: rgba(8, 10, 14, 0.92);
  }
}
.pd-viewer-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  width: 100%;
  min-height: 0;
  touch-action: none;
  overflow: hidden;
  cursor: grab;
}
.pd-viewer-stage:active {
  cursor: grabbing;
}
.pd-viewer-zoom-badge {
  position: absolute;
  top: var(--hf-s-sm);
  right: var(--hf-s-sm);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--hf-f-muted, #9a958e);
  background: rgba(0, 0, 0, 0.45);
  border-radius: var(--hf-r-pill);
  pointer-events: none;
}
.pd-viewer-img {
  max-width: min(92vw, 1100px);
  max-height: 68vh;
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(255, 255, 255, 0.16);
  object-fit: contain;
  will-change: transform;
}
.pd-viewer-bar {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  justify-content: center;
  color: #c6d0e0;
  font-size: var(--hf-f-sm);
}
.pd-viewer-idx { color: #7a879c; }
/* T5-5 关联：显式按钮 + 关联数（轻量提示，不改变默认呈现） */
.pd-link {
  border-color: rgba(140, 190, 255, 0.45);
  color: #9fc4e8;
}
.pd-viewer-link-count {
  font-size: var(--hf-f-xs);
  color: #8fc4ff;
  white-space: nowrap;
}
.pd-link-picker-wrap {
  max-width: min(92vw, calc(var(--hf-s-2xl) * 16));
  width: 100%;
}
.pd-viewer-cap-row { width: min(92vw, 720px); }
.pd-viewer-cap-input { width: 100%; box-sizing: border-box; }

.pd-mode-bar {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.pd-mode {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: #aab6c9;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.pd-mode.active {
  background: rgba(120, 150, 200, 0.22);
  border-color: rgba(140, 170, 220, 0.5);
  color: #dce4f0;
}
.pd-corridor {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: var(--hf-s-xs);
}
.pd-corridor-item {
  position: relative;
  border-radius: var(--hf-r-sm);
  overflow: hidden;
  cursor: zoom-in;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--hf-overlay-white-6);
}
.pd-corridor-item .pd-img {
  height: 84px;
}
.pd-corridor-bar {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-xs);
}
.pd-corridor-bar .pd-btn.is-active {
  background: rgba(140, 190, 255, 0.18);
  border-color: rgba(140, 190, 255, 0.5);
}
.pd-sel-toolbar {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  padding: var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: rgba(140, 190, 255, 0.08);
  border: 1px solid rgba(140, 190, 255, 0.25);
  margin-bottom: var(--hf-s-xs);
}
.pd-corridor-item.is-selected {
  outline: 2px solid rgba(140, 190, 255, 0.9);
  outline-offset: -2px;
  cursor: pointer;
}
.pd-sel-badge {
  position: absolute;
  top: var(--hf-s-xs);
  right: var(--hf-s-xs);
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.25);
  color: #8fc4ff;
  font-size: var(--hf-f-micro);
}
.pd-corridor-item.is-selected .pd-sel-badge {
  background: #8fc4ff;
  color: #0d1220;
  border-color: #8fc4ff;
}
.pd-fav-on {
  color: #ffd479;
  border-color: rgba(255, 212, 121, 0.6);
  background: rgba(255, 212, 121, 0.14);
}
.pd-album-select {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: rgba(20, 26, 38, 0.6);
  color: #c6d0e0;
  font-size: var(--hf-f-xs);
  max-width: 120px;
}
.pd-album-new {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.pd-album-new .pd-caption { margin-bottom: 0; }
.pd-album-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: var(--hf-s-sm);
}
.pd-album-card {
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-5);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  border-radius: var(--hf-r-md);
  overflow: hidden;
  cursor: pointer;
}
.pd-album-cover {
  position: relative;
  width: 100%;
  height: 96px;
  background: rgba(255, 255, 255, 0.03);
  display: flex;
  align-items: center;
  justify-content: center;
}
.pd-album-cover .pd-img {
  width: 100%;
  height: 96px;
}
.pd-album-cover-empty {
  font-size: var(--hf-f-2xl);
  opacity: 0.5;
}
.pd-album-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--hf-s-sm) var(--hf-s-sm);
}
.pd-album-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pd-album-count {
  font-size: var(--hf-f-xs);
  color: #7a879c;
  margin-left: var(--hf-s-xs);
}
/* T5-4 自定义排序操作条：紧凑一行，.stop 防止误触发卡片打开 */
.pd-album-order {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  flex-wrap: wrap;
  padding: 0 var(--hf-s-sm) var(--hf-s-sm);
}
.pd-album-order .pd-btn { padding: var(--hf-s-xxs) var(--hf-s-xs); font-size: var(--hf-f-micro); }
.pd-album-order .pd-btn.is-on { color: var(--accent); border-color: var(--accent); }
.pd-album-hidden {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  margin-top: var(--hf-s-sm);
}
.pd-album-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-sm);
}
.pd-album-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
}
.pd-album-rename-input {
  width: 140px;
  margin-bottom: 0;
}
.pd-cover {
  background: rgba(240, 200, 80, 0.18);
  border-color: rgba(240, 200, 80, 0.5);
  color: #f0d27a;
}
.pd-cover-clear {
  background: rgba(140, 160, 190, 0.16);
  border-color: rgba(140, 160, 190, 0.4);
  color: #aab6c9;
}

/* ---- 日历视图（连续记录 / 月历 / 热力 / 那年今日） ---- */
.pd-streak {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.pd-streak-item {
  flex: 1;
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-5);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm);
  text-align: center;
}
.pd-streak-num {
  display: block;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: #9fc4e8;
}
.pd-streak-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: #8a97ad;
  margin-top: var(--hf-s-xxs);
}
.pd-cal-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.pd-cal-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
  min-width: 96px;
  text-align: center;
}
.pd-cal-weekdays,
.pd-cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--hf-s-xs);
}
.pd-cal-weekdays { margin-bottom: var(--hf-s-xs); }
.pd-cal-weekdays span {
  text-align: center;
  font-size: var(--hf-f-xs);
  color: #7a879c;
}
.pd-cal-cell {
  position: relative;
  aspect-ratio: 1;
  padding: 0;
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-4);
  background: rgba(255, 255, 255, 0.03);
  overflow: hidden;
  cursor: default;
}
.pd-cal-cell.is-out { opacity: 0.35; }
.pd-cal-cell.has-photo { cursor: zoom-in; border-color: rgba(140, 170, 220, 0.35); }
.pd-cal-cell.is-today { outline: 1px solid rgba(159, 196, 232, 0.7); outline-offset: -1px; }
.pd-cal-day {
  position: absolute;
  top: var(--hf-s-xxs);
  left: var(--hf-s-xs);
  z-index: calc(var(--hf-z-raised) + 1);
  font-size: var(--hf-f-micro);
  color: #c6d0e0;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
}
.pd-cal-thumb {
  width: 100%;
  height: 100%;
}
.pd-cal-count {
  position: absolute;
  right: 3px;
  bottom: 3px;
  z-index: calc(var(--hf-z-raised) + 1);
  min-width: 14px;
  padding: 0 var(--hf-s-xxs);
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-black-13);
  color: #e6ecf6;
  font-size: var(--hf-f-micro);
  text-align: center;
}
.pd-cal-tip { margin-top: var(--hf-s-sm); }
.pd-heat-block { margin-top: var(--hf-s-md); }
.pd-heat-wrap { overflow-x: auto; padding-bottom: var(--hf-s-xs); }
.pd-heat-labels {
  position: relative;
  height: 14px;
}
.pd-heat-month {
  position: absolute;
  top: 0;
  font-size: var(--hf-f-micro);
  color: #7a879c;
}
.pd-heat-grid {
  display: flex;
  gap: var(--hf-s-xxs);
}
.pd-heat-col {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.pd-heat-cell {
  display: block;
  width: 11px;
  height: 11px;
  border-radius: var(--hf-r-hair);
}
.pd-heat-cell.lv-0 { background: var(--hf-overlay-white-3); }
.pd-heat-cell.lv-1 { background: rgba(120, 150, 200, 0.3); }
.pd-heat-cell.lv-2 { background: rgba(120, 150, 200, 0.5); }
.pd-heat-cell.lv-3 { background: rgba(140, 175, 225, 0.7); }
.pd-heat-cell.lv-4 { background: rgba(159, 196, 232, 0.95); }
.pd-heat-cell.future { opacity: 0.25; }
.pd-heat-legend {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-micro);
  color: #7a879c;
}
.pd-heat-legend .pd-heat-cell { width: 12px; height: 12px; }
.pd-otd { margin-top: var(--hf-s-md); }
.pd-otd-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: var(--hf-s-sm);
}
.pd-otd-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-6);
  background: var(--hf-overlay-white-2);
  color: #aab6c9;
  font-size: var(--hf-f-xs);
  text-align: left;
  cursor: zoom-in;
}
.pd-otd-thumb {
  width: 100%;
  height: 72px;
}
.pd-otd-meta { color: #9fc4e8; }
.pd-otd-cap {
  color: #8a97ad;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pd-map {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.pd-map-detail {
  border: 1px solid var(--hf-overlay-white-5);
  background: rgba(255, 255, 255, 0.03);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm);
}
.pd-map-detail-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.pd-map-detail-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
}
.pd-map-detail-meta {
  font-size: var(--hf-f-xs);
  color: #8a97ad;
}
.pd-map-strip {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}
.pd-map-thumb {
  padding: 0;
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: none;
  cursor: pointer;
  overflow: hidden;
  width: 72px;
  height: 72px;
}
.pd-map-thumb .pd-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

@media (max-width: 640px) {
  .pd-upload-row { gap: var(--hf-s-xs); }
  .pd-date { width: 130px; }
  .pd-viewer-img { max-height: 52vh; }
  .pd-viewer-bar { gap: var(--hf-s-xs); font-size: var(--hf-f-xs); }
}

/* ---- T05 筛选栏 ---- */
.pd-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.pd-filter .pd-input {
  width: auto;
  min-width: calc(var(--hf-s-2xl) * 3);
}
.pd-filter-fav {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  font-size: var(--hf-f-sm);
  color: var(--hf-f-muted, #9a958e);
}

/* ---- T05 标签视图 ---- */
.pd-tags {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.pd-tag-groups {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.pd-tag-group {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pd-tag-chip {
  align-self: flex-start;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  border-radius: var(--hf-r-pill);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.pd-tag-chip small {
  margin-left: var(--hf-s-xxs);
  color: var(--hf-f-muted, #9a958e);
}
.pd-tag-chip:hover {
  border-color: rgba(140, 170, 220, 0.5);
}
.pd-tag-chip-on {
  border-color: rgba(140, 170, 220, 0.5);
  background: rgba(120, 150, 200, 0.18);
}
.pd-tag-slides {
  gap: var(--hf-s-xs);
}

/* ---- T05 查看器内按图标签 ---- */
.pd-viewer-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-xs);
}
.pd-viewer-tag-input {
  width: calc(var(--hf-s-2xl) * 4);
}

/* W2 第九批-A：浅底主题对比度收编（深底渲染逐字节不变）
   真值背景：统计格区 rgb(145,143,145) ⇒ 取最深墨 5.33:1；
   块标签/提示区 rgb(121,121,126) 属「中间灰」，深墨 4.03:1、恒白 4.33:1，
   两者均受容器亮度所限到不了 4.5 ⇒ 取不会在浅色区反而变差的深墨（与页面其余深字一致）。 */
[data-bg="light"] .pd-panel-sub { color: rgb(var(--hf-ink-white-rgb)); } /* 面板副标题：2.67 → 5.33:1 */
[data-bg="light"] .pd-stat-num { color: rgb(var(--hf-ink-white-rgb)); } /* 统计数字：1.07 → 5.33:1 */
[data-bg="light"] .pd-stat-label { color: rgb(var(--hf-ink-white-rgb)); } /* 统计标签：2.47 → 5.33:1 */
[data-bg="light"] .pd-block-label { color: rgb(var(--hf-ink-white-rgb)); } /* 块标签（中间灰底）：1.46 → 4.03:1 */
[data-bg="light"] .pd-hint { color: rgb(var(--hf-ink-white-rgb)); } /* 提示（中间灰底）：1.19 → 4.03:1 */
[data-bg="light"] .pd-btn { color: rgba(62, 52, 40, 0.9); } /* 浅灰蓝按钮落在页面浅底 1.85 → 8.2 */
</style>
