// ============================================================
// 幕僚悬浮球 · 前台服务 + 系统悬浮窗
//
// 用户手动开启 + 系统「显示在其他应用上层」授权后才运行（零强制）：
//   - 前台服务保活，常驻通知可一键回到 App；
//   - WindowManager 悬浮球固定在桌面右侧，可拖动；
//   - 点击唤回 App（单实例，不新开）；
//   - 球上显示 widget_data.json 的 timer.status 实时状态，2 秒刷新。
// 权限被撤销 / 偏好关闭时自行 stopForeground + removeView，不留残影。
// ============================================================

package com.heartflow.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat

class AdvisorFloatService : Service() {

    private val handler = Handler(Looper.getMainLooper())
    private var windowManager: WindowManager? = null
    private var orbView: View? = null
    private var orbParams: WindowManager.LayoutParams? = null
    private var statusView: TextView? = null
    private var glyphView: TextView? = null
    private var formSig: String = ""
    private var refreshing = false

    private val statusTick = object : Runnable {
        override fun run() {
            if (!refreshing) return
            statusView?.text = AdvisorFloatBridge.statusText(applicationContext)
            // 用户在 App 内换形态/色调/尺寸 → 快照变化 → 桌面球热更新（保住拖拽位置）
            val sig = AdvisorFloatShape.signatureOf(applicationContext)
            if (sig != formSig) {
                formSig = sig
                applyShape()
            }
            handler.postDelayed(this, STATUS_REFRESH_MS)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        startAsForeground()
        if (!AdvisorFloatBridge.canDrawOverlay(this)) {
            stopSelf()
            return
        }
        buildOrb()
    }

    override fun onDestroy() {
        refreshing = false
        handler.removeCallbacks(statusTick)
        runCatching { orbView?.let { windowManager?.removeViewImmediate(it) } }
        orbView = null
        super.onDestroy()
    }

    private fun startAsForeground() {
        val channelId = "hf_advisor_float"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java)
            if (nm?.getNotificationChannel(channelId) == null) {
                nm?.createNotificationChannel(
                    NotificationChannel(channelId, "幕僚悬浮球", NotificationManager.IMPORTANCE_LOW)
                        .apply { description = "桌面悬浮球保活通知，可点击回到心流工坊" },
                )
            }
        }
        val launch = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val piFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val pi = PendingIntent.getActivity(this, 0, launch, piFlags)
        val n: Notification = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("心流工坊 · 幕僚随行")
            .setContentText("点击回到应用")
            .setOngoing(true)
            .setContentIntent(pi)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
        startForeground(FOREGROUND_ID, n)
    }

    private fun buildOrb() {
        val ctx = this
        val wm = getSystemService(WINDOW_SERVICE) as WindowManager
        windowManager = wm

        val colors = WidgetTheme.from(ctx)
        val density = resources.displayMetrics.density
        // 与 App 内镜我球同一份 carrier：形态 / 色调 / 辉光 / 尺寸 / 通透度。
        // 快照无 companion（旧包体 / 未设置）→ shape=null → 维持经典「流」字琥珀球。
        val shape = AdvisorFloatShape.read(ctx)
        val sizeFactor = shape?.size ?: 1f
        val orbSize = (ORB_DP * sizeFactor * density).toInt()
        val labelSize = (LABEL_DP * density).toInt()

        val glyph = TextView(ctx).apply {
            // 几何/图片形态隐藏文字字形；orb 或无形态时保留「流」字兜底
            text = if (shape == null || shape.form == "orb") "流" else ""
            textSize = GLYPH_SP
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(orbSize, orbSize)
        }
        glyphView = glyph
        val status = TextView(ctx).apply {
            text = AdvisorFloatBridge.statusText(ctx)
            textSize = STATUS_SP
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            )
        }
        statusView = status

        val root = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(0, (PAD_DP * density).toInt(), 0, (PAD_DP * density).toInt())
            // 形象投射：有 companion 用其形态 drawable + 通透度；无则旧版纯色圆
            if (shape != null && shape.drawable != null) {
                background = shape.drawable
                alpha = shape.glass
            } else {
                background = GradientDrawable().apply {
                    this.shape = GradientDrawable.OVAL
                    setColor(colors.accent)
                }
            }
            addView(glyph)
            addView(status)
        }

        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
        val params = WindowManager.LayoutParams(
            orbSize,
            orbSize + labelSize,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            android.graphics.PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            // 默认落屏幕右侧中上方；用户拖过则从 SharedPreferences 恢复上次位置。
            // 恢复值做视口钳制（旋转屏 / 分辨率变化后不至于把球丢到屏幕外）。
            val saved = AdvisorFloatBridge.savedPosition(ctx)
            val maxX = (resources.displayMetrics.widthPixels - orbSize - (MARGIN_DP * density).toInt())
                .coerceAtLeast(0)
            val maxY = (resources.displayMetrics.heightPixels - (orbSize + labelSize)).coerceAtLeast(0)
            x = (saved?.first ?: maxX).coerceIn(0, maxX)
            y = (saved?.second ?: (resources.displayMetrics.heightPixels * 0.32f).toInt()).coerceIn(0, maxY)
        }
        orbParams = params

        var downX = 0f
        var downY = 0f
        var startX = 0
        var startY = 0
        var moved = false
        root.setOnTouchListener { v, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> {
                    downX = e.rawX
                    downY = e.rawY
                    startX = params.x
                    startY = params.y
                    moved = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (e.rawX - downX).toInt()
                    val dy = (e.rawY - downY).toInt()
                    if (kotlin.math.abs(dx) + kotlin.math.abs(dy) > TOUCH_SLOP) moved = true
                    params.x = startX + dx
                    params.y = startY + dy
                    runCatching { wm.updateViewLayout(v, params) }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!moved) {
                        val launch = packageManager.getLaunchIntentForPackage(packageName)
                        if (launch != null) {
                            launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                            startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        }
                    } else {
                        savePosition(params.x, params.y)
                    }
                    v.performClick()
                    true
                }
                else -> false
            }
        }

        runCatching {
            wm.addView(root, params)
            orbView = root
            formSig = AdvisorFloatShape.signatureOf(ctx)
            refreshing = true
            handler.post(statusTick)
        }
    }

    /** 快照形态变化热更新：只换球背景/字形/尺寸，不重建 window、不动拖拽位置。 */
    private fun applyShape() {
        val root = orbView as? LinearLayout ?: return
        val params = orbParams ?: return
        val shape = AdvisorFloatShape.read(applicationContext)
        val colors = WidgetTheme.from(applicationContext)
        val density = resources.displayMetrics.density
        val newSize = (ORB_DP * (shape?.size ?: 1f) * density).toInt()

        runCatching {
            if (shape != null && shape.drawable != null) {
                root.background = shape.drawable
                root.alpha = shape.glass
            } else {
                root.background = GradientDrawable().apply {
                    this.shape = GradientDrawable.OVAL
                    setColor(colors.accent)
                }
                root.alpha = 1f
            }
            glyphView?.apply {
                text = if (shape == null || shape.form == "orb") "流" else ""
                layoutParams = LinearLayout.LayoutParams(newSize, newSize)
            }
            params.width = newSize
            params.height = newSize + (LABEL_DP * density).toInt()
            windowManager?.updateViewLayout(root, params)
        }
    }

    private fun savePosition(x: Int, y: Int) {
        getSharedPreferences(AdvisorFloatBridge.PREFS_NAME, Context.MODE_PRIVATE)
            .edit().putInt(AdvisorFloatBridge.KEY_X, x).putInt(AdvisorFloatBridge.KEY_Y, y).apply()
    }

    companion object {
        private const val FOREGROUND_ID = 4271
        private const val STATUS_REFRESH_MS = 2000L
        private const val ORB_DP = 68f
        private const val LABEL_DP = 16f
        private const val PAD_DP = 8f
        private const val MARGIN_DP = 12f
        private const val GLYPH_SP = 22f
        private const val STATUS_SP = 9f
        private const val TOUCH_SLOP = 12
    }
}
