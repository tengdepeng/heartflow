<script setup lang="ts">
/**
 * 成长维度开关（第09类反哺 · 宪法第2条「超级自定义」）
 * streak-system 的增强能力中，贴近第09类红线「拒绝 XP/等级/排行/积分」的三项
 * （连续等级体系 / 成就徽章 / 捆绑倍率）由用户在此门控，默认关（fail-closed）；
 * 合规的成长维度（习惯建议/失败分析/习惯捆绑编排）默认开，亦可关。
 * 全本地存储，不联网。
 */
import { useGrowthToggles, type GrowthToggles } from '@/modules/discipline/growth-toggles'

const { toggles, setToggle, resetToggles } = useGrowthToggles()

interface Row {
  key: keyof GrowthToggles
  label: string
  hint: string
  /** 贴近红线的项标出，便于用户知情 */
  risky?: boolean
}

const COMPLIANT: Row[] = [
  { key: 'suggestions', label: '习惯建议', hint: '基于现有习惯推荐可衔接的新习惯' },
  { key: 'failureAnalysis', label: '失败分析', hint: '记录中断原因并按时段/类别复盘' },
  { key: 'bundles', label: '习惯组合', hint: '把多个习惯编为一组，整体完成' },
]

const GATED: Row[] = [
  { key: 'streakLevels', label: '连续等级体系', hint: '按连续天数显示青铜→传说等阶位', risky: true },
  { key: 'badges', label: '成就徽章', hint: '达成条件后解锁徽章（含稀有度）', risky: true },
  { key: 'bonusMultiplier', label: '组合倍率数值', hint: '在习惯组合上显示 x1.5 之类的加成倍数', risky: true },
]
</script>

<template>
  <section class="gsp">
    <header class="hf-panel-head gsp-head">
      <h3 class="hf-panel-title gsp-title">⚙ 成长维度</h3>
      <button type="button" class="gsp-reset" @click="resetToggles">恢复默认</button>
    </header>
    <p class="hf-panel-sub gsp-sub">这些是「抄作业」借来的增强能力。默认只保留不评判的部分；带 ⚠ 的项偏游戏化，由你决定要不要。</p>

    <ul class="gsp-list">
      <li v-for="r in COMPLIANT" :key="r.key" class="gsp-row">
        <label class="gsp-label">
          <input type="checkbox" :checked="toggles[r.key]" @change="setToggle(r.key, ($event.target as HTMLInputElement).checked)" />
          <span class="gsp-name">{{ r.label }}</span>
        </label>
        <p class="gsp-hint">{{ r.hint }}</p>
      </li>
    </ul>

    <p class="gsp-gated-title">⚠ 偏游戏化（默认关闭）</p>
    <ul class="gsp-list">
      <li v-for="r in GATED" :key="r.key" class="gsp-row gsp-row--gated">
        <label class="gsp-label">
          <input type="checkbox" :checked="toggles[r.key]" @change="setToggle(r.key, ($event.target as HTMLInputElement).checked)" />
          <span class="gsp-name">{{ r.label }} <span class="gsp-flag">⚠</span></span>
        </label>
        <p class="gsp-hint">{{ r.hint }}</p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.gsp {
  padding: calc(var(--hf-radius) * 0.8);
  background: var(--hf-surface);
  border: 1px solid var(--hf-border);
  border-radius: calc(var(--hf-radius) * 0.8);
}
.gsp-head { display: flex; align-items: center; justify-content: space-between; }
.gsp-title { margin: 0; font-size: var(--hf-f-base); letter-spacing: 1px; }
.gsp-reset {
  padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); cursor: pointer;
  border: 1px solid var(--hf-border); border-radius: var(--hf-r-pill);
  background: transparent; color: inherit;
}
.gsp-sub { margin: var(--hf-s-xs) 0 var(--hf-s-md); font-size: var(--hf-f-xs); opacity: 0.7; line-height: 1.6; }
.gsp-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.gsp-row { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.gsp-label { display: flex; align-items: center; gap: var(--hf-s-sm); cursor: pointer; }
.gsp-name { font-size: var(--hf-f-sm); }
.gsp-flag { font-size: var(--hf-f-micro); opacity: 0.85; }
.gsp-hint { margin: 0 0 0 var(--hf-s-2xl); font-size: var(--hf-f-xs); opacity: 0.7; }
.gsp-gated-title { margin: var(--hf-s-md) 0 var(--hf-s-sm); font-size: var(--hf-f-xs); opacity: 0.75; letter-spacing: 1px; }
.gsp-row--gated .gsp-name { opacity: 0.85; }
/* 宿主 DisciplineWorkshop 的 .dw-advice 提供硬编码深值 shim（--hf-surface: #1b1b21 /
   --hf-border: #3a3f4d），浅底主题下不翻转 ⇒ 深卡 + 浅底深墨字（实测 1.00:1）。
   该宿主文件正被并发修改，故在本组件内做浅底局部翻转（深底下本段不生效，
   渲染逐字节不变）。 */
[data-bg="light"] .gsp {
  background: var(--bg-card);
  border-color: var(--border-color);
}
</style>
