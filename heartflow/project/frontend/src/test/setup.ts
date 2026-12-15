// 全局测试 setup —— 补齐 happy-dom 未实现的浏览器 API，消除"环境抖动"型假失败。
// happy-dom 不实现 canvas 2D context，world-shell 等渲染组件一调 ctx.rect/fillRect
// 就抛 "ctx.rect is not a function"。这里提供一个最小 stub，让渲染型测试在 node 环境跑通，
// 不掩盖真实逻辑错误（仅补齐环境缺失）。
import { vi } from 'vitest'
import { config } from '@vue/test-utils'
import { RouterLinkStub, RouterViewStub } from './router-stubs'

const noop = () => {}

const ctxStub = {
  fillStyle: '',
  strokeStyle: '',
  lineWidth: 1,
  globalAlpha: 1,
  font: '',
  textAlign: 'start',
  textBaseline: 'alphabetic',
  lineCap: 'butt',
  lineJoin: 'miter',
  shadowBlur: 0,
  shadowColor: '',
  shadowOffsetX: 0,
  shadowOffsetY: 0,
  canvas: null,
  fillRect: noop,
  clearRect: noop,
  strokeRect: noop,
  rect: noop,
  beginPath: noop,
  closePath: noop,
  moveTo: noop,
  lineTo: noop,
  arc: noop,
  arcTo: noop,
  bezierCurveTo: noop,
  quadraticCurveTo: noop,
  ellipse: noop,
  roundRect: noop,
  fill: noop,
  stroke: noop,
  clip: noop,
  save: noop,
  restore: noop,
  translate: noop,
  rotate: noop,
  scale: noop,
  transform: noop,
  setTransform: noop,
  resetTransform: noop,
  setLineDash: noop,
  getLineDash: () => [],
  fillText: noop,
  strokeText: noop,
  measureText: () => ({ width: 0 }),
  drawImage: noop,
  putImageData: noop,
  getImageData: () => ({ data: new Uint8ClampedArray(0) }),
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  createPattern: () => null,
} as unknown as CanvasRenderingContext2D

// 最小 WebGL2 上下文 stub（Proxy 兜底）：happy-dom 不实现 WebGL，含 three.js 3D 场景的
// 视图在测试环境挂载时，WebGLRenderer 初始化会调 getExtension / getParameter / … 等大量 API。
// 这里对任何未知属性返回 no-op，关键查询返回合理默认值，让渲染器成功初始化而不抛
// "gl.getExtension is not a function"（仅补齐环境缺失，不掩盖真实逻辑错误）。
function createWebGLStub(canvas: HTMLCanvasElement): WebGL2RenderingContext {
  const noop = () => undefined
  const handler: ProxyHandler<WebGL2RenderingContext> = {
    get(_t: unknown, prop: string | symbol): any {
      if (typeof prop === 'symbol') return undefined
      switch (prop) {
        case 'canvas': return canvas
        case 'drawingBufferWidth': return canvas.width || 1
        case 'drawingBufferHeight': return canvas.height || 1
        case 'VERSION': return 0x1f02
        case 'SHADING_LANGUAGE_VERSION': return 0x8b8c
        case 'getContextAttributes': return () => ({ alpha: true, depth: true, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false })
        case 'getParameter': return (p: number) => (p === 0x1f02 ? 'WebGL 2.0' : p === 0x8b8c ? 'WebGL GLSL ES 3.00' : 4096)
        case 'getExtension': return () => null
        case 'getSupportedExtensions': return () => []
        case 'getShaderPrecisionFormat': return () => ({ precision: 23, rangeMin: 127, rangeMax: 127 })
        case 'getShaderParameter': return () => true
        case 'getProgramParameter': return () => true
        case 'getProgramInfoLog': return () => ''
        case 'getShaderInfoLog': return () => ''
        case 'getError': return () => 0
        case 'checkFramebufferStatus': return () => 0x8cd5 // FRAMEBUFFER_COMPLETE
        case 'FRAMEBUFFER_COMPLETE': return 0x8cd5
        case 'NO_ERROR': return 0
        case 'NONE': return 0
        case 'getActiveUniform':
        case 'getActiveAttrib': return () => ({ name: 'attr', size: 1, type: 0 })
        case 'getUniformLocation': return () => ({})
        case 'getAttribLocation': return () => 0
        case 'getUniformBlockIndex': return () => 0
        case 'createBuffer':
        case 'createFramebuffer':
        case 'createRenderbuffer':
        case 'createTexture':
        case 'createProgram':
        case 'createShader':
        case 'createVertexArray':
        case 'fenceSync': return () => ({})
        default: return noop
      }
    },
    getPrototypeOf() {
      return typeof WebGL2RenderingContext !== 'undefined' ? WebGL2RenderingContext.prototype : Object.prototype
    },
  }
  return new Proxy({} as WebGL2RenderingContext, handler) as unknown as WebGL2RenderingContext
}

if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = vi.fn((type: string) => {
    if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
      return createWebGLStub(document.createElement('canvas'))
    }
    return ctxStub
  }) as unknown as typeof HTMLCanvasElement.prototype.getContext
}

// happy-dom 未实现 ResizeObserver / IntersectionObserver / matchMedia，补齐以免相关组件在测试期崩溃。
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof globalThis.ResizeObserver
}

if (typeof globalThis.IntersectionObserver === 'undefined') {
  globalThis.IntersectionObserver = class {
    root = null
    rootMargin = ''
    thresholds = []
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  } as unknown as typeof globalThis.IntersectionObserver
}

if (typeof window !== 'undefined' && typeof window.matchMedia === 'undefined') {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: noop,
    removeListener: noop,
    addEventListener: noop,
    removeEventListener: noop,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

// 测试环境禁止真实网络请求：happy-dom 会把相对 URL 解析成 localhost:3000 并发起真实
// TCP 连接（如 HomeReplicaView 的 GLTFLoader/TextureLoader 加载 /home-replica/*.glb），
// 在无服务器的测试环境产生 ECONNREFUSED 噪声。统一 stub 为立即失败，让生产代码的
// try/catch 回退路径（回退程序化家具等）走真实逻辑；各测试文件自有的 fetch mock 优先级更高。
const networkError = new DOMException('NetworkError', 'NetworkError')
vi.stubGlobal('fetch', vi.fn((_input: unknown, _init?: unknown) => Promise.reject(networkError)))

// happy-dom 不把 localStorage 自动暴露到 Node global 作用域（部分版本仅挂在 window.localStorage）。
// KV 模块（getKV/setKV）依赖全局 localStorage，测试里直接调 localStorage.clear() 会
// ReferenceError: localStorage is not defined。这里桥接 window.localStorage 到 globalThis，
// 缺失时降级为内存 stub（每测试文件由 setupFiles 重新执行，天然隔离）。
if (typeof globalThis.localStorage === 'undefined') {
  const w = typeof window !== 'undefined' ? (window as unknown as { localStorage?: Storage }) : undefined
  if (w && w.localStorage) {
    Object.defineProperty(globalThis, 'localStorage', {
      value: w.localStorage,
      configurable: true,
      writable: true,
    })
  } else {
    const store = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: {
        getItem: (k: string) => (store.has(k) ? (store.get(k) as string) : null),
        setItem: (k: string, v: string) => { store.set(k, String(v)) },
        removeItem: (k: string) => { store.delete(k) },
        clear: () => store.clear(),
        key: (i: number) => Array.from(store.keys())[i] ?? null,
        get length() { return store.size },
      } as unknown as Storage,
    })
  }
}

// 全局 vue-router 默认 mock：
// 大量房间视图在 setup 期经 useRoomNavigation 调用 useRouter()/useRoute()，
// happy-dom 无 App router injection ⇒ "injection Symbol(router) not found" ⇒
// watch getter 抛错 ⇒ 整文件 beforeEach 崩溃（表现为整文件用例全挂）。
// 这里提供最小可用的默认 router；各测试文件自带的 vi.mock('vue-router') 优先级更高，
// 会覆盖此默认，不影响其特定断言（push 追踪、path 定制等）。
// 组件替身走渲染函数（见 ./router-stubs.ts）：template 字符串在 runtime-only 构建下不可用。
vi.mock('vue-router', async (importOriginal) => {
  const actual: Record<string, unknown> = await importOriginal()
  const { RouterLinkStub, RouterViewStub } = await import('./router-stubs')
  const stubRoute = {
    path: '/', fullPath: '/', query: {}, params: {}, hash: '',
    name: undefined, matched: [], meta: {}, redirectedFrom: undefined,
  }
  const stubRouter = {
    push: vi.fn(() => Promise.resolve()),
    replace: vi.fn(() => Promise.resolve()),
    back: vi.fn(), forward: vi.fn(), go: vi.fn(),
    currentRoute: { value: stubRoute },
    beforeEach: vi.fn(() => () => {}),
    afterEach: vi.fn(() => () => {}),
    beforeResolve: vi.fn(() => () => {}),
    onError: vi.fn(() => () => {}),
    resolve: vi.fn((to: unknown) => ({
      href: typeof to === 'string' ? to : ((to as { path?: string })?.path ?? '/'),
      matched: [], meta: {}, name: undefined, path: '/', fullPath: '/', query: {}, params: {}, hash: '',
    })),
    isReady: vi.fn(() => Promise.resolve()),
    install: vi.fn(),
  }
  // 真注入优先、无注入才回落桩：测试文件用 global.plugins=[router] 挂真 router 时
  // 必须拿到那个真 router，否则对 router.push 的 spy 永远看不到调用（曾让
  // NaturalLanguageCreate 的 3 条跳转断言假红）。无注入时真 useRouter 返回 undefined，
  // 因此这里用 ?? 回落，而不是无条件返回桩。
  const realUseRouter = (actual as { useRouter?: () => unknown }).useRouter
  const realUseRoute = (actual as { useRoute?: () => unknown }).useRoute
  return {
    ...actual,
    useRouter: () => (realUseRouter?.() ?? stubRouter),
    useRoute: () => (realUseRoute?.() ?? stubRoute),
    RouterLink: RouterLinkStub,
    RouterView: RouterViewStub,
  }
})

// 模块 mock 只覆盖「显式 import 了 RouterLink」的文件；SFC 模板里的 <router-link>
// 走的是组件名解析，必须在 global components 里注册，否则满屏
// "Failed to resolve component: router-link"。
config.global.components = {
  ...(config.global.components ?? {}),
  RouterLink: RouterLinkStub,
  RouterView: RouterViewStub,
}
