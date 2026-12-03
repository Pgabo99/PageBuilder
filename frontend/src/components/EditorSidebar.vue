<script setup lang="ts">
import { useId } from 'vue'

import AppCollapse from '@/components/AppCollapse.vue'
import AppIcon from '@/components/AppIcon.vue'
import ComponentPicker from '@/components/ComponentPicker.vue'
import type { ComponentType, Page } from '@/types/content'
import { componentTypes } from '@/utils/components'

// A vizuális mód összecsukható oldalsávja: a webhely oldalai (hivatkozások, a mentetlen módosítás védelme az
// útvonal-őrökben van) és a hozzáadható komponensek (a lista végére). Keskeny képernyőn alapból összecsukott.
defineProps<{
  pages: readonly Pick<Page, 'id' | 'title'>[]
  currentId: number
  disabled?: Partial<Record<ComponentType, string>>
}>()

defineEmits<{ add: [type: ComponentType]; dragstart: [type: ComponentType]; dragend: [] }>()

const uid = useId()
// A nyitott állapot a nézetben él: az oldalváltás újratöltése nem állítja vissza.
const open = defineModel<boolean>('open', { default: true })
</script>

<template>
  <aside class="editor-sidebar" aria-label="Oldalak és elemek">
    <button
      class="editor-sidebar__toggle"
      type="button"
      :aria-expanded="open"
      :aria-controls="`${uid}-body`"
      @click="open = !open"
    >
      <AppIcon class="editor-sidebar__chevron" name="chevron-down" kind="ui" />
      <strong>Oldalak és elemek</strong>
    </button>
    <AppCollapse :id="`${uid}-body`" :open="open">
      <div class="editor-sidebar__body">
        <section :aria-labelledby="`${uid}-pages`">
          <h2 :id="`${uid}-pages`" class="editor-sidebar__heading">Oldalak</h2>
          <ul class="editor-sidebar__pages">
            <li v-for="item in pages" :key="item.id">
              <RouterLink
                :to="{ name: 'page-edit', params: { id: item.id } }"
                :aria-current="item.id === currentId ? 'page' : undefined"
                class="editor-sidebar__page"
              >
                {{ item.title }}
              </RouterLink>
            </li>
          </ul>
        </section>
        <section :aria-labelledby="`${uid}-add`">
          <h2 :id="`${uid}-add`" class="editor-sidebar__heading">Elem hozzáadása</h2>
          <ComponentPicker
            inline
            draggable
            :types="componentTypes"
            :disabled="disabled"
            @select="$emit('add', $event)"
            @dragstart="$emit('dragstart', $event)"
            @dragend="$emit('dragend')"
          />
        </section>
      </div>
    </AppCollapse>
  </aside>
</template>

<style scoped>
.editor-sidebar {
  align-self: start;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.editor-sidebar__toggle {
  display: flex;
  width: 100%;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-3);
  font: inherit;
  color: inherit;
  text-align: left;
  background: none;
  border: 0;
  cursor: pointer;
}

.editor-sidebar__chevron {
  transition: transform var(--motion-normal) var(--ease);
}

.editor-sidebar__toggle[aria-expanded='false'] .editor-sidebar__chevron {
  transform: rotate(-90deg);
}

.editor-sidebar__body {
  display: grid;
  gap: var(--space-4);
  padding: 0 var(--space-3) var(--space-3);
}

.editor-sidebar__heading {
  margin: 0 0 var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.editor-sidebar__pages {
  display: grid;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.editor-sidebar__page {
  display: block;
  padding: var(--space-2) var(--space-3);
  color: var(--color-text);
  text-decoration: none;
  border-radius: var(--radius);
}

.editor-sidebar__page:hover {
  background: var(--state-hover);
}

.editor-sidebar__page[aria-current='page'] {
  font-weight: var(--weight-semibold);
  color: var(--color-primary);
  background: var(--state-hover);
}
</style>
