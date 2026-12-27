<template>
  <section
    class="ird-panel"
    :class="{ 'is-fullscreen': fullscreen }"
    :style="themeVars"
    aria-label="沉浸阅读器"
    @keydown="onKeydown"
  >
    <!-- 顶栏：只留读书必须的东西（返回 / 书名·章名 / 目录 / 书签 / Aa / 听书） -->
    <header class="ird-bar">
      <button type="button" class="ird-back" data-test="reader-back" title="返回书架" @click="emit('exit')">
        <span class="ird-back-arrow" aria-hidden="true">‹</span><span class="ird-back-text">书架</span>
      </button>
      <div class="ird-bar-title">
        <span class="ird-title">{{ title }}</span>
        <span class="ird-chapter">{{ currentChapterTitle }}</span>
      </div>
      <div class="ird-bar-tools">
        <span class="ird-clock" title="当前时间">{{ clockLabel }}</span>
        <span class="ird-remain">{{ remainingLabel }}</span>
        <span v-if="batteryLabel" class="ird-battery" title="设备电量">{{ batteryLabel }}</span>
        <button type="button" class="ird-icon-btn" data-test="toc-toggle" title="目录" @click="toggleToc">目录</button>
        <button
          v-if="bookId"
          type="button"
          class="ird-icon-btn ird-bookmark-btn"
          :class="{ active: bookmarkOpen || currentBookmarked }"
          data-test="bookmark-toggle"
          :title="bookmarkHint"
          @click="toggleBookmarkPanel"
        >书签</button>
        <button type="button" class="ird-icon-btn" data-test="audio-toggle" title="听书" @click="emit('audio')">听书</button>
        <button
          type="button"
          class="ird-icon-btn ird-aa-btn"
          :class="{ active: settingsOpen }"
          data-test="settings-toggle"
          title="排版与阅读设置"
          @click="settingsOpen = !settingsOpen"
        >Aa</button>
      </div>
    </header>

    <!-- 目录抽屉 -->
    <div v-if="tocOpen" class="ird-toc-backdrop" @click.self="tocOpen = false">
      <aside class="ird-toc-drawer" data-test="toc-panel" aria-label="目录">
        <div class="ird-toc-head">
          <div class="ird-toc-head-text">
            <strong>目录</strong>
            <span>{{ tocChapters.length }} 章 · {{ progressPercent }}%</span>
          </div>
          <button type="button" class="ird-drawer-close" aria-label="关闭目录" @click="tocOpen = false">关闭</button>
        </div>
        <nav class="ird-toc-list" aria-label="章节列表">
          <button
            v-for="(c, ci) in tocChapters"
            :key="c.id || ci"
            type="button"
            class="ird-toc-item"
            :class="{ active: ci === activeChapterIndex }"
            :style="{ paddingLeft: 14 + Math.min(c.level, 5) * 14 + 'px' }"
            @click="jumpToChapter(c)"
          >
            <span class="ird-toc-item-title">{{ c.title }}</span>
            <span v-if="ci === activeChapterIndex" class="ird-toc-item-dot" aria-hidden="true"></span>
          </button>
        </nav>
      </aside>
    </div>

    <!-- 位置书签面板：当前书书签列表 + 回跳 + 删除 + 在当前段加书签 -->
    <div v-if="bookmarkOpen && bookId" class="ird-bookmark-pop" data-test="bookmark-panel">
      <div class="ird-bookmark-pop-title">
        <span>位置书签</span>
        <button class="ird-bm-add" type="button" data-test="bookmark-add" @click="addBookmarkHere">
          {{ currentBookmarked ? '取消当前段' : '+ 当前段' }}
        </button>
      </div>
      <div v-if="!bookmarks.bookmarks.value.length" class="ird-bm-empty" data-test="bookmark-empty">
        还没有书签。读到想记住的地方，点「+ 当前段」。
      </div>
      <div v-else class="ird-bm-list">
        <div v-for="b in bookmarks.bookmarks.value" :key="b.id" class="ird-bm-row" data-test="bookmark-row">
          <button class="ird-bm-jump" type="button" :title="`跳到第 ${b.paragraphIndex + 1} 段`" @click="jumpToBookmark(b.paragraphIndex)">
            <span class="ird-bm-label">{{ b.label }}</span>
            <span class="ird-bm-pos">第 {{ b.paragraphIndex + 1 }} 段</span>
          </button>
          <button class="ird-bm-del" type="button" title="删除书签" :data-test="`bookmark-del-${b.paragraphIndex}`" @click="removeBookmarkById(b.id)"><UiIcon name="close" /></button>
        </div>
      </div>
    </div>

    <!-- 设置抽屉：默认收起，v-show 保留全部旧控件供键盘/测试直达；DOM 顺序首个 .ird-mode = 阅读模式「翻页」 -->
    <div v-show="settingsOpen" class="ird-settings" data-test="settings-panel">
      <div class="ird-settings-head">
        <strong>阅读设置</strong>
        <button type="button" class="ird-drawer-close" @click="settingsOpen = false">收起</button>
      </div>

      <!-- 1) 阅读模式 -->
      <div class="ird-config-row ird-mode-row">
        <span class="ird-config-label">阅读模式</span>
        <div class="ird-modes" role="group" aria-label="阅读模式">
          <button
            type="button"
            class="ird-mode"
            :class="{ active: prefs.mode === 'paged' }"
            @click="setMode('paged')"
          >翻页</button>
          <button
            type="button"
            class="ird-mode"
            :class="{ active: prefs.mode === 'scroll' }"
            @click="setMode('scroll')"
          >滚动</button>
        </div>
        <button
          v-if="prefs.mode === 'scroll'"
          type="button"
          class="ird-step"
          :class="{ 'ird-step-on': autoScrollPlaying }"
          :title="autoScrollPlaying ? '暂停自动滚动' : '自动滚动（免手持阅读）'"
          @click="toggleAutoScroll"
        >{{ autoScrollPlaying ? '暂停' : '自动滚动' }}</button>
        <button
          v-if="prefs.mode === 'paged'"
          type="button"
          class="ird-step"
          :class="{ 'ird-step-on': autoFlipPlaying }"
          :title="autoFlipPlaying ? '暂停自动翻页' : '自动翻页（免手持）'"
          @click="toggleAutoFlip"
        >{{ autoFlipPlaying ? '暂停翻页' : '自动翻页' }}</button>
        <button
          type="button"
          class="ird-icon-btn ird-inline-btn"
          :title="fullscreen ? '退出沉浸' : '沉浸全屏'"
          @click="fullscreen = !fullscreen"
        >{{ fullscreen ? '退出沉浸' : '沉浸' }}</button>
      </div>

      <!-- 2) 主题色盘 -->
      <div class="ird-config-row">
        <span class="ird-config-label">底色</span>
        <div class="ird-themes" role="group" aria-label="背景主题">
          <button
            v-for="t in READER_THEMES"
            :key="t.id"
            type="button"
            class="ird-theme-swatch"
            :class="{ active: prefs.themeId === t.id }"
            :style="{ background: t.bg, borderColor: t.accent }"
            :title="t.label"
            @click="setPref('themeId', t.id)"
          ><span class="ird-theme-dot" :style="{ background: t.text }"></span></button>
        </div>
      </div>

      <!-- 3) 排版方向 -->
      <div class="ird-layouts" role="group" aria-label="排版方向">
        <button
          v-for="l in READER_LAYOUTS"
          :key="l.id"
          type="button"
          class="ird-mode"
          :class="{ active: prefs.layout === l.id }"
          :title="l.hint"
          @click="setLayout(l.id)"
        >{{ l.label }}</button>
        <template v-if="prefs.layout === 'vertical'">
          <button
            v-for="d in verticalDirEntries"
            :key="d.id"
            type="button"
            class="ird-mode ird-sub"
            :class="{ active: prefs.verticalDir === d.id }"
            :title="d.hint"
            @click="setPref('verticalDir', d.id)"
          >{{ d.label }}</button>
        </template>
      </div>

      <!-- 4) 字号 / 行距 / 自动速度 / 断词 -->
      <div class="ird-steppers">
        <div class="ird-stepper">
          <button type="button" class="ird-step" @click="bumpFont(-1)">A−</button>
          <span class="ird-step-val">{{ prefs.fontSize }}px</span>
          <button type="button" class="ird-step" @click="bumpFont(1)">A+</button>
        </div>
        <div class="ird-stepper">
          <button type="button" class="ird-step" @click="bumpLine(-0.1)">行−</button>
          <span class="ird-step-val">{{ prefs.lineHeight.toFixed(1) }}</span>
          <button type="button" class="ird-step" @click="bumpLine(0.1)">行+</button>
        </div>
        <div v-if="prefs.mode === 'scroll'" class="ird-stepper">
          <button type="button" class="ird-step" @click="bumpAutoScroll(-10)">慢</button>
          <span class="ird-step-val">{{ prefs.autoScrollSpeed }}</span>
          <button type="button" class="ird-step" @click="bumpAutoScroll(10)">快</button>
        </div>
        <div v-if="prefs.mode === 'paged'" class="ird-stepper">
          <button type="button" class="ird-step" @click="bumpAutoFlip(-3)">慢</button>
          <span class="ird-step-val">{{ prefs.autoFlipIntervalSec }}s</span>
          <button type="button" class="ird-step" @click="bumpAutoFlip(3)">快</button>
        </div>
        <button
          type="button"
          class="ird-step"
          :class="{ 'ird-step-on': prefs.hyphenate }"
          :title="prefs.hyphenate ? '断词：开（连字符 + 长词折行）' : '断词：关'"
          @click="setPref('hyphenate', !prefs.hyphenate)"
        >断词</button>
        <select
          class="ird-gesture-select"
          :value="prefs.textLang"
          title="正文语言（断词连字符规则）"
          @change="setPref('textLang', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="l in READER_TEXT_LANGS" :key="l.id" :value="l.id">{{ l.label }}</option>
        </select>
        <button type="button" class="ird-reset" title="恢复默认" @click="doReset">重置</button>
      </div>

      <!-- 5) 护眼增强：全部默认关，用户主动开才生效 -->
      <div class="ird-eye-config" data-test="ird-eye-config">
        <button
          type="button"
          class="ird-step"
          :class="{ 'ird-step-on': prefs.blueLight > 0 }"
          :title="prefs.blueLight > 0 ? `蓝光过滤 ${prefs.blueLight}% · 点按关闭` : '蓝光过滤：关'"
          data-test="ird-blue-toggle"
          @click="setPref('blueLight', prefs.blueLight > 0 ? 0 : 40)"
        >暖光</button>
        <button
          type="button"
          class="ird-step"
          :class="{ 'ird-step-on': prefs.rulerStyle > 0 }"
          :title="prefs.rulerStyle > 0 ? `阅读尺 ${prefs.rulerStyle} 型 · 点按切换` : '阅读尺：关'"
          data-test="ird-ruler-toggle"
          @click="setPref('rulerStyle', (prefs.rulerStyle + 1) % 7 as 0|1|2|3|4|5|6)"
        >尺{{ prefs.rulerStyle || '' }}</button>
        <select
          class="ird-gesture-select"
          :value="prefs.eyeRestMinutes"
          title="视力保护提醒间隔"
          data-test="ird-rest-select"
          @change="setPref('eyeRestMinutes', Number(($event.target as HTMLSelectElement).value) as 0|20|30|45)"
        >
          <option :value="0">休息提醒：关</option>
          <option :value="20">20 分钟</option>
          <option :value="30">30 分钟</option>
          <option :value="45">45 分钟</option>
        </select>
        <button
          type="button"
          class="ird-step"
          :class="{ 'ird-step-on': prefs.paperTurn }"
          :title="prefs.paperTurn ? '纸张翻页：开' : '纸张翻页：关'"
          data-test="ird-paper-toggle"
          @click="setPref('paperTurn', !prefs.paperTurn)"
        >纸页</button>
      </div>

      <!-- 6) 翻页增强：效果 / 速度 / 音量键（默认 slide/220ms/关） -->
      <div class="ird-turn-config" data-test="ird-turn-config">
        <span class="ird-config-label">翻页</span>
        <select
          class="ird-gesture-select"
          :value="prefs.turnEffect"
          title="翻页效果"
          data-test="ird-effect-select"
          @change="setPref('turnEffect', ($event.target as HTMLSelectElement).value as typeof prefs.turnEffect)"
        >
          <option v-for="e in TURN_EFFECTS" :key="e.id" :value="e.id" :title="e.hint">{{ e.label }}</option>
        </select>
        <select
          class="ird-gesture-select"
          :value="prefs.turnSpeed"
          title="翻页动画速度"
          data-test="ird-speed-select"
          @change="setPref('turnSpeed', Number(($event.target as HTMLSelectElement).value) as typeof prefs.turnSpeed)"
        >
          <option v-for="sp in TURN_SPEEDS" :key="sp" :value="sp">{{ sp === 0 ? '系统默认' : sp + 'ms' }}</option>
        </select>
        <button
          type="button"
          class="ird-step"
          :class="{ 'ird-step-on': prefs.hardwareKeysOn }"
          :title="prefs.hardwareKeysOn
            ? (hardwareKeysActive ? '音量键翻页：已启用 · 点按关闭' : '音量键翻页：已开但未注册成功（环境不支持）· 点按关闭')
            : '音量键翻页：关（桌面 Tauri 可用）'"
          data-test="ird-hardware-toggle"
          @click="setPref('hardwareKeysOn', !prefs.hardwareKeysOn)"
        >音量键</button>
      </div>

      <!-- 7) 工具条显示 -->
      <div class="ird-toolbar-config">
        <span class="ird-config-label">工具条</span>
        <label v-for="t in READER_TOOLBAR_ITEMS" :key="t.id" class="ird-config-item" :title="t.hint">
          <input
            type="checkbox"
            class="ird-config-check"
            :checked="prefs.toolbarItems[t.id]"
            @change="setToolbarItem(t.id, ($event.target as HTMLInputElement).checked)"
          />
          <span>{{ t.label }}</span>
        </label>
      </div>

      <!-- 8) 阅读工具（搜索 / 查词 / 简繁 / 导出 / 手势） -->
      <div class="ird-advanced-row">
        <button
          type="button"
          class="ird-nav ird-search-btn"
          title="书内搜索（段落命中，支持正则）"
          @click="toggleSearch"
        >搜索</button>
        <button
          v-if="prefs.toolbarItems.dictionary"
          ref="dictBtnRef"
          class="ird-nav ird-dict-btn"
          type="button"
          title="查词（本地谷子典）"
          @click="openDictFromToolbar"
        >查词</button>
        <button
          type="button"
          class="ird-nav ird-zh-btn"
          data-test="zh-variant-btn"
          :title="zhVariantTitle"
          @click="cycleZhVariant"
        >{{ zhVariantLabel }}</button>
        <button
          v-if="hasAnnotations"
          type="button"
          class="ird-icon-btn ird-export-btn"
          title="导出划线 / 想法（本地 Markdown）"
          @click="emit('export-annotations')"
        >导出</button>
        <button
          type="button"
          class="ird-icon-btn"
          :class="{ active: gestureOpen }"
          title="手势自定义（点按 / 滑动动作可配）"
          @click="gestureOpen = !gestureOpen"
        >手势</button>
      </div>

      <!-- 手势自定义面板 -->
      <div v-if="gestureOpen" class="ird-gesture-pop">
        <div class="ird-gesture-pop-title">手势自定义</div>
        <div v-for="s in READER_GESTURE_SLOTS" :key="s.id" class="ird-gesture-row">
          <span class="ird-gesture-label">{{ s.label }}</span>
          <select
            class="ird-gesture-select"
            :value="prefs.gestures[s.id]"
            @change="setGesture(s.id, ($event.target as HTMLSelectElement).value as ReaderGestureAction)"
          >
            <option v-for="a in READER_GESTURE_ACTIONS" :key="a.id" :value="a.id">{{ a.label }}</option>
          </select>
        </div>
      </div>

      <!-- 9) 阅读番茄钟（番茄浏览阅读器借鉴）：完成即记入阅读时长 -->
      <div class="ird-pomo-config" data-test="ird-pomo-config">
        <div class="ird-pomo-head">
          <span class="ird-config-label">阅读番茄钟</span>
          <span class="ird-pomo-stat" data-test="ird-pomo-stat">
            {{ pomoCompletedToday ? `今日 ${pomoCompletedToday} 个 · ${pomoMinutesToday} 分钟` : '今日 0 个' }}
          </span>
        </div>
        <div class="ird-pomo-row">
          <button
            v-for="m in POMODORO_PRESETS"
            :key="m"
            type="button"
            class="ird-step"
            :class="{ 'ird-step-on': pomoPresetMin === m }"
            :disabled="pomoActive"
            :data-test="`ird-pomo-preset-${m}`"
            @click="setPomodoroPreset(m)"
          >{{ m }} 分</button>
          <button
            type="button"
            class="ird-step"
            :class="{ 'ird-step-on': pomoStrict }"
            :disabled="pomoActive"
            data-test="ird-pomo-strict"
            title="严格模式：不可暂停，中途结束不计入统计"
            @click="togglePomodoroStrict"
          >严格</button>
          <button
            v-if="!pomoActive"
            type="button"
            class="ird-step ird-pomo-start"
            data-test="ird-pomo-start"
            @click="startPomodoro"
          >开始专注</button>
          <template v-else>
            <button
              v-if="!pomoStrict"
              type="button"
              class="ird-step"
              data-test="ird-pomo-pause"
              @click="togglePomodoroPause"
            >{{ pomoRunning ? '暂停' : '继续' }}</button>
            <button type="button" class="ird-step" data-test="ird-pomo-stop" @click="stopPomodoro">结束</button>
          </template>
        </div>
        <p class="ird-pomo-hint">
          {{ pomoStrict ? '严格模式：不可暂停，中途结束不计入统计' : '完成一个番茄后自动记入今日阅读时长' }}
        </p>
      </div>
    </div>

    <!-- 视力保护提醒：温和一句，可关掉，不打断阅读 -->
    <div v-if="eyeRestNotice" class="ird-eye-rest" role="status" data-test="ird-eye-rest">
      <span>{{ eyeRestCopyText.title }}</span>
      <button type="button" class="ird-step" data-test="ird-eye-rest-ok" @click="eyeRestNotice = false">{{ eyeRestCopyText.action }}</button>
    </div>

    <!-- 阅读番茄钟：运行中悬浮计时（收起设置也看得见） -->
    <div
      v-if="pomoActive"
      class="ird-pomo-pill"
      :class="{ 'is-paused': pomoPaused }"
      data-test="ird-pomo-pill"
      role="timer"
    >
      <span class="ird-pomo-pill-dot" aria-hidden="true"></span>
      <span class="ird-pomo-pill-time">{{ formatPomodoroClock(pomoRemainingSec) }}</span>
      <span class="ird-pomo-pill-label">番茄</span>
      <button
        v-if="!pomoStrict"
        type="button"
        class="ird-pomo-pill-btn"
        data-test="ird-pomo-pill-pause"
        @click="togglePomodoroPause"
      >{{ pomoRunning ? '暂停' : '继续' }}</button>
      <button
        type="button"
        class="ird-pomo-pill-btn"
        data-test="ird-pomo-pill-stop"
        @click="stopPomodoro"
      >结束</button>
    </div>
    <div v-if="pomodoroNotice" class="ird-pomo-done" role="status" data-test="ird-pomo-done">
      <span>{{ pomodoroNotice }}</span>
      <button type="button" class="ird-step" @click="pomodoroNotice = ''">知道了</button>
    </div>

    <!-- 阅读面：占据除顶栏/底栏外的全部视口，正文无卡片感 -->
    <div
      ref="scrollerRef"
      class="ird-surface"
      :class="[surfaceClass, `ird-effect-${prefs.turnEffect}`, { 'ird-turn-noanim': turnNoAnim }]"
      :style="{ ...surfaceStyle, ...turnVars }"
      :lang="prefs.textLang"
      tabindex="0"
      @mouseup="onSurfaceMouseUp"
      @scroll="onScroll"
      @wheel.passive="onWheel"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <!-- 护眼遮罩 -->
      <div
        v-if="blueOverlay"
        class="ird-blue-overlay"
        :style="{ background: blueOverlay.background, opacity: blueOverlay.opacity }"
        aria-hidden="true"
      />
      <div
        v-if="rulerOverlay"
        class="ird-ruler-overlay"
        :style="rulerOverlay"
        aria-hidden="true"
      />

      <!-- 翻页动画容器：翻页模式下按页重建以触发方向动画 -->
      <div ref="pageRef" class="ird-page" :class="turnClass" :key="pageKey" :style="paperTurn || undefined">
        <div
          v-for="item in visibleSlices"
          :key="item.key"
          class="ird-para-block"
          :class="{ 'is-heading': item.isHeading }"
        >
          <p
            class="ird-paragraph"
            :data-para-idx="item.idx"
            :class="{
              highlighted: marks.has(item.idx),
              'is-first-slice': item.first,
              'is-heading': item.isHeading,
            }"
            :style="marks.has(item.idx) ? { '--ird-mark': marks.get(item.idx) } : undefined"
            @click="onParagraphClick(item.idx, props.paragraphs[item.idx] ?? item.text)"
          ><template v-for="(seg, si) in sliceSegments(item)" :key="si"><mark
              v-if="seg.hit"
              class="ird-search-mark"
              :class="{ 'is-current': seg.hitIndex === searchCursor }"
            >{{ seg.text }}</mark><template v-else>{{ seg.text }}</template></template></p>
          <!-- 段末批注角标 + 边距想法气泡（只在段末片显示一次） -->
          <template v-if="item.last">
            <div v-if="annotFor(item.idx)" class="ird-annot">
              <button
                class="ird-annot-badge"
                :class="{ 'has-thoughts': hasThoughts(item.idx) }"
                type="button"
                :title="badgeTitle(item.idx)"
                @click="toggleAnnot(item.idx)"
              >{{ badgeLabel(item.idx) }}</button>
              <button
                v-if="bubbleText(item.idx)"
                class="ird-thought-bubble"
                type="button"
                :title="bubbleText(item.idx)"
                @click="toggleAnnot(item.idx)"
              >{{ bubbleText(item.idx) }}</button>
            </div>
            <div v-if="openAnnot === item.idx" class="ird-annot-pop">
              <div v-for="ex in annotHighlights(item.idx)" :key="ex.id" class="ird-annot-item">
                <div class="ird-annot-quote">{{ ex.text }}</div>
                <div v-if="ex.note" class="ird-annot-note">{{ ex.note }}</div>
              </div>
            </div>
          </template>
        </div>
        <div v-if="prefs.mode === 'scroll' && scrollEnd < props.paragraphs.length" class="ird-scroll-more">
          <button
            type="button"
            class="ird-step"
            data-test="ird-scroll-more"
            @click="loadMoreScroll"
          >继续加载后续（已显示 {{ scrollEnd }} / {{ props.paragraphs.length }} 段）</button>
        </div>
        <div v-if="!visibleSlices.length" class="ird-empty">暂无正文</div>
      </div>

      <!-- 翻页模式：左右点击热区（受手势自定义驱动；不遮挡中段摘录点击） -->
      <template v-if="prefs.mode === 'paged'">
        <button
          v-if="prefs.gestures.tapLeft !== 'none'"
          type="button"
          class="ird-hotzone ird-hotzone-prev"
          :disabled="hotzoneDisabled('tapLeft')"
          aria-label="左区手势"
          title="左侧点按"
          @click="handleGesture('tapLeft')"
        ><svg class="ird-hotzone-glyph" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
        <button
          v-if="prefs.gestures.tapRight !== 'none'"
          type="button"
          class="ird-hotzone ird-hotzone-next"
          :disabled="hotzoneDisabled('tapRight')"
          aria-label="右区手势"
          title="右侧点按"
          @click="handleGesture('tapRight')"
        ><svg class="ird-hotzone-glyph" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
      </template>
    </div>

    <!-- 底栏：极简进度 + 翻页（其余工具收进 Aa） -->
    <div class="ird-footer">
      <div
        v-if="prefs.toolbarItems.progress"
        class="ird-progress"
        role="progressbar"
        :aria-valuenow="Math.round(progress * 100)"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div class="ird-progress-fill" :style="{ width: progress * 100 + '%' }"></div>
      </div>
      <div class="ird-footer-row">
        <button
          v-if="prefs.toolbarItems.prevNext && prefs.mode === 'paged'"
          type="button"
          class="ird-nav"
          :disabled="currentPage <= 0"
          @click="goPage(-1)"
        >上一页</button>
        <span v-if="prefs.toolbarItems.pageIndicator" class="ird-indicator">{{ pageIndicator }}</span>
        <button
          v-if="prefs.toolbarItems.prevNext && prefs.mode === 'paged'"
          type="button"
          class="ird-nav"
          :disabled="currentPage >= totalPages - 1"
          @click="goPage(1)"
        >下一页</button>
      </div>
      <input
        v-if="dictInputOpen && prefs.toolbarItems.dictionary"
        ref="dictInputRef"
        v-model="dictInputText"
        class="ird-dict-input"
        type="text"
        placeholder="输入词 / 字，查本地谷子典"
        @keyup.enter="openDictFromToolbar"
        @blur="onDictInputBlur"
      />
      <!-- 书内搜索行（P0-②）：命中数 + 上一个/下一个 + 正则开关 -->
      <div v-if="searchOpen" class="ird-search-row" data-test="search-row">
        <input
          ref="searchInputRef"
          v-model="searchQuery"
          class="ird-search-input"
          type="text"
          data-test="search-input"
          placeholder="搜索正文…"
          @keyup.enter="searchNext"
          @input="onSearchInput"
        />
        <span class="ird-search-count" data-test="search-count">{{ searchCountLabel }}</span>
        <label class="ird-search-regex" title="按正则匹配">
          <input v-model="searchRegex" type="checkbox" data-test="search-regex" @change="onSearchInput" />正则
        </label>
        <button class="ird-nav" type="button" data-test="search-prev" :disabled="!searchHits.length" @click="searchPrev">上一个</button>
        <button class="ird-nav" type="button" data-test="search-next" :disabled="!searchHits.length" @click="searchNext">下一个</button>
        <button class="ird-nav" type="button" @click="closeSearch">关闭</button>
      </div>
    </div>

    <!-- 欧路②：选中查词弹层（本地谷子典） -->
    <ReaderWordPopup
      v-if="wordPopup"
      :query="wordPopup.query"
      :x="wordPopup.x"
      :y="wordPopup.y"
      @close="closeWordPopup"
    />
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount, type CSSProperties } from 'vue'
import {
  useImmersiveReader,
  READER_THEMES,
  READER_LAYOUTS,
  READER_VERTICAL_DIRS,
  READER_GESTURE_SLOTS,
  READER_GESTURE_ACTIONS,
  READER_TEXT_LANGS,
  READER_TOOLBAR_ITEMS,
  charsPerPageFor,
  countChars,
  paginateParagraphs,
  pageForParagraph,
  pageProgress,
  estimateRemainingMinutes,
  formatRemaining,
  clampFontSize,
  clampLineHeight,
  type ReaderPage,
} from '../modules/reading/immersive-reader'
import {
  blueLightOverlay, rulerMask, eyeRestCopy, shouldRemindEyeRest, paperTurnStyle,
} from '../modules/reading/reader-eye-care'
import {
  turnEffectVars, turnAnimationDisabled, TURN_EFFECTS, TURN_SPEEDS,
} from '../modules/reading/reader-page-turn'
import { useReaderHardwareKeys } from '../modules/reading/use-reader-hardware-keys'
import {
  useReaderPomodoro,
  POMODORO_PRESETS,
  formatPomodoroClock,
  type PomodoroPresetMin,
} from '../modules/reading/reader-pomodoro'
import ReaderWordPopup from './ReaderWordPopup.vue'
import type {
  ReaderMode,
  ReaderLayout,
  ReaderVerticalDir,
  ReaderGestureAction,
} from '../modules/reading/immersive-reader'
import type { ParagraphAnnotation } from '../modules/reading/annotation-layer'
import { useReaderStatus } from '../modules/reading/use-reader-status'
import { useReaderAnnotations } from '../modules/reading/use-reader-annotations'
import { useReaderDictionary } from '../modules/reading/use-reader-dictionary'
import { useReaderHandsfree } from '../modules/reading/use-reader-handsfree'
import {
  searchInBook,
  hitParagraphIndices,
  type SearchHit,
} from '../modules/reading/book-search'
import { convertForDisplay, type ZhVariant } from '../modules/reading/zh-convert'
import { useReaderBookmarks } from '../modules/reading/use-reader-bookmarks'
import {
  deriveChaptersFromParagraphs,
  detectChapterHeading,
  type BookChapter,
} from '../modules/reading/book-structure'

interface DisplaySlice {
  key: string
  idx: number
  text: string
  start: number
  end: number
  first: boolean
  last: boolean
  isHeading: boolean
}

interface DisplayPage extends ReaderPage {
  slices: DisplaySlice[]
}

const props = withDefaults(
  defineProps<{
    paragraphs: string[]
    /** 段落下标 → 标记色（已摘录段落高亮） */
    marks?: Map<number, string>
    /** 段落批注层：段落下标 → 划线/想法聚合 */
    annotations?: Map<number, ParagraphAnnotation>
    /** 打开书籍时的续读段落 */
    resumeIndex?: number
    /** 续读触发令牌：每次打开书籍自增，用于强制重新定位（同一书重复打开也生效） */
    resumeToken?: number
    /** 当前书 id（位置书签按书聚合；空则不显示书签入口） */
    bookId?: string
    title?: string
    /** 真实目录（导入时解析保存的章节；旧书为空时从正文标题派生兜底） */
    chapters?: BookChapter[]
  }>(),
  {
    marks: () => new Map<number, string>(),
    annotations: () => new Map<number, ParagraphAnnotation>(),
    resumeIndex: 0,
    resumeToken: 0,
    bookId: '',
    title: '阅读',
    chapters: () => [],
  },
)

const emit = defineEmits<{
  (e: 'paragraph-click', idx: number, text: string): void
  (e: 'text-select'): void
  (e: 'progress', paragraphIndex: number): void
  (e: 'export-annotations'): void
  (e: 'exit'): void
  (e: 'audio'): void
  (e: 'pomodoro-complete', minutes: number): void
}>()

const { prefs, theme, setPref, reset } = useImmersiveReader()

const fullscreen = ref(false)
const settingsOpen = ref(false)
const tocOpen = ref(false)
const currentPage = ref(0)
/** 滚动模式按批渲染：大书不再一次把几万段（几十 MB）文本节点全塞进 DOM */
const SCROLL_RENDER_BATCH = 120
const SCROLL_WINDOW_MAX = 600
const SCROLL_WINDOW_KEEP = 400
const scrollStart = ref(0)
const scrollCount = ref(SCROLL_RENDER_BATCH)
const scrollerRef = ref<HTMLElement | null>(null)
const pageRef = ref<HTMLElement | null>(null)

/** 真实 DOM 测量分页结果；null 表示未测量（jsdom / 滚动模式）→ 回退旧字符分页 */
const measuredPages = ref<DisplayPage[] | null>(null)
/** 大书兜底分页按当前屏幕宽高/字号/行距估算的每页容量（手机竖屏约 550-650 字，避免固定 420 字只在页顶占一半） */
const adaptiveCharCap = ref<number | null>(null)
const measuredRev = ref(0)
let measureTimer: ReturnType<typeof setTimeout> | null = null
let measureSeq = 0
let unmounted = false
let resizeObserver: ResizeObserver | null = null
let lastPageW = 0
let lastPageH = 0

const status = useReaderStatus(theme)
const { themeVars, clockLabel, batteryLabel } = status

const surfaceClass = computed(() => [`mode-${prefs.value.mode}`, `layout-${prefs.value.layout}`])
const surfaceStyle = computed<CSSProperties>(() => ({
  fontSize: prefs.value.fontSize + 'px',
  lineHeight: String(prefs.value.lineHeight),
  writingMode:
    prefs.value.layout === 'vertical'
      ? prefs.value.verticalDir === 'rl'
        ? 'vertical-rl'
        : 'vertical-lr'
      : 'horizontal-tb',
  hyphens: prefs.value.hyphenate ? 'auto' : 'manual',
  overflowWrap: prefs.value.hyphenate ? 'anywhere' : 'normal',
}))
/** 护眼视觉层：全部由纯函数派生，默认关时不渲染任何遮罩 */
const blueOverlay = computed(() => blueLightOverlay(prefs.value.blueLight))
const rulerOverlay = computed(() => rulerMask(prefs.value.rulerStyle))
const paperTurn = computed(() => paperTurnStyle(prefs.value.paperTurn))
/** 翻页增强：效果 + 速度 → CSS 变量（默认 slide/220ms），none 档零变量 */
const turnVars = computed(() => turnEffectVars(prefs.value.turnEffect, prefs.value.turnSpeed))
const turnNoAnim = computed(() => turnAnimationDisabled(prefs.value.turnEffect))
const eyeRestNotice = ref(false)
const eyeRestCopyText = eyeRestCopy()
let eyeRestMinutesElapsed = 0
let eyeRestTimer: ReturnType<typeof setInterval> | null = null

// ---- 阅读番茄钟（番茄浏览阅读器借鉴）：完成一个番茄 → 通知上层记入阅读时长 ----
const pomodoroNotice = ref('')
const {
  presetMin: pomoPresetMin,
  strict: pomoStrict,
  remainingSec: pomoRemainingSec,
  completedToday: pomoCompletedToday,
  minutesToday: pomoMinutesToday,
  running: pomoRunning,
  paused: pomoPaused,
  active: pomoActive,
  start: startPomodoroRaw,
  pause: pausePomodoro,
  stop: stopPomodoroRaw,
  setPreset: setPomodoroPresetRaw,
  toggleStrict: togglePomodoroStrict,
  dispose: disposePomodoro,
} = useReaderPomodoro({
  onComplete: (minutes) => {
    pomodoroNotice.value = `番茄完成 · ${minutes} 分钟已记入阅读时长，起身歇一歇。`
    emit('pomodoro-complete', minutes)
  },
})

function startPomodoro(): void {
  pomodoroNotice.value = ''
  startPomodoroRaw()
}

function togglePomodoroPause(): void {
  if (pomoRunning.value && pomoStrict.value) {
    stopPomodoroRaw()
    pomodoroNotice.value = '严格模式：本次番茄已作废，不计入统计。'
    return
  }
  if (pomoRunning.value) {
    pausePomodoro()
    return
  }
  if (pomoPaused.value) startPomodoroRaw()
}

function stopPomodoro(): void {
  stopPomodoroRaw()
}

function setPomodoroPreset(min: PomodoroPresetMin): void {
  setPomodoroPresetRaw(min)
}

function tickEyeRest(): void {
  if (prefs.value.eyeRestMinutes <= 0) { eyeRestMinutesElapsed = 0; return }
  eyeRestMinutesElapsed += 0.5 // 每 30 秒一次
  if (shouldRemindEyeRest(eyeRestMinutesElapsed, prefs.value.eyeRestMinutes)) {
    eyeRestNotice.value = true
    eyeRestMinutesElapsed = 0
  }
}

const verticalDirEntries = computed(() =>
  (Object.keys(READER_VERTICAL_DIRS) as ReaderVerticalDir[]).map((id) => ({
    id,
    label: READER_VERTICAL_DIRS[id].label,
    hint: READER_VERTICAL_DIRS[id].hint,
  })),
)

// 翻页方向（驱动仿真翻页动画）
const turnDir = ref<'next' | 'prev'>('next')

// ---- 目录（真实章节优先，旧书按正文标题兜底） ----
const tocChapters = computed<BookChapter[]>(() => {
  const list = (props.chapters ?? [])
    .filter(c => c && c.title)
    .slice()
    .sort((a, b) => a.startParagraph - b.startParagraph)
  if (list.length) return list
  return deriveChaptersFromParagraphs(props.paragraphs, props.title || '正文')
})
/** 标题段集合：目录起点 + 明显章节标题行；测量与排版共用，保证测量与渲染同样式 */
const headingSet = computed(() => {
  const set = new Set<number>()
  for (const c of props.chapters ?? []) set.add(c.startParagraph)
  props.paragraphs.forEach((p, i) => {
    if (!p) return
    if (p.length > 96) return // 超长段不可能做标题，跳过 trim/正则
    const s = p.trim()
    if (/^#{1,6}\s+/.test(s) || detectChapterHeading(s)) set.add(i)
  })
  return set
})

function makeSlice(idx: number, text: string, start: number, end: number, first: boolean, last: boolean, heading: boolean): DisplaySlice {
  return {
    key: `${idx}:${start}:${end}`,
    idx,
    text,
    start,
    end,
    first,
    last,
    isHeading: heading && start === 0,
  }
}

const charsPerPage = computed(() => charsPerPageFor(prefs.value.fontSize))

/** 取从 start 起不超过 budget 个非空白字符的切片末尾（不拆代理对，保证向前推进） */
function takeCharSlice(text: string, start: number, budget: number): { end: number; chars: number } {
  let i = start
  let chars = 0
  while (i < text.length) {
    const code = text.charCodeAt(i)
    const step = code >= 0xd800 && code <= 0xdbff && i + 1 < text.length ? 2 : 1
    const ch = text.slice(i, i + step)
    const blank = !ch.trim()
    if (!blank && chars >= budget) break
    if (!blank) chars++
    i += step
  }
  if (i === start && start < text.length) {
    const code = text.charCodeAt(start)
    i = start + (code >= 0xd800 && code <= 0xdbff && start + 1 < text.length ? 2 : 1)
  }
  return { end: i, chars }
}

/** 字符分页（大书翻页兜底）：长段按每屏字数切成多页，短段正常合页，不再让单个 1200 字段撑爆整页 */
function buildCharSlicePages(): DisplayPage[] {
  const cap = Math.max(1, adaptiveCharCap.value ?? charsPerPage.value)
  const headingReserveFor = (): number => (adaptiveCharCap.value != null ? Math.round(cap * 0.12) : 0)
  const pagesOut: DisplayPage[] = []
  let slices: DisplaySlice[] = []
  let used = 0
  let charCount = 0
  const flush = (): void => {
    if (!slices.length) return
    const first = slices[0]
    const last = slices[slices.length - 1]
    pagesOut.push({
      index: pagesOut.length,
      paraStart: first.idx,
      paraEnd: last.idx + 1,
      charCount,
      slices,
    })
    slices = []
    used = 0
    charCount = 0
  }
  props.paragraphs.forEach((text, idx) => {
    if (!text) return
    const heading = headingSet.value.has(idx)
    const totalCharsInPara = countChars(text)
    if (totalCharsInPara <= cap) {
      // 整段能放进一页：当前页剩余不够就整段换页，避免把普通短段拆出十几字尾巴
      const reserve = heading ? headingReserveFor() : 0
      if (used > 0 && used + totalCharsInPara + reserve > cap) flush()
      slices.push(makeSlice(idx, text, 0, text.length, true, true, heading))
      used += totalCharsInPara + reserve
      charCount += totalCharsInPara
      if (used >= cap) flush()
      return
    }
    let pos = 0
    while (pos < text.length) {
      const reserve = heading && pos === 0 ? headingReserveFor() : 0
      if (used + reserve >= cap) flush()
      const { end, chars } = takeCharSlice(text, pos, Math.max(1, cap - used - reserve))
      if (end <= pos) break
      slices.push(makeSlice(idx, text.slice(pos, end), pos, end, pos === 0, end >= text.length, heading))
      used += chars + reserve
      charCount += chars
      pos = end
      if (used >= cap) flush()
    }
  })
  flush()
  return pagesOut
}

/** 旧字符分页（兼容既有测试与测量不可用/超大书时的降级） */
const fallbackPages = computed<DisplayPage[]>(() => {
  if (prefs.value.mode !== 'paged') {
    // 滚动模式不渲染页切片，只需要页数用于进度条；避免给数万段大书预建完整切片数组
    return paginateParagraphs(props.paragraphs, charsPerPage.value).map(p => ({ ...p, slices: [] }))
  }
  return buildCharSlicePages()
})

const pages = computed<DisplayPage[]>(() => measuredPages.value ?? fallbackPages.value)
const totalPages = computed(() => pages.value.length)
const pageInfo = computed<DisplayPage | null>(() => pages.value[currentPage.value] ?? null)

// ---- 抽出簇接线：段落批注 / 查词弹层 / 免手持（注入式，零隐式依赖） ----
const annotationsComposable = useReaderAnnotations(() => props.annotations)
const {
  hasAnnotations, openAnnot, annotFor, hasThoughts,
  badgeLabel, badgeTitle, bubbleText, annotHighlights, toggleAnnot,
} = annotationsComposable

const dictionary = useReaderDictionary({
  prefs,
  setPref,
  onTextSelect: () => emit('text-select'),
  onParagraphClick: (idx, text) => emit('paragraph-click', idx, text),
})
const {
  wordPopup, dictInputOpen, dictInputText, dictBtnRef, dictInputRef,
  setToolbarItem, onSurfaceMouseUp,
  closeWordPopup, openDictFromToolbar, onDictInputBlur, onDocMouseDown,
  onParagraphClick,
} = dictionary

// handsfree 的 goPage 在下方定义 —— 用闭包函数延迟求值，避免 TDZ
const handsfree = useReaderHandsfree({
  prefs,
  setPref,
  scrollerRef,
  currentPage,
  totalPages,
  fullscreen,
  goPage: (delta, fromAuto) => goPage(delta, fromAuto),
})
const {
  autoScrollPlaying, gestureOpen, autoFlipPlaying,
  toggleAutoScroll, toggleAutoFlip, stopAutoFlip,
  bumpAutoScroll, bumpAutoFlip,
  handleGesture, setGesture, hotzoneDisabled,
  onWheel, onTouchStart, onTouchEnd,
} = handsfree

// 硬件键翻页（默认关；goPage 用闭包延迟求值避免 TDZ）
const hardwareKeys = useReaderHardwareKeys({
  enabled: computed(() => prefs.value.hardwareKeysOn),
  keys: computed(() => prefs.value.hardwareKeys),
  mode: computed(() => prefs.value.mode),
  goPage: (delta) => goPage(delta),
})
const hardwareKeysActive = hardwareKeys.active

// ---- 书内搜索（注入式，命中跳页 + 段落高亮，纯函数无 IO） ----
const searchOpen = ref(false)
const searchQuery = ref('')
const searchRegex = ref(false)
const searchInputRef = ref<HTMLInputElement | null>(null)
const searchCursor = ref(0)
const searchHits = computed<SearchHit[]>(() =>
  searchInBook(props.paragraphs, searchQuery.value, { regex: searchRegex.value }),
)
const searchHitParas = computed(() => hitParagraphIndices(searchHits.value))
const searchCountLabel = computed(() => {
  if (!searchQuery.value.trim()) return '输入关键词'
  if (!searchHits.value.length) return '无命中'
  return `${Math.min(searchCursor.value + 1, searchHits.value.length)} / ${searchHits.value.length}`
})

// ---- 位置书签（按书聚合；记住读到第几段，一键回跳） ----
const bookmarks = useReaderBookmarks({
  getBookId: () => props.bookId,
  getParagraphText: (index) => props.paragraphs[index] ?? '',
})
const bookmarkOpen = ref(false)
/** 当前段落下标：滚动模式由 onScroll 更新，翻页模式取当前页首段 */
const currentParaIndex = ref(0)
const currentBookmarked = computed(() => bookmarks.isMarked(currentParaIndex.value))
const bookmarkHint = computed(() =>
  currentBookmarked.value ? '取消此段书签' : '在此段加书签（记住位置）',
)

function toggleBookmarkPanel(): void {
  bookmarkOpen.value = !bookmarkOpen.value
  if (bookmarkOpen.value) {
    tocOpen.value = false
    settingsOpen.value = false
  }
}

function toggleToc(): void {
  tocOpen.value = !tocOpen.value
  if (tocOpen.value) {
    bookmarkOpen.value = false
    settingsOpen.value = false
  }
}

function addBookmarkHere(): void {
  const idx = currentParaIndex.value
  if (currentBookmarked.value) {
    const existing = bookmarks.bookmarks.value.find((b) => b.paragraphIndex === idx)
    if (existing) bookmarks.remove(existing.id)
  } else {
    bookmarks.addAt(idx)
  }
}

function removeBookmarkById(id: string): void {
  bookmarks.remove(id)
}

/** 统一跳段：目录 / 书签 / 搜索 / 续读共用，翻页模式走真实测量分页映射 */
function jumpToParagraph(paragraphIndex: number): void {
  const idx = Math.max(0, Math.min(props.paragraphs.length - 1, Math.floor(paragraphIndex)))
  currentParaIndex.value = idx
  openAnnot.value = null
  if (prefs.value.mode === 'paged') {
    const nextPage = pageForParagraph(pages.value, idx)
    turnDir.value = nextPage >= currentPage.value ? 'next' : 'prev'
    currentPage.value = nextPage
    scrollSurfaceTop()
  } else {
    scrollProgrammaticallyTo(idx)
  }
  emit('progress', idx)
}

function jumpToBookmark(paragraphIndex: number): void {
  bookmarkOpen.value = false
  jumpToParagraph(paragraphIndex)
}

function jumpToChapter(chapter: BookChapter): void {
  tocOpen.value = false
  jumpToParagraph(chapter.startParagraph)
}

/** 当前章节 = 最后一个 startParagraph <= currentParaIndex 的目录项 */
const activeChapterIndex = computed(() => {
  const list = tocChapters.value
  let cur = 0
  for (let i = 0; i < list.length; i++) {
    if (list[i].startParagraph <= currentParaIndex.value) cur = i
    else break
  }
  return cur
})
const currentChapterTitle = computed(() =>
  tocChapters.value[activeChapterIndex.value]?.title || props.title || '阅读',
)
const progressPercent = computed(() => Math.round(progress.value * 100))

/** 段落显示文本：简繁转换只作用于显示层，原文与命中 index 不变（字数守门保证对齐） */
function displayPara(text: string): string {
  return convertForDisplay(text, prefs.value.zhVariant)
}

/** 简繁按钮：auto → 繁 → 简 → auto 循环，写入 prefs 持久化 */
const zhVariantLabel = computed(() =>
  prefs.value.zhVariant === 'traditional' ? '简' : prefs.value.zhVariant === 'simplified' ? '原' : '繁',
)
const zhVariantTitle = computed(() => ({
  auto: '当前：原文显示。点按切繁体',
  traditional: '当前：繁体显示。点按切简体',
  simplified: '当前：简体显示。点按回原文',
}[prefs.value.zhVariant]))
function cycleZhVariant(): void {
  const next: ZhVariant = { auto: 'traditional', traditional: 'simplified', simplified: 'auto' }[prefs.value.zhVariant] as ZhVariant
  setPref('zhVariant', next)
}

/** 当前分片文本 → 高亮分段（带全局命中序号，用于 is-current）；支持长段跨页切片 */
function sliceSegments(item: DisplaySlice): Array<{ text: string; hit: boolean; hitIndex: number }> {
  const raw = displayPara(item.text)
  // Markdown 标题去掉行首 # 标记只影响显示；不改变原文/搜索/存储
  const prefixLen = item.isHeading && item.first ? (raw.match(/^#{1,6}\s+/) || [''])[0].length : 0
  const shown = prefixLen ? raw.slice(prefixLen) : raw
  if (!searchHits.value.length || !searchHitParas.value.has(item.idx)) {
    return [{ text: shown, hit: false, hitIndex: -1 }]
  }
  const hits = searchHits.value
    .map((h, gi) => ({ h, gi }))
    .filter(({ h }) => h.paraIndex === item.idx && h.end > item.start && h.start < item.end)
    .sort((a, b) => a.h.start - b.h.start)
  if (!hits.length) return [{ text: shown, hit: false, hitIndex: -1 }]

  // 简繁转换通常 1:1；若长度发生变化，退化为整片命中（避免区间越界）
  if (raw.length !== item.text.length) {
    return [{ text: shown, hit: true, hitIndex: hits[0].gi }]
  }
  const segs: Array<{ text: string; hit: boolean; hitIndex: number }> = []
  let cursor = 0
  for (const { h, gi } of hits) {
    const base = item.start + prefixLen
    const s = Math.max(cursor, Math.min(h.start - base, shown.length))
    const e = Math.max(s, Math.min(h.end - base, shown.length))
    if (s > cursor) segs.push({ text: shown.slice(cursor, s), hit: false, hitIndex: -1 })
    if (e > s) segs.push({ text: shown.slice(s, e), hit: true, hitIndex: gi })
    cursor = e
  }
  if (cursor < shown.length) segs.push({ text: shown.slice(cursor), hit: false, hitIndex: -1 })
  return segs.length ? segs : [{ text: shown, hit: false, hitIndex: -1 }]
}

function onSearchInput(): void {
  searchCursor.value = 0
  revealSearchHit()
}

function toggleSearch(): void {
  searchOpen.value = !searchOpen.value
  if (searchOpen.value) {
    settingsOpen.value = false
    tocOpen.value = false
    nextTick(() => searchInputRef.value?.focus())
  } else {
    searchQuery.value = ''
    searchCursor.value = 0
  }
}

function closeSearch(): void {
  searchOpen.value = false
  searchQuery.value = ''
  searchCursor.value = 0
}

/** 把当前命中段落滚到可视区：翻页模式跳到对应页，滚动模式直接定位段落 */
function revealSearchHit(): void {
  const hit = searchHits.value[searchCursor.value]
  if (!hit) return
  jumpToParagraph(hit.paraIndex)
}

function searchNext(): void {
  if (!searchHits.value.length) return
  searchCursor.value = (searchCursor.value + 1) % searchHits.value.length
  revealSearchHit()
}

function searchPrev(): void {
  if (!searchHits.value.length) return
  searchCursor.value = (searchCursor.value - 1 + searchHits.value.length) % searchHits.value.length
  revealSearchHit()
}

const progress = computed(() => pageProgress(currentPage.value, totalPages.value))

const scrollEnd = computed(() => Math.min(props.paragraphs.length, scrollStart.value + scrollCount.value))

function resetScrollWindow(): void {
  scrollStart.value = 0
  scrollCount.value = SCROLL_RENDER_BATCH
}

/** 确保目标段落在滚动窗口内（目录/书签/搜索/续读跳远时把窗口移到目标附近） */
function ensureScrollWindow(idx: number): void {
  const total = props.paragraphs.length
  if (!total) return
  const target = Math.max(0, Math.min(total - 1, Math.floor(idx)))
  const start = scrollStart.value
  const end = Math.min(total, start + scrollCount.value)
  if (target >= start && target < end) return
  const nextStart = Math.max(0, target - 12)
  scrollStart.value = nextStart
  scrollCount.value = Math.min(total - nextStart, Math.max(SCROLL_RENDER_BATCH, target - nextStart + 48))
}

function readParagraphOffset(scroller: HTMLElement, idx: number): number | null {
  const el = scroller.querySelector(`p.ird-paragraph[data-para-idx="${idx}"]`) as HTMLElement | null
  if (!el) return null
  // 注意：p.ird-paragraph 的 offsetParent 是 .ird-para-block（position:relative），
  // 直接读 el.offsetTop 对所有段落恒为 0；这里统一用视口矩形换算成滚动内容坐标。
  const scRect = scroller.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  return prefs.value.layout === 'vertical'
    ? r.left - scRect.left + scroller.scrollLeft
    : r.top - scRect.top + scroller.scrollTop
}

/** 滚动累计超过窗口上限时裁掉头部旧 DOM，并按锚点段补回 scrollTop，避免长读后 DOM 无限膨胀 */
async function compactScrollWindow(): Promise<void> {
  if (scrollCount.value <= SCROLL_WINDOW_MAX) return
  const drop = scrollCount.value - SCROLL_WINDOW_KEEP
  if (drop <= 0) return
  const scroller = scrollerRef.value
  const base = scrollStart.value
  const anchorIdx = base + drop
  const before = scroller ? readParagraphOffset(scroller, anchorIdx) : null
  scrollStart.value = base + drop
  scrollCount.value -= drop
  await nextTick()
  if (unmounted) return
  const el = scrollerRef.value
  if (!el || before == null) return
  const after = readParagraphOffset(el, anchorIdx)
  if (after == null) return
  if (prefs.value.layout === 'vertical') el.scrollLeft += after - before
  else el.scrollTop += after - before
}

function loadMoreScroll(): void {
  const total = props.paragraphs.length
  if (scrollEnd.value >= total) return
  scrollCount.value = Math.min(total - scrollStart.value, scrollCount.value + SCROLL_RENDER_BATCH)
  void compactScrollWindow()
}

/** 当前显示的分片：滚动模式按窗口分批渲染；翻页模式取当前页切片（长段可跨页） */
const visibleSlices = computed<DisplaySlice[]>(() => {
  if (prefs.value.mode === 'scroll') {
    const total = props.paragraphs.length
    const start = Math.max(0, Math.min(total, scrollStart.value))
    const end = Math.min(total, start + scrollCount.value)
    const out: DisplaySlice[] = []
    for (let idx = start; idx < end; idx++) {
      const text = props.paragraphs[idx] ?? ''
      out.push(makeSlice(idx, text, 0, text.length, true, true, headingSet.value.has(idx)))
    }
    return out
  }
  return pageInfo.value?.slices ?? []
})

/** 分段字数前缀和：滚动时每次只算一次 O(1) 前缀差，不再对 25MB 全文反复 countChars */
const charPrefix = computed<number[]>(() => {
  const arr = new Array<number>(props.paragraphs.length)
  let sum = 0
  for (let i = 0; i < props.paragraphs.length; i++) {
    sum += countChars(props.paragraphs[i] ?? '')
    arr[i] = sum
  }
  return arr
})
const totalChars = computed(() => charPrefix.value[charPrefix.value.length - 1] ?? 0)
const charsBefore = computed(() => {
  const p = pageInfo.value
  if (!p || !p.slices.length) return 0
  const first = p.slices[0]
  const prev = first.idx > 0 ? (charPrefix.value[first.idx - 1] ?? 0) : 0
  return prev + first.start
})
const remainingMinutes = computed(() =>
  estimateRemainingMinutes(totalChars.value - charsBefore.value, prefs.value.charsPerMinute),
)
const remainingLabel = computed(() => formatRemaining(remainingMinutes.value))
const pageIndicator = computed(() =>
  prefs.value.mode === 'paged'
    ? `${Math.min(currentPage.value + 1, Math.max(totalPages.value, 1))} / ${Math.max(totalPages.value, 1)}`
    : `${Math.round(progress.value * 100)}%`,
)

// 翻页容器 key：翻页模式按「页 + 字号 + 行高 + 版式 + 测量版本」重建以重放动画
const pageKey = computed(() =>
  prefs.value.mode === 'paged'
    ? `paged:${currentPage.value}:${prefs.value.fontSize}:${prefs.value.lineHeight}:${prefs.value.layout}:${prefs.value.verticalDir}:${measuredRev.value}`
    : `scroll:${prefs.value.fontSize}:${prefs.value.lineHeight}:${prefs.value.layout}:${prefs.value.verticalDir}`,
)
const turnClass = computed(() =>
  prefs.value.mode === 'paged' ? `ird-turn-${turnDir.value}` : '',
)

// 字号变化导致总页数收缩时，夹取当前页，避免落到空白页
watch(totalPages, (n) => {
  if (currentPage.value > n - 1) currentPage.value = Math.max(0, n - 1)
})

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    if (wordPopup.value) {
      closeWordPopup()
      return
    }
    if (tocOpen.value) {
      tocOpen.value = false
      return
    }
    if (settingsOpen.value) {
      settingsOpen.value = false
      return
    }
    if (bookmarkOpen.value) {
      bookmarkOpen.value = false
      return
    }
    if (fullscreen.value) {
      fullscreen.value = false
      return
    }
  }
  if (isEditableTarget(e.target)) return
  if (e.key === '=' || e.key === '+') {
    e.preventDefault()
    bumpFont(1)
    return
  }
  if (e.key === '-' || e.key === '_') {
    e.preventDefault()
    bumpFont(-1)
    return
  }
  if (e.key === ']') {
    e.preventDefault()
    bumpLine(0.1)
    return
  }
  if (e.key === '[') {
    e.preventDefault()
    bumpLine(-0.1)
    return
  }
  // 翻页键仅在翻页模式接管；滚动模式放行默认滚动
  if (prefs.value.mode !== 'paged') return
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
    e.preventDefault()
    goPage(-1)
  } else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
    e.preventDefault()
    goPage(1)
  }
}

function scrollSurfaceTop(): void {
  const scroller = scrollerRef.value
  if (!scroller) return
  if (prefs.value.layout === 'vertical') scroller.scrollLeft = 0
  else scroller.scrollTop = 0
}

function scrollToParagraph(idx: number): void {
  const scroller = scrollerRef.value
  if (!scroller) return
  const target = scroller.querySelector(`p.ird-paragraph[data-para-idx="${idx}"]`) as HTMLElement | null
  if (!target) return
  if (prefs.value.layout === 'vertical') {
    const scRect = scroller.getBoundingClientRect()
    const targetRect = target.getBoundingClientRect()
    scroller.scrollLeft += targetRect.left - scRect.left - 16
  } else {
    const scRect = scroller.getBoundingClientRect()
    const targetRect = target.getBoundingClientRect()
    scroller.scrollTop += targetRect.top - scRect.top - 12
  }
}

function goPage(delta: number, fromAuto = false): void {
  if (!fromAuto && autoFlipPlaying.value) stopAutoFlip()
  const next = currentPage.value + delta
  if (next < 0 || next >= totalPages.value) return
  turnDir.value = delta >= 0 ? 'next' : 'prev'
  currentPage.value = next
  openAnnot.value = null
  scrollSurfaceTop()
  currentParaIndex.value = pageInfo.value?.paraStart ?? 0
  emit('progress', currentParaIndex.value)
}

function setMode(mode: ReaderMode): void {
  if (mode === prefs.value.mode) return
  stopAutoFlip()
  const anchor = currentParaIndex.value || pageInfo.value?.paraStart || 0
  currentParaIndex.value = anchor
  turnDir.value = 'next'
  measuredPages.value = null
  setPref('mode', mode)
  nextTick(() => {
    if (mode === 'paged') {
      currentPage.value = pageForParagraph(pages.value, anchor)
      scrollSurfaceTop()
      scheduleMeasure()
    } else {
      scrollProgrammaticallyTo(anchor)
    }
  })
}

function bumpFont(delta: number): void {
  setPref('fontSize', clampFontSize(prefs.value.fontSize + delta))
}

function bumpLine(delta: number): void {
  setPref('lineHeight', clampLineHeight(prefs.value.lineHeight + delta))
}

/** 程序化滚动期间屏蔽 onScroll 回写：避免切模式/跳段瞬间按旧布局误算进度并写坏 lastPosition */
let suppressScrollSync = false
let suppressScrollResetTimer: number | undefined

function scrollProgrammaticallyTo(idx: number): void {
  ensureScrollWindow(idx)
  nextTick(() => {
    suppressScrollSync = true
    scrollToParagraph(idx)
    if (suppressScrollResetTimer !== undefined) window.clearTimeout(suppressScrollResetTimer)
    suppressScrollResetTimer = window.setTimeout(() => {
      suppressScrollSync = false
      suppressScrollResetTimer = undefined
    }, 140)
  })
}

function onScroll(): void {
  if (wordPopup.value) closeWordPopup()
  if (prefs.value.mode !== 'scroll' || !scrollerRef.value) return
  if (suppressScrollSync) return
  const scroller = scrollerRef.value
  // 隐藏/零尺寸布局（含 jsdom）下所有 rect 都为 0，不能据此回写进度
  if (scroller.clientWidth === 0 && scroller.clientHeight === 0) return
  const ps = scroller.querySelectorAll('p.ird-paragraph')
  if (!ps.length) return
  const isVertical = prefs.value.layout === 'vertical'
  const baseIdx = scrollStart.value
  const scRect = scroller.getBoundingClientRect()
  let idx = baseIdx
  for (let i = 0; i < ps.length; i++) {
    const el = ps[i] as HTMLElement
    // p.ird-paragraph 的 offsetParent 是 .ird-para-block，offsetTop 恒为 0；
    // 必须用 getBoundingClientRect 相对滚动视口顶边判断，否则会把整窗最后一段当成当前位置。
    const r = el.getBoundingClientRect()
    const off = isVertical ? r.left - scRect.left : r.top - scRect.top
    if (off <= 24) idx = baseIdx + i
    else break
  }
  currentPage.value = pageForParagraph(pages.value, idx)
  currentParaIndex.value = idx
  emit('progress', idx)
  // 快滚到底部附近自动续下一批（按钮仍保留，键盘/读屏也能加载）
  if (scrollEnd.value < props.paragraphs.length) {
    const nearEnd = isVertical
      ? scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 900
      : scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 900
    if (nearEnd) loadMoreScroll()
  }
}

// ---- 排版方向（横板 / 竖板） ----

function setLayout(layout: ReaderLayout): void {
  if (layout === prefs.value.layout) return
  setPref('layout', layout)
}

function doReset(): void {
  handsfree.dispose()
  reset()
}

function applyResume(): void {
  const idx = props.resumeIndex
  if (!idx || idx <= 0) return
  const safe = Math.max(0, Math.min(props.paragraphs.length - 1, idx))
  currentParaIndex.value = safe
  if (prefs.value.mode === 'paged') {
    currentPage.value = pageForParagraph(pages.value, safe)
    scrollSurfaceTop()
  } else {
    scrollProgrammaticallyTo(safe)
  }
}

// ============================================================
// 真实 DOM 测量分页：按当前屏幕可用宽高 / 字号 / 行距 / 横竖排切页
// - 短段整段放置；长段按字符二分切前缀，可跨页（正文不截断）
// - 仅浏览器真实布局生效；jsdom / 尺寸为 0 时自动回退旧字符分页
// ============================================================

function scheduleMeasure(delay = 0): void {
  if (measureTimer) clearTimeout(measureTimer)
  measureTimer = setTimeout(() => {
    measureTimer = null
    void measurePages()
  }, delay)
}

function onWindowResize(): void {
  if (prefs.value.mode !== 'paged') return
  measuredPages.value = null
  scheduleMeasure(160)
}

/** 探测块：与真实正文共享同一套 CSS 类与字体/行高/书写模式；返回块尺寸（横排高 / 竖排宽） */
function measureProbe(
  probe: HTMLElement,
  idx: number,
  start: number,
  end: number,
  first: boolean,
  isVertical: boolean,
): number {
  const full = props.paragraphs[idx] ?? ''
  const text = full.slice(start, end)
  const heading = headingSet.value.has(idx) && start === 0
  const scopeAttr = Array.from(probe.attributes).find(a => a.name.startsWith('data-v-'))?.name
  let block = probe.firstElementChild as HTMLElement | null
  if (!block) {
    block = document.createElement('div')
    if (scopeAttr) block.setAttribute(scopeAttr, '')
    const fresh = document.createElement('p')
    if (scopeAttr) fresh.setAttribute(scopeAttr, '')
    block.appendChild(fresh)
    probe.appendChild(block)
  }
  if (scopeAttr && !block.hasAttribute(scopeAttr)) block.setAttribute(scopeAttr, '')
  block.className = 'ird-para-block' + (heading ? ' is-heading' : '')
  const p = block.firstElementChild as HTMLElement
  if (scopeAttr && !p.hasAttribute(scopeAttr)) p.setAttribute(scopeAttr, '')
  p.className = 'ird-paragraph' + (first ? ' is-first-slice' : '') + (heading ? ' is-heading' : '')
  const shownText = displayPara(text)
  p.textContent = heading && start === 0 ? shownText.replace(/^#{1,6}\s+/, '') : shownText
  const rect = block.getBoundingClientRect()
  const size = isVertical ? rect.width : rect.height
  return Number.isFinite(size) && size > 0 ? size : 0
}

function safeMid(text: string, mid: number, lo: number, hi: number): number {
  let m = mid
  if (m > lo && m < text.length) {
    const codePrev = text.charCodeAt(m - 1)
    const codeAt = text.charCodeAt(m)
    // 不把代理对拆成两半
    if (codePrev >= 0xd800 && codePrev <= 0xdbff && codeAt >= 0xdc00 && codeAt <= 0xdfff) {
      if (m + 1 <= hi) m += 1
      else m -= 1
    }
  }
  return m
}

/** 在某段 [start, full.length) 内二分找能放进 avail 的最大前缀终点 */
function findMaxPrefix(
  probe: HTMLElement,
  idx: number,
  start: number,
  first: boolean,
  avail: number,
  isVertical: boolean,
  eps: number,
): number {
  const text = props.paragraphs[idx] ?? ''
  let lo = start + 1
  let hi = text.length
  let best = start
  while (lo <= hi) {
    const mid = safeMid(text, (lo + hi) >> 1, start, hi)
    const size = measureProbe(probe, idx, start, mid, first, isVertical)
    if (size > 0 && size <= avail + eps) {
      best = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return best
}

async function measurePages(): Promise<void> {
  const seq = ++measureSeq
  if (unmounted) return
  if (prefs.value.mode !== 'paged') {
    measuredPages.value = null
    adaptiveCharCap.value = null
    return
  }
  const surface = scrollerRef.value
  const pageEl = pageRef.value
  if (!surface || !pageEl || typeof window === 'undefined') return
  const rect = pageEl.getBoundingClientRect()
  if (rect.width < 48 || rect.height < 48) {
    measuredPages.value = null
    return
  }
  const cs = window.getComputedStyle(pageEl)
  const padL = parseFloat(cs.paddingLeft) || 0
  const padR = parseFloat(cs.paddingRight) || 0
  const padT = parseFloat(cs.paddingTop) || 0
  const padB = parseFloat(cs.paddingBottom) || 0
  const W = (pageEl.clientWidth || rect.width) - padL - padR
  const H = (pageEl.clientHeight || rect.height) - padT - padB
  if (W < 48 || H < 48) {
    measuredPages.value = null
    return
  }
  const paragraphs = props.paragraphs
  if (!paragraphs.length) {
    measuredPages.value = []
    measuredRev.value++
    return
  }
  const isVertical = prefs.value.layout === 'vertical'
  // 大书兜底分页：用真实页面宽高 + 当前字号/行距估算每屏容量，手机竖屏自动比桌面 420 字更满且不裁字。
  const fs = Math.max(8, prefs.value.fontSize)
  const lh = Math.max(1, prefs.value.lineHeight)
  const perLine = Math.max(1, Math.floor((isVertical ? H : W) / (fs * 1.03)))
  const lineCount = Math.max(1, Math.floor((isVertical ? W : H) / (fs * lh)))
  const estimatedCap = Math.min(1200, Math.max(120, Math.round(perLine * lineCount * 0.88)))
  if (adaptiveCharCap.value !== estimatedCap) {
    const anchor = currentParaIndex.value || pageInfo.value?.paraStart || 0
    adaptiveCharCap.value = estimatedCap
    nextTick(() => {
      if (unmounted || prefs.value.mode !== 'paged') return
      currentPage.value = pageForParagraph(pages.value, anchor)
      currentParaIndex.value = pageInfo.value?.paraStart ?? anchor
      scrollSurfaceTop()
    })
  }
  // 超大书（25MB 级）不做逐段 DOM 实测分页：数万段测量会连续 reflow 数十秒甚至卡死。
  // 回退字符分页仍只渲染当前页切片；滚动模式不受影响。
  if (paragraphs.length > 3000 || totalChars.value > 800_000) {
    measuredPages.value = null
    return
  }
  // 横排：高度是主约束；竖排：行内（纵向）受 H 约束，栏位（横向）受 W 约束 → 主约束是 W
  const availMain = isVertical ? W : H
  const probe = document.createElement('div')
  probe.className = 'ird-measure-probe'
  // 探针是脚本新建节点：必须带上 Vue scoped 样式属性，否则测到的是浏览器默认 p 样式（无缩进/无行距/无字距）
  const pageScopeAttr = Array.from(pageEl.attributes).find(a => a.name.startsWith('data-v-'))?.name
  if (pageScopeAttr) probe.setAttribute(pageScopeAttr, '')
  probe.setAttribute('aria-hidden', 'true')
  if (isVertical) {
    probe.style.height = `${H}px`
    probe.style.width = 'max-content'
  } else {
    probe.style.width = `${W}px`
    probe.style.height = 'auto'
  }
  surface.appendChild(probe)

  const cleanup = (): void => {
    if (probe.parentNode) probe.parentNode.removeChild(probe)
  }

  try {
    const eps = 0.6
    const result: DisplayPage[] = []
    let slices: DisplaySlice[] = []
    let used = 0
    let charCount = 0
    let sinceYield = 0

    const flushPage = (): void => {
      if (!slices.length) return
      const firstSlice = slices[0]
      const lastSlice = slices[slices.length - 1]
      result.push({
        index: result.length,
        paraStart: firstSlice.idx,
        paraEnd: lastSlice.idx + 1,
        charCount,
        slices,
      })
      slices = []
      used = 0
      charCount = 0
    }

    let i = 0
    let cursor = 0
    let firstSlice = true
    while (i < paragraphs.length) {
      const full = paragraphs[i] ?? ''
      if (!full.length) { i++; cursor = 0; firstSlice = true; continue }
      // 章标题另起一页：避免点目录后只看到标题贴在上一章页尾，正文还在下一页
      if (cursor === 0 && headingSet.value.has(i) && used > 0) {
        flushPage()
        continue
      }

      const sizeFull = measureProbe(probe, i, cursor, full.length, firstSlice, isVertical)
      if (sizeFull <= 0) {
        // 浏览器无法给出有效尺寸（极旧内核/隐藏容器）→ 整体退回旧分页，避免空白页
        cleanup()
        measuredPages.value = null
        return
      }

      if (used + sizeFull <= availMain + eps) {
        slices.push(makeSlice(i, full.slice(cursor), cursor, full.length, firstSlice, true, headingSet.value.has(i)))
        used += sizeFull
        charCount += countChars(full.slice(cursor))
        i++
        cursor = 0
        firstSlice = true
      } else {
        const remaining = availMain - used
        if (used > 0 && remaining > Math.max(18, prefs.value.fontSize * 1.2)) {
          const prefixEnd = findMaxPrefix(probe, i, cursor, firstSlice, remaining, isVertical, eps)
          if (prefixEnd > cursor) {
            slices.push(makeSlice(i, full.slice(cursor, prefixEnd), cursor, prefixEnd, firstSlice, false, headingSet.value.has(i)))
            charCount += countChars(full.slice(cursor, prefixEnd))
            used = availMain // 页已放满
            flushPage()
            cursor = prefixEnd
            firstSlice = false
            continue
          }
        }
        if (used > 0) {
          // 本页剩余空间不足一行：换页后重新按整页评估该段
          flushPage()
          continue
        }
        // 当前页为空且整段超出一页：切出能放下的最大前缀，长段跨页
        const prefixEnd = findMaxPrefix(probe, i, cursor, firstSlice, availMain, isVertical, eps)
        if (prefixEnd <= cursor) {
          // 连一个字都放不下：退避防死循环，标记失败回退旧分页
          cleanup()
          measuredPages.value = null
          return
        }
        const isLast = prefixEnd >= full.length
        slices.push(makeSlice(i, full.slice(cursor, prefixEnd), cursor, prefixEnd, firstSlice, isLast, headingSet.value.has(i)))
        charCount += countChars(full.slice(cursor, prefixEnd))
        if (isLast) {
          i++
          cursor = 0
          firstSlice = true
          flushPage()
        } else {
          flushPage()
          cursor = prefixEnd
          firstSlice = false
        }
      }

      sinceYield++
      if (sinceYield >= 60) {
        sinceYield = 0
        await new Promise<void>(resolve => setTimeout(resolve, 0))
        if (seq !== measureSeq || unmounted) return
      }
    }
    flushPage()
    cleanup()

    if (seq !== measureSeq || unmounted) return
    if (!result.length) {
      measuredPages.value = null
      return
    }
    const anchor = currentParaIndex.value
    measuredRev.value++
    measuredPages.value = result
    await nextTick()
    if (seq !== measureSeq || unmounted) return
    if (prefs.value.mode === 'paged') {
      const nextPage = pageForParagraph(result, anchor)
      currentPage.value = Math.max(0, Math.min(result.length - 1, nextPage))
      currentParaIndex.value = pageInfo.value?.paraStart ?? anchor
      scrollSurfaceTop()
    }
  } finally {
    cleanup()
  }
}

// 版式/正文变化：清空旧测量并重测；翻页模式下保留当前段锚点
watch(
  () => [
    prefs.value.fontSize,
    prefs.value.lineHeight,
    prefs.value.layout,
    prefs.value.verticalDir,
    prefs.value.hyphenate,
    prefs.value.textLang,
    prefs.value.zhVariant,
    props.paragraphs,
  ],
  () => {
    measuredPages.value = null
    if (prefs.value.mode === 'paged') scheduleMeasure()
  },
)
watch(
  () => prefs.value.mode,
  (mode) => {
    measuredPages.value = null
    if (mode === 'paged') {
      const anchor = currentParaIndex.value
      nextTick(() => {
        currentPage.value = pageForParagraph(pages.value, anchor)
        scrollSurfaceTop()
        scheduleMeasure()
      })
    }
  },
)

// 正文更换 → 回到首页并尝试续读定位
watch(
  () => props.paragraphs,
  () => {
    currentParaIndex.value = 0
    currentPage.value = 0
    openAnnot.value = null
    resetScrollWindow()
    nextTick(applyResume)
  },
)
watch(() => props.resumeIndex, () => nextTick(applyResume))
watch(() => props.resumeToken, () => nextTick(applyResume))
onMounted(() => {
  applyResume()
  status.startClock()
  status.loadBattery()
  eyeRestTimer = setInterval(tickEyeRest, 30_000)
  window.addEventListener('mousedown', onDocMouseDown)
  window.addEventListener('resize', onWindowResize)
  if (prefs.value.mode === 'paged') scheduleMeasure()
  nextTick(() => {
    const el = pageRef.value
    if (el && typeof ResizeObserver !== 'undefined') {
      lastPageW = el.clientWidth
      lastPageH = el.clientHeight
      resizeObserver = new ResizeObserver(() => {
        if (unmounted || prefs.value.mode !== 'paged') return
        const w = el.clientWidth
        const h = el.clientHeight
        if (w === lastPageW && h === lastPageH) return
        lastPageW = w
        lastPageH = h
        measuredPages.value = null
        scheduleMeasure(120)
      })
      resizeObserver.observe(el)
    }
  })
})
onBeforeUnmount(() => {
  unmounted = true
  measureSeq++
  if (measureTimer) { clearTimeout(measureTimer); measureTimer = null }
  resizeObserver?.disconnect()
  resizeObserver = null
  window.removeEventListener('resize', onWindowResize)
  status.stopClock()
  handsfree.dispose()
  if (eyeRestTimer) { clearInterval(eyeRestTimer); eyeRestTimer = null }
  disposePomodoro()
  window.removeEventListener('mousedown', onDocMouseDown)
})
</script>

<style scoped>
/* ============================================================
   沉浸阅读器 · 书页视觉
   纸白/米黄/护眼绿/暗夜四主题由 --ird-* 变量驱动；
   正文是书页，不是卡片；所有旧功能收进顶栏抽屉与底部细栏。
   ============================================================ */
.ird-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--ird-bg);
  color: var(--ird-text);
  font-family: "Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", Georgia, "Times New Roman", serif;
  transition: background-color 0.25s ease, color 0.25s ease;
  -webkit-font-smoothing: antialiased;
}

.ird-panel.is-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 9960;
  height: 100dvh;
}

/* ---------- 顶栏 ---------- */
.ird-bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  padding: 0 clamp(12px, 3.4vw, 36px);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif;
  color: var(--ird-text);
  background: var(--ird-bg);
  position: relative;
  z-index: 28;
}

.ird-back {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: 0 0 auto;
  height: 40px;
  padding: 0 8px 0 2px;
  border: none;
  background: transparent;
  color: var(--ird-text);
  font: inherit;
  font-size: 13px;
  opacity: 0.82;
  cursor: pointer;
  border-radius: 8px;
}
.ird-back:hover { opacity: 1; background: color-mix(in srgb, var(--ird-text) 6%, transparent); }
.ird-back-arrow { font-size: 24px; line-height: 1; margin-top: -2px; font-family: Georgia, serif; }
.ird-back-text { letter-spacing: 0.02em; }

.ird-bar-title {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1px;
}
.ird-title {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: var(--ird-text);
  opacity: 0.92;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ird-chapter {
  font-size: 11px;
  line-height: 1.3;
  color: var(--ird-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ird-bar-tools {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: 0 0 auto;
}
.ird-clock, .ird-remain {
  font-size: 11px;
  color: var(--ird-muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.ird-clock { margin-right: 2px; }
.ird-remain { margin-right: 4px; }
.ird-battery { font-size: 11px; color: var(--ird-muted); white-space: nowrap; margin-right: 4px; }

.ird-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 40px;
  height: 36px;
  padding: 0 9px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--ird-text);
  font-family: inherit;
  font-size: 13px;
  line-height: 1;
  opacity: 0.78;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.16s ease, opacity 0.16s ease, color 0.16s ease;
}
.ird-icon-btn:hover { opacity: 1; background: color-mix(in srgb, var(--ird-text) 6%, transparent); }
.ird-icon-btn.active { opacity: 1; color: var(--ird-accent); }
.ird-aa-btn { font-family: Georgia, "Times New Roman", serif; font-size: 15px; font-weight: 600; }
.ird-inline-btn { min-width: 0; height: 32px; padding: 0 10px; border: 1px solid color-mix(in srgb, var(--ird-text) 14%, transparent); }

/* ---------- 目录抽屉 ---------- */
.ird-toc-backdrop {
  position: absolute;
  inset: 0;
  z-index: 44;
  display: flex;
  justify-content: flex-start;
  background: rgba(12, 11, 9, 0.34);
  backdrop-filter: blur(2px);
  animation: irdFadeIn 0.18s ease;
}
.ird-toc-drawer {
  width: min(340px, 86%);
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--ird-bg);
  color: var(--ird-text);
  box-shadow: 10px 0 40px rgba(0, 0, 0, 0.18);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif;
  animation: irdDrawerIn 0.22s ease;
}
.ird-toc-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 18px 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--ird-text) 8%, transparent);
}
.ird-toc-head-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ird-toc-head-text strong { font-size: 16px; letter-spacing: 0.08em; color: var(--ird-text); }
.ird-toc-head-text span { font-size: 11px; color: var(--ird-muted); }
.ird-drawer-close {
  flex: 0 0 auto;
  border: none;
  background: transparent;
  color: var(--ird-muted);
  font: inherit;
  font-size: 12px;
  padding: 8px 10px;
  border-radius: 8px;
  cursor: pointer;
}
.ird-drawer-close:hover { color: var(--ird-text); background: color-mix(in srgb, var(--ird-text) 6%, transparent); }
.ird-toc-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 8px 28px;
  overscroll-behavior: contain;
}
.ird-toc-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  box-sizing: border-box;
  padding: 11px 12px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--ird-text);
  font: inherit;
  font-size: 13.5px;
  line-height: 1.45;
  text-align: left;
  cursor: pointer;
}
.ird-toc-item:hover { background: color-mix(in srgb, var(--ird-text) 5%, transparent); }
.ird-toc-item.active {
  background: color-mix(in srgb, var(--ird-accent) 13%, transparent);
  color: var(--ird-accent);
  font-weight: 600;
}
.ird-toc-item-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ird-toc-item-dot { flex: 0 0 auto; width: 5px; height: 5px; border-radius: 50%; background: var(--ird-accent); }

/* ---------- 设置抽屉 ---------- */
.ird-settings {
  position: absolute;
  top: 54px;
  right: clamp(8px, 2.4vw, 24px);
  z-index: 38;
  width: min(368px, calc(100% - 16px));
  max-height: calc(100% - 76px);
  overflow-y: auto;
  box-sizing: border-box;
  padding: 14px 16px 16px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--ird-bg) 95%, var(--ird-text) 5%);
  border: 1px solid color-mix(in srgb, var(--ird-text) 12%, transparent);
  box-shadow: 0 18px 54px rgba(0, 0, 0, 0.22);
  color: var(--ird-text);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overscroll-behavior: contain;
}
.ird-settings-head { display: flex; align-items: center; justify-content: space-between; }
.ird-settings-head strong { font-size: 14px; letter-spacing: 0.06em; }

.ird-config-row, .ird-eye-config, .ird-turn-config, .ird-toolbar-config, .ird-advanced-row, .ird-layouts, .ird-steppers {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}
.ird-config-label {
  flex: 0 0 auto;
  min-width: 42px;
  font-size: 11px;
  color: var(--ird-muted);
  letter-spacing: 0.04em;
}
.ird-mode-row .ird-modes { display: flex; gap: 6px; }
.ird-toolbar-config .ird-config-label { flex-basis: 100%; }

.ird-mode {
  border: 1px solid color-mix(in srgb, var(--ird-text) 15%, transparent);
  background: transparent;
  color: var(--ird-text);
  font: inherit;
  font-size: 12px;
  line-height: 1;
  padding: 8px 13px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.ird-mode:hover { border-color: color-mix(in srgb, var(--ird-text) 32%, transparent); }
.ird-mode.active {
  background: var(--ird-accent);
  border-color: var(--ird-accent);
  color: var(--ird-bg);
}
.ird-mode.ird-sub { padding: 7px 10px; font-size: 11px; }

.ird-themes { display: flex; align-items: center; gap: 9px; }
.ird-theme-swatch {
  width: 30px;
  height: 30px;
  padding: 0;
  border-radius: 50%;
  border: 2px solid;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-sizing: border-box;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.ird-theme-swatch:hover { transform: scale(1.06); }
.ird-theme-swatch.active { box-shadow: 0 0 0 2px var(--ird-bg), 0 0 0 4px var(--ird-accent); }
.ird-theme-dot { width: 9px; height: 9px; border-radius: 50%; opacity: 0.85; }

.ird-stepper { display: inline-flex; align-items: center; gap: 2px; }
.ird-step {
  border: 1px solid transparent;
  background: color-mix(in srgb, var(--ird-text) 6%, transparent);
  color: var(--ird-text);
  font: inherit;
  font-size: 12px;
  min-width: 34px;
  height: 32px;
  padding: 0 9px;
  border-radius: 8px;
  cursor: pointer;
  white-space: nowrap;
}
.ird-step:hover { background: color-mix(in srgb, var(--ird-text) 11%, transparent); }
.ird-step-on { background: var(--ird-accent); color: var(--ird-bg); }
.ird-step-on:hover { background: var(--ird-accent); }
.ird-step-val {
  display: inline-block;
  min-width: 40px;
  text-align: center;
  font-size: 12px;
  color: var(--ird-text);
  font-variant-numeric: tabular-nums;
}
.ird-gesture-select {
  height: 32px;
  max-width: 132px;
  border: 1px solid color-mix(in srgb, var(--ird-text) 15%, transparent);
  border-radius: 8px;
  background: transparent;
  color: var(--ird-text);
  font: inherit;
  font-size: 12px;
  padding: 0 6px;
}
.ird-gesture-select option { color: #222; background: #fff; }
.ird-reset {
  margin-left: auto;
  border: none;
  background: transparent;
  color: var(--ird-muted);
  font: inherit;
  font-size: 12px;
  padding: 6px 8px;
  cursor: pointer;
  border-radius: 6px;
}
.ird-reset:hover { color: var(--ird-text); }

.ird-config-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: var(--ird-muted);
  cursor: pointer;
}
.ird-config-check { accent-color: var(--ird-accent); margin: 0; }

.ird-advanced-row {
  padding-top: 10px;
  border-top: 1px solid color-mix(in srgb, var(--ird-text) 8%, transparent);
}
.ird-advanced-row .ird-nav {
  border: 1px solid color-mix(in srgb, var(--ird-text) 14%, transparent);
  border-radius: 8px;
  padding: 7px 11px;
  font-size: 12px;
  color: var(--ird-text);
  background: transparent;
}
.ird-advanced-row .ird-icon-btn { border: 1px solid color-mix(in srgb, var(--ird-text) 14%, transparent); height: 32px; }

.ird-gesture-pop {
  border-top: 1px solid color-mix(in srgb, var(--ird-text) 8%, transparent);
  padding-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.ird-gesture-pop-title { font-size: 12px; color: var(--ird-muted); }
.ird-gesture-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.ird-gesture-label { font-size: 12px; color: var(--ird-text); }
.ird-gesture-row .ird-gesture-select { flex: 1; max-width: 170px; }

/* ---------- 位置书签抽屉 ---------- */
.ird-bookmark-pop {
  position: absolute;
  top: 54px;
  right: clamp(8px, 2.4vw, 24px);
  z-index: 36;
  width: min(340px, calc(100% - 16px));
  max-height: calc(100% - 78px);
  overflow-y: auto;
  box-sizing: border-box;
  padding: 14px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--ird-bg) 95%, var(--ird-text) 5%);
  border: 1px solid color-mix(in srgb, var(--ird-text) 12%, transparent);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.2);
  color: var(--ird-text);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif;
}
.ird-bookmark-pop-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 10px;
}
.ird-bm-add {
  border: 1px solid color-mix(in srgb, var(--ird-accent) 45%, transparent);
  background: color-mix(in srgb, var(--ird-accent) 10%, transparent);
  color: var(--ird-accent);
  font: inherit;
  font-size: 12px;
  padding: 6px 10px;
  border-radius: 999px;
  cursor: pointer;
}
.ird-bm-empty { font-size: 12px; color: var(--ird-muted); line-height: 1.6; padding: 10px 2px; }
.ird-bm-list { display: flex; flex-direction: column; gap: 4px; }
.ird-bm-row { display: flex; align-items: center; gap: 4px; }
.ird-bm-jump {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  border: none;
  background: transparent;
  color: var(--ird-text);
  font: inherit;
  text-align: left;
  padding: 8px 9px;
  border-radius: 8px;
  cursor: pointer;
}
.ird-bm-jump:hover { background: color-mix(in srgb, var(--ird-text) 6%, transparent); }
.ird-bm-label { font-size: 12.5px; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ird-bm-pos { font-size: 10.5px; color: var(--ird-muted); }
.ird-bm-del {
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
  border: none;
  background: transparent;
  color: var(--ird-muted);
  border-radius: 8px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.ird-bm-del:hover { color: var(--ird-accent); background: color-mix(in srgb, var(--ird-text) 6%, transparent); }

/* ---------- 阅读面 ---------- */
.ird-surface {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  outline: none;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  background: var(--ird-bg);
}
.ird-surface.mode-paged { overflow: hidden; }
.ird-surface[tabindex]:focus-visible { outline: none; }

.ird-page {
  position: relative;
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  box-sizing: border-box;
  padding: clamp(18px, 3.2vh, 36px) clamp(22px, 5.5vw, 56px) 44px;
  color: var(--ird-text);
  z-index: 2;
}
.ird-surface.mode-paged .ird-page {
  height: 100%;
  padding-top: clamp(14px, 2.8vh, 30px);
  padding-bottom: clamp(10px, 2vh, 18px);
  overflow: hidden;
}

.ird-para-block {
  position: relative;
  margin: 0;
  padding-block-end: 0.82em;
  box-sizing: border-box;
}
.ird-page > .ird-para-block:last-child { padding-block-end: 0; }
.ird-para-block.is-heading {
  padding-block-start: 0.7em;
  padding-block-end: 0.9em;
}

.ird-paragraph {
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
  text-align: justify;
  text-justify: inter-ideograph;
  letter-spacing: 0.015em;
  white-space: normal;
  word-break: normal;
  cursor: pointer;
  transition: text-decoration-color 0.15s ease;
}
.ird-paragraph.is-first-slice { text-indent: 2em; }
.ird-paragraph.is-heading {
  text-align: center;
  font-weight: 700;
  font-size: 1.16em;
  line-height: 1.5;
  letter-spacing: 0.08em;
  text-indent: 0;
  margin: 0.15em 0 0.25em;
}
.ird-paragraph.highlighted {
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--ird-mark, var(--ird-accent)) 68%, transparent);
  text-decoration-thickness: 2px;
  text-underline-offset: 0.22em;
}

.ird-search-mark {
  background: color-mix(in srgb, var(--ird-accent) 26%, transparent);
  color: inherit;
  border-radius: 2px;
  padding: 0 0.04em;
}
.ird-search-mark.is-current {
  background: var(--ird-accent);
  color: var(--ird-bg);
}

.ird-scroll-more {
  display: flex;
  justify-content: center;
  padding: 22px 0 10px;
}
.ird-scroll-more .ird-step {
  height: 36px;
  padding: 0 16px;
  font-size: 12px;
}

.ird-empty {
  text-align: center;
  color: var(--ird-muted);
  padding: 72px 16px;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 13px;
}

/* 护眼遮罩 */
.ird-blue-overlay, .ird-ruler-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 6;
}
.ird-blue-overlay { mix-blend-mode: multiply; }
.ird-ruler-overlay { z-index: 7; }

/* 翻页热区 */
.ird-hotzone {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 8;
  width: 20%;
  max-width: 120px;
  border: none;
  background: transparent;
  color: var(--ird-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  padding: 0;
  opacity: 0;
  transition: opacity 0.18s ease;
}
.ird-hotzone:hover:not(:disabled) { opacity: 0.8; }
.ird-hotzone-prev { left: 0; justify-content: flex-start; padding-left: 6px; }
.ird-hotzone-next { right: 0; justify-content: flex-end; padding-right: 6px; }
.ird-hotzone:disabled { pointer-events: none; opacity: 0; }
.ird-hotzone-glyph { display: block; }

/* 批注（段末角标 / 想法气泡 / 弹层） */
.ird-annot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.ird-annot-badge {
  border: 1px solid color-mix(in srgb, var(--ird-text) 14%, transparent);
  background: color-mix(in srgb, var(--ird-bg) 90%, var(--ird-text) 10%);
  color: var(--ird-muted);
  font: inherit;
  font-size: 11px;
  line-height: 1;
  padding: 6px 9px;
  border-radius: 999px;
  cursor: pointer;
}
.ird-annot-badge.has-thoughts {
  border-color: color-mix(in srgb, var(--ird-accent) 40%, transparent);
  color: var(--ird-accent);
}
.ird-thought-bubble {
  max-width: min(260px, 72%);
  border: none;
  background: color-mix(in srgb, var(--ird-accent) 10%, transparent);
  color: var(--ird-text);
  font: inherit;
  font-size: 11.5px;
  line-height: 1.45;
  padding: 6px 10px;
  border-radius: 10px 10px 10px 3px;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ird-annot-pop {
  margin-top: 6px;
  padding: 10px 12px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--ird-text) 6%, transparent);
  border-left: 2px solid var(--ird-accent);
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.ird-annot-item { display: flex; flex-direction: column; gap: 3px; }
.ird-annot-quote { font-size: 12px; line-height: 1.55; color: var(--ird-muted); }
.ird-annot-note { font-size: 12.5px; line-height: 1.55; color: var(--ird-text); }

/* 测量探针：与正文同样式但不可见、不参与布局 */
.ird-measure-probe {
  position: absolute !important;
  top: 0;
  left: 0;
  visibility: hidden !important;
  pointer-events: none !important;
  z-index: -1;
  display: block;
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

/* ---------- 底栏 ---------- */
.ird-footer {
  flex: 0 0 auto;
  position: relative;
  z-index: 26;
  padding: 0 clamp(12px, 3.4vw, 36px);
  background: var(--ird-bg);
  color: var(--ird-muted);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif;
}
.ird-progress {
  height: 2px;
  border-radius: 2px;
  overflow: hidden;
  background: color-mix(in srgb, var(--ird-text) 8%, transparent);
}
.ird-progress-fill {
  height: 100%;
  background: var(--ird-accent);
  transition: width 0.2s ease;
}
.ird-footer-row {
  min-height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
}
.ird-indicator {
  font-size: 11px;
  letter-spacing: 0.06em;
  color: var(--ird-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ird-nav {
  border: none;
  background: transparent;
  color: var(--ird-muted);
  font-family: inherit;
  font-size: 12px;
  line-height: 1;
  padding: 8px 10px;
  min-height: 34px;
  border-radius: 8px;
  cursor: pointer;
  white-space: nowrap;
}
.ird-nav:hover:not(:disabled) { color: var(--ird-text); background: color-mix(in srgb, var(--ird-text) 6%, transparent); }
.ird-nav:disabled { opacity: 0.28; cursor: default; }

.ird-dict-input, .ird-search-input {
  height: 34px;
  border: 1px solid color-mix(in srgb, var(--ird-text) 16%, transparent);
  border-radius: 8px;
  background: transparent;
  color: var(--ird-text);
  font: inherit;
  font-size: 12.5px;
  padding: 0 10px;
  box-sizing: border-box;
  outline: none;
}
.ird-dict-input { width: 100%; margin: 6px 0 10px; }
.ird-dict-input:focus, .ird-search-input:focus { border-color: var(--ird-accent); }
.ird-dict-input::placeholder, .ird-search-input::placeholder { color: var(--ird-muted); }

.ird-search-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 0 10px;
  border-top: 1px solid color-mix(in srgb, var(--ird-text) 8%, transparent);
}
.ird-search-input { flex: 1 1 130px; min-width: 100px; }
.ird-search-count { font-size: 11px; color: var(--ird-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.ird-search-regex { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: var(--ird-muted); white-space: nowrap; }
.ird-search-row .ird-nav { border: 1px solid color-mix(in srgb, var(--ird-text) 14%, transparent); min-height: 30px; padding: 6px 8px; }

/* 阅读番茄钟（设置抽屉 + 悬浮计时 + 完成提示） */
.ird-pomo-config {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid color-mix(in srgb, var(--ird-text) 10%, transparent);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ird-pomo-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ird-pomo-stat { font-size: 11px; color: var(--ird-muted); font-variant-numeric: tabular-nums; }
.ird-pomo-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.ird-pomo-start {
  border-color: color-mix(in srgb, var(--ird-accent, var(--ird-text)) 52%, transparent) !important;
  color: var(--ird-accent, var(--ird-text)) !important;
  font-weight: 600;
}
.ird-pomo-hint { margin: 0; font-size: 11px; line-height: 1.5; color: var(--ird-muted); }
.ird-pomo-pill {
  position: absolute;
  left: 16px;
  bottom: 62px;
  z-index: 43;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px 8px 12px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--ird-text) 14%, transparent);
  background: color-mix(in srgb, var(--ird-bg) 94%, var(--ird-text) 6%);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.16);
  color: var(--ird-text);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
  backdrop-filter: blur(8px);
}
.ird-pomo-pill.is-paused { opacity: 0.78; }
.ird-pomo-pill-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #c9634a;
  box-shadow: 0 0 0 3px rgba(201, 99, 74, 0.18);
}
.ird-pomo-pill.is-paused .ird-pomo-pill-dot { background: var(--ird-muted); box-shadow: none; }
.ird-pomo-pill-time { font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: 0.03em; }
.ird-pomo-pill-label { color: var(--ird-muted); font-size: 11px; }
.ird-pomo-pill-btn {
  border: none;
  background: color-mix(in srgb, var(--ird-text) 8%, transparent);
  color: var(--ird-text);
  font-family: inherit;
  font-size: 11px;
  line-height: 1;
  padding: 6px 8px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
}
.ird-pomo-pill-btn:hover { background: color-mix(in srgb, var(--ird-text) 15%, transparent); }
.ird-pomo-done {
  position: absolute;
  left: 50%;
  bottom: 62px;
  transform: translateX(-50%);
  z-index: 44;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: calc(100% - 28px);
  box-sizing: border-box;
  padding: 9px 12px 9px 16px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ird-bg) 94%, var(--ird-text) 6%);
  border: 1px solid color-mix(in srgb, var(--ird-text) 12%, transparent);
  box-shadow: 0 10px 34px rgba(0, 0, 0, 0.18);
  color: var(--ird-text);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 12.5px;
}

/* 护眼提醒 */
.ird-eye-rest {
  position: absolute;
  left: 50%;
  bottom: 58px;
  transform: translateX(-50%);
  z-index: 42;
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: calc(100% - 28px);
  box-sizing: border-box;
  padding: 10px 12px 10px 16px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ird-bg) 94%, var(--ird-text) 6%);
  border: 1px solid color-mix(in srgb, var(--ird-text) 12%, transparent);
  box-shadow: 0 10px 34px rgba(0, 0, 0, 0.18);
  color: var(--ird-text);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 12.5px;
  white-space: nowrap;
}

/* ---------- 翻页动画 ---------- */
@keyframes irdSlideNext {
  from { opacity: 0.55; transform: translateX(18px); }
  to { opacity: 1; transform: translateX(0); }
}
@keyframes irdSlidePrev {
  from { opacity: 0.55; transform: translateX(-18px); }
  to { opacity: 1; transform: translateX(0); }
}
@keyframes irdFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes irdDrawerIn {
  from { transform: translateX(-16px); opacity: 0.6; }
  to { transform: translateX(0); opacity: 1; }
}
@keyframes irdCurlNext {
  from { opacity: 0.35; transform: perspective(1200px) rotateY(-9deg); transform-origin: left center; }
  to { opacity: 1; transform: perspective(1200px) rotateY(0deg); transform-origin: left center; }
}
@keyframes irdCurlPrev {
  from { opacity: 0.35; transform: perspective(1200px) rotateY(9deg); transform-origin: right center; }
  to { opacity: 1; transform: perspective(1200px) rotateY(0deg); transform-origin: right center; }
}
@keyframes irdFadeNext {
  from { opacity: 0.15; }
  to { opacity: 1; }
}
@keyframes irdFadePrev {
  from { opacity: 0.15; }
  to { opacity: 1; }
}

.ird-surface:not(.ird-turn-noanim) .ird-page.ird-turn-next {
  animation: irdSlideNext var(--ird-turn-duration, 220ms) cubic-bezier(0.22, 0.7, 0.24, 1);
}
.ird-surface:not(.ird-turn-noanim) .ird-page.ird-turn-prev {
  animation: irdSlidePrev var(--ird-turn-duration, 220ms) cubic-bezier(0.22, 0.7, 0.24, 1);
}
.ird-surface.ird-effect-curl:not(.ird-turn-noanim) .ird-page.ird-turn-next {
  animation-name: irdCurlNext;
  animation-duration: var(--ird-turn-duration, 220ms);
}
.ird-surface.ird-effect-curl:not(.ird-turn-noanim) .ird-page.ird-turn-prev {
  animation-name: irdCurlPrev;
  animation-duration: var(--ird-turn-duration, 220ms);
}
.ird-surface.ird-effect-fade:not(.ird-turn-noanim) .ird-page.ird-turn-next { animation-name: irdFadeNext; }
.ird-surface.ird-effect-fade:not(.ird-turn-noanim) .ird-page.ird-turn-prev { animation-name: irdFadePrev; }
.ird-surface.ird-turn-noanim .ird-page { animation: none !important; }

/* ---------- 竖排适配 ---------- */
.ird-surface.layout-vertical .ird-page {
  max-width: 760px;
  /* 竖排里左右属于块轴，auto 外边距不会居中；margin 百分比按行内轴(高)解析，改用视口宽度计算 */
  margin-left: max(0px, calc((100vw - 760px) / 2));
  margin-right: 0;
}
.ird-surface.layout-vertical .ird-paragraph {
  text-align: start;
  text-justify: none;
}
.ird-surface.layout-vertical .ird-hotzone-prev { left: 0; width: 16%; }
.ird-surface.layout-vertical .ird-hotzone-next { right: 0; width: 16%; }

/* ---------- 手机 ---------- */
@media (max-width: 639px) {
  .ird-bar {
    min-height: 48px;
    padding: 0 8px;
    gap: 2px;
  }
  .ird-back { height: 40px; padding: 0 4px 0 0; min-width: 40px; justify-content: center; }
  .ird-back-text { display: none; }
  .ird-back-arrow { font-size: 28px; margin-top: -3px; }
  .ird-bar-title { padding: 0 4px; }
  .ird-title { font-size: 12px; }
  .ird-chapter { font-size: 10.5px; }
  .ird-clock, .ird-remain, .ird-battery { display: none; }
  .ird-icon-btn { min-width: 36px; height: 36px; padding: 0 6px; font-size: 12px; }
  .ird-icon-btn.ird-engine-only { display: none; }
  .ird-bar-tools { gap: 0; }

  .ird-page {
    padding: 12px 20px 28px;
  }
  .ird-surface.mode-paged .ird-page {
    padding: 10px 20px 12px;
  }
  .ird-para-block { padding-block-end: 0.78em; }
  .ird-paragraph { letter-spacing: 0.005em; }
  .ird-paragraph.is-heading { font-size: 1.12em; }

  .ird-settings {
    top: 48px;
    right: 6px;
    width: min(360px, calc(100% - 12px));
    max-height: calc(100% - 62px);
    padding: 12px 13px 14px;
    gap: 8px;
  }
  .ird-bookmark-pop {
    top: 48px;
    right: 6px;
    width: min(340px, calc(100% - 12px));
    max-height: calc(100% - 64px);
  }
  .ird-toc-drawer { width: 88%; }
  .ird-footer { padding: 0 10px; }
  .ird-footer-row { min-height: 38px; gap: 10px; }
  .ird-nav { min-height: 36px; padding: 8px 14px; font-size: 12.5px; }
  .ird-hotzone { width: 18%; max-width: 80px; }
  .ird-eye-rest { bottom: 52px; font-size: 12px; white-space: normal; border-radius: 14px; }
  .ird-pomo-pill { left: 10px; bottom: 54px; padding: 7px 8px 7px 10px; gap: 6px; max-width: calc(100% - 20px); }
  .ird-pomo-pill-label { display: none; }
  .ird-pomo-done { bottom: 54px; font-size: 12px; border-radius: 14px; white-space: normal; }
  .ird-pomo-config { padding-bottom: 4px; }
}

@media (max-width: 380px) {
  .ird-remain { display: none; }
  .ird-icon-btn { padding: 0 4px; font-size: 11.5px; }
}
</style>