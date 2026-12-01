<script setup lang="ts">
import { defineAsyncComponent, ref } from 'vue'

import ComponentPicker from '@/components/ComponentPicker.vue'
import SelectField from '@/components/SelectField.vue'
import { useEditorContext } from '@/composables/useEditorContext'
import type { ColumnsComponent, ComponentType, PageComponent } from '@/types/content'
import {
  cloneComponent,
  createColumn,
  createComponent,
  MAX_COLUMN_ITEMS,
  MAX_COLUMNS,
  MIN_COLUMNS,
  moveItem,
  nestedComponentTypes,
  type PageTarget,
} from '@/utils/components'

// Az oszlopkonténer szerkesztője: 2–3 oszlop, oszloponként beágyazott komponensek (egy szint). A beágyazott
// szerkesztő a közös `ComponentEditor`; körkörös import miatt késleltetve töltődik be.
// A hibák kulcsa a komponensen belüli út (`columns.0.items.1.text`).
const ComponentEditor = defineAsyncComponent(() => import('@/components/ComponentEditor.vue'))

const props = defineProps<{ errors: Record<string, string[]>; targets?: PageTarget[] }>()

const model = defineModel<ColumnsComponent>({ required: true })
const editor = useEditorContext()

const COLUMN_OPTIONS = Array.from({ length: MAX_COLUMNS - MIN_COLUMNS + 1 }, (_, index) => {
  const value = MIN_COLUMNS + index
  return { value, label: `${value} oszlop` }
})
const nestedTypes = nestedComponentTypes()

const countError = ref<string | null>(null)

// Az oszlopszám csökkentésekor az elhagyott oszlopok elemei az utolsó megmaradó oszlopba kerülnek (nem vesznek el);
// ha így nem férnének el egy oszlopban, a módosítás elmarad, és a hiba jelzi az okot.
function setColumnCount(count: number): void {
  const columns = [...model.value.columns]
  countError.value = null
  while (columns.length < count) columns.push(createColumn())
  if (columns.length > count) {
    const removed = columns.splice(count)
    const last = columns[count - 1]!
    const items = [...last.items, ...removed.flatMap((c) => c.items)]
    if (items.length > MAX_COLUMN_ITEMS) {
      countError.value = `Az elemek nem férnek el egy oszlopban (legfeljebb ${MAX_COLUMN_ITEMS}): előbb töröld vagy helyezd át őket.`
      return
    }
    columns[count - 1] = { ...last, items }
  }
  model.value = { ...model.value, columns }
}

function setItems(column: number, items: PageComponent[]): void {
  const columns = model.value.columns.map((c, index) => (index === column ? { ...c, items } : c))
  model.value = { ...model.value, columns }
}

function addItem(column: number, type: ComponentType): void {
  const item = createComponent(type)
  setItems(column, [...model.value.columns[column]!.items, item])
  editor.activate(item.id, true)
}

function duplicateItem(column: number, index: number): void {
  const items = model.value.columns[column]!.items
  const copy = cloneComponent(items[index]!)
  setItems(column, [...items.slice(0, index + 1), copy, ...items.slice(index + 1)])
  editor.activate(copy.id, true)
}

function removeItem(column: number, index: number): void {
  const items = model.value.columns[column]!.items
  if (items[index]?.id === editor.activeId.value) editor.toggle(items[index]!.id, model.value.id)
  setItems(
    column,
    items.filter((_, i) => i !== index),
  )
}

function moveInColumn(column: number, from: number, to: number): void {
  setItems(column, moveItem(model.value.columns[column]!.items, from, to))
}

function itemErrors(column: number, index: number): Record<string, string[]> {
  const prefix = `columns.${column}.items.${index}.`
  return Object.fromEntries(
    Object.entries(props.errors)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => [key.slice(prefix.length), value]),
  )
}
</script>

<template>
  <div class="columns-editor">
    <SelectField
      :model-value="model.columns.length"
      label="Oszlopok száma"
      :options="COLUMN_OPTIONS"
      :error="countError ? [countError] : errors.columns"
      @update:model-value="setColumnCount(Number($event))"
    />
    <section
      v-for="(column, columnIndex) in model.columns"
      :key="column.id"
      class="columns-editor__column"
      :aria-label="`${columnIndex + 1}. oszlop`"
    >
      <h3 class="columns-editor__title">{{ columnIndex + 1 }}. oszlop</h3>
      <p v-if="column.items.length === 0" class="muted">Az oszlop még üres.</p>
      <ul v-else class="columns-editor__list">
        <li v-for="(item, index) in column.items" :key="item.id">
          <ComponentEditor
            :model-value="item"
            nested
            :errors="itemErrors(columnIndex, index)"
            :first="index === 0"
            :last="index === column.items.length - 1"
            :active="item.id === editor.activeId.value"
            :targets="targets"
            @update:model-value="
              setItems(
                columnIndex,
                column.items.map((c, i) => (i === index ? ($event as PageComponent) : c)),
              )
            "
            @toggle="editor.toggle(item.id, model.id)"
            @up="moveInColumn(columnIndex, index, index - 1)"
            @down="moveInColumn(columnIndex, index, index + 1)"
            @duplicate="duplicateItem(columnIndex, index)"
            @remove="removeItem(columnIndex, index)"
          />
        </li>
      </ul>
      <ComponentPicker
        :types="nestedTypes"
        :disabled="
          column.items.length >= MAX_COLUMN_ITEMS
            ? Object.fromEntries(
                nestedTypes.map((t) => [
                  t.type,
                  `Egy oszlopban legfeljebb ${MAX_COLUMN_ITEMS} elem lehet.`,
                ]),
              )
            : undefined
        "
        @select="addItem(columnIndex, $event)"
      />
    </section>
  </div>
</template>

<style scoped>
.columns-editor {
  display: grid;
  gap: var(--space-4);
}

.columns-editor__column {
  display: grid;
  gap: var(--space-3);
  padding: var(--space-3);
  background: var(--color-canvas);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.columns-editor__title {
  margin: 0;
  font-size: var(--text-md);
}

.columns-editor__list {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
