<template>
  <section class="rsp" data-hf-clause="1" data-test="reward-shop-panel">
    <header class="rsp-head">
      <div>
        <h3 class="rsp-title">🎁 自选奖励</h3>
        <p class="rsp-sub">用累计成长值兑换自己设定的奖励 · 纯本地、无排行、无惩罚</p>
      </div>
      <label class="rsp-toggle">
        <input
          type="checkbox"
          data-test="rsp-enable"
          :checked="shop.enabled.value"
          @change="shop.setEnabled(($event.target as HTMLInputElement).checked)"
        />
        <span>开启</span>
      </label>
    </header>

    <div v-if="shop.enabled.value" class="rsp-body">
      <p class="rsp-points" data-test="rsp-points">
        累计成长值 <b>{{ totalPoints }}</b> · 已兑换 <b>{{ shop.spent.value }}</b> · 可用 <b>{{ available }}</b>
      </p>

      <form class="rsp-form" @submit.prevent="addItem">
        <input v-model="title" class="rsp-input" data-test="rsp-title" placeholder="想给自己的奖励（如：泡一壶茶）" />
        <input
          v-model.number="cost"
          class="rsp-input rsp-cost"
          data-test="rsp-cost"
          type="number"
          min="1"
          max="100000"
          aria-label="所需成长值"
        />
        <button type="button" class="hf-btn hf-btn--sm" data-test="rsp-add" :disabled="!title.trim()" @click="addItem">添加</button>
      </form>

      <p v-if="shop.items.value.length === 0" class="rsp-empty">
        还没有自设奖励。添加一项，达到成长值后随时兑换。
      </p>
      <ul v-else class="rsp-list">
        <li v-for="item in shop.items.value" :key="item.id" class="rsp-item" :data-test="`rsp-item-${item.id}`">
          <div class="rsp-item-main">
            <span class="rsp-item-title">{{ item.title }}</span>
            <span class="rsp-item-meta">需 {{ item.cost }} 成长值 · 已兑换 {{ item.redeemedAt.length }} 次</span>
          </div>
          <div class="rsp-item-actions">
            <button
              type="button"
              class="hf-btn hf-btn--sm"
              :data-test="`rsp-redeem-${item.id}`"
              :disabled="available < item.cost"
              @click="onRedeem(item.id)"
            >
              兑换
            </button>
            <button type="button" class="rsp-del" :data-test="`rsp-del-${item.id}`" @click="shop.remove(item.id)">删除</button>
          </div>
        </li>
      </ul>

      <p v-if="notice" class="rsp-notice" data-test="rsp-notice" role="status">{{ notice }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDisciplineWorkshop } from '../modules/discipline'
import { availableRewardPoints, useRewardShop } from '../modules/discipline/reward-shop'

const shop = useRewardShop()
const workshop = useDisciplineWorkshop()
const title = ref('')
const cost = ref(10)
const notice = ref('')

const totalPoints = computed(() => workshop.getHabitStats().totalPoints)
const available = computed(() => availableRewardPoints(totalPoints.value, shop.spent.value))

function addItem() {
  if (!title.value.trim()) return
  shop.add(title.value, cost.value)
  title.value = ''
  cost.value = 10
  notice.value = '已添加一项自选奖励'
}

function onRedeem(id: string) {
  const res = shop.redeem(id, totalPoints.value)
  notice.value = res.message
}
</script>

<style scoped>
.rsp {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: var(--bg-card);
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.rsp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
}
.rsp-title { margin: 0; font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); }
.rsp-sub { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rsp-toggle { display: inline-flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); cursor: pointer; }
.rsp-toggle input { accent-color: rgb(var(--accent-rgb)); }
.rsp-body { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.rsp-points { margin: 0; font-size: var(--hf-f-xs); color: var(--accent-text); }
.rsp-form { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.rsp-input {
  flex: 1 1 160px;
  min-width: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-xs);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}
.rsp-cost { flex: 0 0 88px; }
.rsp-empty { margin: 0; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rsp-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.rsp-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.05);
  flex-wrap: wrap;
}
.rsp-item-main { display: flex; flex-direction: column; gap: 2px; }
.rsp-item-title { font-size: var(--hf-f-sm); }
.rsp-item-meta { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rsp-item-actions { display: inline-flex; align-items: center; gap: var(--hf-s-xs); }
.rsp-del {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.rsp-notice { margin: 0; font-size: var(--hf-f-xs); color: var(--accent-text); }
</style>
