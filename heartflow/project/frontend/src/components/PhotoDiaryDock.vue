<template>
  <div v-if="diary.entries.value.length || todayCount > 0" class="pd-dock" data-test="pd-dock">
    <button class="pd-dock-thumb" title="今日照片" @click="goAlbum">
      <PhotoTile v-if="todayThumb" class="pd-dock-img" :src="todayThumb" alt="今日照片" />
      <span v-else class="pd-dock-img pd-dock-img-empty">📷</span>
      <span v-if="todayCount" class="pd-dock-badge" data-test="pd-dock-badge">{{ todayCount }}</span>
    </button>
    <div class="pd-dock-actions">
      <button class="pd-btn pd-mini" data-test="pd-dock-capture" @click="capture">✚ 记此刻</button>
      <button class="pd-btn pd-mini" data-test="pd-dock-album" @click="goAlbum">相册</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import PhotoTile from './PhotoTile.vue'
import { usePhotoDiaryBridge } from '../modules/anchor/photo-diary-bridge'
import { requestPhotoCapture } from '../modules/anchor/photo-diary-bridge'

const { diary, todayKey, todayCount } = usePhotoDiaryBridge()
const router = useRouter()

/** 今日首张缩略图（无则空） */
const todayThumb = computed<string>(() => {
  const e = diary.getByDate(todayKey.value)
  if (!e || !e.images.length) return ''
  return e.thumbs[0] || e.images[0] || ''
})

onMounted(() => {
  // 必须主动加载：Dock 常驻每页，首次进入可能还没读过本地数据
  diary.load()
})

function capture() {
  requestPhotoCapture(todayKey.value)
  goAlbum()
}

function goAlbum() {
  router.push({ name: 'anchor' }).catch(() => {})
}
</script>

<style scoped>
/* 极简悬浮单元素（不抢主界面注意力；仅在有照片时出现）。
   ⚠️ B1 修复：原 right/bottom:var(--hf-s-md) 把 Dock 钉在【右下角】，正好压在
   FloatingNavBar 右浮岛（返回/添加/形态键，bottom 排）上；且 z-index 用 --hf-z-raised(=1)
   < 导航栏 --z-floating(=90) ⇒ 三个入口永远被导航栏盖死点不到。
   修复：① 提到 --hf-z-panel(=100) 以上，越过导航栏档；
       ② 改放【底部居中】—— 左右两枚导航浮岛只占左下/右下角，中间整段底边是空档，
          与任一导航按钮都不重叠，既不被挡、也不会反盖导航按钮。 */
.pd-dock {
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  bottom: var(--hf-s-md);
  z-index: var(--hf-z-panel);
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: rgba(20, 18, 16, 0.82);
  backdrop-filter: blur(8px);
}
.pd-dock-thumb {
  position: relative;
  width: calc(var(--hf-s-2xl) * 1.6);
  height: calc(var(--hf-s-2xl) * 1.6);
  padding: 0;
  border: none;
  border-radius: var(--hf-r-pill);
  background: transparent;
  cursor: pointer;
  overflow: hidden;
}
.pd-dock-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.pd-dock-img-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  font-size: var(--hf-f-sm);
}
.pd-dock-badge {
  position: absolute;
  right: 0;
  bottom: 0;
  min-width: var(--hf-s-md);
  padding: 0 var(--hf-s-xxs);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.85);
  color: #1a1712;
  font-size: var(--hf-f-micro);
  line-height: var(--hf-s-md);
  text-align: center;
}
.pd-dock-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding-right: var(--hf-s-xxs);
}

/* ≤1023px：FloatingNavBar 在紧凑/docked 态把两岛整体居中贴底（约 52~60px 高 + clamp(14px,2.4vh,22px) 边距），
   底边中间不再是空档。Dock 的 z-index(100) 高于导航栏(90)，原位不动会反过来盖住导航按钮；
   抬到导航条上方（与 MirrorSelf 的 80px 避让同口径）。 */
@media (max-width: 1023px) {
  .pd-dock {
    bottom: calc(84px + env(safe-area-inset-bottom, 0px));
  }
}
</style>
