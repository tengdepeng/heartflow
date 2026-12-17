import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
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
import { useStyleStore } from './stores/style'
import { initStorage, flushStorage } from './engine/storage'
import { initPlatform, isTauriRuntime } from './utils/platform'
import { getPerception } from './modules/perception/usePerception'
import { getRuntimeStateBridge } from './resonance/bridges/runtime'
import { useRuntimeStore } from './stores/runtime'
import { useResonance } from './resonance'
import { setRouteSource } from './modules/advisor/featureDictionary'
import { reloadFontLibrary } from './modules/font-library/font-library'
import { syncRemoteFonts } from './modules/guard/useRemoteFonts'
import { initSoftGlass } from './modules/customization/soft-glass'
// 移动端键盘弹起监听（模块级自动挂载：visualViewport + resize → --keyboard-height CSS 变量）
import './composables/useKeyboardInset'

async function bootstrap() {
  // 容错工具：单个初始化步骤失败只记日志，绝不阻断挂载
  const safe = async (label: string, fn: () => any) => {
    try { await fn() }
    catch (e) { console.error(`[bootstrap] ${label} 初始化失败（已降级）:`, e) }
  }

  // 1. 初始化平台检测（必须在 storage 初始化之前）
  await safe('initPlatform', initPlatform)

  // 1.1 启动 P2 感知层采集器（纯前端，零后端依赖；采集到的状态在 App.vue 订阅写入感知 store）
  void safe('perception', () => getPerception().start())

  // 2. 初始化存储引擎（Tauri FS 或 localStorage）
  await safe('initStorage', initStorage)

  // 2.0.1 柔光玻璃：默认关；开启时挂环境色采样与跟随光效监听（关闭零残留）
  await safe('softGlass', initSoftGlass)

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
  setRouteSource(() => router.getRoutes())

  // 根组件渲染错误兜底：避免子组件异常导致整体白屏（仅记日志，Vue 仍会渲染其余部分）
  app.config.errorHandler = (err, _instance, info) => {
    console.error('[Vue render error]', info, err)
  }
  app.config.warnHandler = (_msg) => { /* 静默 Vue 警告，避免噪音 */ }

  // 3. 初始化共鸣协议层
  void safe('resonance', () => {
    const resonance = useResonance()
    resonance.initialize()
  })

  // 4. 绑定 RuntimeState 桥接器到真实的 runtime store
  void safe('runtimeBridge', () => {
    const runtimeStore = useRuntimeStore()
    const bridge = getRuntimeStateBridge()
    bridge.bind(
      () => runtimeStore.isSanctuaryActive,
      () => runtimeStore.enterSanctuary(),
      () => runtimeStore.exitSanctuary(),
    )
  })

  // 初始化风格包（在挂载前应用 CSS 变量）
  void safe('styleStore', () => {
    const styleStore = useStyleStore()
    styleStore.init()
  })

  // 应用已持久化的字体库选择（INCR-501，读存储后写入 CSS 变量；须在 initStorage 之后）
  void safe('fontLibrary', () => reloadFontLibrary())

  // 远程 webfont 宪法门控（默认关闭 → 零外链；仅用户显式授权才注入 Google Fonts <link>）
  void safe('remoteFonts', () => syncRemoteFonts())

  // 等待首屏路由解析完成再挂载：hash 路由首帧 route.path 仍是 START_LOCATION('/')，
  // MirrorSelf 会先按首页居中渲染、随后跳到右下常驻位（375px 实测 CLS 0.141）。
  await router.isReady()

  // 挂载（即使以上步骤有失败，也必须挂载，保证界面可见）
  app.mount('#app')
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

