// ============================================================
// 插件运行时 · iframe sandbox 容器
// 安全基线：
//   1. sandbox="allow-scripts"，**绝不加 allow-same-origin**（否则沙箱失效）
//   2. srcdoc 内嵌 CSP：default-src 'none'，只放行内联脚本/样式
//   3. 宿主只接受 event.source === iframe.contentWindow 的消息
//   4. 插件只能调用白名单 API（api-broker），事件由宿主按 manifest hooks 派发
//   5. destroy() 移除 iframe 即终止全部插件代码，不留后台执行
// ============================================================

import type {
  IframeHost,
  PluginApiMethod,
  PluginInboundMessage,
  PluginRequestHandler,
} from './types'

/** 引导脚本：在 opaque origin 内建立白名单 API 代理，再执行插件代码 */
function buildBootstrap(pluginId: string, code: string, apiTimeoutMs: number): string {
  // 防止插件代码里的 </script> 提前闭合 srcdoc 的 script 标签
  const safeCode = code.replace(/<\/script/gi, '<\\/script')
  return `
(function () {
  var seq = 0;
  var pending = Object.create(null);
  var handlers = Object.create(null);
  var PLUGIN_ID = ${JSON.stringify(pluginId)};
  var TIMEOUT = ${apiTimeoutMs};

  function call(method, args) {
    return new Promise(function (resolve, reject) {
      var id = 'r' + (++seq);
      var timer = setTimeout(function () {
        delete pending[id];
        reject(new Error('插件 API 调用超时: ' + method));
      }, TIMEOUT);
      pending[id] = {
        resolve: function (v) { clearTimeout(timer); resolve(v); },
        reject: function (e) { clearTimeout(timer); reject(e); },
      };
      parent.postMessage({ __hf: true, id: id, method: method, args: args }, '*');
    });
  }

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.__hf !== true) return;
    if (d.type === 'event') {
      var list = handlers[d.event] || [];
      for (var i = 0; i < list.length; i++) {
        try { list[i](d.payload); } catch (err) { reportError(err); }
      }
      return;
    }
    var p = pending[d.id];
    if (!p) return;
    delete pending[d.id];
    if (d.ok) p.resolve(d.value);
    else p.reject(new Error(d.error || '插件 API 调用失败'));
  });

  function reportError(err) {
    parent.postMessage({
      __hf: true,
      type: 'error',
      message: String((err && err.stack) || err),
    }, '*');
  }

  // 网络能力：CSP 已阻断，这里再做一层显式遮蔽（双保险）
  try {
    window.fetch = undefined;
    window.XMLHttpRequest = undefined;
    window.WebSocket = undefined;
    window.EventSource = undefined;
  } catch (e) { /* opaque origin 下可能不可写，CSP 仍然生效 */ }

  window.HF = {
    pluginId: PLUGIN_ID,
    getKV: function (key) { return call('getKV', [key]); },
    setKV: function (key, value) { return call('setKV', [key, value]); },
    capability: function (cap, args) { return call('capability', [cap, args]); },
    getContext: function () { return call('getContext', []); },
    log: function () { return call('log', Array.prototype.slice.call(arguments)); },
    on: function (event, fn) {
      if (!handlers[event]) handlers[event] = [];
      handlers[event].push(fn);
    },
  };

  try {
${safeCode}
  } catch (err) {
    reportError(err);
  }
  parent.postMessage({ __hf: true, type: 'ready' }, '*');
})();
`.trim()
}

function buildSrcdoc(bootstrap: string): string {
  return [
    '<!doctype html><html><head>',
    '<meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'">',
    '</head><body><script>',
    bootstrap,
    '</script></body></html>',
  ].join('')
}

export interface CreateIframeHostOptions {
  pluginId: string
  /** 用户导入的插件代码（单文件 JS，同步执行体） */
  code: string
  /** 宿主白名单 API 处理器 */
  requestHandler: PluginRequestHandler
  /** 插件运行时错误回调 */
  onError?: (message: string) => void
  /** 插件可调用的 hook 名（不在清单内的事件不派发） */
  allowedEvents?: string[]
  /** 单次 API 调用超时（毫秒） */
  apiTimeoutMs?: number
  /** 初始化超时（毫秒） */
  readyTimeoutMs?: number
}

/** 创建隔离的插件 iframe 容器 */
export function createIframeHost(options: CreateIframeHostOptions): IframeHost {
  const {
    pluginId,
    code,
    requestHandler,
    onError,
    allowedEvents = [],
    apiTimeoutMs = 5000,
    readyTimeoutMs = 3000,
  } = options

  const iframe = document.createElement('iframe')
  iframe.setAttribute('sandbox', 'allow-scripts')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.display = 'none'
  iframe.dataset.pluginId = pluginId
  iframe.srcdoc = buildSrcdoc(buildBootstrap(pluginId, code, apiTimeoutMs))

  let destroyed = false
  let readyTimer: ReturnType<typeof setTimeout> | undefined
  let resolveReady!: () => void
  let rejectReady!: (reason: Error) => void
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve
    rejectReady = reject
  })
  readyTimer = setTimeout(() => {
    if (!destroyed) rejectReady(new Error(`插件 ${pluginId} 初始化超时`))
  }, readyTimeoutMs)

  const onMessage = (event: MessageEvent): void => {
    if (destroyed) return
    // 唯一来源校验：opaque origin 的 origin 字段是 "null"，不能靠 origin 白名单
    if (event.source !== iframe.contentWindow) return
    const data = event.data as PluginInboundMessage | undefined
    if (!data || data.__hf !== true) return

    if ('type' in data && data.type === 'ready') {
      if (readyTimer) clearTimeout(readyTimer)
      resolveReady()
      return
    }
    if ('type' in data && data.type === 'error') {
      onError?.(data.message ?? '插件运行时错误')
      return
    }
    const method = (data as { method?: PluginApiMethod }).method
    const id = (data as { id?: string }).id
    if (!method || !id) return

    Promise.resolve()
      .then(() => requestHandler(method, (data as { args?: unknown[] }).args ?? []))
      .then(
        value => post({ __hf: true, id, ok: true, value }),
        err => post({ __hf: true, id, ok: false, error: String(err?.message ?? err) }),
      )
  }

  const post = (message: unknown): void => {
    if (destroyed) return
    iframe.contentWindow?.postMessage(message, '*')
  }

  window.addEventListener('message', onMessage)
  document.body.appendChild(iframe)

  return {
    pluginId,
    iframe,
    ready,
    sendEvent(event: string, payload: unknown = null): void {
      if (destroyed) return
      if (!allowedEvents.includes(event)) return
      post({ __hf: true, type: 'event', event, payload })
    },
    destroy(): void {
      if (destroyed) return
      destroyed = true
      if (readyTimer) clearTimeout(readyTimer)
      window.removeEventListener('message', onMessage)
      iframe.remove()
    },
  }
}
