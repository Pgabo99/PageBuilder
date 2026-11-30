<script setup lang="ts">
import AppLoader from '@/components/AppLoader.vue'
import EmptyState from '@/components/EmptyState.vue'
import SkeletonList from '@/components/SkeletonList.vue'

// Betöltés / hiba / üres lista egységes megjelenítése; az alapértelmezett slot a tartalom.
// `skeleton` megadásakor a betöltést lista-váz jelzi (ahol az elrendezés ismert), egyébként a közös jelző;
// az üres állapot `EmptyState`, a fő művelet az `empty-action` slotban.
defineProps<{
  loading: boolean
  error: string | null
  empty: boolean
  emptyTitle: string
  emptyText?: string
  emptyIcon?: string
  emptyIconKind?: 'type' | 'ui'
  skeleton?: 'list' | 'cards'
}>()

defineEmits<{ retry: [] }>()
</script>

<template>
  <SkeletonList v-if="loading && skeleton" loading :cards="skeleton === 'cards'" />
  <AppLoader v-else-if="loading" loading />
  <div v-else-if="error" class="alert" role="alert">
    {{ error }}
    <button class="btn btn--secondary" type="button" @click="$emit('retry')">Újra</button>
  </div>
  <EmptyState
    v-else-if="empty"
    :title="emptyTitle"
    :description="emptyText"
    :icon="emptyIcon"
    :icon-kind="emptyIconKind"
  >
    <template v-if="$slots['empty-action']" #default><slot name="empty-action" /></template>
  </EmptyState>
  <slot v-else />
</template>
