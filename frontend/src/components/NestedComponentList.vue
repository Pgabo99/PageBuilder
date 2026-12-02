<script setup lang="ts">
import { defineAsyncComponent } from 'vue'

import ComponentPicker from '@/components/ComponentPicker.vue'
import { useEditorContext } from '@/composables/useEditorContext'
import type { ComponentType, PageComponent } from '@/types/content'
import {
  cloneComponent,
  createComponent,
  moveItem,
  type ComponentTypeInfo,
  type PageTarget,
} from '@/utils/components'

// Beágyazott komponensek listája (oszlopban vagy accordion részben): szerkesztés, fel/le mozgatás, másolás, törlés
// és hozzáadás a megadott típusokból, legfeljebb `max` elemig. A beágyazott szerkesztő a közös `ComponentEditor`;
// körkörös import miatt késleltetve töltődik be. A hibák kulcsa `<index>.<mező>`.
const ComponentEditor = defineAsyncComponent(() => import('@/components/ComponentEditor.vue'))

const props = defineProps<{
  errors: Record<string, string[]>
  /** A tartalmazó komponens azonosítója: az aktív elem újabb kattintásakor ez marad aktív. */
  parentId: string
  types: readonly ComponentTypeInfo[]
  max: number
  emptyText: string
  targets?: PageTarget[]
  /** A többi oszlop, ahová az elem áthelyezhető (csak oszlopban). */
  moveTargets?: { id: string; label: string; disabled: boolean }[]
}>()

const emit = defineEmits<{ move: [index: number, target: string] }>()

const items = defineModel<PageComponent[]>({ required: true })
const editor = useEditorContext()

function addItem(type: ComponentType): void {
  const item = createComponent(type)
  items.value = [...items.value, item]
  editor.activate(item.id, true)
}

function duplicateItem(index: number): void {
  const copy = cloneComponent(items.value[index]!)
  items.value = [...items.value.slice(0, index + 1), copy, ...items.value.slice(index + 1)]
  editor.activate(copy.id, true)
}

function removeItem(index: number): void {
  const item = items.value[index]!
  if (item.id === editor.activeId.value) editor.toggle(item.id, props.parentId)
  items.value = items.value.filter((_, i) => i !== index)
}

function itemErrors(index: number): Record<string, string[]> {
  const prefix = `${index}.`
  return Object.fromEntries(
    Object.entries(props.errors)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => [key.slice(prefix.length), value]),
  )
}

const full = (): boolean => items.value.length >= props.max
const disabled = (): Partial<Record<ComponentType, string>> | undefined =>
  full()
    ? Object.fromEntries(props.types.map((t) => [t.type, `Legfeljebb ${props.max} elem lehet.`]))
    : undefined
</script>

<template>
  <div class="nested-list">
    <p v-if="items.length === 0" class="muted">{{ emptyText }}</p>
    <ul v-else class="nested-list__list">
      <li v-for="(item, index) in items" :key="item.id">
        <ComponentEditor
          :model-value="item"
          nested
          :errors="itemErrors(index)"
          :first="index === 0"
          :last="index === items.length - 1"
          :active="item.id === editor.activeId.value"
          :targets="targets"
          :move-targets="moveTargets"
          @move="emit('move', index, $event)"
          @update:model-value="
            items = items.map((c, i) => (i === index ? ($event as PageComponent) : c))
          "
          @toggle="editor.toggle(item.id, parentId)"
          @up="items = moveItem(items, index, index - 1)"
          @down="items = moveItem(items, index, index + 1)"
          @duplicate="duplicateItem(index)"
          @remove="removeItem(index)"
        />
      </li>
    </ul>
    <ComponentPicker :types="types" :disabled="disabled()" @select="addItem" />
  </div>
</template>

<style scoped>
.nested-list {
  display: grid;
  gap: var(--space-3);
}

.nested-list__list {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
