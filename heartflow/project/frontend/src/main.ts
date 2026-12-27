import { createApp } from 'vue'
import { createPinia } from 'pinia'
// 注意：App.vue / router 及所有「模块加载即读 storage」的自定义模块（外观、房间覆盖、
// 柔光玻璃等）必须在 initStorage() 完成后再动态加载，否则桌面端异步磁盘读取尚未
// 回填缓存，模块级 ref 会先拿到默认值，并把默认值写回 KV —— 用户保存的个性化设置在
// 重启后会被静默重置。CSS 入口无存储依赖，保留静态导入避免首屏样式闪动。
// 随包本地字体（Noto Serif SC / Noto Sans SC，OFL，public/fonts/，零外链）。
// 先于 design-tokens 加载：默认字族栈里的 'Noto Serif SC'/'Noto Sans SC' 立即命中。
import './assets/fonts-local.css'
import './assets/design-tokens.css'
// 幕僚小人姿态动画层（useCompanionFigure 配套：眨眼/招手/伸懒腰/踱步）
import './assets/companion-figure.css'
// 岁时阁房间级强调色轴（--sr-* 族）。作用域限定在 .room-seasonal 子树，
// 该 class 目前尚未挂载到任何视图 ⇒ 本导入零影响；Step 2 挂类后仅在岁时阁生效，
// 全局 --accent（紫）与其它房间不受影响。
import './assets/seasonal-room.css'
// 全站按钮与面板共享基线（.hf-btn / .hf-panel / .hf-chip 等）。
// 600+ 面板只写 class 不 import BaseButton，缺了这行全站 hf-btn 会退化成原生按钮。
import './assets/panel-system.css'
import './assets/animations.css'
import './assets/popover-unify.css'
import './assets/layout-contract.css'
import './assets/room-adaptive.css'
// 房间模块尺寸统一契约：外层全宽、header/body 同刻度、正文模块铺满内容列
import './assets/room-module-contract.css'
import './assets/glass-fallback.css'
// 深底硬编码面板去黑补丁：仅 html:not([data-bg="light"]) 生效，浅底零变化
import './assets/panel-scrim-unify.css'
// 瓦片减负：仅 .tile-lite（ui:tile-lite 开关）生效，默认关闭零影响
import './assets/tile-lite.css'
// 柔光玻璃：仅 html.hf-soft-glass（ui:soft-glass-on 开关）生效，默认关闭零影响
import './assets/soft-glass.css'
// 全局交互状态基线层（焦点环兜底 / 语义态反馈原语 / reduced-motion 守卫）；
// 置末位以作为最终基线覆盖，样式内用 :where() 保持零特异性，不抢组件规则
import './assets/states.css'
import { initStorage, flushStorage } from './engine/storage'
import { initPlatform, isTauriRuntime } from './utils/platform'
// 移动端长页面折叠层（仅 max-width:767px 的长房间生效；折叠块可逐块展开，不影响桌面布局）
import './assets/mobile-fold.css'

async function bootstrap() {
  // 容错工具：单个初始化步骤失败只记日志，绝不阻断挂载
  const safe = async (label: string, fn: () => any) => {
    try { await fn() }
    catch (e) { console.error(`[bootstrap] ${label} 初始化失败（已降级）:`, e) }
  }

  // 1. 初始化平台检测（必须在 storage 初始化之前）
  await safe('initPlatform', initPlatform)

  // 2. 初始化存储引擎（Tauri FS 或 localStorage）——必须先于任何读取 KV 的业务模块
  await safe('initStorage', initStorage)

  // 2.0 动态加载路由与根组件（此后的模块图才允许在顶层 ref(storage.getKV)）
  const [{ default: router }, { default: App }] = await Promise.all([
    import('./router'),
    import('./App.vue'),
  ])

  // 2.0.0 移动端键盘弹起监听（模块级自动挂载：visualViewport + resize → --keyboard-height CSS 变量）
  await safe('keyboardInset', async () => { await import('./composables/useKeyboardInset') })

  // 2.0.1 启动 P2 感知层采集器（纯前端，零后端依赖；采集到的状态在 App.vue 订阅写入感知 store）
  await safe('perception', async () => {
    const { getPerception } = await import('./modules/perception/usePerception')
    getPerception().start()
  })

  // 2.0.2 柔光玻璃：默认关；开启时挂环境色采样与跟随光效监听（关闭零残留）
  await safe('softGlass', async () => {
    const { initSoftGlass } = await import('./modules/customization/soft-glass')
    initSoftGlass()
  })

  // 2.1 注册关闭/隐藏前 flush，确保异步持久化落盘，避免数据丢失
  const flush = () => { void flushStorage() }
  window.addEventListener('beforeunload', flush)
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushStorage()
  })

  // 2.2 Tauri 桌面端：拦截窗口关闭，先落盘再退出。
  //     ⚠️ 上面的 beforeunload/pagehide 是 fire-and-forget：页面卸载后异步写盘
  //        基本无法完成（进程直接终止）；而桌面端窗口的 visibilityState 恒为
  //        'visible' ⇒ visibilitychange 的 hidden 兜底**不生效**。
  //        ⇒ 必须用 Tauri 的 onCloseRequested（可 preventDefault + await）。
  //     超时兜底：flush 最多等 1.5s，避免 IPC 卡死导致窗口关不掉。
  await safe('closeFlush', async () => {
    if (!isTauriRuntime()) return
    const mod = await import('@tauri-apps/api/window')
    const win = mod.getCurrentWindow()
    await win.onCloseRequested(async (event) => {
      event.preventDefault()
      try {
        await Promise.race([
          flushStorage(),
          new Promise<void>((resolve) => setTimeout(resolve, 1500)),
        ])
      } catch (e) {
        console.error('[bootstrap] 关闭前落盘失败（仍继续退出）:', e)
      } finally {
        // destroy() 不再触发 close-requested，无死循环风险
        try { await win.destroy() } catch { /* 窗口可能已销毁 */ }
      }
    })
  })

  const app = createApp(App)
  const pinia = createPinia()
  app.use(pinia)
  app.use(router)

  // 把真实路由表注入幕僚功能词典（featureDictionary 不静态 import router，
  // 否则会把 createRouter 副作用带进所有引用它的模块图，测试中会整片崩）
  await safe('featureDictionary', async () => {
    const { setRouteSource } = await import('./modules/advisor/featureDictionary')
    setRouteSource(() => router.getRoutes())
  })

  // 根组件渲染错误兜底：避免子组件异常导致整体白屏（仅记日志，Vue 仍会渲染其余部分）
  app.config.errorHandler = (err, _instance, info) => {
    console.error('[Vue render error]', info, err)
  }
  app.config.warnHandler = (_msg) => { /* 静默 Vue 警告，避免噪音 */ }

  // 3. 初始化共鸣协议层
  void safe('resonance', async () => {
    const { useResonance } = await import('./resonance')
    const resonance = useResonance()
    resonance.initialize()
  })

  // 4. 绑定 RuntimeState 桥接器到真实的 runtime store
  void safe('runtimeBridge', async () => {
    const [{ useRuntimeStore }, { getRuntimeStateBridge }] = await Promise.all([
      import('./stores/runtime'),
      import('./resonance/bridges/runtime'),
    ])
    const runtimeStore = useRuntimeStore()
    const bridge = getRuntimeStateBridge()
    bridge.bind(
      () => runtimeStore.isSanctuaryActive,
      () => runtimeStore.enterSanctuary(),
      () => runtimeStore.exitSanctuary(),
    )
  })

  // 初始化风格包（在挂载前应用 CSS 变量）
  void safe('styleStore', async () => {
    const { useStyleStore } = await import('./stores/style')
    const styleStore = useStyleStore()
    styleStore.init()
  })

  // 应用已持久化的字体库选择（INCR-501，读存储后写入 CSS 变量；须在 initStorage 之后）
  void safe('fontLibrary', async () => {
    const { reloadFontLibrary } = await import('./modules/font-library/font-library')
    reloadFontLibrary()
  })

  // 远程 webfont 宪法门控（默认关闭 → 零外链；仅用户显式授权才注入 Google Fonts <link>）
  void safe('remoteFonts', async () => {
    const { syncRemoteFonts } = await import('./modules/guard/useRemoteFonts')
    syncRemoteFonts()
  })

  await safe('mobileFold', async () => {
    const { initMobileFold } = await import('./composables/useMobileFold')
    initMobileFold(router)
  })
  // 等待首屏路由解析完成再挂载：hash 路由首帧 route.path 仍是 START_LOCATION('/')，
  // MirrorSelf 会先按首页居中渲染、随后跳到右下常驻位（375px 实测 CLS 0.141）。
  await router.isReady()

  // 挂载（即使以上步骤有失败，也必须挂载，保证界面可见）
  app.mount('#app')

  // 5. Web / PWA 端注册 Service Worker（Tauri 自带本地资源，不注册）；仅生产构建 + 安全上下文
  void safe('serviceWorker', async () => {
    if (!import.meta.env.PROD || isTauriRuntime()) return
    if (!('serviceWorker' in navigator)) return
    const secure = location.protocol === 'https:'
      || location.hostname === 'localhost'
      || location.hostname === '127.0.0.1'
    if (!secure) return
    const swUrl = new URL('sw.js', document.baseURI).href
    const scope = new URL('.', document.baseURI).pathname
    try {
      await navigator.serviceWorker.register(swUrl, { scope })
      // 存储持久化申请（Chrome 静默授予/拒绝，不弹窗；避免大书被浏览器回收）
      const storageManager = (navigator as Navigator & { storage?: StorageManager }).storage
      if (storageManager?.persist) void storageManager.persist().catch(() => {})
    } catch (e) {
      console.warn('[bootstrap] Service Worker 注册失败（不影响在线使用）:', e)
    }
  })
}

bootstrap().catch((e) => {
  // 极端情况下 bootstrap 整体抛错：在 #app 渲染可见错误，避免纯白屏
  console.error('[bootstrap] 致命错误:', e)
  const el = document.getElementById('app')
  if (el && !el.innerHTML.trim()) {
    el.innerHTML = `<div style="padding:24px;font-family:sans-serif;color:#e8c97a">
      <h2>启动失败</h2><pre style="white-space:pre-wrap">${String(e && e.stack || e)}</pre></div>`
  }
})

