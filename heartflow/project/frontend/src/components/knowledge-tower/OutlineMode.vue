<template>
    <!-- 大纲模式 -->
    <div data-enter class="kt-panel">
      <div v-for="cat in categories" :key="cat.key" class="kt-outline-section">
        <h4>{{cat.icon}} {{cat.label}} ({{nodesByCat(cat.key).length}})</h4>
        <div v-for="n in nodesByCat(cat.key)" :key="n.id" class="kt-outline-item" role="button" tabindex="0" @click="openEdit(n)" @keydown.enter.prevent="openEdit(n)" @keydown.space.prevent="openEdit(n)">
          <span class="kt-oi-dot"/><span>{{n.title}}</span><span class="kt-oi-desc" v-if="n.desc"> — {{n.desc.slice(0,40)}}</span>
        </div>
      </div>
    </div>
</template>
<script setup lang="ts">
import { useKtUi } from '../../modules/knowledge/useKnowledgeTowerUi'
const {
  categories,
  nodesByCat,
  openEdit,
} = useKtUi()
</script>
<!-- knowledge-shared.css 由 KnowledgeTower.vue 全局 import 一次，此处不再 scoped 重复编译。 -->
