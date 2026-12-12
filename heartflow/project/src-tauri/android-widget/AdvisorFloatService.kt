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
    private var hudHiddenForTap = false
    private var tapBaseHeight = 0
    // idle 动画（对齐 HANDOFF.md 桌面宠物四件套的「呼吸/悬浮/摇摆」）：
    // 悬浮走 translationY、摇摆走 rotation、呼吸走 scaleY；点击回弹也走 scale。
    // 呼吸与点击回弹都改 scale ⇒ 用两字段相乘，避免 ViewPropertyAnimator 互相覆盖。
    private var idleAnimators: MutableList<ValueAnimator> = mutableListOf()
    private var idleDrawable: FloatIdleDrawable? = null
    // 精灵逐帧动画层（form=portrait 时启用）：让立绘做真正的肢体动作，而非纸片飘
    private var spriteDrawable: FloatSpriteDrawable? = null
    private var spriteClock: ValueAnimator? = null
    private var spriteLastMs = 0L
    private var breathScale = 1f
    private var tapScale = 1f
    private var tapAnimator: ValueAnimator? = null
    private var lastTapAt = 0L
    private val tapRestore = Runnable { restoreAfterTap() }
    // 气质参数（HANDOFF.md §2）：驱动 amp/speed/tilt/breath 与立绘色彩滤镜。
    private var moodSpec: CompanionMoodSpec = CompanionMoodSpec.of(null)
    // 注意力跟随（HANDOFF.md §3）：触摸 rawX 归一化 → 平滑转头。移动端无鼠标
    // hover，用触点位置等价；cur += (target-cur)*(1-exp(-dt/180)) 帧率无关平滑。
    private var lookTarget = 0f      // 目标 curX ∈ [-1,1]
    private var lookCur = 0f         // 当前平滑值
    private var lookLastMs = 0L      // 上次平滑时刻
    private val lookTick = object : Runnable {
        override fun run() {
            val now = System.currentTimeMillis()
            val dt = if (lookLastMs > 0) (now - lookLastMs).toFloat() else 16f
            lookLastMs = now
            // 文档帧率无关公式：1-exp(-dt/180)，dt ms 越大步长越大，60/120Hz 一致
            val alpha = 1f - Math.exp((-dt / 180.0).toDouble()).toFloat()
            lookCur += (lookTarget - lookCur) * alpha
            applyLook()
            // 只在仍有差值或触点按住时继续跑，收敛后自停省电
            if (Math.abs(lookTarget - lookCur) > 0.002f || lookHeld) {
                handler.postDelayed(this, 16L)
            } else {
                lookLastMs = 0L
            }
        }
    }
    private var lookHeld = false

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
        stopIdleAnimations() // idle 动画随服务销毁，避免动画师泄漏
        stopSpriteAnimation()
        idleDrawable = null
        spriteDrawable = null
        // 连轻点的延时启动/复原、注意力平滑 tick 一并撤掉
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
                // portrait 默认立绘 → 精灵逐帧动画层（真·肢体动作）；其余形态维持静态图
                val sprite = if (shape.form == "portrait") {
                    FloatSpriteDrawable(ctx).takeIf { it.isReady() }
                } else null
                spriteDrawable = sprite
                background = sprite ?: shape.drawable
                alpha = shape.glass
                // 气质色彩滤镜（前端 CSS filter 的 Android 近似：saturate/brightness/sepia）
                background.colorFilter = CompanionMoodSpec.of(shape.mood).colorFilter()
            } else {
                background = GradientDrawable().apply {
                    this.shape = GradientDrawable.OVAL
                    setColor(colors.accent)
                }
            }
            // 注意力跟随的 rotationY 需要足够 cameraDistance 才有 3D 转头效果
            cameraDistance = 12f * density
        }
        glyphView = glyph
        // 气质参数初始化（缺省 gentle，旧快照零行为变化）
        moodSpec = CompanionMoodSpec.of(shape?.mood)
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
                    // 注意力跟随：触点相对「球中心」归一化到 [-1,1]（点左半看左、右半看右）。
                    // 移动端悬浮窗只覆盖球本身，触摸屏幕别处事件不达本 View ⇒ 用球内相对
                    // 位置而非屏幕绝对位置，否则永远只收到球区域那几个坐标。
                    lookHeld = true
                    lookTarget = relativeLookX(e.rawX, params.x, v.width)
                    kickLook()
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (e.rawX - downX).toInt()
                    val dy = (e.rawY - downY).toInt()
                    if (kotlin.math.abs(dx) + kotlin.math.abs(dy) > TOUCH_SLOP) moved = true
                    // 拖动时视线跟着手指在球内的相对位置
                    lookTarget = relativeLookX(e.rawX, params.x, v.width)
                    kickLook()
                    // 拖到真实视口内，避免再次把球拖出屏幕
                    params.x = (startX + dx).coerceIn(0, maxX)
                    params.y = (startY + dy).coerceIn(0, maxY)
                    runCatching { wm.updateViewLayout(v, params) }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    // 松手后视线回正（平滑归零），不瞬移
                    lookHeld = false
                    lookTarget = 0f
                    kickLook()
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
        startSpriteAnimation()
    }

    /**
     * 精灵逐帧动画时钟：单一 ValueAnimator 无限推进，每帧把 dt 喂给 Drawable，
     * 由 Drawable 内部动作表驱动帧切换 + 交叉淡化。不新开线程，走主线程 Choreographer。
     */
    private fun startSpriteAnimation() {
        stopSpriteAnimation()
        val sprite = spriteDrawable ?: return
        sprite.mood = moodSpec.id
        spriteLastMs = 0L
        spriteClock = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 1000L
            repeatCount = ValueAnimator.INFINITE
            addUpdateListener {
                val now = System.currentTimeMillis()
                val dt = if (spriteLastMs > 0) (now - spriteLastMs).toInt() else 16
                spriteLastMs = now
                sprite.tick(dt)
            }
        }.also { it.start() }
    }

    private fun stopSpriteAnimation() {
        spriteClock?.cancel()
        spriteClock = null
        spriteLastMs = 0L
    }

    /**
     * idle 五件套（对齐《幕僚球桌面宠物 · 设计交接规格》HANDOFF.md §2）：
     * 呼吸 scaleY、悬浮 translationY、摇摆 rotation、脚下光晕明灭、45° 扫光。
     *
     * 【周期/幅度重定标】文档参数 sin(t*ω) 的 ω=1.6π/0.9π/0.55π 对应
     * 完整周期 1.25s / 2.22s / 3.64s。ValueAnimator REVERSE 的 duration 是
     * 「单程」，故单程 = 完整周期 / 2。原实现误把完整周期当单程 ⇒ 浮动被拉成
     * 9.6s 一帧难辨；幅度 2.2dp 也小于文档 6px。按文档重设，并把缩放/摇摆
     * 幅度按 68dp 小屏放大到肉眼可辨（文档 0.012/0.8° 是给 1024px 立绘的）。
     *
     * 尊重系统「动画时长」设置：调成 0（无障碍/省电）时不启动，纯静态。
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
        // 气质参数：周期 ÷ speed，幅度 × amp/breath，摇摆中心 = tilt
        val mood = moodSpec
        val speed = mood.speed.coerceIn(0.3f, 2f)

        // ① 呼吸：scaleY 1→1+0.035*breath→1，完整周期 1.25s ÷ speed
        //    文档 ±0.012 是给 1024px 立绘；68dp 上放大到 3.5% 才看得见
        breathScale = 1f
        val breathPeak = 1f + 0.035f * mood.breath
        val breathAnim = ValueAnimator.ofFloat(1f, breathPeak).apply {
            duration = (625 / scale / speed).toLong()
            repeatCount = ValueAnimator.INFINITE
            repeatMode = ValueAnimator.REVERSE
            interpolator = LinearInterpolator()
            addUpdateListener {
                breathScale = it.animatedValue as Float
                applyScale()
            }
        }

        // ② 悬浮：±6dp × amp（文档 6px），完整周期 2.22s ÷ speed
        val floatAmp = 6f * density * mood.amp
        val floatAnim = ValueAnimator.ofFloat(-floatAmp, floatAmp).apply {
            duration = (1111 / scale / speed).toLong()
            repeatCount = ValueAnimator.INFINITE
            repeatMode = ValueAnimator.REVERSE
            interpolator = LinearInterpolator()
            addUpdateListener { glyph.translationY = it.animatedValue as Float }
        }

        // ③ 摇摆：±2.2° × amp（文档 ±0.8°，小屏放大），中心 = tilt，周期 3.64s ÷ speed
        val swayAmp = 2.2f * mood.amp
        val swayAnim = ValueAnimator.ofFloat(mood.tilt - swayAmp, mood.tilt + swayAmp).apply {
            duration = (1818 / scale / speed).toLong()
            repeatCount = ValueAnimator.INFINITE
            repeatMode = ValueAnimator.REVERSE
            interpolator = LinearInterpolator()
            addUpdateListener { glyph.rotation = it.animatedValue as Float }
        }

        // ④ 脚下光晕：相位 0→1 驱动明灭+涨缩（cos 首尾平滑），5.4s
        val auraAnim = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = (5400 / scale).toLong()
            repeatCount = ValueAnimator.INFINITE
            interpolator = LinearInterpolator()
            addUpdateListener { decor.auraPhase = it.animatedValue as Float }
        }

        // ⑤ 扫光：相位 0→1 让亮带从 -32% 扫到 +32%，9s 缓扫
        val sheenAnim = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = (9000 / scale).toLong()
            repeatCount = ValueAnimator.INFINITE
            interpolator = LinearInterpolator()
            addUpdateListener { decor.sheenPhase = it.animatedValue as Float }
        }

        idleAnimators.addAll(listOf(breathAnim, floatAnim, swayAnim, auraAnim, sheenAnim))
        idleAnimators.forEach { it.start() }
    }

    /** 呼吸 scale 与点击回弹 scale 相乘写入，避免两套动画互相 cancel。 */
    private fun applyScale() {
        glyphView?.scaleX = tapScale
        glyphView?.scaleY = breathScale * tapScale
    }

    /**
     * 注意力跟随输出（HANDOFF.md §3）：curX∈[-1,1] → rotateY=curX*7、
     * translateX=curX*10*amp。rotationY 作用于 View 需设 cameraDistance，
     * 否则 3D 效果不明显；translateX 与悬浮 translationY 各占一轴，互不冲突。
     */
    private fun applyLook() {
        val glyph = glyphView ?: return
        val density = resources.displayMetrics.density
        glyph.rotationY = lookCur * 7f
        glyph.translationX = lookCur * 10f * moodSpec.amp * density
    }

    /** 触点相对球中心的横向位置 → curX∈[-1,1]（点左半看左、右半看右）。 */
    private fun relativeLookX(rawX: Float, winX: Int, winWidth: Int): Float {
        if (winWidth <= 0) return 0f
        val center = winX.toFloat() + winWidth / 2f
        return ((rawX - center) / (winWidth / 2f)).coerceIn(-1f, 1f)
    }

    /** 启动注意力平滑循环（幂等：已在跑则不重复 post）。 */
    private fun kickLook() {
        if (lookLastMs == 0L) {
            lookLastMs = System.currentTimeMillis()
            handler.postDelayed(lookTick, 16L)
        }
    }

    private fun stopIdleAnimations() {
        idleAnimators.forEach { it.cancel() }
        idleAnimators.clear()
        tapAnimator?.cancel()
        tapAnimator = null
        tapScale = 1f
        breathScale = 1f
        glyphView?.apply {
            translationY = 0f
            translationX = 0f
            rotation = 0f
            rotationY = 0f
            scaleX = 1f
            scaleY = 1f
        }
        lookHeld = false
        lookTarget = 0f
        lookCur = 0f
        lookLastMs = 0L
    }

    /**
     * 桌面轻点（对齐 HANDOFF.md §3「点击对话」）：单击只弹对话气泡，不进 App；
     * 双击（TAP_DOUBLE_MS 内第二次）才唤回 App。
     * 原实现 360ms 就 startActivity ⇒ 一点直接跳走，桌面宠物「陪伴感」全无。
     * 拖动不上报轻点；台词轮播、中性不催促（宪法中性呈现 / 沉默默认）。
     */
    private fun onTap() {
        val now = System.currentTimeMillis()
        val isDouble = now - lastTapAt < TAP_DOUBLE_MS
        lastTapAt = now

        // 回弹：tapScale 与呼吸 breathScale 相乘写入，不打断常驻动画
        tapAnimator?.cancel()
        tapAnimator = ValueAnimator.ofFloat(1f, 0.9f, 1f).apply {
            duration = 270L
            addUpdateListener {
                tapScale = it.animatedValue as Float
                applyScale()
            }
        }.also { it.start() }

        if (isDouble) {
            // 双击：撤掉单击的收尾，立刻唤回 App
            handler.removeCallbacks(tapRestore)
            restoreAfterTap()
            launchApp()
            return
        }

        // 单击：让小人挥手回应（精灵动作），与台词气泡同步，强化「活的陪伴感」
        spriteDrawable?.play("wave", manual = true)

        val line = TAP_LINES[tapLineIndex % TAP_LINES.size]
        tapLineIndex++
        tapFeedbackUntil = now + TAP_FEEDBACK_MS
        val hudOn = !AdvisorFloatBridge.hudLines(applicationContext).isNullOrEmpty()
        hudHiddenForTap = hudOn
        val density = resources.displayMetrics.density
        // 台词气泡额外撑高窗口，否则被裁；TAP_FEEDBACK_MS 到点原样收回。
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

        handler.removeCallbacks(tapRestore)
        handler.postDelayed(tapRestore, TAP_FEEDBACK_MS)
    }

    /** 唤回 App（单实例，不新开栈）。仅双击调用。 */
    private fun launchApp() {
        val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return
        launch.addFlags(
            Intent.FLAG_ACTIVITY_SINGLE_TOP or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_NEW_TASK,
        )
        startActivity(launch)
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
                    val sprite = if (shape.form == "portrait") {
                        FloatSpriteDrawable(this@AdvisorFloatService).takeIf { it.isReady() }
                    } else null
                    spriteDrawable = sprite
                    background = sprite ?: shape.drawable
                    alpha = shape.glass
                } else {
                    spriteDrawable = null
                    background = GradientDrawable().apply {
                        this.shape = GradientDrawable.OVAL
                        setColor(colors.accent)
                    }
                    alpha = 1f
                }
            }
            // 气质变化：更新参数表 + 立绘色彩滤镜 + 重启动画（周期/幅度随 mood）
            val newMood = CompanionMoodSpec.of(shape?.mood)
            if (newMood.id != moodSpec.id) {
                moodSpec = newMood
                startIdleAnimations()
            }
            // 精灵层气质同步 + 形态切换后重启时钟（默认立绘 ↔ 其他形态）
            spriteDrawable?.mood = newMood.id
            spriteDrawable?.playMood(newMood.id)
            startSpriteAnimation()
            glyphView?.background?.colorFilter = newMood.colorFilter()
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
        // 桌面轻点（HANDOFF.md §3 点击对话）：单击只出气泡、留 2.6s 供阅读；
        // 双击（窗口 340ms）才唤回 App。台词中性陪伴，不催不评判。
        private const val TAP_DOUBLE_MS = 340L
        private const val TAP_FEEDBACK_MS = 2600L
        private val TAP_LINES = arrayOf(
            "我在。", "今天也辛苦了。", "慢慢来，不着急。",
            "想说就说，我听着。", "陪你待会儿。", "嗯，我在这里。",
        )
        // 常驻状态条：三行、每行 12dp 高（比旧单行 LABEL_DP 略宽以容下 emoji）
        private const val HUD_LINE_COUNT = 3
        private const val HUD_LABEL_DP = 12f
    }
}
