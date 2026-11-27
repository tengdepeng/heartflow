// ============================================================
// 速记便签卡（2×2）：对标时光序「便签」小组件
// 显示最新一条速记（无则空态提示）。数据：快照 note { text }。
// ============================================================

package com.heartflow.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

class HeartflowNoteWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            updateWidget(context, appWidgetManager, id)
        }
    }

    companion object {
        fun updateWidget(context: Context, mgr: AppWidgetManager, widgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.widget_note)
            val snap = WidgetSnapshot.read(context)

            val text = snap.optJSONObject("note")?.optString("text")?.ifEmpty { null } ?: ""
            views.setTextViewText(
                R.id.note_text,
                if (text.isEmpty()) "还没有便签，回应用记一条灵感吧。" else text,
            )

            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pi = PendingIntent.getActivity(
                context, 6, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            views.setOnClickPendingIntent(R.id.widget_root, pi)

            // 交互按钮：快速记便签 → 前端可见时跳到便签入口（open_notes）
            val click = Intent(WidgetActionStore.ACTION_CLICK).apply {
                putExtra(WidgetActionStore.EXTRA_ACTION, "open_notes")
            }
            val clickPi = PendingIntent.getBroadcast(
                context, 60, click,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            views.setOnClickPendingIntent(R.id.note_quick, clickPi)

            WidgetTheme.apply(views, WidgetTheme.from(context), intArrayOf(R.id.note_text, R.id.note_quick), intArrayOf())
            mgr.updateAppWidget(widgetId, views)
        }
    }
}
