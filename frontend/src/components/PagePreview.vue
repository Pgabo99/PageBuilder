<script setup lang="ts">
import { computed, useSlots } from 'vue'

import AppIcon from '@/components/AppIcon.vue'
import RichText from '@/components/RichText.vue'
import {
  buttonClasses,
  componentLabel,
  componentSummary,
  entranceAnimation,
  buttonWrapClasses,
  cardsClasses,
  dividerClasses,
  alertMarker,
  alertVariant,
  headingClasses,
  MAX_FOOTER_LINKS,
  phoneHref,
  SAFE_URL,
  spacerHeight,
  MAX_ACCORDION_ITEMS,
  MAX_CARDS,
  GROUP_EXCLUDED_TYPES,
  MOVE_DRAG_TYPE,
  type InsertPath,
  MAX_COLUMN_ITEMS,
  MAX_COLUMNS,
  MAX_GROUP_ITEMS,
  NESTED_EXCLUDED_TYPES,
  MAX_SOCIAL,
  MAX_STATS,
} from '@/utils/components'
import { findBrandIcon, findIcon } from '@/utils/icons'
import type {
  AccordionComponent,
  AccordionItem,
  ColumnsColumn,
  ColumnsComponent,
  FooterLink,
  PageComponent,
} from '@/types/content'
import { pageStyle, type PageTheme, type WebsitePalette } from '@/utils/themes'

// Az előnézet a szerkesztett (akár mentetlen) tartalomból renderel, a publikált oldal megjelenésével.
// A gombok nem navigálnak; a kattintás csak az elemet jelöli ki a szerkesztőben (billentyűzettel a
// szerkesztő összefoglaló sorai érhetők el, ezért az előnézet rejtett a képernyőolvasók elől).
// A vizuális szerkesztő módban (`interactive`) a vászon elérhető a képernyőolvasóknak, és `insertable` esetén az
// elemek között az `insert` slot (beszúrási pont; az `path` a tartalomtömbre vonatkozik), az elemek után az
// `after-item` slot (pl. a szerkesztő) jelenik meg. A lábléc mögött nincs beszúrási pont. Az előnézetben
// nincs hivatkozás vagy gomb elem, ezért semmi nem navigál.
const props = defineProps<{
  components: readonly PageComponent[]
  theme?: PageTheme | null
  accent?: string | null
  palette?: WebsitePalette | null
  activeId?: string | null
  /** Oszlopba ágyazott előnézet: nincs saját téma és keret, a szülőtől örököl. */
  nested?: boolean
  /** Az elemek (a lábléc kivételével, beágyazva is) húzhatók: a `reorder-start`/`reorder-end` jelez. */
  reorderable?: boolean
  /** Beszúrási pontok (`insert` slot) az elemek között. */
  insertable?: boolean
  /** Nem rejtett a képernyőolvasók elől (a slotok tartalma elérhető). */
  interactive?: boolean
  /** Beágyazott lista: a tároló komponens azonosítója és a tárolórész (oszlop, accordion rész) azonosítója. */
  parentId?: string
  slotId?: string
}>()

defineSlots<{
  insert?(props: { index: number; path: InsertPath }): unknown
  'after-item'?(props: { component: PageComponent; index: number }): unknown
}>()

// Interaktív módban az elemek billentyűzettel is kijelölhetők (Enter, szóköz); a beágyazott elemek billentyűje nem
// jelöli ki a szülőjüket (csak a saját elem eseménye számít).
const emit = defineEmits<{
  select: [id: string]
  'reorder-start': [id: string]
  'reorder-end': []
}>()
const hasAfterItem = 'after-item' in useSlots()

function itemAttrs(component: PageComponent): Record<string, unknown> {
  if (!props.interactive) return {}
  const active = component.id === props.activeId
  // A konténer (oszlopok, accordion) beágyazott interaktív tartalmat hordoz, ezért nem gomb, csak csoport.
  const container = component.type === 'columns' || component.type === 'accordion'
  return {
    tabindex: 0,
    role: container ? 'group' : 'button',
    'aria-label': container
      ? `${componentLabel(component.type)} (Enter: kijelölés)`
      : `${componentLabel(component.type)}: ${componentSummary(component)}`,
    ...(container ? { 'aria-current': active ? 'true' : undefined } : { 'aria-pressed': active }),
    ...(props.reorderable && component.type !== 'footer'
      ? {
          draggable: true,
          onDragstart: (event: DragEvent) => {
            if (event.target !== event.currentTarget) return
            if (event.dataTransfer) {
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData(MOVE_DRAG_TYPE, component.id)
            }
            emit('reorder-start', component.id)
          },
          onDragend: (event: DragEvent) => {
            if (event.target === event.currentTarget) emit('reorder-end')
          },
        }
      : {}),
    onKeydown: (event: KeyboardEvent) => {
      if (event.target !== event.currentTarget) return
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      emit('select', component.id)
    },
  }
}

const style = computed(() => pageStyle(props.theme, props.accent, props.palette))

// A publikált oldalon a lábléc (legfeljebb egy) mindig a tartalom után áll, a szerkesztési sorrendtől függetlenül.
const shown = computed(() => {
  const footer = props.components.find((component) => component.type === 'footer')
  return [
    ...props.components.filter((component) => component.type !== 'footer'),
    ...(footer ? [footer] : []),
  ]
})

/** A lábléc megjeleníthető linkjei: felirattal és biztonságos céllal, legfeljebb a megengedett számban (mint a publikált oldalon). */
const footerLinks = (links: readonly FooterLink[] | null | undefined): FooterLink[] =>
  (links ?? []).filter((link) => link.label && SAFE_URL.test(link.url)).slice(0, MAX_FOOTER_LINKS)

// A belépési animációt a kijelölt elem mutatja be (kijelöléskor és az érték váltásakor egyszer lejátszva).
const shownAnimation = (component: PageComponent): string | undefined =>
  component.id === props.activeId ? (entranceAnimation(component) ?? undefined) : undefined

// Mint a publikált oldalon: legfeljebb a megengedett oszlop- és elemszám, oszlopban konténer és lábléc nélkül.
const columnList = (component: ColumnsComponent): ColumnsColumn[] =>
  (Array.isArray(component.columns) ? component.columns : [])
    .slice(0, MAX_COLUMNS)
    .map((column) => ({
      id: column.id,
      items: (Array.isArray(column.items) ? column.items : [])
        .filter((item) => !NESTED_EXCLUDED_TYPES.includes(item.type))
        .slice(0, MAX_COLUMN_ITEMS),
    }))

// Mint a publikált oldalon: az exkluzív accordion részei közös, biztonságos nevet kapnak; a csoportban legfeljebb
// a megengedett számú elem van, konténer, accordion és lábléc nélkül.
const accordionName = (component: AccordionComponent): string | undefined => {
  const id = component.id.replace(/[^A-Za-z0-9_-]/g, '')
  return component.exclusive === true && id !== '' ? `acc-${id}` : undefined
}

const groupItems = (item: AccordionItem): PageComponent[] =>
  (Array.isArray(item.components) ? item.components : [])
    .filter((child) => !GROUP_EXCLUDED_TYPES.includes(child.type))
    .slice(0, MAX_GROUP_ITEMS)

// A beszúrási pont megjelenített indexe → a tartalomtömb indexe (a lábléc megjelenítve mindig a végén áll).
// Beágyazva a megjelenített lista csak érvénytelen (a szabályokat sértő) adatnál rövidebb a tartalomnál.
const footerIndex = computed(() =>
  props.nested ? -1 : props.components.findIndex((component) => component.type === 'footer'),
)
const contentIndex = (shownIndex: number): number =>
  footerIndex.value >= 0 && shownIndex > footerIndex.value ? shownIndex + 1 : shownIndex
const insertPath = (shownIndex: number) => ({
  parentId: props.parentId ?? null,
  ...(props.slotId === undefined ? {} : { slot: props.slotId }),
  index: contentIndex(shownIndex),
})

const level = (value: number): number => Math.min(6, Math.max(1, Math.trunc(value) || 2))
</script>

<template>
  <div
    :class="nested ? 'preview__column' : 'preview'"
    :style="nested ? undefined : style"
    :aria-hidden="interactive ? undefined : 'true'"
  >
    <p v-if="components.length === 0 && !nested" class="preview__empty">Az oldal még üres.</p>
    <template v-for="(component, shownIndex) in shown" :key="component.id">
      <slot
        v-if="insertable"
        name="insert"
        :index="insertPath(shownIndex).index"
        :path="insertPath(shownIndex)"
      />
      <component
        :is="`h${level(component.level)}`"
        v-if="component.type === 'heading'"
        class="preview__item"
        :class="[{ 'preview__item--active': component.id === activeId }, headingClasses(component)]"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        <AppIcon v-if="component.icon" class="preview__icon" :name="component.icon" />{{
          component.text
        }}
      </component>
      <div
        v-else-if="component.type === 'columns'"
        class="preview__item preview__columns"
        :class="[
          `preview__columns--${Math.min(columnList(component).length, MAX_COLUMNS)}`,
          { 'preview__item--active': component.id === activeId },
        ]"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click.self="emit('select', component.id)"
      >
        <PagePreview
          v-for="column in columnList(component)"
          :key="column.id"
          nested
          :components="column.items"
          :active-id="activeId"
          :insertable="insertable"
          :interactive="interactive"
          :reorderable="reorderable"
          :parent-id="component.id"
          :slot-id="column.id"
          @select="emit('select', $event)"
          @reorder-start="emit('reorder-start', $event)"
          @reorder-end="emit('reorder-end')"
        >
          <template #insert="scope"><slot name="insert" v-bind="scope" /></template>
          <template #after-item="scope"><slot name="after-item" v-bind="scope" /></template>
        </PagePreview>
      </div>
      <div
        v-else-if="component.type === 'text' && component.format === 'markdown'"
        class="preview__item preview__rich"
        :class="{ 'preview__item--active': component.id === activeId }"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        <RichText :source="component.text" />
      </div>
      <p
        v-else-if="component.type === 'text'"
        class="preview__item"
        :class="{ 'preview__item--active': component.id === activeId }"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        {{ component.text }}
      </p>
      <div
        v-else-if="component.type === 'cards'"
        class="preview__item preview__cards"
        :class="[{ 'preview__item--active': component.id === activeId }, cardsClasses(component)]"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        <article
          v-for="card in component.cards.slice(0, MAX_CARDS)"
          :key="card.id"
          class="preview__card"
        >
          <div v-if="findIcon(card.icon)" class="preview__card-icon">
            <AppIcon :name="card.icon" />
          </div>
          <h3>{{ card.title }}</h3>
          <p v-if="card.text">{{ card.text }}</p>
          <p v-if="card.label && card.url && SAFE_URL.test(card.url)" class="preview__card-action">
            <span class="preview__button">{{ card.label }}</span>
          </p>
        </article>
      </div>
      <!-- A részek natív details elemek: a kattintás nyit/csuk, és közben a komponenst is kijelöli. A
           summary nem fókuszálható (tabindex -1), mert az előnézet a képernyőolvasók elől rejtett. -->
      <div
        v-else-if="component.type === 'accordion'"
        class="preview__item preview__accordion"
        :class="{ 'preview__item--active': component.id === activeId }"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        <details
          v-for="item in component.items.slice(0, MAX_ACCORDION_ITEMS)"
          :key="item.id"
          :open="item.open === true"
          :name="accordionName(component)"
        >
          <summary :tabindex="interactive ? undefined : -1">
            <AppIcon v-if="item.icon" class="preview__icon" :name="item.icon" />{{ item.title }}
          </summary>
          <p>{{ item.text }}</p>
          <!-- A beágyazott elemre kattintás a beágyazott elemet jelöli ki, nem az accordiont. -->
          <div
            v-if="!nested && (groupItems(item).length || insertable)"
            class="preview__group"
            @click.stop
          >
            <PagePreview
              nested
              :components="groupItems(item)"
              :active-id="activeId"
              :insertable="insertable"
              :interactive="interactive"
              :reorderable="reorderable"
              :parent-id="component.id"
              :slot-id="item.id"
              @select="emit('select', $event)"
              @reorder-start="emit('reorder-start', $event)"
              @reorder-end="emit('reorder-end')"
            >
              <template #insert="scope"><slot name="insert" v-bind="scope" /></template>
              <template #after-item="scope"><slot name="after-item" v-bind="scope" /></template>
            </PagePreview>
          </div>
        </details>
      </div>
      <footer
        v-else-if="component.type === 'footer'"
        class="preview__item preview__footer"
        :class="{ 'preview__item--active': component.id === activeId }"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        <ul v-if="footerLinks(component.links).length" class="preview__footer-links">
          <li v-for="link in footerLinks(component.links)" :key="link.id">
            <span class="preview__footer-link">{{ link.label }}</span>
          </li>
        </ul>
        <address v-if="component.email || phoneHref(component.phone) || component.address">
          <span v-if="component.email" class="preview__footer-link">{{ component.email }}</span>
          <span v-if="phoneHref(component.phone)" class="preview__footer-link">{{
            component.phone
          }}</span>
          <span v-if="component.address">{{ component.address }}</span>
        </address>
        <p v-if="component.copyright" class="preview__footer-copyright">
          {{ component.copyright }}
        </p>
      </footer>
      <ul
        v-else-if="component.type === 'social'"
        class="preview__item preview__social"
        :class="{ 'preview__item--active': component.id === activeId }"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        <template v-for="link in component.items.slice(0, MAX_SOCIAL)" :key="link.id">
          <li v-if="findBrandIcon(link.platform) && SAFE_URL.test(link.url)">
            <span class="preview__social-link"><AppIcon :name="link.platform" brand /></span>
          </li>
        </template>
      </ul>
      <div
        v-else-if="component.type === 'stats'"
        class="preview__item preview__stats"
        :class="{ 'preview__item--active': component.id === activeId }"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        <div
          v-for="stat in component.items.slice(0, MAX_STATS)"
          :key="stat.id"
          class="preview__stat"
        >
          <div v-if="findIcon(stat.icon)" class="preview__stat-icon">
            <AppIcon :name="stat.icon" />
          </div>
          <p class="preview__stat-value">{{ stat.prefix }}{{ stat.value }}{{ stat.suffix }}</p>
          <p class="preview__stat-label">{{ stat.label }}</p>
        </div>
      </div>
      <figure
        v-else-if="component.type === 'quote'"
        class="preview__item preview__quote"
        :class="{ 'preview__item--active': component.id === activeId }"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        <blockquote>
          <p>{{ component.text }}</p>
        </blockquote>
        <figcaption v-if="component.author || component.source">
          {{ component.author }}<template v-if="component.author && component.source">, </template
          ><cite v-if="component.source"
            ><span
              v-if="component.source_url && SAFE_URL.test(component.source_url)"
              class="preview__quote-link"
              >{{ component.source }}</span
            ><template v-else>{{ component.source }}</template></cite
          >
        </figcaption>
      </figure>
      <div
        v-else-if="component.type === 'alert'"
        class="preview__item preview__alert"
        :class="[
          { 'preview__item--active': component.id === activeId },
          `preview__alert--${alertVariant(component.variant)}`,
        ]"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        <span class="preview__alert-icon">
          <AppIcon v-if="findIcon(component.icon)" :name="component.icon" />
          <template v-else>{{ alertMarker(component.variant) }}</template>
        </span>
        <div class="preview__alert-body">
          <strong v-if="component.title" class="preview__alert-title">{{ component.title }}</strong>
          <p>{{ component.text }}</p>
        </div>
      </div>
      <!-- A szaggatott keret csak szerkesztői jelölés (hogy a térköz ne tűnjön üres elemnek); a publikált oldalon nincs. -->
      <div
        v-else-if="component.type === 'spacer'"
        class="preview__item preview__spacer"
        :class="{ 'preview__item--active': component.id === activeId }"
        :style="{ height: `${spacerHeight(component.height)}rem` }"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      ></div>
      <div
        v-else-if="component.type === 'divider'"
        class="preview__item preview__divider-wrap"
        :class="{ 'preview__item--active': component.id === activeId }"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        <hr class="preview__divider" :class="dividerClasses(component)" />
      </div>
      <p
        v-else-if="component.type === 'button' && SAFE_URL.test(component.url)"
        class="preview__item"
        :class="[
          { 'preview__item--active': component.id === activeId },
          buttonWrapClasses(component),
        ]"
        :data-component-id="component.id"
        v-bind="itemAttrs(component)"
        :data-animation="shownAnimation(component)"
        @click="emit('select', component.id)"
      >
        <span class="preview__button" :class="buttonClasses(component)">{{ component.label }}</span>
      </p>
      <slot
        v-if="insertable || hasAfterItem"
        name="after-item"
        :component="component"
        :index="components.indexOf(component)"
      />
    </template>
    <slot
      v-if="insertable && footerIndex < 0"
      name="insert"
      :index="insertPath(shown.length).index"
      :path="insertPath(shown.length)"
    />
  </div>
</template>

<style scoped>
.preview {
  padding: 1rem;
  font-family:
    system-ui,
    -apple-system,
    'Segoe UI',
    Roboto,
    sans-serif;
  line-height: 1.6;
  color: var(--text);
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow-wrap: anywhere;
}

.preview__item {
  cursor: pointer;
  border-radius: 0.25rem;
}

/* A kijelölés csak szerkesztői jelölés: a publikált HTML-ben nincs ilyen. */
.preview__item--active {
  outline: 2px solid var(--accent);
  outline-offset: 4px;
  background: color-mix(in srgb, var(--accent) 10%, transparent);
}

/* Mint a publikált oldal `.heading--*` szabályai: a megjelenési méret és az igazítás a szinttől független. */
.preview__heading--small,
.preview__heading--medium,
.preview__heading--large,
.preview__heading--xlarge {
  line-height: 1.25;
}

.preview__heading--small {
  font-size: 1.25rem;
}

.preview__heading--medium {
  font-size: 1.75rem;
}

.preview__heading--large {
  font-size: clamp(1.75rem, 6vw, 2.5rem);
}

.preview__heading--xlarge {
  font-size: clamp(2rem, 9vw, 3.5rem);
}

.preview__heading--left {
  text-align: left;
}

.preview__heading--center {
  text-align: center;
}

.preview__heading--right {
  text-align: right;
}

/* Mint a publikált oldal `.icon` szabálya: a kiemelőszínt veszi át. */
.preview__icon {
  margin-right: 0.4em;
  color: var(--accent);
  vertical-align: -0.15em;
}

/* Mint a publikált oldal kártyái: reszponzív rács media query nélkül. */
.preview__cards {
  --gap: 1rem;
  --pad: 1rem;
  --radius: 0.75rem;
  --border-width: 1px;
  --shadow: none;
  --icon-size: 1.75rem;

  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: var(--gap);
  margin: 1rem 0;
}

.preview__card {
  padding: var(--pad);
  border: var(--border-width) solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}

.preview__card-icon .icon {
  width: var(--icon-size);
  height: var(--icon-size);
  margin-bottom: 0.25rem;
  color: var(--accent);
}

/* A kártyacsoport elrendezési módosítói: mint a publikált oldal `.cards--*` szabályai. */
.preview__cards--columns-1 {
  --cols: 1;
}

.preview__cards--columns-2 {
  --cols: 2;
}

.preview__cards--columns-3 {
  --cols: 3;
}

.preview__cards--columns-4 {
  --cols: 4;
}

.preview__cards--columns-1,
.preview__cards--columns-2,
.preview__cards--columns-3,
.preview__cards--columns-4 {
  grid-template-columns: repeat(
    auto-fit,
    minmax(max(14rem, calc((100% - (var(--cols) - 1) * var(--gap)) / var(--cols))), 1fr)
  );
}

.preview__cards--icon-position-top-center .preview__card-icon {
  text-align: center;
}

.preview__cards--icon-position-left .preview__card,
.preview__cards--icon-position-right .preview__card {
  display: grid;
  align-content: start;
  column-gap: 0.75rem;
}

.preview__cards--icon-position-left .preview__card {
  grid-template-columns: auto 1fr;
}

.preview__cards--icon-position-right .preview__card {
  grid-template-columns: 1fr auto;
}

.preview__cards--icon-position-left .preview__card > *,
.preview__cards--icon-position-right .preview__card > * {
  grid-column: 1;
}

.preview__cards--icon-position-left .preview__card > * {
  grid-column: 2;
}

.preview__cards--icon-position-left .preview__card > .preview__card-icon {
  grid-row: 1 / span 4;
  grid-column: 1;
}

.preview__cards--icon-position-right .preview__card > .preview__card-icon {
  grid-row: 1 / span 4;
  grid-column: 2;
}

.preview__cards--icon-size-small {
  --icon-size: 1.25rem;
}

.preview__cards--icon-size-medium {
  --icon-size: 1.75rem;
}

.preview__cards--icon-size-large {
  --icon-size: 2.5rem;
}

.preview__cards--text-align-left .preview__card {
  text-align: left;
}

.preview__cards--text-align-center .preview__card {
  text-align: center;
}

.preview__cards--text-align-right .preview__card {
  text-align: right;
}

.preview__cards--button-position-left .preview__card-action {
  text-align: left;
}

.preview__cards--button-position-center .preview__card-action {
  text-align: center;
}

.preview__cards--button-position-right .preview__card-action {
  text-align: right;
}

.preview__cards--border-none {
  --border-width: 0px;
}

.preview__cards--border-thin {
  --border-width: 1px;
}

.preview__cards--border-thick {
  --border-width: 3px;
}

.preview__cards--shadow-none {
  --shadow: none;
}

.preview__cards--shadow-small {
  --shadow: 0 1px 3px rgb(0 0 0 / 20%);
}

.preview__cards--shadow-medium {
  --shadow: 0 6px 16px rgb(0 0 0 / 25%);
}

.preview__cards--radius-none {
  --radius: 0;
}

.preview__cards--radius-small {
  --radius: 0.375rem;
}

.preview__cards--radius-medium {
  --radius: 0.75rem;
}

.preview__cards--radius-large {
  --radius: 1.25rem;
}

.preview__cards--gap-small {
  --gap: 0.5rem;
}

.preview__cards--gap-medium {
  --gap: 1rem;
}

.preview__cards--gap-large {
  --gap: 2rem;
}

.preview__cards--padding-small {
  --pad: 0.5rem;
}

.preview__cards--padding-medium {
  --pad: 1rem;
}

.preview__cards--padding-large {
  --pad: 2rem;
}

.preview__card h3 {
  margin: 0.25rem 0 0.5rem;
  font-size: 1.1rem;
}

.preview__card p {
  margin: 0.5rem 0;
}

/* Mint a publikált oldal accordionja. */
.preview__accordion {
  margin: 1rem 0;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 0.75rem;
}

.preview__accordion summary .preview__icon {
  margin-right: 0.5rem;
}

.preview__group {
  padding: 0 1rem 1rem;
}

.preview__accordion details + details {
  border-top: 1px solid var(--border);
}

.preview__accordion summary {
  padding: 0.75rem 1rem;
  font-weight: 600;
  cursor: pointer;
}

.preview__accordion details[open] summary {
  color: var(--accent);
}

.preview__accordion details p {
  margin: 0;
  padding: 0 1rem 1rem;
}

/* Mint a publikált oldal `.site-footer` szabályai; a linkek az előnézetben nem navigálnak. */
.preview__footer {
  padding: 1rem 0 0;
  margin-top: 2rem;
  font-size: 0.9rem;
  border-top: 1px solid var(--border);
}

.preview__footer-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  padding: 0;
  margin: 0 0 0.75rem;
  list-style: none;
}

.preview__footer address {
  margin: 0 0 0.75rem;
  font-style: normal;
}

.preview__footer address > * {
  display: block;
}

.preview__footer p {
  margin: 0;
}

.preview__footer-link {
  color: var(--primary);
  text-decoration: underline;
}

/* Mint a publikált oldal `.social` szabályai; a hivatkozás az előnézetben nem navigál. */
.preview__social {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  padding: 0;
  margin: 1rem 0;
  list-style: none;
}

.preview__social-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.5rem;
  height: 2.5rem;
  color: var(--accent);
  border: 1px solid var(--border);
  border-radius: 50%;
}

.preview__social-link .icon {
  width: 1.25rem;
  height: 1.25rem;
}

/* Mint a publikált oldal `.stats` szabályai. */
.preview__stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  gap: 1rem;
  margin: 1.5rem 0;
  text-align: center;
}

.preview__stat-icon .icon {
  width: 1.75rem;
  height: 1.75rem;
  margin-bottom: 0.25rem;
  color: var(--accent);
}

.preview__stat-value {
  margin: 0;
  font-size: 2rem;
  font-weight: 700;
  line-height: 1.2;
}

.preview__stat-label {
  margin: 0.25rem 0 0;
}

/* Mint a publikált oldal `.quote` szabályai; a forráslink az előnézetben nem navigál. */
.preview__quote {
  padding: 0.25rem 1rem;
  margin: 1.5rem 0;
  border-left: 4px solid var(--accent);
}

.preview__quote blockquote {
  margin: 0;
  font-size: 1.125rem;
  font-style: italic;
}

.preview__quote blockquote p {
  margin: 0;
}

.preview__quote figcaption {
  margin-top: 0.5rem;
  font-size: 0.9rem;
}

.preview__quote figcaption::before {
  content: '— ';
}

.preview__quote cite {
  font-style: normal;
}

.preview__quote-link {
  color: var(--primary);
  text-decoration: underline;
}

/* Mint a publikált oldal `.alert` szabályai. */
.preview__alert {
  --alert-color: #2563eb;

  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  padding: 0.75rem 1rem;
  margin: 1rem 0;
  color: var(--text);
  background: color-mix(in srgb, var(--alert-color) 12%, var(--bg));
  border: 1px solid color-mix(in srgb, var(--alert-color) 40%, var(--bg));
  border-left: 4px solid var(--alert-color);
  border-radius: 0.5rem;
}

.preview__alert--success {
  --alert-color: #16a34a;
}

.preview__alert--warning {
  --alert-color: #d97706;
}

.preview__alert--error {
  --alert-color: #dc2626;
}

.preview__alert-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  font-weight: 700;
  line-height: 1;
}

.preview__alert-icon .icon {
  width: 1.25rem;
  height: 1.25rem;
  margin: 0;
  color: inherit;
}

.preview__alert-body {
  min-width: 0;
}

.preview__alert-title {
  display: block;
}

.preview__alert-body p {
  margin: 0;
}

.preview__spacer {
  border: 1px dashed var(--border);
  border-radius: 0.25rem;
}

/* Mint a publikált oldal `.divider` szabályai; a körítés a kattintható felület. */
.preview__divider-wrap {
  padding: 0.25rem 0;
}

.preview__divider {
  margin: 1.5rem 0;
  border: 0;
  border-top: var(--divider-width, 1px) var(--divider-style, solid)
    var(--divider-color, var(--border));
}

.preview__divider--thickness-thin {
  --divider-width: 1px;
}

.preview__divider--thickness-medium {
  --divider-width: 2px;
}

.preview__divider--thickness-thick {
  --divider-width: 4px;
}

.preview__divider--style-solid {
  --divider-style: solid;
}

.preview__divider--style-dashed {
  --divider-style: dashed;
}

.preview__divider--style-dotted {
  --divider-style: dotted;
}

.preview__divider--color-border {
  --divider-color: var(--border);
}

.preview__divider--color-text {
  --divider-color: var(--text);
}

.preview__divider--color-accent {
  --divider-color: var(--accent);
}

/* Mint a publikált oldal `.rich` szabályai: a hivatkozás az elsődleges szín, a lista behúzott. */
.preview__rich :deep(a) {
  color: var(--primary);
}

.preview__rich :deep(ul),
.preview__rich :deep(ol) {
  padding-left: 1.5rem;
}

/* Belépési animáció bemutatása: csak a kijelölt elemen; reduced-motion alatt a tokenek 0 ms-ra állnak. */
.preview__item[data-animation] {
  animation: var(--motion-slow) ease-out both;
}

.preview__item[data-animation='fade-in'] {
  animation-name: preview-fade-in;
}

.preview__item[data-animation='slide-up'] {
  animation-name: preview-slide-up;
}

.preview__item[data-animation='slide-left'] {
  animation-name: preview-slide-left;
}

.preview__item[data-animation='slide-right'] {
  animation-name: preview-slide-right;
}

.preview__item[data-animation='scale-in'] {
  animation-name: preview-scale-in;
}

@keyframes preview-fade-in {
  from {
    opacity: 0;
  }
}

@keyframes preview-slide-up {
  from {
    opacity: 0;
    transform: translateY(1.5rem);
  }
}

@keyframes preview-slide-left {
  from {
    opacity: 0;
    transform: translateX(1rem);
  }
}

@keyframes preview-slide-right {
  from {
    opacity: 0;
    transform: translateX(-1rem);
  }
}

@keyframes preview-scale-in {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
}

/* Oszlopok: ugyanaz a rács, mint a publikált oldalon; kis képernyőn egymás alá törnek. */
.preview__columns {
  --cols: 2;

  display: grid;
  grid-template-columns: repeat(
    auto-fit,
    minmax(max(14rem, calc((100% - (var(--cols) - 1) * 1.5rem) / var(--cols))), 1fr)
  );
  gap: 1.5rem;
  margin: 1rem 0;
}

.preview__columns--3 {
  --cols: 3;
}

.preview__empty {
  margin: 0;
  opacity: 0.7;
}

.preview__button {
  display: inline-block;
  box-sizing: border-box;
  max-width: 100%;
  padding: 0.5rem 1rem;
  font-weight: 600;
  color: var(--on-accent);
  background: var(--accent);
  border-radius: 0.5rem;
}

/* Mint a publikált oldal `.button--*` szabályai. */
.preview__button--outline {
  color: var(--accent);
  background: transparent;
  box-shadow: inset 0 0 0 2px var(--accent);
}

.preview__button--soft {
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 15%, transparent);
}

.preview__button--link {
  padding-inline: 0;
  color: var(--accent);
  text-decoration: underline;
  background: transparent;
}

.preview__button--small {
  padding: 0.25rem 0.75rem;
  font-size: 0.875rem;
}

.preview__button--medium {
  padding: 0.5rem 1rem;
}

.preview__button--large {
  padding: 0.75rem 1.5rem;
  font-size: 1.125rem;
}

.preview__button--r-none {
  border-radius: 0;
}

.preview__button--r-small {
  border-radius: 0.25rem;
}

.preview__button--r-medium {
  border-radius: 0.5rem;
}

.preview__button--r-full {
  border-radius: 999px;
}

.preview__button-wrap--left {
  text-align: left;
}

.preview__button-wrap--center {
  text-align: center;
}

.preview__button-wrap--right {
  text-align: right;
}
</style>
