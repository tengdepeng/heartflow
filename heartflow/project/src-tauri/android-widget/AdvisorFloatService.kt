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
import android.animation.ValueAnimator
import android.view.animation.LinearInterpolator
import android.provider.Settings

class AdvisorFloatService : Service() {

    private val handler = Handler(Looper.getMainLooper())
    private var windowManager: WindowManager? = null
    private var orbView: View? = null
    private var orbParams: WindowManager.LayoutParams? = null
    private var statusView: TextView? = null
    private var hudBoxView: LinearLayout? = null
    private var hudViews: List<TextView>? = null
    private var glyphView: TextView? = null
    private var formSig: String = ""
    private var hudSig: String = ""
    private var refreshing = false
    // 桌面轻点即时反馈：先给可见回应再回 App，避免用户觉得「点了没反应」。
    // 只影响本次轻点；2 秒状态轮询在反馈窗口内不覆盖台词，窗口结束自动恢复 HUD。
    private var tapFeedbackUntil = 0L
    private var tapLineIndex = 0
    private var tapLaunchPending = false
    private var hudHiddenForTap = false
    private var tapBaseHeight = 0
    // idle 三件套：浮动（整个球 translationY）+ 光晕呼吸 + 45° 扫光（前景 Drawable 相位）。
    // 点击回弹仍作用于 glyph.scaleX/Y，与浮动的 translationY 互不冲突。
    private var idleAnimators: MutableList<ValueAnimator> = mutableListOf()
    private var idleDrawable: FloatIdleDrawable? = null

    /**
     * 用系统级 AlarmManager 拉起：MIUI 划掉任务会立即冻结进程，Handler.postDelayed
     * 及同步 startForegroundService 都会随进程死亡丢失/被后台限制拦截（真机实测）。
     * 闹钟由 system_server 持有，进程死了仍会触发 Receiver 重建悬浮窗。
     */
    private fun restartFloatIfEnabled() {
        if (!AdvisorFloatBridge.read(this) || !AdvisorFloatBridge.canDrawOverlay(this)) return
        runCatching {
            val pi = PendingIntent.getBroadcast(
                this, 4272,
                Intent(this, AdvisorFloatRestartReceiver::class.java).setAction(AdvisorFloatRestartReceiver.ACTION),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val am = getSystemService(ALARM_SERVICE) as android.app.AlarmManager
            val whenMs = System.currentTimeMillis() + 1200L
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, whenMs, pi)
            } else {
                am.set(android.app.AlarmManager.RTC_WAKEUP, whenMs, pi)
            }
        }
    }

    private val statusTick = object : Runnable {
        override fun run() {
            if (!refreshing) return
            // 常驻状态条：快照有 hud 三行则显示，且线数变化（开关切换）时热更新；
            // 否则回退旧版单行 statusText。二者互斥，零行为变化。
            val hud = AdvisorFloatBridge.hudLines(applicationContext)
            val hudSigNow = hud?.joinToString("\u0001") ?: ""
            if (hudSigNow != hudSig) {
                // 轻点反馈窗口内不改窗口高度，避免把刚撑开的台词气泡挤掉；
                // 反馈结束时 restoreAfterTap 会用最新 hud 重算一次。
                hudSig = hudSigNow
                if (System.currentTimeMillis() >= tapFeedbackUntil) applyHud(hud)
            }
            // 轻点反馈窗口内保留台词，不让 2 秒轮询把「我在」冲成普通状态字
            if (hud == null && System.currentTimeMillis() >= tapFeedbackUntil) {
                statusView?.text = AdvisorFloatBridge.statusText(applicationContext)
            }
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
        stopIdleAnimations() // idle 三件套随服务销毁，避免动画师泄漏
        idleDrawable = null
        // 连轻点的延时启动/复原一并撤掉，避免服务销毁后还拉起 App
        handler.removeCallbacksAndMessages(null)
        runCatching { orbView?.let { windowManager?.removeViewImmediate(it) } }
        orbView = null
        hudBoxView = null
        hudViews = null
        statusView = null
        glyphView = null
        super.onDestroy()
    }

    /**
     * 用户从「最近任务」划掉应用时系统会连带杀掉前台服务与悬浮窗。
     * 只有开关仍开且有悬浮窗权限时才延迟重启，避免用户已关闭又被拉起。
     * 系统「强制停止」不会回调此处，属 Android 铁律，无法绕过。
     */
    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        // 必须同步拉起：MIUI 划掉任务会立即冻结进程，Handler.postDelayed(800ms)
        // 的回调随进程死亡丢失，球再也起不来（真机实测）。同步 start 让系统
        // 在当前进程死前拉起新服务进程，前台服务随之恢复、悬浮窗重建。
        restartFloatIfEnabled()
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
            // 立绘是 2:3 竖图，按等比给高度；几何形态仍为正方形，不拉伸变形
            val glyphH = if (shape?.form == "portrait") (orbSize * 1.5f).toInt() else orbSize
            layoutParams = LinearLayout.LayoutParams(orbSize, glyphH)
            // 形象背景只贴球本身：HUD 三行显形时 root 变高，背景若挂 root 会被拉成椭圆
            if (shape != null && shape.drawable != null) {
                background = shape.drawable
                alpha = shape.glass
            } else {
                background = GradientDrawable().apply {
                    this.shape = GradientDrawable.OVAL
                    setColor(colors.accent)
                }
            }
        }
        glyphView = glyph
        // idle 三件套：暖光晕 + 45° 扫光作为前景叠加，不碰背景立绘/几何
        val decor = FloatIdleDrawable(if (shape != null) shape.tint ?: Color.argb(255, 212, 165, 102) else Color.argb(255, 212, 165, 102))
        idleDrawable = decor
        glyph.foreground = decor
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

        // 常驻状态条：三行 TextView，默认隐藏；快照有 hud 时由 applyHud 显形。
        val hudLines = (0 until HUD_LINE_COUNT).map { _ ->
            TextView(ctx).apply {
                textSize = STATUS_SP
                setTextColor(Color.WHITE)
                gravity = Gravity.CENTER
                maxLines = 1
                ellipsize = android.text.TextUtils.TruncateAt.END
                visibility = View.GONE
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    (HUD_LABEL_DP * density).toInt(),
                )
            }
        }
        hudViews = hudLines
        val hudBox = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            visibility = View.GONE
            hudLines.forEach { addView(it) }
        }
        hudBoxView = hudBox

        val root = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(0, (PAD_DP * density).toInt(), 0, (PAD_DP * density).toInt())
            // 形象背景在 glyph 上（见上），root 透明：HUD 三行在球下方独立排布，不拉伸球
            addView(glyph)
            addView(status)
            addView(hudBox)
        }

        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
        // 默认落屏幕右侧中上方；用户拖过则从 SharedPreferences 恢复上次位置。
        // 视口取 WindowManager 真实边界，不用 resources.displayMetrics——后者在
        // Service 的 application context 下可能滞后于屏幕方向（旋转后仍报旧宽），
        // 会把球钳到屏外（例如竖屏 1440 却按横屏 3200 算 maxX，x=1409 只剩 31px 可见）。
        val vp = viewportOf(wm)
        val maxX = (vp.first - orbSize - (MARGIN_DP * density).toInt()).coerceAtLeast(0)
        val maxY = (vp.second - (orbSize + labelSize)).coerceAtLeast(0)
        val saved = AdvisorFloatBridge.savedPosition(ctx)
        val params = WindowManager.LayoutParams(
            orbSize,
            orbSize + labelSize,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            android.graphics.PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = (saved?.first ?: maxX).coerceIn(0, maxX)
            y = (saved?.second ?: (vp.second * 0.32f).toInt()).coerceIn(0, maxY)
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
                    // 拖到真实视口内，避免再次把球拖出屏幕
                    params.x = (startX + dx).coerceIn(0, maxX)
                    params.y = (startY + dy).coerceIn(0, maxY)
                    runCatching { wm.updateViewLayout(v, params) }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!moved) onTap() else savePosition(params.x, params.y)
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
            // 首次建球即应用常驻状态条（若快照已有 hud），避免等待 2s 首帧空窗
            val hud = AdvisorFloatBridge.hudLines(ctx)
            hudSig = hud?.joinToString("\u0001") ?: ""
            applyHud(hud)
            refreshing = true
            handler.post(statusTick)
        }
        startIdleAnimations()
    }

    /**
     * idle 三件套：暖光晕明灭 + 轻微涨缩 + 45° 扫光 + 整个人轻微上下浮动。
     * 全部用 ValueAnimator 在主线程驱动 View/Drawable 属性，无额外线程与定时器。
     * 尊重系统「动画时长」设置：被用户调成 0（无障碍/省电）时不启动，纯静态。
     * 周期/幅度对齐前端 OrbShell.vue：呼吸 7s、扫光 9s、浮动 ~4.8s。
     */
    private fun startIdleAnimations() {
        stopIdleAnimations()
        val scale = runCatching {
            Settings.Global.getFloat(contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
        }.getOrDefault(1f)
        if (scale <= 0.01f) return // 系统关闭动画 → 保持静态，不占用 CPU

        val glyph = glyphView ?: return
        val decor = idleDrawable ?: return
        val density = resources.displayMetrics.density

        // ① 浮动：整个人轻微上下，±2.2dp，4.8s 一个来回（打断点击回弹时自动让位）
        val floatAmp = 2.2f * density
        val floatAnim = ValueAnimator.ofFloat(-floatAmp, floatAmp).apply {
            duration = (4800 / scale).toLong()
            repeatCount = ValueAnimator.INFINITE
            repeatMode = ValueAnimator.REVERSE
            interpolator = LinearInterpolator()
            addUpdateListener { glyph.translationY = it.animatedValue as Float }
        }

        // ② 光晕：相位 0→1 驱动明灭+涨缩（cos 首尾平滑），5.4s
        val auraAnim = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = (5400 / scale).toLong()
            repeatCount = ValueAnimator.INFINITE
            interpolator = LinearInterpolator()
            addUpdateListener { decor.auraPhase = it.animatedValue as Float }
        }

        // ③ 扫光：相位 0→1 让亮带从 -32% 扫到 +32%，9s 缓扫
        val sheenAnim = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = (9000 / scale).toLong()
            repeatCount = ValueAnimator.INFINITE
            interpolator = LinearInterpolator()
            addUpdateListener { decor.sheenPhase = it.animatedValue as Float }
        }

        idleAnimators.addAll(listOf(floatAnim, auraAnim, sheenAnim))
        idleAnimators.forEach { it.start() }
    }

    private fun stopIdleAnimations() {
        idleAnimators.forEach { it.cancel() }
        idleAnimators.clear()
        glyphView?.translationY = 0f
    }

    /**
     * 桌面轻点：借鉴市面陪伴角色的「常驻态 → 一次性反应 → 回到原态」，
     * 先给 620ms 可见反馈（立绘回弹 + 短句台词），再回 App。
     * 原实现直接 startActivity，桌面看不到任何即时变化 ⇒ 用户以为点了没反应。
     * 拖动不上报轻点；连点只排一次启动，避免多实例与重复反馈。
     */
    private fun onTap() {
        if (tapLaunchPending) return
        tapLaunchPending = true
        val glyph = glyphView
        glyph?.animate()?.cancel()
        glyph?.animate()
            ?.scaleX(0.9f)?.scaleY(0.9f)
            ?.setDuration(90)
            ?.withEndAction {
                glyph.animate().scaleX(1f).scaleY(1f).setDuration(180).start()
            }?.start()

        val line = TAP_LINES[tapLineIndex % TAP_LINES.size]
        tapLineIndex++
        tapFeedbackUntil = System.currentTimeMillis() + TAP_FEEDBACK_MS
        val hudOn = !AdvisorFloatBridge.hudLines(applicationContext).isNullOrEmpty()
        hudHiddenForTap = hudOn
        val density = resources.displayMetrics.density
        // 原窗口高度 = 立绘 + 16dp 单行，root 上下各 8dp padding 已吃满；
        // 台词气泡必须额外撑高，否则被裁在窗口外。反馈结束原样收回。
        (orbView as? LinearLayout)?.let { root ->
            orbParams?.let { params ->
                tapBaseHeight = params.height
                params.height = tapBaseHeight + (30f * density).toInt()
                runCatching { windowManager?.updateViewLayout(root, params) }
            }
        }
        statusView?.apply {
            text = line
            textSize = 11f
            setTextColor(Color.WHITE)
            background = tapBubble(density)
            setPadding(
                (7f * density).toInt(), (3f * density).toInt(),
                (7f * density).toInt(), (3f * density).toInt(),
            )
            visibility = View.VISIBLE
        }
        if (hudOn) hudBoxView?.visibility = View.GONE

        handler.postDelayed({
            val launch = packageManager.getLaunchIntentForPackage(packageName)
            if (launch != null) {
                launch.addFlags(
                    Intent.FLAG_ACTIVITY_SINGLE_TOP or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_NEW_TASK,
                )
                startActivity(launch)
            }
        }, TAP_LAUNCH_DELAY_MS)

        handler.postDelayed({ restoreAfterTap() }, TAP_FEEDBACK_MS)
    }

    /** 轻点台词底衬：深墨半透明圆角，白字压在浅壁纸上也看得见。 */
    private fun tapBubble(density: Float): GradientDrawable = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = 10f * density
        setColor(Color.argb(218, 20, 26, 44))
        setStroke(1, Color.argb(120, 150, 175, 215))
    }

    /** 反馈窗口结束：HUD 开则恢复三行，否则恢复普通状态字；窗口高度原样收回。 */
    private fun restoreAfterTap() {
        tapFeedbackUntil = 0L
        tapLaunchPending = false
        statusView?.apply {
            background = null
            textSize = STATUS_SP
            setTextColor(Color.WHITE)
            setPadding(0, 0, 0, 0)
        }
        (orbView as? LinearLayout)?.let { root ->
            orbParams?.let { params ->
                if (tapBaseHeight > 0) {
                    params.height = tapBaseHeight
                    tapBaseHeight = 0
                    runCatching { windowManager?.updateViewLayout(root, params) }
                }
            }
        }
        if (hudHiddenForTap) {
            hudHiddenForTap = false
            hudSig = ""
            applyHud(AdvisorFloatBridge.hudLines(applicationContext))
        } else {
            statusView?.text = AdvisorFloatBridge.statusText(applicationContext)
        }
    }

    /**
     * 常驻状态条热更新：有 hud 则三行显形、隐藏旧单行；无则反之。
     * 同步调整悬浮窗高度，拖动位置不变（只改 height，x/y 保留）。
     */
    private fun applyHud(lines: List<String>?) {
        val root = orbView as? LinearLayout ?: return
        val params = orbParams ?: return
        val density = resources.displayMetrics.density
        val on = !lines.isNullOrEmpty()
        runCatching {
            statusView?.visibility = if (on) View.GONE else View.VISIBLE
            hudBoxView?.visibility = if (on) View.VISIBLE else View.GONE
            hudViews?.forEachIndexed { i, tv ->
                // 显式判空供 Kotlin 智能转换（on 是独立布尔，不能让 lines 自动非空）
                val line = if (lines != null && i < lines.size) lines[i] else null
                tv.visibility = if (line != null) View.VISIBLE else View.GONE
                if (line != null) tv.text = line
            }
            val glyphSize = glyphView?.layoutParams?.height ?: 0
            // HUD 关闭时高度口径与旧版完全一致（glyph + 单行 LABEL_DP），零行为变化
            params.height = if (on) {
                glyphSize + (HUD_LABEL_DP * HUD_LINE_COUNT * density).toInt() +
                    (PAD_DP * density).toInt() * 2
            } else {
                glyphSize + (LABEL_DP * density).toInt()
            }
            windowManager?.updateViewLayout(root, params)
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
        // 立绘 2:3：窗口高度必须跟着 glyph 一起变，否则热更新后底部被裁
        val glyphH = if (shape?.form == "portrait") (newSize * 1.5f).toInt() else newSize

        runCatching {
            glyphView?.apply {
                text = if (shape == null || shape.form == "orb") "流" else ""
                layoutParams = LinearLayout.LayoutParams(newSize, glyphH)
                // 背景随球走，不挂 root（HUD 显形时 root 变高，挂 root 会拉成椭圆）
                if (shape != null && shape.drawable != null) {
                    background = shape.drawable
                    alpha = shape.glass
                } else {
                    background = GradientDrawable().apply {
                        this.shape = GradientDrawable.OVAL
                        setColor(colors.accent)
                    }
                    alpha = 1f
                }
            }
            // 光晕色跟随新形态色调（无 tint 时回暖琥珀）
            idleDrawable?.setGlowColor(shape?.tint ?: Color.argb(255, 212, 165, 102))
            params.width = newSize
            // 高度随状态条形态保持：有 hud 时按三行高度，否则旧版单行（避免换形把状态条挤没）
            val hud = AdvisorFloatBridge.hudLines(applicationContext)
            val labelH = if (!hud.isNullOrEmpty()) {
                (HUD_LABEL_DP * HUD_LINE_COUNT * density).toInt()
            } else {
                (LABEL_DP * density).toInt()
            }
            params.height = glyphH + labelH
            windowManager?.updateViewLayout(root, params)
        }
    }

    /**
     * 物理屏幕视口（宽,高）。必须用 Display.getRealSize 而非 resources.displayMetrics /
     * currentWindowMetrics：后者反映「应用配置方向」，MIUI 上 Activity 锁横屏时返回
     * 3200x1440，而悬浮窗 overlay 坐标系是物理竖屏 1440x3200，按横屏算 maxX 会把球
     * 钳到屏外（x=1409 只剩 31px）。getRealSize 拿物理像素，不受应用方向影响。
     */
    private fun viewportOf(wm: WindowManager): Pair<Int, Int> {
        @Suppress("DEPRECATION")
        val p = android.graphics.Point()
        @Suppress("DEPRECATION")
        wm.defaultDisplay.getRealSize(p)
        if (p.x > 0 && p.y > 0) return p.x to p.y
        // 极端兜底：getRealSize 取不到时退回 currentWindowMetrics / displayMetrics
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val b = wm.currentWindowMetrics.bounds
            return b.width() to b.height()
        }
        @Suppress("DEPRECATION")
        return resources.displayMetrics.widthPixels to resources.displayMetrics.heightPixels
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
        // 桌面轻点反馈：先可见回应，再回 App。台词只说「我在 / 这就回」，不催不依赖。
        private const val TAP_LAUNCH_DELAY_MS = 360L
        private const val TAP_FEEDBACK_MS = 620L
        private val TAP_LINES = arrayOf("我在", "收到", "回来啦")
        // 常驻状态条：三行、每行 12dp 高（比旧单行 LABEL_DP 略宽以容下 emoji）
        private const val HUD_LINE_COUNT = 3
        private const val HUD_LABEL_DP = 12f
    }
}
