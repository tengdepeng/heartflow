import type { Router } from 'vue-router'

/**
 * 移动端长页面折叠层：
 * 长房间（内容超过 2.6 屏）里，把直接挂在 .room-layout__body 下的高区块
 * 变成可展开/收起的折叠块，避免安卓小屏要滚十几屏才到底。
 * 仅改 DOM 的 data-* 状态与一个独立按钮，不碰各房间原有组件状态与数据。
 */

const OPEN_STATE = new Map<string, Set<string>>()
const CLOSED_STATE = new Map<string, Set<string>>()
const BTN_MAP = new WeakMap<HTMLElement, HTMLButtonElement>()
const MOBILE_QUERY = '(max-width: 767px)'
let scheduled: ReturnType<typeof setTimeout>[] = []
let resizeTimer: ReturnType<typeof setTimeout> | null = null

function isMobile(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia(MOBILE_QUERY).matches
}

function routeKey(path: string): string {
  return path || (typeof location !== 'undefined' ? location.hash : '/')
}

function foldKey(el: HTMLElement, idx: number): string {
  const text = (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 28)
  return `${idx}|${text}`
}

function remember(pathKey: string, key: string, open: boolean) {
  const openSet = OPEN_STATE.get(pathKey) ?? new Set<string>()
  const closedSet = CLOSED_STATE.get(pathKey) ?? new Set<string>()
  if (open) {
    openSet.add(key)
    closedSet.delete(key)
  } else {
    closedSet.add(key)
    openSet.delete(key)
  }
  OPEN_STATE.set(pathKey, openSet)
  CLOSED_STATE.set(pathKey, closedSet)
}

function applyState(el: HTMLElement, collapsed: boolean, btn: HTMLButtonElement | null) {
  if (collapsed) el.setAttribute('data-hf-collapsed', '1')
  else el.removeAttribute('data-hf-collapsed')
  if (btn) {
    // 统一为胶囊三角控件：收起态 ▸，展开态 ▾；文字留给 aria-label / title，不再显示「展开 ▾」
    btn.textContent = collapsed ? '▶' : '▼'
    btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
    btn.setAttribute('aria-label', collapsed ? '展开此区块' : '收起此区块')
    btn.title = collapsed ? '展开' : '收起'
  }
}

function ensureButton(el: HTMLElement, pathKey: string, idx: number) {
  const key = el.getAttribute('data-hf-fold-key') || foldKey(el, idx)
  el.setAttribute('data-hf-fold-key', key)
  let btn = BTN_MAP.get(el)
  if (!btn || !btn.isConnected) {
    // 按钮作为独立兄弟节点放在区块上方（右对齐），不遮挡区块内的控件
    btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'hf-fold-btn'
    btn.setAttribute('aria-label', '展开或收起此区块')
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      e.preventDefault()
      const collapsedNow = el.hasAttribute('data-hf-collapsed')
      applyState(el, !collapsedNow, btn!)
      // 点击后状态翻转：原本折叠 → 展开（open=true）；原本展开 → 折叠（open=false）
      remember(pathKey, key, collapsedNow)
    })
    BTN_MAP.set(el, btn)
    el.parentElement?.insertBefore(btn, el)
  }
  applyState(el, el.hasAttribute('data-hf-collapsed'), btn)
}

function cleanupNonMobile() {
  document.querySelectorAll<HTMLElement>('[data-hf-fold]').forEach((el) => {
    el.removeAttribute('data-hf-fold')
    el.removeAttribute('data-hf-collapsed')
    el.removeAttribute('data-hf-fold-idx')
    el.removeAttribute('data-hf-fold-key')
  })
  document.querySelectorAll<HTMLElement>('.hf-fold-btn').forEach((b) => b.remove())
  document.querySelectorAll<HTMLElement>('[data-hf-fold-init]').forEach((el) => {
    el.removeAttribute('data-hf-fold-init')
    el.removeAttribute('data-hf-fold-path')
    el.removeAttribute('data-hf-fold-opened')
  })
}

function pathOf(pathKey: string): string {
  return (pathKey || '').split('?')[0].replace(/^#/, '')
}

/** 不同布局的页面把可折叠区块挂在不同容器上 */
function resolveContainer(pathKey: string): HTMLElement | null {
  const p = pathOf(pathKey)
  if (p.startsWith('/settings')) return document.querySelector<HTMLElement>('.settings-section')
  if (p.startsWith('/home-space')) return document.querySelector<HTMLElement>('.home-space')
  if (p.startsWith('/exchange')) return document.querySelector<HTMLElement>('.vs-zone-body')
  return document.querySelector<HTMLElement>('.room-layout__body')
}

/** 首页里 3D 房间/走廊是核心视觉，不折叠；只折叠下方信息面板 */
function isSkipped(el: HTMLElement, pathKey: string): boolean {
  const p = pathOf(pathKey)
  // 卡片叠（StackDeck）自带「后卡露出 + 左右滑换卡 + 下滑收起」，不再套一层长页折叠：
  // 否则整叠会被压成 88px 折叠条（用户反馈的「最底下那个折叠态」）。
  if (el.classList.contains('sdeck') || el.classList.contains('wm-study-deck') || el.closest('.sdeck')) return true
  if (p.startsWith('/settings')) {
    // 设置页这些区块自带胶囊三角或已完成卡片化，不再套一层纵向折叠造成双按钮
    if (el.classList.contains('settings-deck')) return true
    if (el.classList.contains('sub-group')) return true
    if (el.classList.contains('tts-panel')) return true
    if (el.classList.contains('almanac-display-panel')) return true
  }
  if (!p.startsWith('/home-space')) return false
  return el.classList.contains('home-atmos')
    || el.classList.contains('room-viewport')
    || el.classList.contains('hallway-section')
}

function contentChildren(body: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = []
  const push = (el: HTMLElement) => {
    if (el.classList.contains('hf-fold-btn')) return
    if (getComputedStyle(el).display === 'contents') {
      for (const child of el.children) {
        if (child instanceof HTMLElement) push(child)
      }
      return
    }
    out.push(el)
  }
  for (const child of body.children) {
    if (child instanceof HTMLElement) push(child)
  }
  return out
}

function enhance(path: string) {
  if (typeof document === 'undefined') return
  if (!isMobile()) {
    cleanupNonMobile()
    return
  }
  const pathKey = routeKey(path)
  const body = resolveContainer(pathKey)
  if (!body) return

  // 首次处理这个页面时量一次原始高度，只有真正偏长的页面才启用折叠
  if (!body.hasAttribute('data-hf-fold-init')) {
    if (body.scrollHeight < window.innerHeight * 2.6) return
    body.setAttribute('data-hf-fold-init', '1')
    body.setAttribute('data-hf-fold-path', pathKey)
    const kids = contentChildren(body)
    const openSet = OPEN_STATE.get(pathKey)
    const closedSet = CLOSED_STATE.get(pathKey)
    const hasExplicitOpen = kids.some((k) => k.hasAttribute('data-hf-open') && k.offsetHeight > 200)
    let openedFirstBig = false

    kids.forEach((el, idx) => {
      if (isSkipped(el, pathKey)) return
      const h = el.offsetHeight
      if (h <= 200) return
      el.setAttribute('data-hf-fold', '1')
      const key = foldKey(el, idx)
      const explicitOpen = el.hasAttribute('data-hf-open')
      let collapsed: boolean
      if (openSet?.has(key)) collapsed = false
      else if (closedSet?.has(key)) collapsed = true
      else if (explicitOpen) collapsed = false
      else if (!hasExplicitOpen && !openedFirstBig && h <= window.innerHeight * 2.2) collapsed = false
      else collapsed = true
      if (!collapsed) openedFirstBig = true
      el.setAttribute('data-hf-fold-idx', String(idx))
      el.setAttribute('data-hf-fold-key', key)
      ensureButton(el, pathKey, idx)
      applyState(el, collapsed, BTN_MAP.get(el) ?? null)
    })
    body.setAttribute('data-hf-fold-opened', '1')
    return
  }

  // 页面异步补渲染的新区块：也补上折叠能力
  const currentPath = body.getAttribute('data-hf-fold-path') || pathKey
  const kids = contentChildren(body)
  kids.forEach((el, idx) => {
    if (isSkipped(el, currentPath)) return
    if (el.hasAttribute('data-hf-fold')) {
      ensureButton(el, currentPath, Number(el.getAttribute('data-hf-fold-idx') ?? idx))
      return
    }
    if (el.offsetHeight <= 200) return
    const key = foldKey(el, idx)
    el.setAttribute('data-hf-fold', '1')
    el.setAttribute('data-hf-fold-idx', String(idx))
    el.setAttribute('data-hf-fold-key', key)
    ensureButton(el, currentPath, idx)
    applyState(el, true, BTN_MAP.get(el) ?? null)
  })
}

function queueEnhance(path: string) {
  scheduled.forEach(clearTimeout)
  scheduled = []
  if (typeof window === 'undefined') return
  // 首屏组件可能是异步拆包，给两次延后重试；一次性短定时器，不常驻轮询
  scheduled.push(setTimeout(() => enhance(path), 180))
  scheduled.push(setTimeout(() => enhance(path), 700))
  scheduled.push(setTimeout(() => enhance(path), 1500))
}

function onClickCapture(e: Event) {
  if (!isMobile()) return
  const target = e.target as HTMLElement | null
  if (!target || typeof target.closest !== 'function') return
  if (target.closest('.hf-fold-btn')) return
  const fold = target.closest<HTMLElement>('[data-hf-fold][data-hf-collapsed]')
  if (!fold) return
  // 折叠态点击任意处只负责展开，避免误触被裁掉的控件
  e.preventDefault()
  e.stopPropagation()
  const idx = Number(fold.getAttribute('data-hf-fold-idx') ?? 0)
  const pathKey = fold.closest<HTMLElement>('[data-hf-fold-path]')?.getAttribute('data-hf-fold-path') || routeKey('')
  const key = fold.getAttribute('data-hf-fold-key') || foldKey(fold, idx)
  const btn = BTN_MAP.get(fold) ?? null
  applyState(fold, false, btn)
  remember(pathKey, key, true)
}

let installed = false
export function initMobileFold(router: Router) {
  if (installed || typeof window === 'undefined' || typeof document === 'undefined') return
  installed = true
  document.addEventListener('click', onClickCapture, true)
  router.afterEach((to) => {
    queueEnhance(to.fullPath)
  })
  window.addEventListener('resize', () => {
    if (resizeTimer) clearTimeout(resizeTimer)
    resizeTimer = setTimeout(() => {
      const path = router.currentRoute.value?.fullPath || location.hash
      enhance(path)
    }, 220)
  }, { passive: true })
  // 首屏/刷新后启动
  queueEnhance(router.currentRoute.value?.fullPath || location.hash)
}