<script setup lang="ts">
/**
 * 迹 · 总开关面板（超级自定义区，宪法第二条）
 * 一个总闸控制三件打散的能力，各自也有细粒度开关。
 */
import { useTraceMode } from '../modules/trace/use-trace-mode'
import { useStoryBundle } from '../modules/story-bundle/use-story-bundle'
import { useCaptureQueue } from '../modules/capture-queue/use-capture-queue'

const trace = useTraceMode()
const story = useStoryBundle()
const capture = useCaptureQueue()
</script>

<template>
  <section class="trace-mode-panel">
    <div class="tmp-head">
      <div class="tmp-seal" aria-hidden="true">迹</div>
      <div class="tmp-titles">
        <h3>迹 · 自我演化记忆</h3>
        <p>把散落的片段连成故事，在回望里看见变化。全部本地、默认关闭。</p>
      </div>
      <label class="tmp-toggle">
        <input type="checkbox" :checked="trace.enabled.value" @change="trace.setEnabled(($event.target as HTMLInputElement).checked)" />
        <span>启用</span>
      </label>
    </div>

    <div v-if="trace.enabled.value" class="tmp-items">
      <label class="tmp-item">
        <input type="checkbox" :checked="story.enabled.value" @change="story.setEnabled(($event.target as HTMLInputElement).checked)" />
        <span class="tmp-item-name">故事束</span>
        <span class="tmp-item-hint">在「逐日心锚」把照片编成软集合，删束不删照片</span>
      </label>
      <label class="tmp-item">
        <input type="checkbox" :checked="capture.enabled.value" @change="capture.setEnabled(($event.target as HTMLInputElement).checked)" />
        <span class="tmp-item-name">候捕栏</span>
        <span class="tmp-item-hint">素材先入候选，由你决定入库或丢弃</span>
      </label>
      <div class="tmp-item tmp-item--static">
        <span class="tmp-item-name">同期回望</span>
        <span class="tmp-item-hint">在「时间线枢纽」按同月日回看自己的记忆，随总闸开启</span>
      </div>
    </div>
    <p v-else class="tmp-off">关闭时三处均无痕介入，现有房间一个像素不变。</p>
  </section>
</template>

<style scoped>
.trace-mode-panel { margin: var(--hf-s-lg, 20px) 0; padding: var(--hf-s-lg); border: 1px solid var(--hf-line, var(--border)); border-radius: var(--hf-r-md); background: var(--hf-surface-1, var(--card)); color: var(--foreground); }
.tmp-head { display: flex; align-items: center; gap: 12px; }
.tmp-seal { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 1px solid var(--accent); border-radius: 6px; color: var(--accent); font-family: var(--font-serif); font-size: 16px; flex: 0 0 auto; }
.tmp-titles { flex: 1; min-width: 0; }
.tmp-titles h3 { margin: 0; font-size: 14px; font-weight: 500; }
.tmp-titles p { margin: 3px 0 0; font-size: 12px; color: var(--muted-foreground); }
.tmp-toggle { display: flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; }
.tmp-items { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--border); }
.tmp-item { display: grid; grid-template-columns: auto 72px 1fr; align-items: center; gap: 10px; font-size: 12px; cursor: pointer; }
.tmp-item--static { cursor: default; }
.tmp-item-name { font-weight: 500; }
.tmp-item-hint { color: var(--muted-foreground); min-width: 0; }
.tmp-off { margin: 12px 0 0; font-size: 12px; color: var(--muted-foreground); }
@media (max-width: 520px) { .tmp-head { flex-wrap: wrap; } .tmp-item { grid-template-columns: auto 1fr; } .tmp-item-hint { grid-column: 2; } }
</style>
