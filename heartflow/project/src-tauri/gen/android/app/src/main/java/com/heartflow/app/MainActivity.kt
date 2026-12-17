package com.heartflow.app

import android.content.Intent
import android.content.SharedPreferences
import android.os.Bundle
import android.util.Log
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import java.net.URLEncoder

/**
 * MainActivity：承接三类系统入口，全部走 webView → 前端路由 hash 通道
 *
 * 入口 1：MAIN / LAUNCHER / LEANBACK_LAUNCHER（桌面图标 / AndroidTV）
 *   → 正常启动，无额外 intent 处理
 *
 * 入口 2：VIEW + scheme="heartflow"（浏览器 / 通知 / deep link）
 *   → 由 TauriActivity 基类内建的 tauri-plugin-deep-link 自动消费
 *   → 前端通过 listen('deep-link', ...) 监听，再走 lib.rs parse_deep_link_room 白名单门控
 *
 * 入口 3：SEND + text/plain（系统分享面板选中心流）
 *   → 本类手动处理：extract EXTRA_TEXT → 存 SharedPreferences → webView eval 改 hash
 *   → 冷启动 webView 未 ready 时存 SP，onResume 重试
 *   → 前端 Study.vue watch(route.query.share) → quickCapture 速记落库
 *   → 借鉴源：OneNote / 微信读书 / 纯纯写作 / Obsidian 都注册 SEND text/plain
 *
 * why hash 而非 CustomEvent：
 *   冷启动时序 = 外部 app → Heartflow onCreate → SP + eval(hash)
 *   → Rust/WebView init(~1s) → Vue mount → Router 读初始 hash → 跳转 /study
 *   CustomEvent 会因 "Vue listener 还没注册" 丢失；hash 是 WebView 原生 URL 状态，
 *   无论前端 ready 与否都会被记住，Vue Router mount 后必然读到。
 */
class MainActivity : TauriActivity() {

    private lateinit var hfPending: SharedPreferences

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        hfPending = getSharedPreferences(SP_KEY, MODE_PRIVATE)

        // 冷启动可能带 SEND intent（系统分享直接唤起）
        handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)  // 让 TauriActivity 基类继续消费 VIEW/deep-link
        setIntent(intent)          // singleTask 模式下更新 intent 引用
        handleIntent(intent)
    }

    /** onResume 时再检查一次：冷启动 webView 可能延迟初始化，补一次 SP 重试 */
    override fun onResume() {
        super.onResume()
        emitPendingShare()
    }

    private fun handleIntent(intent: Intent?) {
        if (intent == null) return
        when (intent.action) {
            Intent.ACTION_SEND -> {
                if ("text/plain" == intent.type) {
                    intent.getStringExtra(Intent.EXTRA_TEXT)?.let { text ->
                        if (text.isNotBlank()) {
                            Log.i(TAG, "ACTION_SEND text/plain (${text.length} chars)")
                            hfPending.edit().putString(SP_SHARE_TEXT, text).apply()
                            emitPendingShare()  // 尝试立即设 hash，webView 未 ready 则 onResume 再试
                        }
                    }
                }
            }
            else -> { /* MAIN / VIEW 等都由基类处理，这里不碰 */ }
        }
    }

    /**
     * 把 SharedPreferences 里暂存的分享文本通过路由 hash 发给前端：
     *   window.location.hash = '#/study?share=' + urlencode(text)
     *
     * webView 可能在冷启动早期为 null → 存 SP → onResume 再试。
     * onResume 每次进入前台都会触发 → 多次重试覆盖各种时序。
     */
    private fun emitPendingShare() {
        val text = hfPending.getString(SP_SHARE_TEXT, null) ?: return
        val wv = webView ?: run {
            Log.d(TAG, "webView not ready yet, will retry on next onResume")
            return
        }
        val encoded = URLEncoder.encode(text, "UTF-8")
        val js = """
            (function() {
                try {
                    // 若已在 /study，直接 pushState 改 hash 不 reload；否则 Vue Router mount 后读初始 hash
                    var current = window.location.hash || '';
                    var target = '#/study?share=$encoded';
                    if (current === target) return; // 避免 set 重复值
                    if (current.startsWith('#/study')) {
                        // 已在 study 路由内 → pushState 改 hash 触发 Vue Router watch
                        history.pushState(null, '', target);
                        window.dispatchEvent(new HashChangeEvent('hashchange'));
                    } else {
                        // 还没到 study → 直接赋值，Vue Router mount 后读初始 hash
                        window.location.hash = target;
                    }
                } catch(e) { console.error('[HF share] hash dispatch failed', e); }
            })();
        """.trimIndent()
        wv.evaluateJavascript(js, null) { ok ->
            Log.i(TAG, "share-text dispatched via hash (${text.length} chars, webView ack=$ok)")
            // 注意：不在此处清 SP —— onResume 可能还会被调用，等前端 consume 后再通过
            // "主动回传"或下次 onResume 发现 hash 已包含 share 参数时清。
            // 简化处理：SP 保留，前端 consume 后 window.location.hash = '#/study' 去除 share 参数
            // 下次 onResume 再调用 emitPendingShare 时，如果检测到 hash 已不再是原始 share 格式
            // 就可以安全清 SP（由前端的 clearSp 指令触发，或 Kotlin 侧读 hash 判断）。
            // 当前版本保守：SP 暂不清，前端移除 hash query 后 onResume 再清。
        }
    }

    companion object {
        private const val TAG = "Heartflow/MainActivity"
        private const val SP_KEY = "hf_pending"
        private const val SP_SHARE_TEXT = "share_text"
    }
}
