// ============================================================
// 幕僚悬浮球 · 精灵逐帧动画层（让小人「活起来」）
//
// 用户提供的高保真立绘此前只作单张静态图 + 程序化 transform（呼吸/悬浮/摇摆），
// 观感是「纸片在飘」。本层用 image-to-image 生成的多姿势绿幕抠图帧，
// 以动作表驱动逐帧播放 + 交叉淡入淡出，做出真正的肢体动作：
//   idle 站立 / blink 眨眼 / stretch 伸懒腰 / wave 挥手 / walk 走路 /
//   sleepy 困倦 / cool 高冷 / snarky 毒舌（六种气质对应姿态）。
//
// 架构与浏览器原型 alive.html 一致（双层交叉淡化 + 单一时钟）：
//   - draw() 用两个 Paint 叠加当前帧与下一帧，alpha 做 200ms 交叉；
//   - tick(dtMs) 推进动作序列；非循环动作结束回 idle；自动待机随机穿插小动作；
//   - 程序化微动（呼吸/悬浮/摇摆/注意力）由 AdvisorFloatService 的
//     ValueAnimator 作用在宿主 View 的 transform 上，与本 Drawable 正交叠加。
//
// 帧来自 assets/companion/sprite_*.png（sync-android-widget.mjs 从 dist 同步）。
// 纯绘制、无 View 依赖；相位由外部 tick 驱动，便于单测。
// ============================================================

package com.heartflow.app

import android.animation.ValueAnimator
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.drawable.Drawable
import android.content.Context
import kotlin.random.Random

class FloatSpriteDrawable(ctx: Context) : Drawable() {

    /** 一帧动作：(帧键, 停留毫秒) */
    private data class Step(val key: String, val holdMs: Int)
    /** 一个动作：帧序列 + 是否循环 + 气质 */
    private data class Action(val steps: List<Step>, val loop: Boolean, val mood: String)

    private val frames: Map<String, Bitmap> = loadFrames(ctx)
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val fadePaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)

    private val actions = buildActions()
    private var actionName = "idle"
    private var stepIdx = 0
    private var stepElapsed = 0f
    private var fade = 0f                 // 0..1 当前步 → 下一步的交叉进度
    /** 当前步剩余停留 < FADE_MS 时开始交叉； blink 短步整体参与交叉 */
    private var crossMs: Float = FADE_MS.toFloat()

    // 自动待机编排（与浏览器一致：idle 中随机穿插眨眼/伸懒腰/挥手/走路）
    private var autoOn = true
    private var autoPausedUntilMs = 0L
    private var nextEventMs = 2500f
    private var elapsedMs = 0L

    /** 气质（HANDOFF 六态）：影响自动编排节奏；由外部气质快照写入 */
    var mood: String = CompanionMoodSpec.GENTLE

    /** 单击轮播游标：-1 表示尚未点过，首次单击落到 wave（保持原行为） */
    private var tapCycleIdx = -1

    init {
        // 首帧
        stepIdx = 0
    }

    /** 动作是否可用（帧全部加载） */
    fun isReady(): Boolean = frames.containsKey("stand")

    /** 气质 → 常驻姿态：有专属姿态用专属，其余回 idle（自动编排仍按 mood 偏置） */
    fun playMood(moodId: String) {
        val pose = when (moodId) {
            "cool", "snarky", "sleepy" -> moodId  // 三种有专属绿幕姿态
            else -> "idle"                          // gentle/clingy/lively：站立基底
        }
        play(pose, manual = false)
    }

    /** 手动触发动作（点击/气质切换），暂停自动编排 3 秒避免打断 */
    fun play(name: String, manual: Boolean = true) {
        if (!actions.containsKey(name)) return
        if (manual) autoPausedUntilMs = elapsedMs + 3000L
        actionName = name
        stepIdx = 0
        stepElapsed = 0f
        fade = 0f
        invalidateSelf()
    }

    /**
     * 单击轮播：挥手 → 伸懒腰 → 走路 →（有专属姿态的气质再加招牌姿态）循环。
     * 让每次轻点都能得到不同回应，而不是永远挥同一只手；双击仍由 Service 走唤 App。
     */
    fun playNext() {
        val cycle = mutableListOf("wave", "stretch", "walk")
        // cool/snarky/sleepy 有专属绿幕姿态，把它纳入轮播；其余气质靠前三个通用动作
        if (mood == "cool" || mood == "snarky" || mood == "sleepy") cycle.add(mood)
        tapCycleIdx = (tapCycleIdx + 1) % cycle.size
        play(cycle[tapCycleIdx], manual = true)
    }

    /** 单一时钟推进（ms）。由 Service 的 ValueAnimator 每帧调用。 */
    fun tick(dtMs: Int) {
        val dt = dtMs.coerceIn(0, 100)
        elapsedMs += dt
        val act = actions[actionName] ?: return

        // 停在每一步：最后 FADE_MS 交叉淡入下一步，走满则进下一步
        stepElapsed += dt
        var guard = 0
        while (guard++ < 8) {
            val step = act.steps[stepIdx]
            val hold = step.holdMs.toFloat()
            if (stepElapsed < hold) break
            stepElapsed -= hold
            if (stepIdx + 1 >= act.steps.size) {
                if (act.loop) stepIdx = 0
                else { play("idle", manual = false); return }
            } else stepIdx++
        }
        val hold = act.steps[stepIdx].holdMs.toFloat()
        crossMs = kotlin.math.min(FADE_MS.toFloat(), hold)
        fade = if (stepElapsed > hold - crossMs) {
            ((stepElapsed - (hold - crossMs)) / crossMs).coerceIn(0f, 1f)
        } else 0f

        // 自动编排
        if (autoOn && elapsedMs >= autoPausedUntilMs) {
            nextEventMs -= dt
            if (nextEventMs <= 0f) {
                val (pick, next) = pickAutoAction()
                play(pick, manual = false)
                nextEventMs = next
                return
            }
        }
        invalidateSelf()
    }

    private fun pickAutoAction(): Pair<String, Float> {
        val r = Random.nextFloat()
        return when (mood) {
            "sleepy" -> if (r < 0.6f) "blink" to 1800f else "stretch" to 3200f
            "cool" -> if (r < 0.7f) "blink" to 3000f else "stretch" to 4000f
            "snarky" -> if (r < 0.3f) "wave" to 2200f else if (r < 0.6f) "blink" to 1800f else "walk" to 3000f
            "lively" -> when {
                r < 0.3f -> "wave" to 1800f
                r < 0.6f -> "walk" to 2200f
                else -> "blink" to 1600f
            }
            else -> when { // gentle 温柔：眨眼为主，偶发伸懒腰/挥手
                r < 0.5f -> "blink" to 2200f
                r < 0.72f -> "stretch" to 3200f
                r < 0.88f -> "wave" to 2800f
                else -> "walk" to 3600f
            }
        }
    }

    override fun draw(canvas: Canvas) {
        val w = bounds.width().toFloat()
        val h = bounds.height().toFloat()
        if (w <= 0f || h <= 0f) return
        val act = actions[actionName] ?: return
        val cur = act.steps[stepIdx]
        val bmpCur = frames[cur.key] ?: return

        // 交叉淡化保持恒定不透明度：先把「下一帧」整张不透明铺底，再把当前帧
        // 以 (1-fade) 溶解在上面。这样过渡中点不会因两张半透明叠加在深色壁纸上
        // 发灰变暗（真机截图实测 t2/t7 发灰），观感是干净的姿势渐变。
        if (fade > 0f) {
            var next = stepIdx + 1
            if (next >= act.steps.size) {
                if (act.loop) next = 0
                else { drawFit(canvas, bmpCur, paint, 1f); return }
            }
            val bmpNext = frames[act.steps[next].key]
            if (bmpNext != null) drawFit(canvas, bmpNext, paint, 1f)
        }
        // 当前帧盖在上层，随 fade 淡出（fade=0 完全盖住底色，fade=1 完全透出下一帧）
        drawFit(canvas, bmpCur, fadePaint, 1f - fade)
    }

    /** 等比 contain 到 bounds，底部对齐（立绘脚底贴地，程序化悬浮作用于整 View） */
    private fun drawFit(canvas: Canvas, bmp: Bitmap, p: Paint, alpha: Float) {
        if (alpha <= 0f) return
        val w = bounds.width().toFloat()
        val h = bounds.height().toFloat()
        val scale = minOf(w / bmp.width, h / bmp.height)
        val dw = bmp.width * scale
        val dh = bmp.height * scale
        val dx = (w - dw) / 2f
        val dy = h - dh // 底部对齐
        p.alpha = (255 * alpha).toInt().coerceIn(0, 255)
        canvas.drawBitmap(bmp, null, android.graphics.RectF(dx, dy, dx + dw, dy + dh), p)
    }

    private fun buildActions(): Map<String, Action> = mapOf(
        "idle" to Action(listOf(Step("stand", 1600)), true, "gentle"),
        "blink" to Action(listOf(Step("blink", 150), Step("stand", 120)), false, "gentle"),
        "stretch" to Action(listOf(
            Step("stand", 140), Step("stretch_mid", 300), Step("stretch_high", 460),
            Step("stretch_mid", 320), Step("stand", 260),
        ), false, "gentle"),
        "wave" to Action(listOf(
            Step("wave", 200), Step("stand", 140), Step("wave", 200),
            Step("stand", 140), Step("wave", 220), Step("stand", 80),
        ), false, "lively"),
        "walk" to Action(listOf(
            Step("walk_l", 200), Step("stand", 90), Step("walk_r", 200), Step("stand", 90),
        ), true, "lively"),
        "sleepy" to Action(listOf(Step("sleepy", 1600)), true, "sleepy"),
        "cool" to Action(listOf(Step("cool", 1600)), true, "cool"),
        "snarky" to Action(listOf(Step("snarky", 1600)), true, "snarky"),
    )

    private fun loadFrames(ctx: Context): Map<String, Bitmap> {
        val names = arrayOf(
            "stand", "blink", "stretch_mid", "stretch_high", "wave",
            "walk_l", "walk_r", "sleepy", "cool", "snarky",
        )
        val out = HashMap<String, Bitmap>()
        for (n in names) {
            val bmp = try {
                ctx.assets.open("companion/sprite_$n.png").use { BitmapFactory.decodeStream(it) }
            } catch (_: Exception) { null }
            if (bmp != null) out[n] = bmp
        }
        return out
    }

    override fun setAlpha(alpha: Int) { /* 帧 alpha 由交叉淡化控制 */ }
    override fun setColorFilter(colorFilter: ColorFilter?) { /* 气质滤镜由外部背景/前景层处理 */ }
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT

    companion object {
        private const val FADE_MS = 200
    }
}
