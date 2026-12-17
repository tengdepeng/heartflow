package com.heartflow.app

import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.util.Log
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import java.io.ByteArrayOutputStream
import java.net.URLEncoder

/**
 * MainActivity：承接三类系统入口，统一走 webView → 前端通信
 *
 * 入口 1：MAIN / LAUNCHER / LEANBACK_LAUNCHER（桌面图标 / AndroidTV）
 *   → 正常启动，无额外 intent 处理
 *
 * 入口 2：VIEW + scheme="heartflow"（浏览器 / 通知 / deep link）
 *   → 由 TauriActivity 基类内建的 tauri-plugin-deep-link 自动消费
 *   → 前端 listen('deep-link', ...) 监听，lib.rs parse_deep_link_room 白名单门控
 *
 * 入口 3：SEND intent（系统分享面板选中心流）—— 4 类 mime
 *   ├─ text/plain → EXTRA_TEXT → hash #/study?share=urlencode(text)
 *   │   → Study.vue watch route.query.share → quickCapture
 *   │   (用 hash 而非 CustomEvent：冷启动时 hash 是 WebView 原生 URL 状态，
 *   │    CustomEvent 会因 Vue listener 未注册而丢失)
 *   │
 *   └─ 图片 MIME / application/pdf / text/markdown → EXTRA_STREAM (content:// URI)
 *       → ContentResolver.openInputStream → base64
 *       → webView.evaluateJavascript → dispatchEvent('hf://files-dropped', { detail: { files: [...] } })
 *       → 前端 useGlobalFileDrop + useDropImport 已监听，零改动
 *       (此时 webView 必然已 ready — 分享进来时 Activity 已经启动)
 *
 * 借鉴源：OneNote / 微信读书 / 纯纯写作 / Obsidian 都注册 SEND text/plain + 图片 MIME
 */
class MainActivity : TauriActivity() {

    private lateinit var hfPending: SharedPreferences

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        hfPending = getSharedPreferences(SP_KEY, MODE_PRIVATE)

        handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)  // TauriActivity 基类继续消费 VIEW/deep-link
        setIntent(intent)          // singleTask 更新 intent 引用
        handleIntent(intent)
    }

    /** 重试 text/plain hash 派发冷启动丢失 */
    override fun onResume() {
        super.onResume()
        emitPendingTextShare()
    }

    private fun handleIntent(intent: Intent?) {
        if (intent == null) return
        val action = intent.action ?: return
        val type = intent.type ?: return
        when {
            action == Intent.ACTION_SEND && type == "text/plain" -> handleTextPlain(intent)
            action == Intent.ACTION_SEND && (
                type.startsWith("image/") || type == "application/pdf" ||
                type == "text/markdown" || type == "*/*"
            ) -> handleFileShare(intent, type)
            action == Intent.ACTION_SEND_MULTIPLE -> handleMultipleShare(intent, type)
            else -> Log.d(TAG, "$action $type → 忽略")
        }
    }

    /**
     * Phase 3 SEND_MULTIPLE: 用户从相册选多张图/文件批量分享进来
     * 竞品独有: OneNote/时光序 都注册 SEND_MULTIPLE
     * 复用 handleFileShare 单文件逻辑, 循环 EXTRA_STREAM ArrayList<Uri>
     */
    private fun handleMultipleShare(intent: Intent, mimeType: String) {
        val uris = intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM) ?: run {
            Log.w(TAG, "SEND_MULTIPLE $mimeType → 无 EXTRA_STREAM")
            return
        }
        Log.i(TAG, "SEND_MULTIPLE $mimeType → ${uris.size} files")
        for (uri in uris) {
            // 构造一个"伪 SEND intent"复用现有 handleFileShare 单文件逻辑
            val single = Intent(Intent.ACTION_SEND).apply {
                setType(mimeType)
                putExtra(Intent.EXTRA_STREAM, uri)
                // EXTRA_TITLE 用作文件名 fallback (handleFileShare.resolveFileName 已支持)
                intent.getStringExtra(Intent.EXTRA_TITLE)?.let { putExtra(Intent.EXTRA_TITLE, it) }
            }
            handleFileShare(single, mimeType)
        }
    }

    // ---- 分支 A：text/plain → hash #/study?share=... ----
    private fun handleTextPlain(intent: Intent) {
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)
        if (text.isNullOrBlank()) return
        Log.i(TAG, "SEND text/plain (${text.length} chars)")
        hfPending.edit().putString(SP_SHARE_TEXT, text).apply()
        emitPendingTextShare()
    }

    private fun emitPendingTextShare() {
        val text = hfPending.getString(SP_SHARE_TEXT, null) ?: return
        val wv = webView ?: run {
            Log.d(TAG, "webView not ready, will retry on next onResume")
            return
        }
        val encoded = URLEncoder.encode(text, "UTF-8")
        val js = """
            (function() {
                try {
                    var current = window.location.hash || '';
                    var target = '#/study?share=$encoded';
                    if (current === target) return;
                    if (current.startsWith('#/study')) {
                        history.pushState(null, '', target);
                        window.dispatchEvent(new HashChangeEvent('hashchange'));
                    } else {
                        window.location.hash = target;
                    }
                } catch(e) { console.error('[HF share-text] failed', e); }
            })();
        """.trimIndent()
        wv.evaluateJavascript(js, null) { ok ->
            Log.i(TAG, "share-text dispatched via hash (ack=$ok)")
        }
    }

    // ---- 分支 B：图片 MIME / pdf / md → EXTRA_STREAM content:// URI → files-dropped ----
    private fun handleFileShare(intent: Intent, mimeType: String) {
        val uri: Uri = intent.getParcelableExtra(Intent.EXTRA_STREAM) ?: run {
            Log.w(TAG, "SEND $mimeType → 无 EXTRA_STREAM URI")
            return
        }
        val name = resolveFileName(uri, intent, mimeType)
        try {
            val bytes = contentResolver.openInputStream(uri)?.use { stream ->
                ByteArrayOutputStream().use { baos ->
                    val buf = ByteArray(64 * 1024)
                    var total = 0
                    while (true) {
                        val n = stream.read(buf)
                        if (n <= 0) break
                        total += n
                        if (total > MAX_FILE_BYTES) {
                            Log.w(TAG, "文件超限 ${total / 1024 / 1024}MB > ${MAX_FILE_BYTES / 1024 / 1024}MB 上限，已截断")
                            break  // 截断而非拒绝，让用户至少看到内容
                        }
                        baos.write(buf, 0, n)
                    }
                    baos.toByteArray()
                }
            } ?: run {
                Log.e(TAG, "openInputStream 返回 null: $uri")
                return
            }
            val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
            Log.i(TAG, "SEND $mimeType $name (${bytes.size} bytes) → base64 ${base64.length} chars")

            val dataUrl = "data:$mimeType;base64,$base64"
            // 前端 DroppedFile 接口需要 ext（小写，不含点），此处从 name 解析兜底
            val fileExt = name.substringAfterLast('.', "").lowercase()
            val js = """
                (function() {
                    try {
                        window.dispatchEvent(new CustomEvent('hf://files-dropped', {
                            detail: {
                                files: [{
                                    name: ${jsonStr(name)},
                                    ext: ${jsonStr(fileExt)},
                                    type: ${jsonStr(mimeType)},
                                    size: ${bytes.size},
                                    dataUrl: ${jsonStr(dataUrl)}
                                }],
                                fileObjects: [],
                                isAllSupported: true
                            }
                        }));
                    } catch(e) { console.error('[HF share-file] failed', e); }
                })();
            """.trimIndent()
            // 分享进来时 Activity 必然已启动 → webView 应该 ready；如果还没，等 onResume 再试
            val wv = webView
            if (wv != null) {
                wv.evaluateJavascript(js, null) { ok ->
                    Log.i(TAG, "share-file dispatched (ack=$ok)")
                }
            } else {
                Log.w(TAG, "webView not ready, file share will be lost — 用户需等待应用完全启动后再分享")
                // 不存 SP — 文件 base64 体积大，SP 不合适；如果用户在应用未启动时分享进来
                // 只能丢弃。后续可扩展为存文件到 filesDir + 存 URI 到 SP + onResume 重试。
            }
        } catch (e: SecurityException) {
            Log.e(TAG, "URI grant 过期: $uri", e)
        } catch (e: Exception) {
            Log.e(TAG, "读 content:// URI 失败: $uri", e)
        }
    }

    /** 尽力解析文件名：EXTRA_STREAM 不自带 name，需要从 contentResolver 查 DISPLAY_NAME */
    private fun resolveFileName(uri: Uri, intent: Intent, fallbackType: String): String {
        // 1. EXTRA_TITLE（部分 app 分享时附带）
        intent.getStringExtra(Intent.EXTRA_TITLE)?.let { if (it.isNotBlank()) return it }
        // 2. contentResolver 查询 DISPLAY_NAME
        if (uri.scheme == "content") {
            try {
                contentResolver.query(uri, arrayOf("_display_name"), null, null, null)?.use { cur ->
                    if (cur.moveToFirst()) return cur.getString(0)
                }
            } catch (_: Exception) { /* 忽略 */ }
        }
        // 3. URI path 最后一段
        val seg = uri.lastPathSegment
        if (!seg.isNullOrBlank()) return seg
        // 4. 兜底：用 mime type 生成
        val ext = fallbackType.substringAfterLast('/').ifBlank { "bin" }
        return "shared_${System.currentTimeMillis()}.$ext"
    }

    /** 手动 escape 成 JS 双引号字符串字面量 */
    private fun jsonStr(s: String): String {
        val escaped = s
            .replace("\\", "\\\\")
            .replace("\"", "\\\"")
            .replace("\n", "\\n")
            .replace("\r", "\\r")
            .replace("\t", "\\t")
        return "\"$escaped\""
    }

    companion object {
        private const val TAG = "Heartflow/MainActivity"
        private const val SP_KEY = "hf_pending"
        private const val SP_SHARE_TEXT = "share_text"
        /** 单个分享文件上限 10MB（截断保护，避免 OOM） */
        private const val MAX_FILE_BYTES = 10 * 1024 * 1024
    }
}
