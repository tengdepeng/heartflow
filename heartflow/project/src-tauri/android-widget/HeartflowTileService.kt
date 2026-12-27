// ============================================================
// 下拉快捷开关（Quick Settings Tile）· 一键回到今日心锚
//
// 借鉴源：DeepSeek Android Tile（BIND_QUICK_SETTINGS_TILE），台账 H1「全局快捷唤起」
// 在安卓端的补全——此前只在桌面端 Rust global_shortcut 落地。
// 宪法第 1 条：纯本地 Intent 唤回，不联网、不启动任何后台采集，零权限申请。
// ============================================================

package com.heartflow.app

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

class HeartflowTileService : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        refreshTile()
    }

    override fun onClick() {
        super.onClick()
        val intent = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_LAUNCHER)
            setClassName(this@HeartflowTileService, "com.heartflow.app.MainActivity")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            // 与 ShortcutBridge 同一 EXTRA_ROOM 通道：HeartflowWidgetsPlugin 捕获后前端跳转
            putExtra(ShortcutBridge.EXTRA_ROOM, ROOM_ANCHOR)
        }
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val pending = PendingIntent.getActivity(
                    this,
                    0,
                    intent,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
                )
                startActivityAndCollapse(pending)
            } else {
                @Suppress("DEPRECATION")
                startActivityAndCollapse(intent)
            }
        }
        refreshTile()
    }

    private fun refreshTile() {
        val tile = qsTile ?: return
        runCatching {
            tile.label = "心流"
            tile.state = Tile.STATE_INACTIVE
            tile.updateTile()
        }
    }

    companion object {
        /** 今日心锚房间路由（router `/anchor`） */
        private const val ROOM_ANCHOR = "/anchor"
    }
}
