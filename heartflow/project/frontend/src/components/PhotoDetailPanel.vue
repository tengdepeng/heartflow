<template>
  <aside class="pd-detail" data-test="pd-detail" @click.stop>
    <div class="pd-detail-head">
      <p class="pd-detail-title">照片详情</p>
      <button class="pd-detail-close" data-test="pd-detail-close" @click="emit('close')" aria-label="关闭照片详情"><UiIcon name="close" /></button>
    </div>

    <!-- 尺寸需运行时解码，加载前占位，解码失败/无法解码显「未知」 -->
    <div class="pd-detail-preview">
      <img :src="image" class="pd-detail-img" alt="照片详情预览" />
    </div>

    <dl class="pd-detail-list">
      <div class="pd-detail-row" data-test="pd-detail-date">
        <dt>归属日期</dt>
        <dd>{{ date }}</dd>
      </div>
      <div class="pd-detail-row" data-test="pd-detail-created">
        <dt>添加时间</dt>
        <dd>{{ createdText }}</dd>
      </div>
      <div class="pd-detail-row" data-test="pd-detail-format">
        <dt>格式</dt>
        <dd>{{ format }}</dd>
      </div>
      <div class="pd-detail-row" data-test="pd-detail-bytes">
        <dt>体积</dt>
        <dd>{{ bytesText }}</dd>
      </div>
      <div class="pd-detail-row" data-test="pd-detail-dims">
        <dt>尺寸</dt>
        <dd>{{ dimsText }}</dd>
      </div>
      <div class="pd-detail-row" data-test="pd-detail-edits">
        <dt>编辑态</dt>
        <dd>{{ editText }}</dd>
      </div>
      <div class="pd-detail-row" data-test="pd-detail-fav">
        <dt>收藏</dt>
        <dd>{{ favorite ? '★ 已收藏' : '☆ 未收藏' }}</dd>
      </div>
      <div class="pd-detail-row" data-test="pd-detail-album">
        <dt>相册</dt>
        <dd>{{ albumName || '未归入相册' }}</dd>
      </div>
      <div v-if="caption" class="pd-detail-row" data-test="pd-detail-caption">
        <dt>说明</dt>
        <dd>{{ caption }}</dd>
      </div>
      <div class="pd-detail-row" data-test="pd-detail-tags">
        <dt>标签</dt>
        <dd>
          <template v-if="tags.length">
            <span v-for="t in tags" :key="t" class="pd-detail-tag">{{ t }}</span>
          </template>
          <span v-else class="pd-detail-muted">—</span>
        </dd>
      </div>
    </dl>
  </aside>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { formatPhotoBytes } from '../modules/anchor/photo-diary-analytics'
import type { IPhotoImageEdit } from '../modules/anchor/photo-diary'

const props = defineProps<{
  image: string
  date: string
  createdAt: string
  format: string
  bytes: number
  edits: IPhotoImageEdit | null
  tags: string[]
  albumName: string | null
  caption: string
  favorite: boolean
}>()

const emit = defineEmits<{ (e: 'close'): void }>()

/** 尺寸（宽×高）：运行时解码 dataURL；解码失败/拿不到有效尺寸 ⇒ null（UI 显示「解码中…」而非假数值） */
const dims = ref<[number, number] | null>(null)

function decodeDims(src: string) {
  if (!src) {
    dims.value = null
    return
  }
  try {
    const img = new Image()
    img.onload = () => {
      // ⚠️ 守卫：happy-dom / 损坏图会带 naturalWidth=0 触发 onload，
      //    不守卫会渲染假数值「0 × 0 px」（QA D1）
      dims.value =
        img.naturalWidth > 0 && img.naturalHeight > 0 ? [img.naturalWidth, img.naturalHeight] : null
    }
    img.onerror = () => {
      dims.value = null
    }
    img.src = src
  } catch {
    dims.value = null
  }
}
// ⚠️ 切图必须重新解码：父组件传 images[viewer.index]，抽屉开着点「下一张」时
//    其余字段随 props 更新，唯独尺寸会停在上一张（QA D2）
onMounted(() => decodeDims(props.image))
watch(() => props.image, (src) => decodeDims(src))

const createdText = computed(() => {
  const d = new Date(props.createdAt)
  if (Number.isNaN(d.getTime())) return props.createdAt || '—'
  return d.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
})

const bytesText = computed(() => formatPhotoBytes(props.bytes))

const dimsText = computed(() => {
  if (!dims.value) return '解码中…'
  return `${dims.value[0]} × ${dims.value[1]} px`
})

const editText = computed(() => {
  const e = props.edits
  if (!e) return '原图未编辑'
  const parts: string[] = []
  if (e.rotateTurns) parts.push(`旋转 ${e.rotateTurns * 90}°`)
  if (e.flipped) parts.push('已水平翻转')
  if (e.filter && e.filter !== 'none') parts.push(`滤镜：${e.filter}`)
  return parts.length ? parts.join(' · ') : '原图未编辑'
})
</script>

<style scoped>
.pd-detail {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(380px, 92vw);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  background: rgba(20, 18, 15, 0.92);
  backdrop-filter: blur(8px);
  border-left: 1px solid var(--hf-overlay-white-6);
  overflow-y: auto;
  z-index: calc(var(--hf-z-local) - 5);
}
/* 窄屏（≤640px）：并排布局会把查看器内容区压成 40px 残条 ⇒ 抽屉全屏接管。
   配套：PhotoDiaryPanel.vue 同步取消 .pd-viewer.has-detail 的 padding-right。 */
@media (max-width: 640px) {
  .pd-detail {
    width: 100%;
    border-left: none;
    background: rgba(20, 18, 15, 0.98);
  }
}
.pd-detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.pd-detail-title {
  margin: 0;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
}
.pd-detail-close {
  border: none;
  background: var(--hf-overlay-white-6);
  color: var(--hf-text, var(--hf-white));
  border-radius: var(--hf-r-badge);
  width: var(--hf-s-xl);
  height: var(--hf-s-xl);
  cursor: pointer;
}
.pd-detail-preview {
  display: flex;
  justify-content: center;
  background: var(--hf-overlay-black-9);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs);
}
.pd-detail-img {
  max-width: 100%;
  max-height: 220px;
  object-fit: contain;
  border-radius: var(--hf-r-xs);
}
.pd-detail-list {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pd-detail-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding-bottom: var(--hf-s-xxs);
  border-bottom: 1px solid var(--hf-overlay-white-4);
}
.pd-detail-row dt {
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #9a958e);
  flex-shrink: 0;
}
.pd-detail-row dd {
  margin: 0;
  font-size: var(--hf-f-sm);
  text-align: right;
  word-break: break-all;
}
.pd-detail-muted {
  color: var(--hf-text-muted, #9a958e);
}
.pd-detail-tag {
  display: inline-block;
  margin-left: var(--hf-s-xxs);
  padding: 1px var(--hf-s-xs);
  background: rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-badge);
  font-size: var(--hf-f-xs);
}
</style>
