// ============================================================
// 小组件交互动作队列（本地文件，纯本地不外传）
// 桌面按钮点击 → BroadcastReceiver 写队列 → App 可见时前端 take 消费。
// 与 HeartflowWidgetsPlugin.takePendingRoom 同模式：App 未运行时动作积压，
// 下次可见时兑现，避免点一个按钮就强制打断用户当前页面。
// ============================================================

package com.heartflow.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

object WidgetActionStore {
    const val ACTION_CLICK = "com.heartflow.app.widget.ACTION_CLICK"
    const val EXTRA_ACTION = "hf_action"
    const val EXTRA_ARG = "hf_arg"

    /** 支持的动作白名单（防畸形广播注入） */
    private val ALLOWED = setOf(
        "focus_toggle", "mood_quick", "anchor_toggle_first", "open_notes", "open_tasks",
    )

    private const val QUEUE_FILE = "widget_actions.json"
    private const val MAX_QUEUE = 50
    /** 柔光玻璃操作脉冲：最近一次点击的时间戳（本地文件，供光效提亮一瞬） */
    private const val PULSE_FILE = "widget_glass_pulse.txt"

    private fun file(context: Context) = File(context.filesDir, QUEUE_FILE)
    private fun pulseFile(context: Context) = File(context.filesDir, PULSE_FILE)

    /**
     * 记录一次操作脉冲（点击任意 widget 按钮时调用）。
     * 与动作队列分离，纯本地时间戳，失败静默。
     */
    fun markPulse(context: Context) {
        try {
            pulseFile(context).writeText(System.currentTimeMillis().toString())
        } catch (_: Exception) {
        }
    }

    /**
     * 操作脉冲强度 0..1：点击后 1.8s 内从 1 线性衰减到 0，之后恒 0。
     * 供柔光玻璃层在下次刷新时提亮一瞬，体现「光感跟随操作」。
     */
    fun pulseLevel(context: Context, durationMs: Long = 1800L): Float {
        return try {
            val f = pulseFile(context)
            if (!f.exists()) return 0f
            val ts = f.readText().trim().toLongOrNull() ?: return 0f
            val age = System.currentTimeMillis() - ts
            if (age < 0 || age >= durationMs) 0f else (1f - age.toFloat() / durationMs)
        } catch (_: Exception) {
            0f
        }
    }

    /** 入队一个动作；非法 action 直接丢弃。同一 action+arg 5 秒内去重（防连点刷屏）。 */
    fun enqueue(context: Context, action: String, arg: String = "") {
        if (action !in ALLOWED) return
        try {
            val f = file(context)
            val arr = if (f.exists()) JSONArray(f.readText()) else JSONArray()
            val now = System.currentTimeMillis()
            val last = arr.optJSONObject(arr.length() - 1)
            if (last != null && last.optString("action") == action &&
                last.optString("arg") == arg && now - last.optLong("ts") < 5000
            ) return

            val obj = JSONObject()
            obj.put("action", action)
            obj.put("arg", arg)
            obj.put("ts", now)
            arr.put(obj)
            while (arr.length() > MAX_QUEUE) arr.remove(0)
            f.writeText(arr.toString())
        } catch (_: Exception) {
            // 存储失败静默：小组件永不因队列写失败崩溃
        }
    }

    /** 取走全部动作并清空队列（读即清，避免重复消费）。 */
    fun takeAll(context: Context): JSONArray {
        return try {
            val f = file(context)
            if (!f.exists()) return JSONArray()
            val arr = JSONArray(f.readText())
            f.writeText("[]")
            arr
        } catch (_: Exception) {
            JSONArray()
        }
    }
}
