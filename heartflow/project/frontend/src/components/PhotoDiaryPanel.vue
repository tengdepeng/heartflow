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
import { computed, reactive, ref, onUnmounted } from 'vue'
import {
  usePhotoDiary,
  todayKey,
  photoDiaryError,
  photoDiaryNotice,
  PHOTO_FULL_DIM,
  PHOTO_MAX_PER_ENTRY,
} from '../modules/anchor/photo-diary'
import { usePhotoDiaryBatch } from '../modules/anchor/use-photo-diary-batch'
import { usePhotoDiaryViewerGesture } from '../modules/anchor/use-photo-diary-viewer-gesture'
import { usePhotoDiaryRecording } from '../modules/anchor/use-photo-diary-recording'
import { usePhotoDiaryTransfer } from '../modules/anchor/use-photo-diary-transfer'
import { usePhotoDiaryAlbums } from '../modules/anchor/use-photo-diary-albums'
import { usePhotoDiaryCalendar } from '../modules/anchor/use-photo-diary-calendar'
import { usePhotoDiaryStorage } from '../modules/anchor/use-photo-diary-storage'
import { usePhotoDiaryUpload } from '../modules/anchor/use-photo-diary-upload'
import { usePhotoDiaryMap } from '../modules/anchor/use-photo-diary-map'
import { usePhotoDiaryDrag } from '../modules/anchor/use-photo-diary-drag'
import { usePhotoDiaryEditor } from '../modules/anchor/use-photo-diary-editor'
import { usePhotoDiaryFilter } from '../modules/anchor/use-photo-diary-filter'
import { usePhotoDiaryHighlights } from '../modules/anchor/use-photo-diary-highlights'
import { usePhotoDiaryViewerDetail } from '../modules/anchor/use-photo-diary-viewer-detail'
import { usePhotoDiaryViewerOps } from '../modules/anchor/use-photo-diary-viewer-ops'
import { usePhotoDiaryEntryCaption } from '../modules/anchor/use-photo-diary-entry-caption'
import { usePhotoDiaryCaptureIntent } from '../modules/anchor/use-photo-diary-capture-intent'
import { usePhotoDiaryLists } from '../modules/anchor/use-photo-diary-lists'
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
  pendingFiles,
  uploading,
  remaining,
  onFiles,
  confirmUpload,
} = usePhotoDiaryUpload({
  diary,
  getDate: () => date.value,
  getCaption: () => caption.value,
  clearCaption: () => { caption.value = '' },
  setError: (msg) => { localError.value = msg },
})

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
const { editor, editorEdit, editorImage, openEditor, onEdit } = usePhotoDiaryEditor(diary)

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
const viewMode = ref<'corridor' | 'month' | 'calendar' | 'map' | 'album' | 'trash' | 'favorites' | 'tags' | 'daily' | 'stats' | 'dupes' | 'storage'>('month')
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
  restoreTrash,
  purgeTrash,
  emptyTrashAll,
  onPurgeDuplicates,
  photoUsage,
  storageDetail,
  refreshStorageDetail,
} = usePhotoDiaryStorage({ diary, getViewMode: () => viewMode.value })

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

</script>

<style scoped src="./PhotoDiaryPanel.css"></style>
