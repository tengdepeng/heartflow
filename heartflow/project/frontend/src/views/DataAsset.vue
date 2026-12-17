<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance da">
    <!-- 氛围背景层：数据资产 · 星尘与网格 -->
    <div data-enter class="da-ambient" aria-hidden="true">
      <div class="da-glow da-glow--top"></div>
      <div class="da-glow da-glow--bottom"></div>
      <div class="da-grid" aria-hidden="true">
        <svg viewBox="0 0 400 800" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g stroke="currentColor" stroke-width="0.5" opacity="0.03">
            <circle cx="80" cy="120" r="3" fill="currentColor" />
            <circle cx="300" cy="180" r="2" fill="currentColor" />
            <circle cx="160" cy="300" r="2.5" fill="currentColor" />
            <circle cx="240" cy="420" r="2" fill="currentColor" />
            <circle cx="100" cy="520" r="3" fill="currentColor" />
            <circle cx="320" cy="600" r="2" fill="currentColor" />
            <circle cx="200" cy="700" r="2.5" fill="currentColor" />
            <line x1="80" y1="120" x2="300" y2="180" />
            <line x1="300" y1="180" x2="160" y2="300" />
            <line x1="160" y1="300" x2="240" y2="420" />
            <line x1="240" y1="420" x2="100" y2="520" />
            <line x1="100" y1="520" x2="320" y2="600" />
            <line x1="320" y1="600" x2="200" y2="700" />
          </g>
        </svg>
      </div>
    </div>

    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 副标题 / 眉标 / 面包屑） -->
    <RoomLayout :headless="shellProps.embedded"
      :title="roomData?.name ?? '数据资产'"
      :subtitle="roomData?.description ?? ''"
      kicker="你在这座殿堂里留下的每一粒数据，都是资产"
      data-enter
    >
      <template #actions>
        <button type="button" data-test="link-archive" @click="navigateToRoom('archive')">→ 数据档案馆</button>
      </template>
      <template #meta>
        <p class="da-positioning" data-test="positioning">数据资产 = 资产视图与导出协议；数据档案馆 = 导入导出 / 备份恢复。</p>
      </template>
      <template #breadcrumb>
        <div class="breadcrumb-row">
          <button class="breadcrumb-link" @click="nav.enterRoom('home-space')">
            <RoomGlyph class="breadcrumb-home-icon" room-id="home-space" fallback="🏠" />
            <span>家</span>
          </button>
          <span class="breadcrumb-sep">›</span>
          <span class="breadcrumb-link current">
            <RoomGlyph class="breadcrumb-icon" room-id="data-asset" :fallback="roomData?.icon" />
            <span>{{ roomData?.name }}</span>
          </span>
        </div>
      </template>

    <!-- 概览统计 -->
    <section data-enter class="da-section">
      <div class="da-overview">
        <div class="da-ov-card da-ov-card--main">
          <span class="da-ov-value">{{ overview.totalItems }}</span>
          <span class="da-ov-label">数据条目</span>
        </div>
        <div class="da-ov-card">
          <span class="da-ov-value">{{ overview.crystalCount }}</span>
          <span class="da-ov-label">结晶</span>
        </div>
        <div class="da-ov-card">
          <span class="da-ov-value">{{ overview.sessionCount }}</span>
          <span class="da-ov-label">专注</span>
        </div>
        <div class="da-ov-card">
          <span class="da-ov-value">{{ overview.noteCount }}</span>
          <span class="da-ov-label">笔记</span>
        </div>
        <div class="da-ov-card">
          <span class="da-ov-value">{{ overview.emotionCount }}</span>
          <span class="da-ov-label">情绪</span>
        </div>
        <div class="da-ov-card">
          <span class="da-ov-value">{{ overview.anchorCount }}</span>
          <span class="da-ov-label">锚点</span>
        </div>
        <div class="da-ov-card">
          <span class="da-ov-value">{{ overview.goalCount }}</span>
          <span class="da-ov-label">目标</span>
        </div>
        <div class="da-ov-card">
          <span class="da-ov-value">{{ overview.carrierCount }}</span>
          <span class="da-ov-label">载体</span>
        </div>
        <div class="da-ov-card">
          <span class="da-ov-value">{{ overview.advisorCount }}</span>
          <span class="da-ov-label">幕僚</span>
        </div>
        <div class="da-ov-card">
          <span class="da-ov-value">{{ overview.relationCount }}</span>
          <span class="da-ov-label">关系</span>
        </div>
      </div>
    </section>

    <!-- 存储与趋势 -->
    <section data-enter class="da-section">
      <div class="da-two-col">
        <div class="da-panel">
          <h3 class="hf-panel-title da-panel-title">💾 存储使用</h3>
          <div class="da-storage">
            <span class="da-storage-size">{{ usage.formatSize }}</span>
            <span class="da-storage-meta">{{ usage.kvEntries }} 个 KV 条目 · Schema v{{ overview.schemaVersion }}</span>
          </div>
        </div>
        <div class="da-panel">
          <h3 class="hf-panel-title da-panel-title">📈 增长趋势</h3>
          <div class="da-trend">
            <span class="da-trend-badge" :class="trendClass">{{ trendLabel }}</span>
            <div class="da-trend-stats">
              <span>近 7 天 <b>{{ growth.last7Days }}</b></span>
              <span>近 30 天 <b>{{ growth.last30Days }}</b></span>
              <span>近 90 天 <b>{{ growth.last90Days }}</b></span>
              <span>90 天前 <b>{{ growth.olderThan90 }}</b></span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- H13 备份文件磁盘占用 -->
    <section data-enter class="da-section">
      <div class="da-panel">
        <h3 class="hf-panel-title da-panel-title">📂 备份文件占用</h3>
        <div class="da-storage">
          <span class="da-storage-size">{{ biResult?.totalFormatted || '—' }}</span>
          <span class="da-storage-meta" v-if="biResult">
            {{ biResult.files.length }} 个文件 · 扫描于 {{ new Date(biResult.scannedAt).toLocaleTimeString() }}
          </span>
          <span class="da-storage-meta" v-else>桌面端可选目录扫描 .json / .md 备份</span>
        </div>
        <div v-if="biResult?.files?.length" class="bi-file-list">
          <div v-for="f in biResult.files.slice(0, 5)" :key="f.path" class="bi-file-row bi-clickable" @click="biShowPreview(f)" role="button" tabindex="0" @keydown.enter.self.prevent="biShowPreview(f)" @keydown.space.self.prevent="biShowPreview(f)">
            <span class="bi-file-name" :title="f.path">{{ f.name }}</span>
            <span class="bi-file-size">{{ f.sizeFormatted }}</span>
            <span class="bi-file-time">{{ f.modifiedAt }}</span>
          </div>
          <div v-if="biResult.files.length > 5" class="bi-file-more">
            … 还有 {{ biResult.files.length - 5 }} 个文件
          </div>
        </div>
        <div class="da-export-ctrl" style="margin-top: var(--hf-s-md);">
          <button class="hf-btn hf-btn--ghost" @click="biPickScan" :disabled="biScanning">
            {{ biScanning ? '扫描中…' : '📁 选目录扫描' }}
          </button>
          <button v-if="biLastDir" class="hf-btn hf-btn--ghost" @click="biRescan" :disabled="biScanning">🔄 重扫</button>
          <template v-if="biLastDir">
            <input v-model.number="biCleanDays" type="number" min="1" placeholder="保留天数"
              style="width:96px;padding:var(--hf-s-xs) var(--hf-s-sm);border-radius:var(--hf-r-xs);background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);color:var(--text-high,#e8e0d8);font-size:var(--hf-f-xs);font-family:inherit;text-align:center;" aria-label="保留天数" />
            <button class="hf-btn" @click="biCleanExpired(biCleanDays)" :disabled="biCleaning || !biCleanDays"
              style="border-color:rgba(196,106,90,0.4);background:rgba(196,106,90,0.12);color:#c46a5a;">
              {{ biCleaning ? '清理中…' : '🧹 清理过期' }}
            </button>
          </template>
          <span v-if="biLastCleanSize" class="da-export-meta" style="color:#8a9a7a;">{{ biLastCleanSize }}</span>
          <span v-if="biError" class="da-export-meta" style="color: #c46a5a;">{{ biError }}</span>
        </div>
        <!-- H16 文件预览面板 -->
        <div v-if="biPreview" class="bi-preview" @click.self="biClosePreview">
          <div class="bi-preview-card">
            <div class="bi-preview-head">
              <span class="bi-preview-title">{{ biPreview.name }}</span>
              <span class="bi-preview-meta">{{ biPreview.kind }} · {{ biPreview.size }} bytes</span>
              <button aria-label="关闭预览" class="bi-preview-close" @click="biClosePreview"><UiIcon name="close" /></button>
            </div>
            <div class="bi-preview-body">
              <img v-if="biPreview.kind === 'image'" :src="biPreview.content" class="bi-preview-img" :alt="biPreview.name" />
              <pre v-else-if="biPreview.kind === 'text'" class="bi-preview-pre">{{ biPreview.content }}</pre>
              <span v-else class="bi-preview-binary">二进制文件 · 无法预览</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 数据域健康度 -->
    <section data-enter class="da-section">
      <h3 class="hf-panel-title da-panel-title">🩺 数据域健康度</h3>
      <div class="da-health">
        <div v-for="d in health" :key="d.key" class="da-health-item" :class="'da-health--' + d.integrity">
          <span class="da-health-name">{{ d.name }}</span>
          <span class="da-health-count">{{ d.count }}</span>
          <span class="da-health-state">{{ healthLabel(d.integrity) }}</span>
        </div>
      </div>
    </section>

    <!-- 完整性检查 -->
    <section data-enter class="da-section">
      <h3 class="hf-panel-title da-panel-title">🧩 数据完整性</h3>
      <div v-if="integrity.overallHealthy" class="da-ok">
        <span class="da-ok-icon">✓</span>
        <span>全部 {{ integrity.domains.length }} 个数据域完整健康</span>
      </div>
      <div v-else class="da-issues">
        <div v-for="r in integrity.domains.filter(d => !d.isHealthy)" :key="r.domain" class="da-issue">
          <span class="da-issue-name">{{ r.name }}</span>
          <span class="da-issue-detail">{{ r.issues.join(' · ') }}</span>
        </div>
      </div>
    </section>

    <!-- 导出就绪 -->
    <section data-enter class="da-section">
      <h3 class="hf-panel-title da-panel-title">📤 导出就绪</h3>
      <div class="da-export">
        <div class="da-export-meta">
          <span v-if="exportReady.hasData">{{ exportReady.domainCount }}/{{ exportReady.totalDomainCount }} 个域有数据</span>
          <span v-else>尚无数据可导出</span>
          <span>· 估算大小 {{ exportReady.estimatedExportSize }}</span>
        </div>
        <div class="da-export-ctrl">
          <button class="hf-btn" :disabled="!exportReady.hasData" @click="doExport">导出全部数据</button>
          <button class="hf-btn hf-btn--ghost" @click="doRefresh">刷新</button>
        </div>
      </div>
    </section>

    <!-- 建议 -->
    <section data-enter class="da-section">
      <h3 class="hf-panel-title da-panel-title">💡 数据资产建议</h3>
      <div v-if="recommendations.length" class="da-recs">
        <div v-for="r in recommendations" :key="r.id" class="da-rec" :class="'da-rec--' + r.priority">
          <span class="da-rec-pri">{{ priLabel(r.priority) }}</span>
          <div class="da-rec-body">
            <span class="da-rec-title">{{ r.title }}</span>
            <p class="da-rec-desc">{{ r.description }}</p>
          </div>
        </div>
      </div>
      <EmptyState
        v-else
        icon="💡"
        title="数据资产状态良好"
        hint="暂无优化建议，继续保持"
        cta-label=""
      />
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
const shellProps = defineProps<{ embedded?: boolean }>()
import RoomGlyph from '../components/RoomGlyph.vue'
import { ref, computed, onMounted } from 'vue'
import { getLocalDateKey } from '../utils/time'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useRoomNavigation, navigateToRoom } from '../composables/useRoomNavigation'
import { useBackupInspector } from '../composables/useBackupInspector'
import { useDataAssetBridge } from '../modules/data-asset'
import { getRoom } from '../engine/room-graph'
import EmptyState from '../components/EmptyState.vue'
import RoomLayout from '../components/RoomLayout.vue'

const { entranceClass, entranceRef } = useViewEntrance()
const nav = useRoomNavigation()
const roomData = computed(() => getRoom('data-asset'))

const asset = useDataAssetBridge()

const overview = computed(() => asset.dataOverview.value)
const usage = computed(() => asset.storageUsage.value)
const health = computed(() => asset.dataDomainHealth.value)
const integrity = computed(() => asset.dataIntegrity.value)
const exportReady = computed(() => asset.exportReadiness.value)
const growth = computed(() => asset.dataGrowth.value)
const recommendations = computed(() => asset.recommendations.value)

// H13 备份文件磁盘占用
const { result: biResult, scanning: biScanning, error: biError, lastDir: biLastDir, cleaning: biCleaning, lastCleanSize: biLastCleanSize, preview: biPreview, pickAndScan: biPickScan, rescan: biRescan, clean: biCleanExpired, showPreview: biShowPreview, closePreview: biClosePreview } = useBackupInspector()
const biCleanDays = ref(30) // 默认 30 天

const TREND_LABELS: Record<string, string> = {
  growing: '📈 增长中',
  stable: '➖ 平稳',
  declining: '📉 放缓',
  dormant: '💤 沉寂',
}
const trendLabel = computed(() => TREND_LABELS[growth.value.trend] ?? growth.value.trend)
const trendClass = computed(() => 'da-trend--' + growth.value.trend)

const HEALTH_LABELS: Record<string, string> = {
  healthy: '健康',
  warning: '警告',
  empty: '空',
}
function healthLabel(s: string) {
  return HEALTH_LABELS[s] ?? s
}
const PRI_LABELS: Record<string, string> = {
  high: '高',
  medium: '中',
  low: '低',
}
function priLabel(p: string) {
  return PRI_LABELS[p] ?? p
}

function doRefresh() {
  asset.refreshAll()
}
function doExport() {
  const json = asset.exportAllData()
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `heartflow-data-${getLocalDateKey()}.json`
  a.click()
  URL.revokeObjectURL(url)
  asset.markBackupDone()
}

onMounted(() => {
  asset.refreshAll()
})
</script>

<style scoped>
.da { position: relative; max-width: 860px; margin: 0 auto; }
.da-ambient { position: fixed; inset: 0; z-index: var(--hf-z-base); pointer-events: none; overflow: hidden; }
.da-glow { position: absolute; border-radius: 50%; filter: blur(90px); opacity: 0.14; }
.da-glow--top { width: 420px; height: 420px; top: -120px; right: -80px; background: var(--accent-blue); }
.da-glow--bottom { width: 380px; height: 380px; bottom: -100px; left: -80px; background: #9a7ab8; }
.da-grid { position: absolute; right: 4%; top: 10%; opacity: 0.5; }

/* 头部（已迁移至 RoomLayout 统一头部，面包屑经 #breadcrumb 插槽保留 nav.enterRoom） */

.da-section { position: relative; z-index: var(--hf-z-raised); margin-bottom: var(--hf-s-xl); padding: var(--hf-s-lg) var(--hf-s-xl); border-radius: var(--hf-r-lg); background: var(--card-bg, rgba(18, 14, 11, 0.6)); border: 1px solid var(--border, rgba(255, 255, 255, 0.08)); }
.da-panel-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); margin: 0 0 var(--hf-s-md); }

.da-overview { display: grid; grid-template-columns: repeat(5, 1fr); gap: var(--hf-s-sm); }
.da-ov-card { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-md) var(--hf-s-xs); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.da-ov-card--main { background: rgba(var(--accent-rgb), 0.08); border: 1px solid rgba(var(--accent-rgb), 0.15); }
.da-ov-value { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-variant-numeric: tabular-nums; }
.da-ov-label { font-size: var(--hf-f-micro); color: var(--w2-da-ov-label-fg, rgba(232, 221, 208, 0.62)); }
/* W2 对比度收编：深底暖白 alpha 0.45 实测 3.56~3.67<4.5 ⇒ base 提至 0.62（5.48~5.91 达标，深底本就失败不构成回归）；浅底翻深墨 rgba(31,27,22,0.82)（8.47~9.55）。组件级令牌接管，不污染全局。 */
[data-bg="light"] .da-ov-label { --w2-da-ov-label-fg: rgba(31, 27, 22, 0.82); }

.da-two-col { display: grid; grid-template-columns: 1fr 1fr; gap: var(--hf-s-md); }
.da-panel { padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); }
.da-storage { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.da-storage-size { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.da-storage-meta { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.da-trend { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.da-trend-badge { align-self: flex-start; font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-md); border-radius: var(--hf-r-sm); background: rgba(148,163,184,0.12); color: #94a3b8; }
.da-trend--growing { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.da-trend--declining { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.da-trend--dormant { background: rgba(148,163,184,0.12); color: #94a3b8; }
.da-trend-stats { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }
.da-trend-stats b { color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-variant-numeric: tabular-nums; }

.da-health { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm); }
.da-health-item { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.da-health-name { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.da-health-count { margin-left: auto; font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-variant-numeric: tabular-nums; }
.da-health-state { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-sm); }
.da-health--healthy .da-health-state { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.da-health--warning .da-health-state { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12); color: var(--warning); }
.da-health--empty .da-health-state { background: rgba(148,163,184,0.12); color: #94a3b8; }

.da-ok { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08); font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.da-ok-icon { font-size: var(--hf-icon-sm); }
.da-issues { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.da-issue { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.06); font-size: var(--hf-f-xs); }
.da-issue-name { font-weight: var(--hf-fw-semibold); color: var(--warning); }
.da-issue-detail { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); }

.da-export { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-md); flex-wrap: wrap; }
.da-export-meta { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.da-export-ctrl { display: flex; gap: var(--hf-s-sm); }
.da-btn { padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.1); color: var(--accent-text, var(--accent)); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); } /* W2: accent 3.94 on deep -> accent-text; light override #7a5916 below */
.da-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.85); }
.da-btn:disabled { opacity: 0.35; cursor: not-allowed; }
.da-btn--ghost { background: transparent; border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.15); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.da-btn--ghost:hover { border-color: rgba(var(--accent-rgb), 0.85); color: var(--accent); background: rgba(var(--accent-rgb), 0.08); }

.da-recs { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.da-rec { display: flex; align-items: flex-start; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.da-rec-pri { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); white-space: nowrap; }
.da-rec--high .da-rec-pri { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.15); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.da-rec--medium .da-rec-pri { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12); color: var(--warning); }
.da-rec--low .da-rec-pri { background: rgba(148,163,184,0.12); color: #94a3b8; }
.da-rec-body { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.da-rec-title { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.da-rec-desc { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); margin: 0; line-height: 1.5; }

/* H13 备份文件磁盘占用 */
.bi-file-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-top: var(--hf-s-sm); }
.bi-file-row {
  display: flex; align-items: center; gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.025);
  font-size: var(--hf-f-xs);
}
.bi-file-name { flex: 1; color: var(--text-high, var(--text-primary)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bi-file-size { color: var(--accent); font-variant-numeric: tabular-nums; min-width: 56px; text-align: right; }
.bi-file-time { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); font-size: var(--hf-f-micro); min-width: 120px; text-align: right; }
.bi-file-more { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); padding: var(--hf-s-xs) var(--hf-s-sm); text-align: center; }
.bi-file-row.bi-clickable { cursor: pointer; transition: background var(--hf-motion-sm); }
.bi-file-row.bi-clickable:hover { background: rgba(var(--accent-rgb), 0.08); }

/* H16 文件预览 */
.bi-preview {
  position: fixed; inset: 0; z-index: var(--hf-z-dialog);
  display: flex; align-items: center; justify-content: center;
  background: rgba(0,0,0,0.6); backdrop-filter: blur(4px);
}
.bi-preview-card {
  width: min(720px, 90vw); max-height: 80vh;
  border-radius: var(--hf-r-md); overflow: hidden;
  background: var(--card-bg, #1a1511);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  display: flex; flex-direction: column;
}
.bi-preview-head {
  display: flex; align-items: center; gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: rgba(var(--accent-rgb), 0.08);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.12);
}
.bi-preview-title { flex: 1; font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--text-high, var(--text-primary)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bi-preview-meta { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); }
.bi-preview-close { background: transparent; border: none; color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); cursor: pointer; font-size: var(--hf-f-base); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); }
.bi-preview-close:hover { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.bi-preview-body { flex: 1; overflow: auto; padding: var(--hf-s-md); }
.bi-preview-img { max-width: 100%; max-height: 60vh; border-radius: var(--hf-r-xs); display: block; margin: 0 auto; }
.bi-preview-pre { font-size: var(--hf-f-xs); line-height: 1.5; color: var(--text-high, var(--text-primary)); white-space: pre-wrap; word-break: break-all; margin: 0; font-family: var(--font-mono, monospace); }
.bi-preview-binary { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); text-align: center; padding: var(--hf-s-4xl); }

@media (max-width: 639px) {
  .da-overview { grid-template-columns: repeat(3, 1fr); }
  .da-two-col { grid-template-columns: 1fr; }
  .da-health { grid-template-columns: repeat(2, 1fr); }
}

/* W2 data-asset 浅底清零：20 条真源在本文件（scope map 误挂 RoomLayout.vue——本视图渲染在其 slot 内）。
   按实测 bg 算 gamma ratio：暖墨低 α → 深墨 rgba(62,52,40,0.9)；灰蓝 #94a3b8/灰绿 #8a9a7a
   → 深墨或同相深绿 #1f6b42；金 var(--warning) → 深金 #7a5916（实测 5.58:1）。深底 base 不动。
   不碰既有 L336 `[data-bg="light"] .da-ov-label` 覆写。 */
[data-bg="light"] .da-storage-meta,
[data-bg="light"] .da-rec-desc,
[data-bg="light"] .da-export-meta span { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .da-health--empty .da-health-state { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .da-health--healthy .da-health-state,
[data-bg="light"] .da-ok-icon { color: #1f6b42; }
[data-bg="light"] .da-ok { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .da-btn { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
[data-bg="light"] .da-btn--ghost { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .da-rec--medium .da-rec-pri { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
</style>