// ============================================================
// 幕僚悬浮球 · 气质（性格）动效参数表
//
// 口径对齐《幕僚球桌面宠物 · 设计交接规格》HANDOFF.md §2 情绪参数表，
// 并与前端 components/companion/companion-moods.ts 的六档完全一致（文档四档
// + 前端扩展的黏人/毒舌两档，取超集）。
//
// 参数语义（文档公式）：
//   amp    —— 悬浮/摇摆幅度倍率   translateY = sin(t*0.9π*speed) * 6 * amp
//   speed  —— 动画速度倍率（周期 ÷ speed）
//   tilt   —— 基础倾斜角（度）；移动端叠加在摇摆上
//   breath —— 呼吸幅度倍率（scaleY 1↔1+0.035*breath）
//   filter —— 色彩滤镜（前端 CSS filter，Android 用 ColorMatrix 近似）
//
// 纯解析、无 View/Context 依赖，便于单测。未知/缺省 mood → gentle（温柔默认）。
// 零行为变化：旧快照无 mood 字段时仍按 gentle，与现有观感一致。
// ============================================================

package com.heartflow.app

import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter

data class CompanionMoodSpec(
    val id: String,
    val amp: Float,
    val speed: Float,
    val tilt: Float,
    val breath: Float,
    val saturation: Float,
    val brightness: Float,
    val sepia: Float,
    val contrast: Float,
) {
    /** 前端 CSS filter 的 Android 近似：ColorMatrix 串联 saturation/brightness/contrast/sepia。 */
    fun colorFilter(): ColorMatrixColorFilter? {
        if (saturation == 1f && brightness == 1f && sepia == 0f && contrast == 1f) return null
        val m = ColorMatrix()
        if (saturation != 1f) m.setSaturation(saturation)
        if (contrast != 1f) {
            val c = contrast
            val off = (1f - c) * 128f
            m.postConcat(ColorMatrix(floatArrayOf(
                c, 0f, 0f, 0f, off,
                0f, c, 0f, 0f, off,
                0f, 0f, c, 0f, off,
                0f, 0f, 0f, 1f, 0f,
            )))
        }
        if (brightness != 1f) {
            val b = brightness
            m.postConcat(ColorMatrix(floatArrayOf(
                b, 0f, 0f, 0f, 0f,
                0f, b, 0f, 0f, 0f,
                0f, 0f, b, 0f, 0f,
                0f, 0f, 0f, 1f, 0f,
            )))
        }
        // sepia：手动构造矩阵（setSepia 是 API 26+，低版本不可用）。
        // amount 与单位矩阵线性插值，amount=1 为标准 sepia，0.12 为困倦档的轻暖褐。
        if (sepia > 0f) {
            val a = sepia.coerceIn(0f, 1f)
            val inv = 1f - a
            val sepiaMatrix = ColorMatrix(floatArrayOf(
                0.393f + 0.607f * inv, 0.769f * a, 0.189f * a, 0f, 0f,
                0.349f * a, 0.686f + 0.314f * inv, 0.168f * a, 0f, 0f,
                0.272f * a, 0.534f * a, 0.131f + 0.869f * inv, 0f, 0f,
                0f, 0f, 0f, 1f, 0f,
            ))
            m.postConcat(sepiaMatrix)
        }
        return ColorMatrixColorFilter(m)
    }

    companion object {
        const val GENTLE = "gentle"

        /** 文档四档 + 前端两档，缺省 gentle。 */
        fun of(raw: String?): CompanionMoodSpec = when (raw) {
            "clingy" -> CompanionMoodSpec("clingy", 1.2f, 1.2f, -1f, 1.2f, 1.05f, 1f, 0f, 1f)
            "lively" -> CompanionMoodSpec("lively", 1.8f, 1.6f, 1f, 1.4f, 1.12f, 1f, 0f, 1f)
            "cool" -> CompanionMoodSpec("cool", 0.5f, 0.75f, -2f, 0.7f, 0.8f, 0.92f, 0f, 1f)
            "snarky" -> CompanionMoodSpec("snarky", 1.1f, 1.3f, -3f, 1.0f, 0.95f, 1f, 0f, 1.08f)
            "sleepy" -> CompanionMoodSpec("sleepy", 0.35f, 0.5f, 3f, 0.55f, 1f, 0.85f, 0.12f, 1f)
            else -> CompanionMoodSpec(GENTLE, 1f, 1f, 0f, 1f, 1f, 1f, 0f, 1f)
        }
    }
}
