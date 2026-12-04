<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router'

import AppLoader from '@/components/AppLoader.vue'
import AppCollapse from '@/components/AppCollapse.vue'
import AppIcon from '@/components/AppIcon.vue'
import BadgeLabel from '@/components/BadgeLabel.vue'
import ComponentEditor from '@/components/ComponentEditor.vue'
import ComponentPicker from '@/components/ComponentPicker.vue'
import EditorSidebar from '@/components/EditorSidebar.vue'
import FormField from '@/components/FormField.vue'
import InsertionPoint from '@/components/InsertionPoint.vue'
import PagePreview from '@/components/PagePreview.vue'
import EmptyState from '@/components/EmptyState.vue'
import StatusBlock from '@/components/StatusBlock.vue'
import { useConfirm } from '@/composables/useConfirm'
import { editorContextKey } from '@/composables/useEditorContext'
import { useEditorMode } from '@/composables/useEditorMode'
import { usePageEditor } from '@/composables/usePageEditor'
import type { ComponentType, PageComponent } from '@/types/content'
import {
  componentLabel,
  componentTypes,
  dropSlot,
  holdsComponent,
  insertionError,
  locateComponent,
  moveError,
  slotTarget,
  type InsertPath,
} from '@/utils/components'

const route = useRoute()
// A szerkesztési mód csak nézet: az állapot (űrlap, aktív elem, mentetlen módosítás) a módváltáskor megmarad.
// Az oldalsáv keskeny képernyőn alapból összecsukott (a rács 48rem-től kétoszlopos).
const sidebarOpen = ref(!window.matchMedia?.('(max-width: 47.99rem)')?.matches)
const { mode: editorMode, available: visualModeAvailable, setMode: setEditorMode } = useEditorMode()
const { confirm } = useConfirm()
const pageId = computed(() => Number(route.params.id))

// Mentési hibánál a hibák a szerkesztő nézetben látszanak (keskeny képernyőn az előnézet elrejti), a hibás
// oldalbeállítás és az első hibás komponens pedig ne maradjon összecsukva.
const {
  page,
  loading,
  loadError,
  targets,
  sitePages,
  website,
  form,
  saving,
  errors,
  message,
  activeId,
  dirty,
  load,
  save,
  toggleActive,
  toggleComponent,
  topLevelDisabled,
  remove,
  move,
  componentErrors,
  ...editor
} = usePageEditor(pageId, (failure) => {
  view.value = 'edit'
  if (failure.settings) settingsOpen.value = true
  if (failure.componentId) void activate(failure.componentId)
})

// Csak nézet-állapot (nem mentett tartalom): az oldalbeállítások összecsukása és a keskeny képernyős nézetváltó.
const settingsOpen = ref(false)
const view = ref<'edit' | 'preview'>('edit')

const listRef = ref<{ $el: HTMLElement } | null>(null)
const listEl = computed(() => listRef.value?.$el ?? null)
const visualEl = ref<HTMLElement | null>(null)

// Az előnézetből kijelölt komponens szerkesztése: keskeny képernyőn átvált a szerkesztő nézetre.
function onPreviewSelect(id: string): void {
  view.value = 'edit'
  void activate(id)
}

// A beágyazott (oszlopokban lévő) szerkesztők az aktív elemet a közös kontextuson át kezelik.
provide(editorContextKey, {
  groupState: new Map<string, boolean>(),
  activeId,
  toggle: toggleActive,
  activate: (id, focusField) => void activate(id, focusField),
})

// Az új vagy az előnézetből kijelölt elem a nézetben marad; az új elem első mezője fókuszt kap.
async function activate(id: string, focusField = false): Promise<void> {
  activeId.value = id
  await nextTick()
  const key = CSS.escape(id)
  // Vizuális módban a vásznon az előnézeti elem is hordozza a `data-component-id`-t: a szerkesztő saját jelölőjét keressük.
  const find = () =>
    editorMode.value === 'visual'
      ? visualEl.value?.querySelector<HTMLElement>(
          `[data-editor-id="${key}"], [data-nested-component-id="${key}"]`,
        )
      : listEl.value?.querySelector<HTMLElement>(
          `[data-component-id="${key}"], [data-nested-component-id="${key}"]`,
        )
  let item = find()
  // A beágyazott szerkesztő első megjelenésekor késleltetve töltődik be: néhány körben újrapróbáljuk.
  for (let tries = 0; !item && tries < 3; tries++) {
    await new Promise((resolve) => setTimeout(resolve))
    item = find()
  }
  item?.scrollIntoView?.({ block: 'nearest' })
  if (focusField) item?.querySelector<HTMLElement>('input, textarea, select')?.focus()
}

function add(type: ComponentType): void {
  const id = editor.add(type)
  if (id) void activate(id, true)
}

// Beszúrás a vásznon: az új elem aktív és fókuszt kap (beágyazva a konténer szerkesztőjében).
// A kimenetet `aria-live` területen jelentjük be (húzásnál nincs más visszajelzés a képernyőolvasónak).
const announcement = ref('')
// Húzás közben (oldalsávból vagy a vásznon) a beszúrási pontok kiemeltek, a tiltottak halványak.
const visualDragging = ref(false)
const dragging = ref<InstanceType<typeof InsertionPoint>['$props']['drag']>(null)

function startDrag(drag: NonNullable<typeof dragging.value>): void {
  dragging.value = drag
  visualDragging.value = true
}

function endDrag(): void {
  dragging.value = null
  visualDragging.value = false
}

function insertComponent(type: ComponentType, path: InsertPath): void {
  const reason = insertionError(form.content, path, type)
  const id = reason ? null : editor.insert(type, path)
  if (id) {
    announcement.value = `Komponens beszúrva: ${componentLabel(type)}.`
    void activate(id, true)
  } else {
    announcement.value = `A beszúrás nem lehetséges: ${reason ?? 'ismeretlen hiba'}`
  }
}

// Áthelyezés húzással bármely szintről bármely szintre; tiltott vagy semmit nem változtató húzás nem módosít.
function moveToPoint(id: string, path: InsertPath): void {
  const moved = locateComponent(form.content, id)?.component
  if (!moved) return
  const reason = moveError(form.content, id, path)
  if (reason) {
    announcement.value = `Az áthelyezés nem lehetséges: ${reason}`
    return
  }
  if (!editor.moveTo(id, path)) {
    announcement.value = 'Az áthelyezés nem változtat a sorrenden.'
  } else {
    const now = locateComponent(form.content, id)?.path
    announcement.value = `Komponens áthelyezve: ${componentLabel(moved.type)}, ${(now?.index ?? 0) + 1}. hely${now?.parentId ? ' (beágyazva)' : ''}.`
  }
}

function duplicate(index: number): void {
  const id = editor.duplicate(index)
  if (id) void activate(id, true)
}

// Húzással átrendezés (natív HTML5 drag & drop); a fel/le gombok a billentyűzetes alternatíva.
// A sorrend csak elengedéskor (`drop`) változik: húzás közben a húzott elem a helyén marad (halványan),
// a helykitöltő pedig a beszúrási résben jelenik meg. Megszakításnál (`dragend` drop nélkül) semmi nem változik.
const dragIndex = ref<number | null>(null)
// A beszúrási rés: az eredeti lista hányadik eleme elé kerülne a húzott elem (0..elemszám).
const slot = ref<number | null>(null)

// Ha a rés a húzott elem saját helye, nincs mozgás, ezért nincs helykitöltő sem.
const placeholderAt = computed(() =>
  dragIndex.value !== null &&
  slot.value !== null &&
  slotTarget(dragIndex.value, slot.value) !== dragIndex.value
    ? slot.value
    : null,
)
const draggedComponent = computed(() =>
  dragIndex.value === null ? null : (form.content[dragIndex.value] ?? null),
)

// A távozó elem kikerül a folyásból, így a többi elem azonnal a helyére csúszik (list-anim-move).
function pinLeaving(el: Element): void {
  if (!(el instanceof HTMLElement)) return
  el.style.width = `${el.offsetWidth}px`
  el.style.top = `${el.offsetTop}px`
  el.style.left = `${el.offsetLeft}px`
}

function onDragStart(index: number, event: DragEvent): void {
  dragIndex.value = index
  slot.value = null
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(index))
    // A fogantyú helyett az egész komponens a húzott kép.
    const item = (event.target as HTMLElement | null)?.closest('li')
    if (item) event.dataTransfer.setDragImage?.(item, 16, 16)
  }
}

// A rést az egér függőleges helye adja a komponensek (a helykitöltő nélkül mért) közepéhez képest, így a
// helykitöltő megjelenése nem billenti át a rést (nincs villogás).
function onDragOver(event: DragEvent): void {
  if (dragIndex.value === null) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  const items = Array.from(listEl.value?.children ?? []).filter(
    (el): el is HTMLElement => el instanceof HTMLElement && el.dataset.componentId !== undefined,
  )
  slot.value = dropSlot(
    items.map((el) => {
      const rect = el.getBoundingClientRect()
      return rect.top + rect.height / 2
    }),
    event.clientY,
  )
}

// A listából kihúzva a helykitöltő eltűnik, és az elengedés nem mozgat.
function onDragLeave(event: DragEvent): void {
  const rect = listEl.value?.getBoundingClientRect()
  if (!rect) return
  const inside =
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom
  if (!inside) slot.value = null
}

function onDrop(): void {
  if (dragIndex.value !== null && slot.value !== null) {
    move(dragIndex.value, slotTarget(dragIndex.value, slot.value))
  }
  onDragEnd()
}

function onDragEnd(): void {
  dragIndex.value = null
  slot.value = null
}

// Nem mentett módosítás elhagyása előtt figyelmeztetés.
const leaveMessage = 'Nem mentett módosításaid vannak. Biztosan elhagyod az oldalt?'

function warnBeforeUnload(event: BeforeUnloadEvent): void {
  if (dirty.value) event.preventDefault()
}

const confirmLeave = (): boolean | Promise<boolean> =>
  !dirty.value ||
  confirm({
    title: 'Nem mentett módosítások',
    message: leaveMessage,
    confirmLabel: 'Elhagyás',
    danger: true,
  })

onBeforeRouteLeave(confirmLeave)
// Azonos útvonal, más oldal-azonosító (oldalváltás az oldalsávból): a nézetpéldány megmarad, ezért ez az őr védi a
// mentetlen módosítást; a lekérdezés- vagy hash-váltás nem oldalváltás.
onBeforeRouteUpdate((to, from) => to.params.id === from.params.id || confirmLeave())
watch(pageId, () => void load())
// A húzás vége (`dragend`) elmaradhat, ha a forráselem húzás közben eltűnik (módváltás, oldalváltás).
watch([pageId, editorMode], endDrag)
onMounted(() => {
  window.addEventListener('beforeunload', warnBeforeUnload)
  void load()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload))
</script>

<template>
  <main class="container container--wide">
    <StatusBlock
      :loading="loading"
      :error="loadError"
      :empty="page === null"
      empty-title="Az oldal nem található."
      @retry="load"
    >
      <div class="editor-bar">
        <div class="editor-bar__main">
          <RouterLink
            v-if="page"
            class="editor-bar__back muted"
            :to="{ name: 'website', params: { id: page.website_id } }"
          >
            ← Vissza a webhelyhez
          </RouterLink>
          <h1>Oldal szerkesztése</h1>
        </div>
        <div class="editor-bar__end">
          <span v-if="saving" class="status muted" role="status">
            <AppLoader :loading="saving" size="button" />Mentés…
          </span>
          <BadgeLabel v-else-if="dirty" variant="warning" dot role="status">
            Nem mentett módosítások
          </BadgeLabel>
          <BadgeLabel v-else variant="success" dot role="status">Mentve</BadgeLabel>
          <div v-if="editorMode === 'columns'" class="view-toggle" role="group" aria-label="Nézet">
            <button
              type="button"
              class="view-toggle__btn"
              :aria-pressed="view === 'edit'"
              @click="view = 'edit'"
            >
              Szerkesztés
            </button>
            <button
              type="button"
              class="view-toggle__btn"
              :aria-pressed="view === 'preview'"
              @click="view = 'preview'"
            >
              Előnézet
            </button>
          </div>
          <div
            v-if="visualModeAvailable"
            class="view-toggle view-toggle--always"
            role="group"
            aria-label="Szerkesztési mód"
          >
            <button
              type="button"
              class="view-toggle__btn"
              :aria-pressed="editorMode === 'columns'"
              @click="setEditorMode('columns')"
            >
              Kétoszlopos
            </button>
            <button
              type="button"
              class="view-toggle__btn"
              :aria-pressed="editorMode === 'visual'"
              @click="setEditorMode('visual')"
            >
              Vizuális
            </button>
          </div>
          <button class="btn" type="button" :disabled="saving || !dirty" @click="save">
            <AppLoader :loading="saving" size="button" />Mentés
          </button>
        </div>
      </div>

      <p v-if="message" class="alert" role="alert">{{ message }}</p>

      <section class="page-settings">
        <button
          class="page-settings__toggle"
          type="button"
          :aria-expanded="settingsOpen"
          aria-controls="page-settings-fields"
          @click="settingsOpen = !settingsOpen"
        >
          <AppIcon class="page-settings__chevron" name="chevron-down" kind="ui" />
          <strong>Oldal beállításai</strong>
          <span class="page-settings__summary muted">{{ form.title }} · /{{ form.slug }}</span>
          <BadgeLabel v-if="!settingsOpen && (errors.title || errors.slug)" variant="danger" dot>
            Hibás mező
          </BadgeLabel>
        </button>
        <AppCollapse id="page-settings-fields" :open="settingsOpen">
          <form class="form page-settings__form" novalidate @submit.prevent="save">
            <FormField v-model="form.title" label="Cím" :error="errors.title" />
            <FormField v-model="form.slug" label="Webcím" :error="errors.slug" />
          </form>
        </AppCollapse>
      </section>

      <div v-if="editorMode === 'columns'" class="editor-grid" :data-view="view">
        <section class="content-pane">
          <h2>Tartalom</h2>
          <EmptyState
            v-if="form.content.length === 0"
            icon="layout"
            icon-kind="type"
            title="Az oldal még üres"
            description="Válassz egy komponenst a hozzáadáshoz."
          />
          <!-- Húzás közben nincs CSS-átmenet, hogy a lista ne ugráljon; a drop utáni átrendezés animált. -->
          <TransitionGroup
            ref="listRef"
            tag="ul"
            name="list-anim"
            :css="dragIndex === null"
            class="list component-list"
            @dragover="onDragOver"
            @dragleave="onDragLeave"
            @drop.prevent="onDrop"
            @dragend="onDragEnd"
            @before-leave="pinLeaving"
          >
            <template v-for="(component, index) in form.content" :key="component.id">
              <li
                v-if="placeholderAt === index"
                key="placeholder"
                class="drop-placeholder"
                aria-hidden="true"
              >
                Ide kerül: {{ componentLabel(draggedComponent!.type) }}
              </li>
              <li
                :data-component-id="component.id"
                :class="{ 'is-dragging': dragIndex === index && slot !== null }"
              >
                <ComponentEditor
                  v-model="form.content[index] as PageComponent"
                  :errors="componentErrors(index)"
                  :first="index === 0"
                  :last="index === form.content.length - 1"
                  :active="holdsComponent(component, activeId)"
                  :targets="targets"
                  @toggle="toggleComponent(component)"
                  @up="move(index, index - 1)"
                  @down="move(index, index + 1)"
                  @duplicate="duplicate(index)"
                  @remove="remove(index)"
                  @dragstart="onDragStart(index, $event)"
                />
              </li>
            </template>
            <li
              v-if="placeholderAt === form.content.length"
              key="placeholder"
              class="drop-placeholder"
              aria-hidden="true"
            >
              Ide kerül: {{ componentLabel(draggedComponent!.type) }}
            </li>
          </TransitionGroup>

          <ComponentPicker
            class="add-picker"
            :types="componentTypes"
            :disabled="topLevelDisabled"
            @select="add"
          />
        </section>

        <aside class="preview-pane" aria-labelledby="preview-title">
          <div class="preview-pane__head">
            <h2 id="preview-title">Előnézet</h2>
            <span class="muted preview-pane__hint">A mentetlen módosításokat is mutatja.</span>
          </div>
          <div class="preview-canvas">
            <PagePreview
              :components="form.content"
              :theme="website?.page_theme"
              :accent="website?.accent_color"
              :palette="website?.palette"
              :active-id="activeId"
              @select="onPreviewSelect"
            />
          </div>
        </aside>
      </div>
      <!-- Vizuális mód: a vászon a publikált megjelenéssel, `+` beszúrási pontokkal; a kijelölt elem szerkesztője az
           elem alatt áll. -->
      <section
        v-else
        ref="visualEl"
        class="visual-editor"
        :data-dragging="visualDragging || undefined"
        @drop="endDrag"
        aria-label="Vizuális szerkesztő"
      >
        <p class="sr-only" role="status" aria-live="polite">{{ announcement }}</p>
        <EditorSidebar
          v-model:open="sidebarOpen"
          :pages="sitePages"
          :current-id="pageId"
          :disabled="topLevelDisabled"
          @add="add"
          @dragstart="startDrag({ kind: 'new', type: $event })"
          @dragend="endDrag"
        />
        <div class="preview-canvas">
          <PagePreview
            :components="form.content"
            :theme="website?.page_theme"
            :accent="website?.accent_color"
            :palette="website?.palette"
            :active-id="activeId"
            interactive
            insertable
            reorderable
            @select="onPreviewSelect"
            @reorder-start="startDrag({ kind: 'move', id: $event })"
            @reorder-end="endDrag"
          >
            <template #insert="{ path }">
              <InsertionPoint
                :path="path"
                :content="form.content"
                :drag="dragging"
                @insert="insertComponent"
                @move="moveToPoint"
              />
            </template>
            <template #after-item="{ component, index }">
              <div
                v-if="
                  form.content[index]?.id === component.id && holdsComponent(component, activeId)
                "
                class="visual-editor__panel"
                :data-editor-id="component.id"
              >
                <ComponentEditor
                  v-model="form.content[index] as PageComponent"
                  :errors="componentErrors(index)"
                  :first="index === 0"
                  :last="index === form.content.length - 1"
                  active
                  :targets="targets"
                  @toggle="toggleComponent(component)"
                  @up="move(index, index - 1)"
                  @down="move(index, index + 1)"
                  @duplicate="duplicate(index)"
                  @remove="remove(index)"
                />
              </div>
            </template>
          </PagePreview>
        </div>
      </section>
    </StatusBlock>
  </main>
</template>

<style scoped>
/* Tapadó eszköztár a fejléc alatt: cím, mentési állapot és a Mentés gomb mindig látszik. */
.editor-bar {
  position: sticky;
  top: var(--header-height);
  z-index: 30;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2) var(--space-4);
  margin: 0 calc(-1 * var(--space-4)) var(--space-4);
  padding: var(--space-3) var(--space-4);
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-border);
}

.editor-bar__main {
  display: grid;
  min-width: 0;
}

.editor-bar__back {
  font-size: var(--text-sm);
}

.editor-bar h1 {
  margin: 0;
  font-size: var(--text-lg);
}

.editor-bar__end {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.view-toggle {
  display: none;
  padding: 0.125rem;
  background: var(--state-hover);
  border-radius: var(--radius-md);
}

.view-toggle--always {
  display: inline-flex;
}

.view-toggle__btn {
  padding: var(--space-1) var(--space-3);
  font: inherit;
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--color-muted);
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: var(--radius-sm);
  transition:
    background-color var(--motion-fast) var(--ease),
    color var(--motion-fast) var(--ease);
}

/* Érintőképernyőn nagyobb célterület. */
@media (pointer: coarse) {
  .view-toggle__btn {
    min-height: 2.75rem;
  }
}

.view-toggle__btn[aria-pressed='true'] {
  color: var(--color-text);
  background: var(--color-surface);
  box-shadow: var(--shadow-xs);
}

/* Összecsukható oldalbeállítások: alapból egy sor (cím és webcím összefoglalva). */
.page-settings {
  margin-bottom: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-xs);
}

.page-settings__toggle {
  display: flex;
  width: 100%;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-4);
  font: inherit;
  font-size: var(--text-sm);
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: none;
  border: 0;
  border-radius: var(--radius-lg);
}

.page-settings__chevron {
  width: var(--icon-sm);
  height: var(--icon-sm);
  color: var(--color-muted);
  transform: rotate(-90deg);
  transition: transform var(--motion-normal) var(--ease);
}

.page-settings__toggle[aria-expanded='true'] .page-settings__chevron {
  transform: none;
}

.page-settings__summary {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.page-settings__form {
  grid-template-columns: minmax(0, 1fr);
  padding: var(--space-2) var(--space-4) var(--space-4);
}

.add-picker {
  margin-top: var(--space-4);
}

.component-list {
  position: relative;
  grid-template-columns: minmax(0, 1fr);
}

/* A tapadó fejléc és eszköztár ne takarja el a kijelölt komponens tetejét. */
.component-list > li {
  scroll-margin-top: calc(var(--header-height) + var(--editor-bar-height) + var(--space-4));
}

.list-anim-enter-active,
.list-anim-leave-active {
  transition:
    opacity var(--motion-normal) var(--ease),
    transform var(--motion-normal) var(--ease);
}

.list-anim-move {
  transition: transform var(--motion-normal) var(--ease);
}

.list-anim-enter-from,
.list-anim-leave-to {
  opacity: 0;
  transform: translateY(-0.5rem);
}

.list-anim-leave-active {
  position: absolute;
}

.list-anim-leave-active.drop-placeholder {
  display: none;
}

/* Helykitöltő: finom beszúrási sáv akcentussávval; megjelenéskor kifakul (a tokenek reduced-motion alatt 0 ms). */
.drop-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 2.75rem;
  padding: var(--space-2) var(--space-4);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-primary);
  background: var(--color-primary-soft);
  border: 2px dashed var(--color-primary);
  border-radius: var(--radius-lg);
  box-shadow: inset 4px 0 0 var(--color-primary);
  pointer-events: none;
  animation: placeholder-in var(--motion-fast) var(--ease);
}

@keyframes placeholder-in {
  from {
    opacity: 0;
    transform: scaleY(0.8);
  }
}

/* A húzott elem a helyén marad, halványan és kicsit hátrébb; a helykitöltő mutatja, hová kerül elengedéskor. */
.is-dragging {
  opacity: 0.5;
  outline: 2px dashed var(--color-border-strong);
  outline-offset: 2px;
  border-radius: var(--radius-lg);
  transform: scale(0.985);
}

h2 {
  margin: 0 0 var(--space-3);
  font-size: var(--text-lg);
}

/* Széles képernyőn a tartalom és az előnézet egymás mellett, az előnézet görgetéskor is látszik. */
.visual-editor {
  display: grid;
  gap: var(--space-4);
}

@media (min-width: 48rem) {
  .visual-editor {
    grid-template-columns: 16rem minmax(0, 1fr);
  }
}

.visual-editor[data-dragging] :deep(.insertion-point__btn) {
  opacity: 1;
}

.visual-editor[data-dragging] :deep(.insertion-point--blocked .insertion-point__btn) {
  opacity: 0.2;
}

.visual-editor__panel {
  position: relative;
  z-index: 1;
  margin: var(--space-3) 0;
  padding: var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-primary);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  /* A vászon a publikált oldal színeit viszi: a szerkesztő a felület színeit kapja vissza. */
  color: var(--color-text);
  font-family: var(--font);
  font-size: var(--text-md);
  line-height: var(--leading-normal);
  overflow-wrap: normal;
  text-align: left;
}

.editor-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-6);
}

.preview-pane__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-3);
}

.preview-pane__hint {
  font-size: var(--text-sm);
}

/* Az előnézet külön vászon felületen áll, hogy elváljon a szerkesztőtől. */
.preview-canvas {
  padding: var(--space-4);
  background: var(--color-canvas);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

/* Keskeny képernyőn a nézetváltó dönt, melyik panel látszik. */
@media (max-width: 63.99rem) {
  .view-toggle {
    display: inline-flex;
  }

  .editor-grid[data-view='edit'] .preview-pane,
  .editor-grid[data-view='preview'] .content-pane {
    display: none;
  }
}

@media (min-width: 64rem) {
  .editor-grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
    align-items: start;
  }

  .preview-pane {
    position: sticky;
    top: calc(var(--header-height) + var(--editor-bar-height));
    max-height: calc(100vh - var(--header-height) - var(--editor-bar-height) - var(--space-4));
    overflow-y: auto;
  }
}
</style>
