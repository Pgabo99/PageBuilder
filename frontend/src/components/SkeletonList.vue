<script setup lang="ts">
import { toRef } from 'vue'

import { useDelayedFlag } from '@/composables/useDelayedFlag'

// Lista-váz betöltés közben. A szöveges állapot azonnal jelen van a képernyőolvasónak, a váz
// csak rövid késleltetés után jelenik meg (a #207 jelzőjével azonos szabály: nincs villogás).
const props = withDefaults(
  defineProps<{ loading: boolean; rows?: number; cards?: boolean; label?: string }>(),
  { rows: 3, cards: false, label: 'Betöltés…' },
)

const visible = useDelayedFlag(toRef(props, 'loading'))
</script>

<template>
  <div v-if="loading" role="status">
    <span class="sr-only">{{ label }}</span>
    <ul v-if="visible" class="skeleton" :class="{ 'skeleton--cards': cards }" aria-hidden="true">
      <li v-for="row in rows" :key="row" class="skeleton__row">
        <span class="skeleton__bar skeleton__bar--title" />
        <span class="skeleton__bar" />
      </li>
    </ul>
  </div>
</template>

<style scoped>
.skeleton {
  display: grid;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.skeleton--cards {
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
}

.skeleton__row {
  display: grid;
  gap: var(--space-2);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.skeleton__bar {
  display: block;
  width: 60%;
  height: 0.75rem;
  background: var(--color-border);
  border-radius: var(--radius-full);
  animation: skeleton-pulse 1.4s ease-in-out infinite;
}

.skeleton__bar--title {
  width: 40%;
  height: 1rem;
}

@keyframes skeleton-pulse {
  50% {
    opacity: 0.45;
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton__bar {
    animation: none;
  }
}
</style>
