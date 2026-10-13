// ============================================================
// 心流主屏快捷方式（Android ShortcutManager）· 原生桥
//
// 与「桌面小组件」是两回事：
//   - 小组件 = AppWidgetProvider，桌面挂一张实时卡片（已实现）
//   - 本文件 = 主屏快捷方式（launcher 图标），点开直达指定房间（本次新增）
//
// 能力边界（Android 平台限制，非取舍）：
//   - Android 7.0（API 24）+ 的 ShortcutManager 支持 **dynamic**（运行时动态增删）；
//     API 25 起需用户确认过一次（requestPinShortcutSupported），故 create 优先用
//     requestPinShortcut（弹确认框），被拒则回落 dynamic 静默注册。
//   - 图标必须落成 Bitmap。前端传 PNG 的 base64，Kotlin 侧解码。
//   - iOS 无对应能力，iOS 调用会直接 reject（前端已按平台拦住）。
// ============================================================

package com.heartflow.app

import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64

/** 主屏快捷方式前缀：与房间路由一起构成唯一 id */
private const val ID_PREFIX = "hf:"

/** 静态快捷方式（首屏可见、免用户确认）的前缀 */
private const val STATIC_PREFIX = "hfs:"

/** 心流自身的包名，用于构造回跳 Intent */
private const val PKG = "com.heartflow.app"

/** 心流主 Activity（MainActivity 已在 Manifest 导出） */
private const val MAIN_ACTIVITY = "com.heartflow.app.MainActivity"

object ShortcutBridge {

    /** 动态快捷方式的最低 API：ShortcutManager.setDynamicShortcuts 从 API 25 起才有 */
    private const val API_DYNAMIC = 25

    /** requestPinShortcut 从 API 26 起才有 */
    private const val API_PIN = 26

    /**
     * 建一枚主屏快捷方式。
     *
     * @param roomId    房间路由（如 `/morphology`），空串 = 打开主窗口
     * @param label     显示名
     * @param iconB64   PNG 的 base64，可空（空则用应用图标）
     * @param static    true = 静态快捷方式（首屏可见，不需用户确认）
     * @return 创建是否成功（失败不抛异常，调用方据此回传错误文案）
     */
    fun create(
        ctx: Context,
        roomId: String,
        label: String,
        iconB64: String?,
        static: Boolean = false,
    ): Boolean = runCatching {
        val sm = ctx.getSystemService(Context.SHORTCUT_SERVICE) as? ShortcutManager
            ?: return@runCatching false
        // 项目 minSdk=24，但动态快捷方式 API 从 25 才有：低版本静默失败而非崩
        if (android.os.Build.VERSION.SDK_INT < API_DYNAMIC) return@runCatching false

        val safe = label.trim().ifEmpty { "Heartflow" }
        // 静态与动态的 id 空间不同，避免互相覆盖
        val id = (if (static) STATIC_PREFIX else ID_PREFIX) + roomId.trim()

        val intent = Intent(Intent.ACTION_VIEW).apply {
            setClassName(ctx, MAIN_ACTIVITY)
            // singleTask + FLAG_ACTIVITY_SINGLE_TOP：已在前台时不重建，直接走 onNewIntent
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            putExtra(EXTRA_ROOM, roomId.trim())
            // data 唯一化：launcher 靠它区分多枚快捷方式
            data = android.net.Uri.parse("heartflow://room/${java.net.URLEncoder.encode(roomId.trim(), "UTF-8")}")
        }

        val bmp = decodeIcon(ctx, iconB64) ?: return@runCatching false
        val shortLabel = if (safe.length > 12) safe.substring(0, 12) else safe
        val builder = ShortcutInfo.Builder(ctx, id)
            .setShortLabel(shortLabel)
            .setIcon(android.graphics.drawable.Icon.createWithBitmap(bmp))
            .setIntent(intent)
        if (static) builder.setLongLabel(safe)

        val built = runCatching { builder.build() }.getOrNull() ?: return@runCatching false

        // 动态：优先 requestPinShortcut（弹系统确认框，用户点「添加」才上主屏）。
        // 这比纯 dynamic 注册更符合用户预期（部分桌面不展示未固定的 dynamic）。
        if (!static && android.os.Build.VERSION.SDK_INT >= API_PIN) {
            val supported = runCatching { sm.isRequestPinShortcutSupported }.getOrDefault(false)
            if (supported) {
                runCatching { sm.requestPinShortcut(built, null) }
                return@runCatching true
            }
        }
        sm.dynamicShortcuts = (sm.dynamicShortcuts.orEmpty() + built)
        true
    }.getOrDefault(false)

    /** 删除一枚主屏快捷方式（按房间路由反推 id）。
     *
     * ⚠️ Android 硬限制：`ShortcutManager` **没有** `removePinnedShortcut`
     *   （API 26 起的公开方法只有 removeDynamicShortcuts / removeAllDynamicShortcuts /
     *   removeLongLivedShortcuts / updateShortcuts）。用户手动「固定到桌面」的
     *   pinned shortcut **程序无法删除**，只能引导用户长按移除。
     *   故此处只清 dynamic 侧；pinned 侧的清除交由 updateShortcuts 置 disabled，
     *   让图标变灰并提示不可用，而不是假装删掉了。
     */
    fun remove(ctx: Context, roomId: String, static: Boolean = false): Boolean = runCatching {
        val sm = ctx.getSystemService(Context.SHORTCUT_SERVICE) as? ShortcutManager ?: return@runCatching false
        if (android.os.Build.VERSION.SDK_INT < API_DYNAMIC) return@runCatching false
        val id = (if (static) STATIC_PREFIX else ID_PREFIX) + roomId.trim()
        val had = sm.dynamicShortcuts.orEmpty().any { it.id == id } ||
            sm.pinnedShortcuts.orEmpty().any { it.id == id }

        sm.removeDynamicShortcuts(listOf(id))

        // pinned 侧不做程序化清理：ShortcutInfo 的公开 getter 只有
        // shortLabel / longLabel / intent，**没有 icon**（安全设计），
        // 故无法用 updateShortcuts 重建出等价条目去置 disabled；
        // 而 ShortcutManager 也**没有 removePinnedShortcut**（API 26 起
        // 公开方法只有 removeDynamicShortcuts / removeAllDynamicShortcuts /
        // removeLongLivedShortcuts / updateShortcuts）。
        // 结论：用户手动「固定到桌面」的入口程序删不掉，
        //       这是 Android 平台限制，UI 侧应引导用户长按移除。
        had
    }.getOrDefault(false)

    /**
     * 列出由本应用创建的主屏快捷方式。
     * @return [{ room, label }]，两个来源都取（dynamic + pinned）并去重
     */
    fun list(ctx: Context): List<Pair<String, String>> = runCatching {
        val sm = ctx.getSystemService(Context.SHORTCUT_SERVICE) as? ShortcutManager ?: return emptyList()
        if (android.os.Build.VERSION.SDK_INT < API_DYNAMIC) return emptyList()
        val all = (sm.dynamicShortcuts.orEmpty() + sm.pinnedShortcuts.orEmpty())
            .filter { it.id.startsWith(ID_PREFIX) || it.id.startsWith(STATIC_PREFIX) }
        all.associateBy { it.id }
            .values
            .mapNotNull { info ->
                val room = when {
                    info.id.startsWith(STATIC_PREFIX) -> info.id.removePrefix(STATIC_PREFIX)
                    info.id.startsWith(ID_PREFIX) -> info.id.removePrefix(ID_PREFIX)
                    else -> null
                } ?: return@mapNotNull null
                // 从 Intent extra 里取真实路由（id 可能因 URL 编码而与原值不同形）
                val real = runCatching {
                    info.intent?.getStringExtra(EXTRA_ROOM)
                }.getOrNull()?.takeIf { it.isNotEmpty() } ?: room
                real to info.shortLabel?.toString().orEmpty()
            }
    }.getOrDefault(emptyList())

    /** base64 PNG → Bitmap；空或解码失败返回 null（调用方回落应用图标） */
    private fun decodeIcon(ctx: Context, iconB64: String?): Bitmap? {
        if (iconB64.isNullOrBlank()) return appIcon(ctx)
        return runCatching {
            val bytes = Base64.decode(iconB64, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        }.getOrNull() ?: appIcon(ctx)
    }

    /** 应用图标 → Bitmap（用户没给图标时的兜底，保证快捷方式一定建得出来） */
    private fun appIcon(ctx: Context): Bitmap? = runCatching {
        val dm = ctx.packageManager
        val drawable = dm.getApplicationIcon(ctx.packageName)
        val w = if (drawable.intrinsicWidth > 0) drawable.intrinsicWidth else 128
        val h = if (drawable.intrinsicHeight > 0) drawable.intrinsicHeight else 128
        Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also { bmp ->
            val canvas = android.graphics.Canvas(bmp)
            drawable.setBounds(0, 0, canvas.width, canvas.height)
            drawable.draw(canvas)
        }
    }.getOrNull()

    /** Intent 里携带目标路由的 extra key */
    const val EXTRA_ROOM = "hf_room"
}