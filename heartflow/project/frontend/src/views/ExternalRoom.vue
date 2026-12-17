<script setup lang="ts">
// ============================================================
// 外链房（/external）· 外部链接与能力接入
//
// 六个分区：AI 模型与接口 / 技能 / 云同步 / 写作提示词 / 榜单通道 / WebDAV 备份（主动·默认关）。
// 「AI 模型与接口」「技能」「写作提示词」「云同步」「榜单通道」均已做实；
// 写作提示词为用户模板 CRUD + 实时预览，云同步为口令加密快照 + 本地目录直写（零后端），
// 榜单通道为外部数据源接入位（宪法禁排行 UI：仅接入、不呈现名次，默认关闭、启用需出口闸同意），
// 技能为能力登记面板（种子自镜我意图 intents.ts + 顾问调令 commandIntent.ts，外部技能出网经出口闸）。
//
// 宪法第 1 条（本地私有）：所有外部调用经 engine/ai/external-gate 出口闸，
// 未显式同意一律拦截。房间顶部常驻显示闸门状态，让用户随时知情。
// ============================================================
import { ref } from 'vue'
import { storage } from '../engine/storage'
import { useExternalAIConsent } from '../engine/ai/external-gate'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import AIModelSettings from '../components/external-room/AIModelSettings.vue'
import PromptTemplates from '../components/external-room/PromptTemplates.vue'
import CloudSync from '../components/external-room/CloudSync.vue'
import RankChannel from '../components/external-room/RankChannel.vue'
import SkillChannel from '../components/external-room/SkillChannel.vue'
import WebDavBackupPanel from '../components/external-room/WebDavBackupPanel.vue'

type SectionId = 'ai' | 'skill' | 'sync' | 'prompt' | 'rank' | 'webdav'

const TAB_KEY = 'external:tab'
const VALID: SectionId[] = ['ai', 'skill', 'sync', 'prompt', 'rank', 'webdav']
const stored = storage.getKV<string>(TAB_KEY, 'ai')
const active = ref<SectionId>((VALID as string[]).includes(stored) ? (stored as SectionId) : 'ai')

function select(id: SectionId): void {
  active.value = id
  storage.setKV(TAB_KEY, id)
}

const SECTIONS: ReadonlyArray<{ id: SectionId; label: string; ready: boolean }> = [
  { id: 'ai', label: 'AI 模型与接口', ready: true },
  { id: 'skill', label: '技能 Skill', ready: true },
  { id: 'sync', label: '同步盘（本地快照）', ready: true },
  { id: 'prompt', label: '写作提示词', ready: true },
  { id: 'rank', label: '榜单通道', ready: true },
  { id: 'webdav', label: 'WebDAV 备份（主动·默认关）', ready: true },
]

const externalConsented = useExternalAIConsent()

// 入场动画：.view-entrance 的 [data-enter] 子元素默认 opacity:0（animations.css），
// 必须由本 composable 挂上 enter-to 才会转终态。漏掉它整房永久不可见。
const { entranceRef, entranceClass } = useViewEntrance()
</script>

<template>
  <div ref="entranceRef" :class="entranceClass" class="view-entrance external-room">
    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 副标题 / 眉标） -->
    <RoomLayout
      title="外链房"
      kicker="外部链接房 · 能力接入"
      subtitle="连向外部的一切都收在这里。默认不外发一个字节——需要出网的调用都要你点头。"
      :ornament="true"
      data-enter
    >
      <!-- 出口闸状态常驻展示（原 header-section 内的 gate-banner 上提到 RoomHeader 的 #meta 子头位） -->
      <template #meta>
        <div class="gate-banner" :class="externalConsented ? 'is-open' : 'is-closed'">
          <span class="gate-dot"></span>
          <span class="gate-text">
            出口闸：{{ externalConsented ? '已允许远程 AI 端点' : '仅本地端点放行（默认）' }}
          </span>
        </div>
      </template>

      <div data-enter class="tab-row" role="tablist">
        <button
          v-for="s in SECTIONS"
          :key="s.id"
          class="tab"
          :class="{ 'is-on': active === s.id }"
          role="tab"
          :aria-selected="active === s.id"
          @click="select(s.id)"
        >
          {{ s.label }}
          <span v-if="!s.ready" class="tab-dot" title="待建"></span>
        </button>
      </div>

      <div data-enter class="panel">
        <AIModelSettings v-if="active === 'ai'" />
        <SkillChannel v-else-if="active === 'skill'" />
        <CloudSync v-else-if="active === 'sync'" />
        <PromptTemplates v-else-if="active === 'prompt'" />
        <RankChannel v-else-if="active === 'rank'" />
        <WebDavBackupPanel v-else-if="active === 'webdav'" />
      </div>
    </RoomLayout>
  </div>
</template>

<style scoped>
.external-room {
  max-width: 900px;
  margin: 0 auto;
  min-height: 100%;
  padding: 0;
  color: var(--text-primary);
}

.gate-banner {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-2);
}
.gate-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
}
.gate-banner.is-closed .gate-dot {
  background: #7fd0bb;
}
.gate-banner.is-open .gate-dot {
  background: #e0a06a;
}
.gate-text {
  opacity: 0.75;
}

.tab-row {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin: var(--hf-s-2xl) 0 var(--hf-s-lg);
}
.tab {
  position: relative;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  color: var(--text-primary);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  transition: border-color var(--hf-motion-md) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base);
}
.tab:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
}
.tab.is-on {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.12);
}
.tab-dot {
  display: inline-block;
  width: 5px;
  height: 5px;
  margin-left: var(--hf-s-xs);
  border-radius: 50%;
  background: rgba(var(--hf-white-rgb), 0.35);
  vertical-align: middle;
}

.panel {
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--hf-overlay-white-4);
}
</style>
