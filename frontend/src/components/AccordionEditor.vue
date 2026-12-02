<script setup lang="ts">
import FormField from '@/components/FormField.vue'
import IconPicker from '@/components/IconPicker.vue'
import ItemListEditor from '@/components/ItemListEditor.vue'
import NestedComponentList from '@/components/NestedComponentList.vue'
import SwitchField from '@/components/SwitchField.vue'
import type { AccordionItem } from '@/types/content'
import {
  createAccordionItem,
  groupComponentTypes,
  MAX_ACCORDION_ITEMS,
  MAX_GROUP_ITEMS,
  MIN_ACCORDION_ITEMS,
  type PageTarget,
} from '@/utils/components'

// A becsukható részek szerkesztője: 1–20 rész, mindegyiknek kötelező címe és szövege van, opcionális ikonja,
// alapállapota és (ha `allowComponents`) beágyazott komponensei. Oszlopba ágyazott accordionban nincs beágyazás.
// A hibák kulcsa a komponensen belüli út (`items.0.title`), a listára vonatkozó hibáé `items`.
const props = defineProps<{
  errors: Record<string, string[]>
  targets?: PageTarget[]
  /** A tartalmazó accordion komponens azonosítója (a beágyazott lista aktív elemének kezeléséhez). */
  parentId?: string
  allowComponents?: boolean
}>()

const groupTypes = groupComponentTypes()

function itemErrors(index: number): Record<string, string[]> {
  const prefix = `items.${index}.components.`
  return Object.fromEntries(
    Object.entries(props.errors)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => [key.slice(prefix.length), value]),
  )
}

const items = defineModel<AccordionItem[]>({ required: true })
</script>

<template>
  <ItemListEditor
    v-model="items"
    item-label="Rész"
    count-label="rész"
    :min="MIN_ACCORDION_ITEMS"
    :max="MAX_ACCORDION_ITEMS"
    :create-item="createAccordionItem"
    :error="errors.items"
  >
    <template #item="{ item, index }">
      <FormField
        v-model="item.title"
        label="Cím"
        :required="false"
        :error="errors[`items.${index}.title`]"
      />
      <FormField
        v-model="item.text"
        label="Szöveg"
        multiline
        :rows="3"
        :required="false"
        :error="errors[`items.${index}.text`]"
      />
      <IconPicker v-model="item.icon" :error="errors[`items.${index}.icon`]" />
      <SwitchField
        v-model="item.open"
        label="Alapból nyitva"
        :error="errors[`items.${index}.open`]"
      />
      <fieldset v-if="allowComponents && parentId" class="accordion-editor__group">
        <legend>Beágyazott komponensek</legend>
        <NestedComponentList
          :model-value="item.components ?? []"
          :errors="itemErrors(index)"
          :parent-id="parentId"
          :types="groupTypes"
          :max="MAX_GROUP_ITEMS"
          empty-text="A részben még nincs komponens."
          :targets="targets"
          @update:model-value="item.components = $event"
        />
      </fieldset>
    </template>
  </ItemListEditor>
</template>

<style scoped>
.accordion-editor__group {
  display: grid;
  gap: var(--space-2);
  min-width: 0;
  margin: 0;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.accordion-editor__group legend {
  padding: 0 var(--space-1);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
}
</style>
