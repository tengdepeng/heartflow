package com.heartflow.app

import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.URLDecoder
import java.net.URLEncoder

/**
 * MainActivity：承接系统入口，统一走 WebView → 前端通信
 *
 * 入口 1：MAIN / LAUNCHER / LEANBACK_LAUNCHER（桌面图标 / AndroidTV）
 *
 * 入口 2：VIEW + scheme="heartflow"（浏览器 / 通知 / deep link）
 *   → 由 TauriActivity 基类内建的 tauri-plugin-deep-link 自动消费（本类忽略）
 *
 * 入口 3：VIEW + content:// / file://（WPS、文件管理器“打开方式”）
 *   → 读取文件 → 落盘到 filesDir/pending_imports → SharedPreferences 队列
 *   → 前端通过 JS 桥 window.HeartflowNative.takePendingImports() 拉取并导入书架
 *   → 冷启动不丢文件：文件留在磁盘队列，待前端挂载后主动拉取
 *
 * 入口 4：SEND / SEND_MULTIPLE（系统分享面板）
 *   ├─ text/plain（无 EXTRA_STREAM）→ hash #/study?share=urlencode(text)
 *   └─ 文件（EXTRA_STREAM content:// URI）→ 同入口 3 的落盘队列 + JS 桥
 */
class MainActivity : TauriActivity() {

    private lateinit var hfPending: SharedPreferences
    private val hfPendingLock = Any()

    /** Tauri 的 WebView 在 WryActivity 中是私有成员，只能通过官方 onWebViewCreate 回调持有引用 */
    private var hfWebView: WebView? = null

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        hfWebView = webView
        // 锁定 WebView 文本缩放为 100%：部分设备/系统字体设置会让 WebView 默认按 90% 渲染，
        // 使前端 12px 实际只有 10.8px，破坏移动端字号与触控基线。必须显式钳制，避免全站小字。
        webView.settings.textZoom = 100
        // 挂原生桥：前端主动来取待导入文件（避免冷启动时 Vue 监听器尚未注册导致丢事件）
        webView.addJavascriptInterface(HeartflowNativeBridge(), "HeartflowNative")
    }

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
        when (intent.action) {
            Intent.ACTION_SEND -> {
                val stream: Uri? = intent.getParcelableExtra(Intent.EXTRA_STREAM)
                if (stream == null && intent.type == "text/plain") {
                    handleTextPlain(intent)
                } else if (stream != null) {
                    val mime = resolveMime(stream, intent.type)
                    dispatchShareOrBook(stream, mime, resolveFileName(stream, intent, mime))
                } else {
                    Log.d(TAG, "SEND 无 EXTRA_STREAM → 忽略")
                }
            }
            Intent.ACTION_SEND_MULTIPLE -> handleMultipleShare(intent)
            Intent.ACTION_VIEW -> {
                val data = intent.data
                val scheme = data?.scheme?.lowercase()
                if (data != null && (scheme == "content" || scheme == "file")) {
                    val mime = resolveMime(data, intent.type)
                    handleFileUri(data, mime, resolveFileName(data, intent, mime))
                }
                // scheme="heartflow" 深链交给 Tauri deep-link 基类，不在这里重复处理
            }
            else -> Log.d(TAG, "${intent.action} → 忽略")
        }
    }

    /** SEND_MULTIPLE：相册/文件管理器批量分享，逐个入队 */
    private fun handleMultipleShare(intent: Intent) {
        val uris: ArrayList<Uri>? = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
        if (uris.isNullOrEmpty()) {
            Log.w(TAG, "SEND_MULTIPLE 无 EXTRA_STREAM")
            return
        }
        Log.i(TAG, "SEND_MULTIPLE ${uris.size} files")
        for (uri in uris) {
            val mime = resolveMime(uri, intent.type)
            dispatchShareOrBook(uri, mime, resolveFileName(uri, intent, mime))
        }
    }

    /** 分享面板选中的文件：电子书/文档走书架导入队列；图片等其它文件保留旧 hf://files-dropped 通道 */
    private fun dispatchShareOrBook(uri: Uri, mime: String, rawName: String) {
        val name = ensureFileNameExtension(rawName, mime)
        if (isSupportedBookFile(name)) {
            handleFileUri(uri, mime, rawName)
        } else {
            dispatchLegacyDropped(uri, mime, name)
        }
    }

    /** 旧通道：把图片/其它分享文件以 base64 事件发给 Study 的 useDropImport（保持原功能） */
    private fun dispatchLegacyDropped(uri: Uri, mime: String, name: String) {
        try {
            val bytes = readUriBytes(uri)
            val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
            val dataUrl = "data:$mime;base64,$base64"
            val ext = name.substringAfterLast('.', "").lowercase()
            val js = """
                (function() {
                    try {
                        window.dispatchEvent(new CustomEvent('hf://files-dropped', {
                            detail: {
                                files: [{
                                    name: ${jsonStr(name)},
                                    ext: ${jsonStr(ext)},
                                    type: ${jsonStr(mime)},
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
            val wv = hfWebView
            if (wv != null) {
                wv.post { wv.evaluateJavascript(js) { ok -> Log.i(TAG, "share-file dispatched (ack=$ok)") } }
            } else {
                Log.w(TAG, "webView not ready, 分享文件暂未派发: $name")
            }
        } catch (e: Exception) {
            Log.e(TAG, "读取分享文件失败: $uri", e)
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
        val wv = hfWebView ?: run {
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
        wv.evaluateJavascript(js) { ok ->
            Log.i(TAG, "share-text dispatched via hash (ack=$ok)")
        }
    }

    // ---- 分支 B：文档/电子书 URI → 流式落盘队列 → JS 桥拉取（按路径由 Tauri fs 读取，不再走超大 Base64 JSON） ----
    private fun handleFileUri(uri: Uri, rawMime: String?, rawName: String) {
        val declaredMime = normalizeMime(rawMime)
        val name = ensureFileNameExtension(cleanFileName(rawName), declaredMime)
        if (!isSupportedBookFile(name)) {
            notifyNativeError(unsupportedBookMessage(name))
            return
        }
        val mime = mimeForBook(name, declaredMime)
        val dir = File(filesDir, PENDING_DIR)
        if (!dir.exists() && !dir.mkdirs()) {
            notifyNativeError("无法创建导入缓存目录")
            return
        }
        val safeName = safeBookFileName(name)
        val file = File(dir, "${System.currentTimeMillis()}_${System.nanoTime()}_$safeName")
        try {
            // 64KB 缓冲流式拷贝到应用私有目录：不把整本书塞进内存/Base64；不设文件大小上限，能否导入由设备存储/内存决定
            val size = copyUriToFile(uri, file)
            if (size <= 0L) {
                file.delete()
                notifyNativeError("文件是空的：$name")
                return
            }
            val record = JSONObject()
                .put("path", file.absolutePath)
                .put("name", name)
                .put("mime", mime)
                .put("size", size)
                .put("direct", true)
            synchronized(hfPendingLock) {
                val queue = readPendingQueueLocked()
                queue.put(record)
                hfPending.edit().putString(SP_PENDING_IMPORTS, queue.toString()).apply()
            }
            Log.i(TAG, "BOOK import queued: $name ($size bytes, $mime) -> ${file.absolutePath}")
            notifyNativeImport()
        } catch (e: SecurityException) {
            file.delete()
            notifyNativeError("URI 读取权限已过期：$name，请在 WPS 里重新选择「打开方式」")
            Log.e(TAG, "URI grant 失效: $uri", e)
        } catch (e: IOException) {
            file.delete()
            notifyNativeError("读取失败：$name（${e.message ?: "存储空间不足或文件已损坏"}）")
            Log.e(TAG, "读取文件失败: $uri", e)
        } catch (e: Exception) {
            file.delete()
            notifyNativeError("导入失败：$name")
            Log.e(TAG, "处理文件失败: $uri", e)
        }
    }

    /** 把 content:// / file:// 流式拷贝到私有文件；不设字节上限，失败由调用方清理半成品 */
    private fun copyUriToFile(uri: Uri, target: File): Long {
        val stream = contentResolver.openInputStream(uri)
            ?: throw IOException("无法打开文件流")
        stream.use { input ->
            FileOutputStream(target).use { output ->
                val buf = ByteArray(64 * 1024)
                var total = 0L
                while (true) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    total += n
                    output.write(buf, 0, n)
                }
                output.flush()
                return total
            }
        }
    }

    /** 旧分享通道（图片等）用：读为字节；超过上限直接拒绝（不截断，避免损坏文件） */
    private fun readUriBytes(uri: Uri, maxBytes: Long = MAX_SHARE_BYTES): ByteArray {
        val stream = contentResolver.openInputStream(uri)
            ?: throw IOException("无法打开文件流")
        stream.use { input ->
            ByteArrayOutputStream().use { output ->
                val buf = ByteArray(64 * 1024)
                var total = 0L
                while (true) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    total += n
                    if (total > maxBytes) {
                        throw IOException("文件超过 ${maxBytes / 1024 / 1024}MB 上限")
                    }
                    output.write(buf, 0, n)
                }
                return output.toByteArray()
            }
        }
    }

    private fun readPendingQueueLocked(): JSONArray {
        return try {
            JSONArray(hfPending.getString(SP_PENDING_IMPORTS, "[]") ?: "[]")
        } catch (_: Exception) {
            JSONArray()
        }
    }

    /**
     * JS 桥调用（JavaBridge 线程）：只返回待导入记录（path/name/mime/size/direct:true），
     * 不再把整文件读成 Base64 塞进超大 JSON；文件由前端经 Tauri fs 读取，导入完成后调 ackPendingImport 删除。
     */
    @Synchronized
    private fun listPendingImportsJson(): String {
        synchronized(hfPendingLock) {
            val queue = readPendingQueueLocked()
            val collected = JSONArray()
            val remaining = JSONArray()
            for (i in 0 until queue.length()) {
                val rec = queue.optJSONObject(i) ?: continue
                val path = rec.optString("path")
                val file = if (path.isNotEmpty()) File(path) else null
                if (file == null || !file.exists() || !file.isFile) {
                    Log.w(TAG, "待导入缓存缺失，跳过: $path")
                    continue
                }
                val name = rec.optString("name", file.name)
                val mime = mimeForBook(name, normalizeMime(rec.optString("mime")))
                val item = JSONObject()
                    .put("name", name)
                    .put("type", mime)
                    .put("size", file.length())
                    .put("path", file.absolutePath)
                    .put("direct", true)
                collected.put(item)
                remaining.put(rec)
            }
            if (remaining.length() != queue.length()) {
                hfPending.edit().putString(SP_PENDING_IMPORTS, remaining.toString()).apply()
            }
            return collected.toString()
        }
    }

    /** 前端导入/失败后确认消费：只删除队列里登记过的路径，避免任意路径删除 */
    @Synchronized
    private fun ackPendingImportPath(path: String) {
        if (path.isBlank()) return
        synchronized(hfPendingLock) {
            val queue = readPendingQueueLocked()
            val remaining = JSONArray()
            var matched = false
            for (i in 0 until queue.length()) {
                val rec = queue.optJSONObject(i) ?: continue
                val recPath = rec.optString("path")
                if (recPath == path) {
                    matched = true
                    try {
                        val f = File(recPath)
                        if (f.exists() && f.isFile && f.delete()) Log.i(TAG, "待导入缓存已清理: $recPath")
                    } catch (e: Exception) {
                        Log.w(TAG, "删除待导入缓存失败: $recPath", e)
                    }
                } else {
                    remaining.put(rec)
                }
            }
            if (matched) hfPending.edit().putString(SP_PENDING_IMPORTS, remaining.toString()).apply()
        }
    }

    private fun takePendingError(): String {
        synchronized(hfPendingLock) {
            val msg = hfPending.getString(SP_PENDING_ERROR, "") ?: ""
            if (msg.isNotEmpty()) hfPending.edit().remove(SP_PENDING_ERROR).apply()
            return msg
        }
    }

    /** 通知已运行的 WebView 立刻拉取；冷启动时事件可能丢失，由前端 onMounted 主动拉取兜底 */
    private fun notifyNativeImport() {
        val wv = hfWebView ?: return
        val js = "window.dispatchEvent(new CustomEvent('hf://native-import-ready'));"
        wv.post { wv.evaluateJavascript(js, null) }
    }

    private fun notifyNativeError(message: String) {
        hfPending.edit().putString(SP_PENDING_ERROR, message).apply()
        Log.w(TAG, message)
        val wv = hfWebView ?: return
        val js = "window.dispatchEvent(new CustomEvent('hf://native-import-error',{detail:{message:${jsonStr(message)}}}));"
        wv.post { wv.evaluateJavascript(js, null) }
    }

    // ---- 文件名 / MIME 工具 ----

    private fun normalizeMime(raw: String?): String {
        val m = raw?.trim()?.lowercase().orEmpty()
        return if (m.isBlank() || m == "*/*") "application/octet-stream" else m
    }

    private fun resolveMime(uri: Uri, declared: String?): String {
        val d = declared?.trim()?.lowercase().orEmpty()
        if (d.isNotBlank() && d != "*/*") return d
        return try {
            contentResolver.getType(uri)?.lowercase() ?: "application/octet-stream"
        } catch (_: Exception) {
            "application/octet-stream"
        }
    }

    private fun extensionForMime(mime: String): String = when (mime) {
        "application/pdf" -> "pdf"
        "application/epub+zip" -> "epub"
        "text/plain" -> "txt"
        "text/markdown", "text/x-markdown" -> "md"
        "text/html" -> "html"
        "multipart/related" -> "mht"
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" -> "docx"
        "application/msword" -> "doc"
        "application/x-fictionbook+xml", "application/fb2" -> "fb2"
        "application/zip", "application/x-zip-compressed" -> "zip"
        "application/vnd.comicbook+zip" -> "cbz"
        else -> ""
    }

    private fun extensionMime(ext: String): String = when (ext) {
        "pdf" -> "application/pdf"
        "epub" -> "application/epub+zip"
        "txt" -> "text/plain"
        "md", "markdown" -> "text/markdown"
        "html", "htm" -> "text/html"
        "mht", "mhtml" -> "multipart/related"
        "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        "fb2" -> "application/x-fictionbook+xml"
        "zip" -> "application/zip"
        "cbz" -> "application/vnd.comicbook+zip"
        else -> "application/octet-stream"
    }

    /** WPS/文件管理器常把 MIME 报成 octet-stream；按真实扩展名补回，避免前端/日志误判 */
    private fun mimeForBook(name: String, mime: String): String {
        if (mime.isNotBlank() && mime != "application/octet-stream") return mime
        val ext = name.substringAfterLast('.', "").lowercase()
        return extensionMime(ext)
    }

    /** 解 URI 编码、去路径前缀与控制字符，防止 WPS 传来的文件名是 %E6%96%87... 或乱码控制符 */
    private fun cleanFileName(raw: String): String {
        var s = raw.trim()
        if (s.contains('%')) {
            try { s = URLDecoder.decode(s, "UTF-8") } catch (_: Exception) { /* 保留原串 */ }
        }
        s = s.replace('\\', '/').substringAfterLast('/')
        s = s.replace(Regex("[\\u0000-\\u001F\\u007F]"), "").trim().trim('"')
        s = s.take(120)
        return s.ifBlank { "未命名书籍" }
    }

    /** 磁盘缓存名：保留扩展名（前端按扩展名选解析器），非 ASCII 用中文安全字符 */
    private fun safeBookFileName(name: String): String {
        val dot = name.lastIndexOf('.')
        val baseRaw = if (dot > 0) name.substring(0, dot) else name
        val ext = if (dot > 0) name.substring(dot + 1).replace(Regex("[^A-Za-z0-9]"), "").take(10).lowercase() else ""
        val base = baseRaw.replace(Regex("[^A-Za-z0-9._\\-\\u4e00-\\u9fa5]"), "_").take(60).ifBlank { "book" }
        return if (ext.isNotEmpty()) "$base.$ext" else base
    }

    private fun ensureFileNameExtension(rawName: String, mime: String): String {
        val name = cleanFileName(rawName)
        val dot = name.lastIndexOf('.')
        if (dot > 0 && dot < name.length - 1) {
            val ext = name.substring(dot + 1).lowercase()
            if (ext in SUPPORTED_BOOK_EXTS) return name
            val byMime = extensionForMime(normalizeMime(mime))
            if (byMime in SUPPORTED_BOOK_EXTS) return "${name.substring(0, dot)}.$byMime"
            return name
        }
        val ext = extensionForMime(normalizeMime(mime))
        return if (ext.isNotEmpty()) "$name.$ext" else name
    }

    private fun isSupportedBookFile(name: String): Boolean {
        val ext = name.substringAfterLast('.', "").lowercase()
        return ext in SUPPORTED_BOOK_EXTS
    }

    private fun unsupportedBookMessage(name: String): String {
        val ext = name.substringAfterLast('.', "").lowercase()
        val hint = when (ext) {
            "doc" -> "旧版 .doc 请先在 WPS 里另存为 .docx 或 PDF 再打开"
            "wps" -> "WPS 专有格式请先另存为 .docx / .pdf 再打开"
            "mobi", "azw", "azw3" -> "Kindle 格式请先转成 EPUB 或 PDF 再打开"
            "djvu", "xps" -> "请先转成 PDF 再打开"
            else -> "支持 TXT / MD / HTML / EPUB / PDF / DOCX / FB2 / ZIP / CBZ"
        }
        return "暂不支持该文件：$name（$hint）"
    }

    /** 尽力解析文件名：content DISPLAY_NAME → EXTRA_TITLE → URI path（解码清洗）→ MIME 兜底 */
    private fun resolveFileName(uri: Uri, intent: Intent, fallbackType: String): String {
        if (uri.scheme == "content") {
            try {
                contentResolver.query(uri, arrayOf("_display_name"), null, null, null)?.use { cur ->
                    if (cur.moveToFirst()) {
                        val displayName = cur.getString(0)
                        if (!displayName.isNullOrBlank()) return cleanFileName(displayName)
                    }
                }
            } catch (_: Exception) { /* 忽略 */ }
        }
        intent.getStringExtra(Intent.EXTRA_TITLE)?.let { if (it.isNotBlank()) return cleanFileName(it) }
        val seg = uri.lastPathSegment
        if (!seg.isNullOrBlank()) return cleanFileName(seg)
        val ext = extensionForMime(normalizeMime(fallbackType)).ifBlank { "bin" }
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

    /** 供前端 JS 调用的原生桥 */
    inner class HeartflowNativeBridge {
        @JavascriptInterface
        fun takePendingImports(): String = listPendingImportsJson()

        @JavascriptInterface
        fun ackPendingImport(path: String) = ackPendingImportPath(path)

        @JavascriptInterface
        fun takePendingError(): String = this@MainActivity.takePendingError()
    }

    companion object {
        private const val TAG = "Heartflow/MainActivity"
        private const val SP_KEY = "hf_pending"
        private const val SP_SHARE_TEXT = "share_text"
        private const val SP_PENDING_IMPORTS = "pending_imports"
        private const val SP_PENDING_ERROR = "pending_import_error"
        private const val PENDING_DIR = "pending_imports"
        /** 旧分享事件（图片等经 Base64 事件派发）仍维持 24MB，避免 WebView JSON 桥内存暴涨；书籍导入已不设上限 */
        private const val MAX_SHARE_BYTES = 24L * 1024 * 1024
        private val SUPPORTED_BOOK_EXTS = setOf(
            "txt", "md", "markdown", "html", "htm", "mht", "mhtml",
            "epub", "pdf", "docx", "fb2", "zip", "cbz",
        )
    }
}