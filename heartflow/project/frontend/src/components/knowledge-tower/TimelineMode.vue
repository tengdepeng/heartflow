<template>
    <!-- 时间线模式 -->
    <div data-enter class="kt-panel">
      <div v-for="(group,gid) in timelineGroups" :key="gid" class="kt-timeline-group">
        <span class="kt-tl-date">{{group.label}}</span>
        <div v-for="n in group.items" :key="n.id" class="kt-tl-item" role="button" tabindex="0" @click="openEdit(n)" @keydown.enter.prevent="openEdit(n)" @keydown.space.prevent="openEdit(n)">
          <span class="kt-tl-cat">{{catIcon(n.cat)}}</span><span>{{n.title}}</span>
        </div>
      </div>
    </div>
</template>
<script setup lang="ts">
import { useKtUi } from '../../modules/knowledge/useKnowledgeTowerUi'
const {
  timelineGroups,
  openEdit,
  catIcon,
} = useKtUi()
</script>
<!-- knowledge-shared.css 由 KnowledgeTower.vue 全局 import 一次，此处不再 scoped 重复编译。 -->
