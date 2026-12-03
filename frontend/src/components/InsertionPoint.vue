<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'

import AppIcon from '@/components/AppIcon.vue'
import ComponentPicker from '@/components/ComponentPicker.vue'
import type { ComponentType, PageComponent } from '@/types/content'
import {
  COMPONENT_DRAG_TYPE,
  componentTypes,
  insertionError,
  MOVE_DRAG_TYPE,
  type InsertPath,
} from '@/utils/components'

// Beszúrási pont a vizuális vásznon: a `+` gomb megnyitja a kategorizált választót (inline mód). A letiltott
// típusok a beszúrás szabályaiból jönnek (`insertionError`: lábléc, korlátok, beágyazás), indoklással; a szerver is ellenőriz.
const props = defineProps<{
  path: InsertPath
  content: readonly PageComponent[]
}>()

const emit = defineEmits<{
  insert: [type: ComponentType, path: InsertPath]
  /** Átrendezés: a húzott legfelső szintű elem indexe és a cél. */
  move: [from: number, path: InsertPath]
}>()

const uid = useId()
const root = useTemplateRef<HTMLElement>('root')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const open = ref(false)

// A pontok megkülönböztethető neve (képernyőolvasó): a hely sorszáma, beágyazva a jelzéssel.
const label = computed(
  () =>
    `Komponens beszúrása ide (${props.path.parentId === null ? '' : 'beágyazva, '}${props.path.index + 1}. hely)`,
)

const disabled = computed(() =>
  open.value
    ? (Object.fromEntries(
        componentTypes
          .map((item) => [item.type, insertionError(props.content, props.path, item.type)] as const)
          .filter(([, reason]) => reason !== null),
      ) as Partial<Record<ComponentType, string>>)
    : {},
)

async function toggle(): Promise<void> {
  open.value = !open.value
  if (open.value) {
    await nextTick()
    root.value?.querySelector<HTMLInputElement>('.picker__search')?.focus()
  }
}

function close(focusTrigger = false): void {
  open.value = false
  if (focusTrigger) trigger.value?.focus()
}

function choose(type: ComponentType): void {
  emit('insert', type, props.path)
  close()
}

// Húzás-célpont: az oldalsávból húzott új komponens bárhova, a vásznon átrendezett elem csak a legfelső szintre
// eshet. A húzott adat csak elengedéskor olvasható, ezért a szabályokat a befogadó (nézet) ellenőrzi.
const over = ref(false)

function accepts(event: DragEvent): boolean {
  const types = Array.from(event.dataTransfer?.types ?? [])
  return (
    types.includes(COMPONENT_DRAG_TYPE) ||
    (types.includes(MOVE_DRAG_TYPE) && props.path.parentId === null)
  )
}

function onDragOver(event: DragEvent): void {
  if (!accepts(event)) return
  event.preventDefault()
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = event.dataTransfer.types.includes(MOVE_DRAG_TYPE)
      ? 'move'
      : 'copy'
  }
  over.value = true
}

function onDragLeave(event: DragEvent): void {
  if (!root.value?.contains(event.relatedTarget as Node | null)) over.value = false
}

function onDrop(event: DragEvent): void {
  over.value = false
  if (!accepts(event)) return
  event.preventDefault()
  const types = Array.from(event.dataTransfer?.types ?? [])
  if (types.includes(COMPONENT_DRAG_TYPE)) {
    // Kívülről érkező adat: csak ismert komponenstípus fogadható el.
    const type = event.dataTransfer?.getData(COMPONENT_DRAG_TYPE)
    const known = componentTypes.find((item) => item.type === type)
    if (known) emit('insert', known.type, props.path)
    return
  }
  const raw = event.dataTransfer?.getData(MOVE_DRAG_TYPE) ?? ''
  const from = raw === '' ? Number.NaN : Number(raw)
  if (Number.isInteger(from)) emit('move', from, props.path)
}

// Tab-bal (vagy bármi mással) a ponton kívülre lépve a választó bezárul; a fókusz ilyenkor nem kerül vissza a gombra.
function onFocusOut(event: FocusEvent): void {
  if (open.value && !root.value?.contains(event.relatedTarget as Node | null)) close()
}

function onPointerDown(event: PointerEvent): void {
  if (open.value && root.value && !root.value.contains(event.target as Node)) close()
}

onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown))
</script>

<template>
  <div
    ref="root"
    class="insertion-point"
    :class="{ 'insertion-point--open': open, 'insertion-point--over': over }"
    @click.stop
    @keydown.esc.stop="close(true)"
    @focusout="onFocusOut"
    @dragenter="onDragOver"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <button
      ref="trigger"
      class="insertion-point__btn"
      type="button"
      :aria-label="label"
      :aria-expanded="open"
      :aria-controls="`${uid}-panel`"
      @click="toggle"
    >
      <AppIcon name="plus" kind="ui" />
    </button>
    <div v-if="open" :id="`${uid}-panel`" class="insertion-point__panel">
      <ComponentPicker inline :types="componentTypes" :disabled="disabled" @select="choose" />
    </div>
  </div>
</template>

<style scoped>
.insertion-point {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  /* A pont a vászon elemei közé esik: a vászon betűszíne és igazítása nem öröklődik. */
  color: var(--color-text);
  font-family: var(--font);
  font-size: var(--text-md);
  line-height: var(--leading-normal);
  overflow-wrap: normal;
  text-align: left;
}

/* A gomb sávja vékony vonal, amely fölé érve, fókuszban és megnyitva kiemelkedik; érintőképernyőn mindig látszik. */
.insertion-point__btn {
  position: relative;
  display: flex;
  width: 100%;
  min-height: 1.5rem;
  align-items: center;
  justify-content: center;
  padding: 0;
  color: var(--color-muted);
  background: none;
  border: 0;
  cursor: pointer;
  opacity: 0.55;
  transition: opacity var(--motion-fast) var(--ease);
}

.insertion-point__btn::before {
  content: '';
  position: absolute;
  inset-inline: 0;
  top: 50%;
  border-top: 1px dashed var(--color-border-strong);
}

.insertion-point__btn :deep(svg) {
  position: relative;
  box-sizing: content-box;
  padding: 0.125rem;
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: 999px;
}

.insertion-point:hover .insertion-point__btn,
.insertion-point__btn:focus-visible,
.insertion-point--open .insertion-point__btn,
.insertion-point--over .insertion-point__btn {
  color: var(--color-primary);
  opacity: 1;
}

/* Húzás közben a célpont kiemelt, magasabb sáv: biztosabb a találat. */
.insertion-point--over .insertion-point__btn {
  min-height: 2.5rem;
  background: var(--state-hover);
  border-radius: var(--radius);
}

@media (pointer: coarse) {
  .insertion-point__btn {
    min-height: 2.75rem;
    opacity: 1;
  }
}

.insertion-point__panel {
  z-index: 2;
  width: min(100%, 36rem);
  padding: var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

@media (prefers-reduced-motion: reduce) {
  .insertion-point__btn {
    transition: none;
  }
}
</style>
