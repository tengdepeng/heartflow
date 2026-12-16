<template>
  <div class="sm" data-test="smart-panel">
    <label class="sm-toggle">
      <input type="checkbox" data-test="sm-toggle" :checked="settings.enabled" @change="onToggle" />
      智能相册（条件式筛选视图）
    </label>
    <p v-if="!settings.enabled" class="sm-hint">
      默认关闭。开启后可把当前筛选条件存成智能相册；相册只保存条件，不复制照片，命中结果实时派生。
    </p>

    <div v-else class="sm-body">
      <div class="sm-form">
        <label>
          名称
          <input v-model="newName" type="text" data-test="sm-name" placeholder="如：海边旅行" />
        </label>
        <button
          type="button"
          class="hf-btn pd-mini"
          data-test="sm-save"
          :disabled="!canSave"
          @click="onSave"
        >
          保存当前筛选
        </button>
      </div>

      <div v-if="settings.albums.length" class="sm-albums">
        <div v-for="album in settings.albums" :key="album.id" class="sm-album" data-test="sm-album">
          <strong>{{ album.name }}</strong>
          <span class="sm-count" :data-test="`sm-count-${album.id}`">{{ hitsOf(album.filter) }} 天</span>
          <button
            type="button"
            class="hf-btn pd-mini"
            :data-test="`sm-apply-${album.id}`"
            @click="onApply(album.filter)"
          >
            应用
          </button>
          <button
            type="button"
            class="hf-btn pd-mini pd-ghost"
            :data-test="`sm-delete-${album.id}`"
            @click="onDelete(album.id)"
          >
            删除
          </button>
        </div>
      </div>
      <p v-else class="sm-hint" data-test="sm-empty">
        还没有智能相册。先在筛选栏设置条件，再输入名称保存。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import { isPhotoFilterEmpty, type IPhotoFilter } from '../modules/anchor/photo-diary-analytics'
import {
  deleteSmartAlbum,
  loadSmartAlbums,
  saveSmartAlbum,
  setSmartAlbumsEnabled,
  smartHits,
  type SmartAlbumsData,
} from '../modules/anchor/photo-smart-albums'

const props = defineProps<{
  filter: IPhotoFilter
  entries: PhotoEntry[]
}>()

const emit = defineEmits<{
  (e: 'apply', filter: IPhotoFilter): void
}>()

const settings = ref<SmartAlbumsData>(loadSmartAlbums())
const newName = ref('')
const canSave = computed(() => !!newName.value.trim() && !isPhotoFilterEmpty(props.filter))

function onToggle(e: Event): void {
  settings.value = setSmartAlbumsEnabled((e.target as HTMLInputElement).checked)
}

function onSave(): void {
  if (!canSave.value) return
  settings.value = saveSmartAlbum(newName.value, props.filter)
  newName.value = ''
}

function hitsOf(filter: IPhotoFilter): number {
  return smartHits(props.entries, filter)
}

/** 深拷贝后 emit：避免父组件 reactive 与 KV 里的 filter 对象共享引用 */
function onApply(filter: IPhotoFilter): void {
  emit('apply', JSON.parse(JSON.stringify(filter)) as IPhotoFilter)
}

function onDelete(id: string): void {
  settings.value = deleteSmartAlbum(id)
}
</script>

<style scoped>
.sm { margin-top: 14px; }
.sm-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.sm-toggle input { accent-color: var(--accent, #7dd3c0); }
.sm-hint { margin: 6px 0 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.sm-body { margin-top: 10px; }
.sm-form { display: inline-flex; align-items: end; gap: 8px; flex-wrap: wrap; }
.sm-form label { display: inline-flex; flex-direction: column; gap: 4px; font-size: 0.72rem; color: var(--text-secondary, #8b8d9a); }
.sm-form input {
  min-width: 160px;
  padding: 4px 6px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.3));
  border-radius: 6px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.06));
  color: var(--text-primary, inherit);
  font-size: 0.76rem;
}
.sm-albums { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; margin-top: 14px; }
.sm-album {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 10px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.24));
  border-radius: 10px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.05));
}
.sm-album strong { font-size: 0.82rem; }
.sm-count { font-size: 0.7rem; color: var(--text-secondary, #8b8d9a); }
</style>
