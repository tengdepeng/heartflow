// ============================================================
// 小组件交互按钮广播接收器
// 桌面按钮 → 发广播 → 动作入本地队列 → 前端可见时消费执行。
// 消费完立即刷新所有 widget（让按钮视觉状态回归）。
// ============================================================

package com.heartflow.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class WidgetActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != WidgetActionStore.ACTION_CLICK) return
        val action = intent.getStringExtra(WidgetActionStore.EXTRA_ACTION) ?: return
        val arg = intent.getStringExtra(WidgetActionStore.EXTRA_ARG) ?: ""
        WidgetActionStore.enqueue(context, action, arg)
        // 柔光玻璃：记录操作脉冲，本次刷新即提亮一瞬（光感跟随操作）
        WidgetActionStore.markPulse(context)
        // 按钮点完立即刷一次 widget（前端消费后还会再刷一次，保证状态收敛）
        runCatching { WidgetBridge.refreshAll(context) }
    }
}
