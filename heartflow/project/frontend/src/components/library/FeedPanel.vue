<!--
  订阅源自动跟进 · 订阅源管理面板（T13-04）

  位于藏书阁页签内的二级视图（由 ArticleShelfPanel 渲染，见 T13-05）。
  能力：添加 / 启停 / 删除 / 立即刷新订阅源；列表展示站点名、feed 地址、
  状态徽章、未读角标、上次/下次拉取时间与失败原因。

  ⚠️ CSS class 前缀固定 `.afs-`，不得与 `.sgp-` / `.asp-` / `.acp-` 冲突
     （架构文档 §2.3 约束）；不新造 `--hf-*` CSS 变量，只复用既有 design token。
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import * as api from '../../engine/feeds/api'
import { askConfirm } from '../../composables/useConfirm'
import type { Feed, FeedListItem, FeedStatus } from '../../engine/feeds/types'
import { formatDateTime } from '../../utils/time'

/** 订阅源列表（实体 + 后端派生的未读数 / 已入库文章数） */
const feeds = ref<FeedListItem[]>([])
/** 首次加载中 */
const loading = ref(true)
/** 正在添加 */
const adding = ref(false)
/** 正在操作的源 id（按钮置灰，避免重复提交） */
const busyId = ref<string>('')
/** 顶部错误提示（操作级） */
const error = ref('')
/** 顶部成功提示（操作级） */
const notice = ref('')
/** 全局操作进行中（刷新全部 / 全部已读），置灰所有按钮 */
const busyAll = ref(false)
/** 是否展开「查看桥接指南」说明 */
const showBridgeGuide = ref(false)

onMounted(() => {
  void load()
})

/** 拉取订阅源列表 */
async function load(): Promise<void> {
  loading.value = true
  const res = await api.listFeeds()
  loading.value = false
  if (!res.success) {
    error.value = res.error ?? '订阅源列表加载失败'
    return
  }
  error.value = ''
  feeds.value = res.data ?? []
}

/** 添加框里的地址 */
const newUrl = ref('')

/** 公众号链接命中时只告知、不阻止（PM v1.3：不做域名嗅探拦截） */
const isWechatUrl = computed(() => /mp\.weixin\.qq\.com|weixin\.qq\.com/i.test(newUrl.value))

/** 添加订阅源（后端会先探测一次确认是合法 feed，失败不落库） */
async function doAdd(): Promise<void> {
  const url = newUrl.value.trim()
  if (!url || adding.value) return
  adding.value = true
  error.value = ''
  notice.value = ''
  const res = await api.addFeed(url)
  adding.value = false
  if (!res.success) {
    error.value = res.error ?? '添加失败'
    return
  }
  newUrl.value = ''
  notice.value = `已添加「${displayName(res.data!)}」`
  await load()
}

/** 启停开关 */
async function toggle(f: FeedListItem, e: Event): Promise<void> {
  const el = e.target as HTMLInputElement
  const next = el.checked
  error.value = ''
  notice.value = ''
  const res = await api.updateFeed(f.id, { enabled: next })
  if (!res.success) {
    error.value = res.error ?? '状态更新失败'
    // 失败时把开关拨回，避免界面与后端不一致
    el.checked = f.enabled
    return
  }
  await load()
}

/** 立即刷新单个源 */
async function doRefresh(f: FeedListItem): Promise<void> {
  if (busyId.value) return
  busyId.value = f.id
  error.value = ''
  notice.value = ''
  const res = await api.refreshFeed(f.id)
  busyId.value = ''
  if (!res.success) {
    error.value = res.error ?? '刷新失败'
    return
  }
  const r = res.data
  notice.value = r
    ? `「${displayName(f)}」新增 ${r.added} 条，跳过 ${r.skipped} 条`
    : '刷新完成'
  await load()
}

/** 删除订阅源 */
async function doDelete(f: FeedListItem): Promise<void> {
  if (busyId.value) return
  if (!(await askConfirm(`确定删除订阅源「${displayName(f)}」？\n已收录的文章会保留。`))) return
  busyId.value = f.id
  error.value = ''
  notice.value = ''
  const res = await api.deleteFeed(f.id)
  busyId.value = ''
  if (!res.success) {
    error.value = res.error ?? '删除失败'
    return
  }
  notice.value = `已删除「${displayName(f)}」`
  await load()
}

/** 立即刷新全部源（id 传空串 = 全部；与后台调度器共用同一把抓取互斥锁） */
async function doRefreshAll(): Promise<void> {
  if (busyAll.value || busyId.value) return
  busyAll.value = true
  error.value = ''
  notice.value = ''
  const res = await api.refreshFeed('')
  busyAll.value = false
  if (!res.success) {
    error.value = res.error ?? '刷新全部失败'
    return
  }
  const r = res.data
  notice.value = r
    ? `全部源：新增 ${r.added} 条，跳过 ${r.skipped} 条，失败 ${r.failed} 个`
    : '已全部刷新'
  await load()
}

/** 标记单个源未读为已读 */
async function doMarkRead(f: FeedListItem): Promise<void> {
  if (busyId.value || busyAll.value || f.unreadCount <= 0) return
  busyId.value = f.id
  error.value = ''
  notice.value = ''
  const res = await api.markFeedRead(f.id)
  busyId.value = ''
  if (!res.success) {
    error.value = res.error ?? '标记已读失败'
    return
  }
  notice.value = `已将「${displayName(f)}」标记为已读`
  await load()
}

/** 全部源的未读标记为已读 */
async function doMarkAllRead(): Promise<void> {
  if (busyAll.value || busyId.value) return
  if (!(await askConfirm('将全部订阅源的未读标记为已读？'))) return
  busyAll.value = true
  error.value = ''
  notice.value = ''
  let ok = 0
  let fail = 0
  for (const f of feeds.value) {
    if (f.unreadCount <= 0) continue
    const res = await api.markFeedRead(f.id)
    if (res.success) ok += 1
    else fail += 1
  }
  busyAll.value = false
  notice.value =
    fail === 0
      ? `已将 ${ok} 个源的未读标记为已读`
      : `已处理 ${ok} 个源，${fail} 个失败`
  await load()
}

/** 展示名：自定义标题 > 站点名 > feed 地址（对 Feed 与 FeedListItem 都适用） */
function displayName(f: Feed): string {
  return f.title || f.siteName || f.feedUrl
}

/** 第三方提供：仅 metadata.provider='third_party' 时显示徽标（用户原生源无噪声） */
function isThirdParty(f: FeedListItem): boolean {
  return f.metadata?.provider === 'third_party'
}

/** 第三方徽标 tooltip：内容经该服务中转 */
function thirdPartyTip(f: FeedListItem): string {
  const name = f.metadata?.provider_name
  const provider = typeof name === 'string' && name.trim() ? name.trim() : '第三方服务'
  return `内容经 ${provider} 中转`
}

/** 状态徽章文案 */
function statusLabel(s: FeedStatus): string {
  switch (s) {
    case 'ok':
      return '正常'
    case 'error':
      return '失败'
    case 'paused':
      return '已暂停'
    default:
      return '待拉取'
  }
}

/** 状态徽章样式类 */
function statusClass(s: FeedStatus): string {
  return `afs-badge--${s}`
}

/** 时间格式化（空值显示占位符） */
function fmt(ts: number | null): string {
  return ts ? formatDateTime(ts) : '—'
}
</script>

<template>
  <section class="afs" aria-label="订阅源管理">
    <!-- ========== 添加订阅源 ========== -->
    <div class="afs-add">
      <input
        v-model="newUrl"
        class="afs-input"
        type="url"
        placeholder="粘贴 RSS / Atom 订阅地址，回车添加"
        aria-label="订阅源地址"
        @keyup.enter="doAdd"
      />
      <button class="hf-btn hf-btn--primary" type="button" :disabled="adding || !newUrl.trim()" @click="doAdd">
        {{ adding ? '添加中…' : '添加订阅源' }}
      </button>
    </div>

    <!-- 公众号链接：按 PRD L954 原文如实告知，只告知不阻止 -->
    <div v-if="isWechatUrl" class="afs-alert afs-alert--info afs-wechat-tip">
      <p class="afs-wechat-text">公众号没有官方 RSS。本应用只订阅标准 RSS/Atom 源。若要追更公众号，请先用 RSSHub / WeRSS 等桥接服务生成 feed 地址再填到这里。桥接服务由你自备，内容会经过那台服务器。你也可以直接粘贴单篇公众号链接手动存入（随时可用，无需任何服务）。</p>
      <button class="hf-btn" type="button" @click="showBridgeGuide = !showBridgeGuide">
        查看桥接指南
      </button>
      <div v-if="showBridgeGuide" class="afs-guide">
        <p>RSSHub：需自建实例与服务器；公共实例大陆常不可直连或限速，公众号路由依赖 Cookie、随时可能失效。</p>
        <p>WeRSS / we-mp-rss：需自建并扫码，接口已被官方修补，随时可能失效。</p>
        <p>商业托管（如 Wechat2RSS）：收费，上游封堵即失效。</p>
        <p>本应用不代建、不代理、不保证这些服务可用；桥接内容会经过第三方服务器。</p>
      </div>
    </div>

    <div class="afs-toolbar">
      <button class="hf-btn" type="button" :disabled="busyAll || !!busyId" @click="doRefreshAll">
        {{ busyAll ? '刷新中…' : '刷新全部' }}
      </button>
      <button class="hf-btn" type="button" :disabled="busyAll || !!busyId" @click="doMarkAllRead">
        全部标记已读
      </button>
    </div>

    <p v-if="error" class="afs-alert afs-alert--error">{{ error }}</p>
    <p v-else-if="notice" class="afs-alert afs-alert--ok">{{ notice }}</p>

    <!-- ========== 订阅源列表 ========== -->
    <div v-if="loading" class="afs-empty">加载中…</div>
    <div v-else-if="feeds.length === 0" class="afs-empty">
      还没有订阅源。粘贴一个 RSS / Atom 地址开始。
    </div>
    <ul v-else class="afs-list">
      <li v-for="f in feeds" :key="f.id" class="afs-item">
        <div class="afs-main">
          <div class="hf-panel-head afs-head">
            <span class="afs-name">{{ displayName(f) }}</span>
            <span class="hf-panel-status afs-badge" :class="statusClass(f.status)">{{ statusLabel(f.status) }}</span>
            <span
              v-if="isThirdParty(f)"
              class="hf-panel-status afs-badge afs-badge--third"
              :title="thirdPartyTip(f)"
            >第三方</span>
            <span v-if="f.unreadCount > 0" class="afs-unread" :title="`${f.unreadCount} 条未读`">
              {{ f.unreadCount > 99 ? '99+' : f.unreadCount }}
            </span>
          </div>

          <a class="afs-url" :href="f.feedUrl" target="_blank" rel="noreferrer noopener">
            {{ f.feedUrl }}
          </a>

          <div class="afs-meta">
            <span>上次拉取：{{ fmt(f.lastFetchedAt) }}</span>
            <span v-if="f.enabled">下次拉取：{{ fmt(f.nextFetchAt) }}</span>
            <span>周期：{{ f.pollIntervalMin }} 分钟</span>
            <span>已收录 {{ f.entryCount }} 条</span>
            <span>已入库 {{ f.articleCount }} 篇</span>
          </div>

          <p v-if="f.lastError" class="afs-item-error">{{ f.lastError }}</p>
        </div>

        <div class="afs-ops">
          <label class="afs-switch" :title="f.enabled ? '停用该订阅源' : '启用该订阅源'">
            <input
              type="checkbox"
              :checked="f.enabled"
              :disabled="busyId === f.id"
              @change="toggle(f, $event)"
            />
            <span class="afs-switch-track"><span class="afs-switch-knob" /></span>
            <span class="afs-switch-text">{{ f.enabled ? '已启用' : '已停用' }}</span>
          </label>
          <button class="hf-btn" type="button" :disabled="busyId === f.id || busyAll" @click="doRefresh(f)">
            立即刷新
          </button>
          <button
            class="hf-btn"
            type="button"
            :disabled="(busyId === f.id || busyAll) || f.unreadCount === 0"
            :title="f.unreadCount === 0 ? '无未读' : '标记该源未读为已读'"
            @click="doMarkRead(f)"
          >
            标记已读
          </button>
          <button
            class="hf-btn hf-btn--danger"
            type="button"
            :disabled="busyId === f.id || busyAll"
            @click="doDelete(f)"
          >
            删除
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.afs {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

/* ---------- 添加框 ---------- */
.afs-add {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
}

/* ---------- 批量操作工具条 ---------- */
.afs-toolbar {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
  flex-wrap: wrap;
}

.afs-input {
  flex: 1 1 auto;
  min-width: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: var(--hf-c-ink);
  background: var(--hf-bg);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-r-sm);
}

.afs-input:focus {
  outline: 1px solid var(--hf-c-gold);
  outline-offset: 1px;
}

/* ---------- 按钮 ---------- */
.afs-btn {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--hf-c-ink);
  background: var(--hf-ctrl-btn);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-r-sm);
  cursor: pointer;
  transition: background var(--hf-duration-sm) var(--hf-ease-out);
  white-space: nowrap;
}

.afs-btn:hover:not(:disabled) {
  background: var(--hf-ctrl-mini);
}

.afs-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.afs-btn-primary {
  color: var(--hf-c-gold);
  border-color: var(--hf-c-gold);
}

.afs-btn-danger {
  color: var(--hf-c-cinnabar);
  border-color: var(--hf-c-cinnabar);
}

/* ---------- 提示条 ---------- */
.afs-alert {
  margin: 0;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  border-radius: var(--hf-r-xs);
}

.afs-alert--error {
  color: var(--hf-c-cinnabar);
  background: rgba(var(--hf-c-cinnabar-rgb), 0.12);
}

.afs-alert--ok {
  color: var(--hf-c-jade);
  background: rgba(var(--hf-c-jade-rgb), 0.12);
}

/* 中性告知（公众号提示）：只复用既有令牌，不新造色 */
.afs-alert--info {
  color: var(--hf-ink-strong-3);
  background: var(--hf-ctrl-mini);
  border: 1px solid var(--hf-border);
}

.afs-wechat-tip {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  align-items: flex-start;
}

.afs-wechat-text,
.afs-guide p {
  margin: 0;
  line-height: 1.6;
}

.afs-guide {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

/* ---------- 空态 ---------- */
.afs-empty {
  padding: var(--hf-s-lg) var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: var(--hf-ink-strong-3);
  text-align: center;
}

/* ---------- 列表 ---------- */
.afs-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin: 0;
  padding: 0;
  list-style: none;
}

.afs-item {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
  justify-content: space-between;
  padding: var(--hf-s-sm);
  background: var(--hf-bg);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-r-md);
}

.afs-main {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
  flex: 1 1 auto;
}

.afs-head {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
  flex-wrap: wrap;
}

.afs-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--hf-ink-strong-1);
}

.afs-badge {
  padding: 0 var(--hf-s-xxs);
  font-size: var(--hf-f-micro);
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--hf-border);
}

.afs-badge--ok {
  color: var(--hf-c-jade);
  border-color: var(--hf-c-jade);
}

.afs-badge--error {
  color: var(--hf-c-cinnabar);
  border-color: var(--hf-c-cinnabar);
}

.afs-badge--paused {
  color: var(--hf-c-ochre);
  border-color: var(--hf-c-ochre);
}

.afs-badge--pending {
  color: var(--hf-ink-strong-3);
}

/* 第三方来源：与运行状态徽标区分，用次级墨色 */
.afs-badge--third {
  color: var(--hf-ink-strong-3);
}

.afs-unread {
  min-width: 1.4em;
  padding: 0 var(--hf-s-xxs);
  font-size: var(--hf-f-micro);
  font-weight: var(--hf-fw-semibold);
  color: var(--hf-c-gold);
  text-align: center;
  background: rgba(var(--hf-c-gold-rgb), 0.16);
  border-radius: var(--hf-r-xs);
}

.afs-url {
  font-size: var(--hf-f-xs);
  color: var(--hf-ink-strong-3);
  overflow-wrap: anywhere;
}

.afs-meta {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  font-size: var(--hf-f-micro);
  color: var(--hf-ink-strong-3);
}

.afs-item-error {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--hf-c-cinnabar);
  overflow-wrap: anywhere;
}

/* ---------- 操作区 ---------- */
.afs-ops {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
  flex: 0 0 auto;
}

/* 启停开关 */
.afs-switch {
  display: inline-flex;
  gap: var(--hf-s-xxs);
  align-items: center;
  cursor: pointer;
  user-select: none;
}

.afs-switch input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

.afs-switch-track {
  position: relative;
  display: inline-block;
  width: 2.2em;
  height: 1.1em;
  background: var(--hf-ctrl-mini);
  border: 1px solid var(--hf-border);
  border-radius: 1em;
  transition: background var(--hf-duration-sm) var(--hf-ease-out);
}

.afs-switch-knob {
  position: absolute;
  top: 50%;
  left: 0.1em;
  width: 0.8em;
  height: 0.8em;
  background: var(--hf-c-ink);
  border-radius: 50%;
  transform: translateY(-50%);
  transition: left var(--hf-duration-sm) var(--hf-ease-out);
}

.afs-switch input:checked + .afs-switch-track {
  background: rgba(var(--hf-c-jade-rgb), 0.35);
}

.afs-switch input:checked + .afs-switch-track .afs-switch-knob {
  left: calc(100% - 0.9em);
}

.afs-switch input:focus-visible + .afs-switch-track {
  outline: 1px solid var(--hf-c-gold);
  outline-offset: 1px;
}

.afs-switch-text {
  font-size: var(--hf-f-micro);
  color: var(--hf-ink-strong-3);
  white-space: nowrap;
}
</style>
