<script setup lang="ts">
import { ref } from 'vue'

import NestedComponentList from '@/components/NestedComponentList.vue'
import SelectField from '@/components/SelectField.vue'
import type { ColumnsComponent, PageComponent } from '@/types/content'
import {
  createColumn,
  MAX_COLUMN_ITEMS,
  MAX_COLUMNS,
  MIN_COLUMNS,
  nestedComponentTypes,
  type PageTarget,
} from '@/utils/components'

// Az oszlopkonténer szerkesztője: 2–3 oszlop, oszloponként beágyazott komponensek (egy szint) a közös
// `NestedComponentList`-tel. A hibák kulcsa a komponensen belüli út (`columns.0.items.1.text`).
const props = defineProps<{ errors: Record<string, string[]>; targets?: PageTarget[] }>()

const model = defineModel<ColumnsComponent>({ required: true })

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

// A többi oszlop az áthelyezési menühöz; a teli cél letiltott.
function moveTargets(column: number): { id: string; label: string; disabled: boolean }[] {
  return model.value.columns
    .map((target, index) => ({
      id: String(index),
      label: `${index + 1}. oszlopba`,
      disabled: target.items.length >= MAX_COLUMN_ITEMS,
      index,
    }))
    .filter((target) => target.index !== column)
    .map(({ id, label, disabled }) => ({ id, label, disabled }))
}

// Az elem a cél oszlop végére kerül; azonosítója és állapota megmarad.
function moveToColumn(from: number, index: number, to: number): void {
  const item = model.value.columns[from]?.items[index]
  const target = model.value.columns[to]
  if (!item || !target || target.items.length >= MAX_COLUMN_ITEMS) return
  const columns = model.value.columns.map((column, i) => {
    if (i === from) return { ...column, items: column.items.filter((_, k) => k !== index) }
    if (i === to) return { ...column, items: [...column.items, item] }
    return column
  })
  model.value = { ...model.value, columns }
}

// A szerver hibái `columns.<oszlop>.items.<index>.<mező>` kulccsal érkeznek: oszloponként szűrjük.
function columnErrors(column: number): Record<string, string[]> {
  const prefix = `columns.${column}.items.`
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
      <NestedComponentList
        :model-value="column.items"
        :errors="columnErrors(columnIndex)"
        :parent-id="model.id"
        :types="nestedTypes"
        :max="MAX_COLUMN_ITEMS"
        empty-text="Az oszlop még üres."
        :targets="targets"
        :move-targets="moveTargets(columnIndex)"
        @move="(index, target) => moveToColumn(columnIndex, index, Number(target))"
        @update:model-value="setItems(columnIndex, $event)"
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
