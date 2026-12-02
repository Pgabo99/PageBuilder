<script setup lang="ts">
import { inject, ref, useId, watch } from 'vue'

import AppCollapse from '@/components/AppCollapse.vue'
import AppIcon from '@/components/AppIcon.vue'
import BadgeLabel from '@/components/BadgeLabel.vue'
import { componentIdKey, useEditorContext } from '@/composables/useEditorContext'

// Összecsukható beállítási csoport a komponensszerkesztőkben (az `AppCollapse`-ra épül). A hibás mezőt
// tartalmazó csoport (`invalid`) magától kinyílik, zárt állapotban hibajelzés látszik a fejlécben.
// A nyitott állapot a szerkesztői kontextusban megmarad (komponensenként és csoportcímenként), így a komponens
// összecsukása és újranyitása után a csoportok ugyanúgy állnak; kontextus nélkül az állapot helyi.
// A mezők kétoszlopos rácson állnak, ahol a szélesség engedi; a többsoros mezők teljes szélességűek.
const props = withDefaults(defineProps<{ title: string; open?: boolean; invalid?: boolean }>(), {
  open: false,
  invalid: false,
})

const id = useId()
const state = useEditorContext().groupState
const componentId = inject(componentIdKey, undefined)
const key = (): string | null =>
  state && componentId?.value ? `${componentId.value}:${props.title}` : null

// A tárolt állapot az alapértelmezést írja felül, de a hibás mezőt tartalmazó csoport mindig nyitva indul.
const stored = key() !== null ? state?.get(key()!) : undefined
const isOpen = ref((stored ?? props.open) || props.invalid)

watch(isOpen, (open) => {
  const stateKey = key()
  if (stateKey !== null) state?.set(stateKey, open)
})

watch(
  () => props.invalid,
  (invalid) => {
    if (invalid) isOpen.value = true
  },
)
</script>

<template>
  <section class="settings-group">
    <button
      class="settings-group__toggle"
      type="button"
      :aria-expanded="isOpen"
      :aria-controls="`${id}-body`"
      @click="isOpen = !isOpen"
    >
      <AppIcon class="settings-group__chevron" name="chevron-down" kind="ui" />
      <strong>{{ title }}</strong>
      <BadgeLabel v-if="invalid && !isOpen" variant="danger" dot>Hibás mező</BadgeLabel>
    </button>
    <AppCollapse :id="`${id}-body`" :open="isOpen">
      <div class="settings-group__body"><slot /></div>
    </AppCollapse>
  </section>
</template>

<style scoped>
.settings-group + .settings-group {
  border-top: 1px solid var(--color-border);
}

.settings-group__toggle {
  display: flex;
  width: 100%;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) 0;
  font: inherit;
  font-size: var(--text-sm);
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: none;
  border: 0;
}

.settings-group__chevron {
  width: var(--icon-sm);
  height: var(--icon-sm);
  color: var(--color-muted);
  transform: rotate(-90deg);
  transition: transform var(--motion-normal) var(--ease);
}

.settings-group__toggle[aria-expanded='true'] .settings-group__chevron {
  transform: none;
}

.settings-group__body {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: var(--space-3);
  padding: var(--space-1) 0 var(--space-3);
}

.settings-group__body > :deep(*) {
  min-width: 0;
}

/* Többsoros mező és ikonválasztó: teljes szélesség. */
.settings-group__body > :deep(.field:has(textarea)),
.settings-group__body > :deep(.icon-picker) {
  grid-column: 1 / -1;
}
</style>
