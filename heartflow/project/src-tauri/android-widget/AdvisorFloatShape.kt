// ============================================================
// 幕僚悬浮球 · 形象解析器
//
// 读 widget_data.json.companion，把 App 内镜我球（OrbShell.vue）的同一份
// carrier 配置投射为 Android Drawable：4 官方几何用 Path 绘制，用户导入图
// 用 Base64 dataURL 解码。缺省 / 解析失败 → null（Service 回落旧「流」字球）。
// 纯解析、无 View 依赖，便于单测；颜色/缩放/透明度由调用方消费。
// ============================================================

package com.heartflow.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.ShapeDrawable
import android.graphics.drawable.shapes.PathShape
import android.util.Base64
import androidx.core.graphics.PathParser
import org.json.JSONObject

object AdvisorFloatShape {
    /** 解析后的形象：drawable 可直接设给 View 背景；tint/glow/size/glass 供 Service 消费。 */
    data class Shape(
        val drawable: Drawable?,
        val tint: Int?,
        val glow: Float,
        val size: Float,
        val glass: Float,
        val form: String,
    )

    /** 从快照读 companion；缺失/异常一律返回 null → 调用方维持旧球。 */
    fun read(ctx: android.content.Context): Shape? {
        return try {
            val obj = WidgetSnapshot.read(ctx).optJSONObject("companion") ?: return null
            parse(obj)
        } catch (_: Exception) {
            null
        }
    }

    /** 纯解析（单测可直接喂 JSONObject，无需 Android 上下文） */
    fun parse(obj: JSONObject): Shape? {
        val form = obj.optString("form", "")
        if (form.isEmpty()) return null

        val tint = parseColor(obj.optString("tint", ""))
        val glow = (obj.optDouble("glow", 0.6).toFloat()).coerceIn(0f, 1f)
        val size = (obj.optDouble("size", 1.0).toFloat()).coerceIn(0.7f, 1.6f)
        val glass = (obj.optDouble("glass", 1.0).toFloat()).coerceIn(0.15f, 1f)

        val drawable = when (form) {
            "orb" -> orbDrawable(tint)
            "crystal" -> pathDrawable(CRYSTAL_PATH, tint)
            "flame" -> pathDrawable(FLAME_PATH, tint)
            "seed" -> pathDrawable(SEED_PATH, tint)
            "image" -> imageDrawable(obj.optString("imageData", ""))
            else -> return null // 未知形态 → 旧球兜底
        }
        return Shape(drawable, tint, glow, size, glass, form)
    }

    /** 形态签名（Service tick 检测用户在 App 内换形态 → 桌面球热更新） */
    fun signatureOf(ctx: android.content.Context): String {
        val obj = WidgetSnapshot.read(ctx).optJSONObject("companion") ?: return ""
        val form = obj.optString("form", "")
        return listOf(
            form,
            obj.optString("tint", ""),
            obj.optString("glow", ""),
            obj.optString("size", ""),
            obj.optString("glass", ""),
            if (form == "image") imageFingerprint(obj.optString("imageData", "")) else "",
        ).joinToString("|")
    }

    /** 与前端 companion.ts 同算法：长度 + 首尾/中段采样，避免全文比较又能识别同长度换图 */
    private fun imageFingerprint(data: String): String {
        if (data.isEmpty()) return "0"
        val n = data.length
        return "$n:${data[0].code}:${data[n / 2].code}:${data[n - 1].code}"
    }

    private fun parseColor(raw: String): Int? = try {
        if (raw.isEmpty()) null else Color.parseColor(raw)
    } catch (_: Exception) {
        null
    }

    /** 玉珠：净透圆 + 主色内芯；无 tint 时用经典琥珀 */
    private fun orbDrawable(tint: Int?): Drawable = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        val c = tint ?: Color.parseColor("#d4a15a")
        setColor(c)
        setStroke(2, Color.argb(90, 255, 255, 255))
    }

    /** 官方几何：SVG viewBox 100×100 的 path 等比映射到 100×100 画布 */
    private fun pathDrawable(pathData: String, tint: Int?): Drawable {
        val c = tint ?: Color.parseColor("#d4a15a")
        return ShapeDrawable(PathShape(PathParser.createPathFromPathData(pathData), 100f, 100f)).apply {
            paint.color = c
            paint.strokeWidth = 1.6f
            paint.style = android.graphics.Paint.Style.FILL
            paint.isAntiAlias = true
        }
    }

    /** 用户导入图：dataURL 去头后 Base64 解码；失败返回 null → Service 回落旧球 */
    private fun imageDrawable(dataUrl: String): Drawable? {
        if (dataUrl.isEmpty()) return null
        val b64 = if (dataUrl.startsWith("data:")) {
            val comma = dataUrl.indexOf(',')
            if (comma < 0) return null
            dataUrl.substring(comma + 1)
        } else dataUrl
        val bytes = try {
            Base64.decode(b64, Base64.DEFAULT)
        } catch (_: Exception) {
            return null
        }
        val bitmap: Bitmap = try {
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
        } catch (_: Exception) {
            return null
        }
        return android.graphics.drawable.BitmapDrawable(bitmap)
    }

    /** 与 OrbShell.vue 的 SVG path 一字不差（玉珠无 path，走 orbDrawable） */
    private const val CRYSTAL_PATH = "M50 16 L76 40 L64 78 L36 78 L24 40 Z"
    private const val FLAME_PATH = "M50 14 C68 40 84 56 50 88 C16 56 32 40 50 14 Z"
    private const val SEED_PATH = "M50 14 C74 36 74 66 50 88 C26 66 26 36 50 14 Z"
}
