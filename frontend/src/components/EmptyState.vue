<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue'

// Üres lista/oldal egységes megjelenítése: ikon, cím, rövid leírás; az alapértelmezett slot a fő művelet.
withDefaults(
  defineProps<{ title: string; description?: string; icon?: string; iconKind?: 'type' | 'ui' }>(),
  { icon: 'info' },
)
</script>

<template>
  <div class="empty-state">
    <span class="empty-state__icon" aria-hidden="true"
      ><AppIcon :name="icon" :kind="iconKind"
    /></span>
    <h2 class="empty-state__title">{{ title }}</h2>
    <p v-if="description" class="empty-state__text">{{ description }}</p>
    <div v-if="$slots.default" class="empty-state__action"><slot /></div>
  </div>
</template>

<style scoped>
.empty-state {
  display: grid;
  justify-items: center;
  gap: var(--space-2);
  padding: var(--space-8) var(--space-4);
  text-align: center;
  background: var(--color-surface);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-lg);
}

.empty-state__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  color: var(--color-primary);
  background: var(--color-primary-soft);
  border-radius: var(--radius-lg);
}

.empty-state__icon :deep(.icon) {
  width: var(--icon-lg);
  height: var(--icon-lg);
}

.empty-state__title {
  margin: var(--space-2) 0 0;
  font-size: var(--text-lg);
}

.empty-state__text {
  max-width: 36ch;
  margin: 0;
  color: var(--color-muted);
}

.empty-state__action {
  margin-top: var(--space-3);
}
</style>
