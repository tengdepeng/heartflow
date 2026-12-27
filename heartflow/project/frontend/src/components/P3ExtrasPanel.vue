<template>
  <section class="p3x-panel" aria-label="P3 扩展功能">
    <header class="hf-panel-head p3x-head">
      <span class="hf-panel-title p3x-title">🧩 扩展功能（对标清单 P3）</span>
      <span class="hf-panel-sub p3x-sub">更多格式 / 应用锁 / 书架小组件 · 全部默认关闭</span>
    </header>
    <p class="p3x-notice">以下功能均由你主动开启；关闭时零行为变化、零出网、零额外渲染。本地私有，口令只存指纹不存明文。</p>

    <!-- ① 更多格式：CBZ（默认关） -->
    <div class="p3x-block">
      <div class="p3x-row">
        <div class="p3x-label">
          <strong>漫画 CBZ 支持</strong>
          <small>开启后导入 .cbz 显示图片页清单；当前阅读器仅渲染文字，不渲染漫画图片页。</small>
        </div>
        <button class="p3x-switch" type="button" role="switch" :aria-checked="cbzOn" :class="{ on: cbzOn }" @click="toggleCbz"><span></span></button>
      </div>
    </div>

    <!-- ② 书架小组件（默认关） -->
    <div class="p3x-block">
      <div class="p3x-row">
        <div class="p3x-label">
          <strong>桌面书架小组件</strong>
          <small>开启后向系统桌面下发最近 3 本在读（含进度），安卓桌面可添加「心流 · 书架」卡。</small>
        </div>
        <button class="p3x-switch" type="button" role="switch" :aria-checked="shelfWidgetOn" :class="{ on: shelfWidgetOn }" @click="toggleShelfWidget"><span></span></button>
      </div>
    </div>

    <!-- ③ 全局启动锁（默认关） -->
    <LockEditor title="全局启动锁" desc="开启后每次冷启动 App 需输入密码。" :configured="lock.isConfigured('startup')" :hint="lock.getHint('startup')" @setup="(p, h) => lock.setup('startup', p, h)" @change="(o, n, h) => lock.changePassword('startup', o, n, h)" @disable="(p) => lock.disable('startup', p)" />

    <!-- ④ 书架锁（默认关） -->
    <LockEditor title="书架锁" desc="开启后每次进入阅览殿需输入密码。" :configured="lock.isConfigured('shelf')" :hint="lock.getHint('shelf')" @setup="(p, h) => lock.setup('shelf', p, h)" @change="(o, n, h) => lock.changePassword('shelf', o, n, h)" @disable="(p) => lock.disable('shelf', p)" />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useAppLock } from '../modules/app-lock'
import { isExtraFormatsEnabled, setExtraFormatsEnabled } from '../modules/reading/extra-formats'
import { useAppearance } from '../modules/customization/useAppearance'
import LockEditor from './LockEditor.vue'

const lock = useAppLock()
const appearance = useAppearance()

const cbzOn = ref(isExtraFormatsEnabled())
function toggleCbz(): void {
  const next = !cbzOn.value
  setExtraFormatsEnabled(next)
  cbzOn.value = next
}

const shelfWidgetOn = ref(appearance.widgetShelfOn.value)
function toggleShelfWidget(): void {
  const next = !shelfWidgetOn.value
  appearance.setWidgetShelfOn(next)
  shelfWidgetOn.value = next
}
</script>

<style scoped>
.p3x-panel { padding: var(--hf-s-xs) 0; }
.p3x-head { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; }
.p3x-title { font-size: 16px; }
.p3x-sub { font-size: 12px; opacity: .7; }
.p3x-notice { padding: 10px 12px; margin: 0 0 14px; border-radius: 10px; background: rgba(var(--accent-rgb, 150,160,200), .07); font-size: 12px; line-height: 1.6; opacity: .85; }
.p3x-block { padding: 12px 0; border-top: 1px solid rgba(var(--accent-rgb, 150,160,200), .12); }
.p3x-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.p3x-label { display: flex; flex-direction: column; gap: 4px; }
.p3x-label strong { font-size: 14px; }
.p3x-label small { font-size: 12px; opacity: .65; line-height: 1.5; }
.p3x-switch { flex: none; width: 44px; height: 24px; border-radius: 12px; border: 1px solid rgba(var(--accent-rgb,150,160,200),.3); background: rgba(0,0,0,.25); cursor: pointer; position: relative; transition: background .2s; }
.p3x-switch span { position: absolute; top: 2px; left: 2px; width: 18px; height: 18px; border-radius: 50%; background: #98a0b8; transition: transform .2s, background .2s; }
.p3x-switch.on { background: rgba(var(--accent-rgb,150,160,200),.45); }
.p3x-switch.on span { transform: translateX(20px); background: var(--accent, #d9c06a); }
</style>
