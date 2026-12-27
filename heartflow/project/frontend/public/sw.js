/* Heartflow PWA Service Worker
 * 目标：Web 端可安装到桌面/主屏，离线可打开应用壳并缓存已访问资源。
 * 说明：本文件由 public/sw.js 复制到 dist/，构建时会把 BUILD_ID 占位符替换为构建时间戳，
 *       用于在发版后清理旧缓存。仅同源 GET 请求会被缓存；不拦截跨域请求与 Range 请求。
 */
const BUILD_ID = '__HF_BUILD_ID__'
const CACHE_NAME = `heartflow-shell-${BUILD_ID}`
const CACHE_PREFIX = 'heartflow-shell-'
const SCOPE_URL = new URL('./', self.registration.scope)
const INDEX_URL = new URL('index.html', SCOPE_URL).href
const READING_3D_URL = new URL('reading-3d.html', SCOPE_URL).href
const SHELL_URLS = [
  SCOPE_URL.href,
  INDEX_URL,
  READING_3D_URL,
  new URL('manifest.webmanifest', SCOPE_URL).href,
  new URL('favicon.svg', SCOPE_URL).href,
  new URL('pwa/icon-192.png', SCOPE_URL).href,
  new URL('pwa/icon-512.png', SCOPE_URL).href,
]

async function precacheShell() {
  const cache = await caches.open(CACHE_NAME)
  await Promise.all(SHELL_URLS.map(async (url) => {
    try {
      const res = await fetch(new Request(url, { cache: 'reload' }))
      if (res.ok) await cache.put(url, res)
    } catch {
      /* 单个壳资源失败不阻断整个安装 */
    }
  }))
  // 从 index.html 解析本次构建的入口 JS/CSS 并一起预缓存，保证首次离线也能启动
  try {
    const htmlRes = await fetch(new Request(INDEX_URL, { cache: 'reload' }))
    if (!htmlRes.ok) return
    const html = await htmlRes.text()
    await cache.put(INDEX_URL, new Response(html, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    }))
    const assets = new Set()
    const re = /(?:src|href)=["']([^"']+)["']/g
    let match
    while ((match = re.exec(html))) {
      const raw = match[1]
      if (!raw || /^(?:data:|blob:|https?:|\/\/)/i.test(raw)) continue
      const resolved = new URL(raw, SCOPE_URL)
      if (resolved.origin !== self.location.origin) continue
      if (/\.(?:js|css)$/i.test(resolved.pathname)) assets.add(resolved.href)
    }
    await Promise.all([...assets].map(async (url) => {
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }))
        if (res.ok) await cache.put(url, res)
      } catch { /* 单个资源失败忽略 */ }
    }))
  } catch {
    /* 离线/网络异常时仍允许壳 URL 缓存结果 */
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

function shouldSkip(request) {
  if (request.method !== 'GET') return true
  if (request.headers.has('range')) return true
  return false
}

async function handleNavigate(request) {
  const cache = await caches.open(CACHE_NAME)
  try {
    const res = await fetch(request)
    if (res && res.ok) await cache.put(request, res.clone())
    return res
  } catch {
    // 4D 房间/巡礼/素页都靠 query 参数直达，离线回退必须忽略 query，否则会错落回 Vue 主壳。
    const cached = await cache.match(request) || await cache.match(request, { ignoreSearch: true })
    if (cached) return cached
    const fallback = await cache.match(INDEX_URL) || await cache.match(SCOPE_URL.href)
    if (fallback) return fallback
    return new Response('Heartflow 当前离线，且页面尚未缓存。请联网打开一次后再离线使用。', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
}

async function handleAsset(request, event) {
  const cache = await caches.open(CACHE_NAME)
  const cached = await cache.match(request)
  if (cached) {
    // 后台静默刷新，不阻塞当前渲染；event.waitUntil 保持 SW 存活直到刷新完成
    const refresh = fetch(request).then(async (res) => {
      if (res && res.ok && res.type === 'basic') await cache.put(request, res.clone())
    }).catch(() => {})
    event.waitUntil(refresh)
    return cached
  }
  try {
    const res = await fetch(request)
    if (res && res.ok && res.type === 'basic') await cache.put(request, res.clone())
    return res
  } catch {
    return Response.error()
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (shouldSkip(request)) return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.endsWith('/sw.js')) return

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigate(request))
    return
  }
  event.respondWith(handleAsset(request, event))
})