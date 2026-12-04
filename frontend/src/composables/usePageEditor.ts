import { computed, reactive, ref, type Ref } from 'vue'

import { errorMessage, ValidationError } from '@/api/client'
import { pagesApi } from '@/api/pages'
import { websitesApi } from '@/api/websites'
import { useToast } from '@/composables/useToast'
import type { ComponentType, Page, PageComponent, Website } from '@/types/content'
import {
  cloneComponent,
  componentTypes,
  createComponent,
  holdsComponent,
  insertAt,
  insertionError,
  type InsertPath,
  moveComponent,
  moveItem,
  pageTargets,
  type PageTarget,
} from '@/utils/components'

export interface SaveFailure {
  /** Az oldalbeállítások (cím, webcím) hibásak. */
  settings: boolean
  /** Az első hibás legfelső szintű komponens azonosítója. */
  componentId: string | null
}

/**
 * Az oldalszerkesztő állapota és lista-műveletei (mindkét szerkesztési mód közös adatmodellje).
 * A DOM-hoz kötött részek (fókusz, görgetés, húzás) és a nézet-állapot a nézetben maradnak.
 */
export function usePageEditor(pageId: Ref<number>, onSaveFailure?: (failure: SaveFailure) => void) {
  const toast = useToast()

  const page = ref<Page | null>(null)
  const loading = ref(true)
  const loadError = ref<string | null>(null)
  const targets = ref<PageTarget[]>([])
  // A webhely oldalai (az oldalsávhoz); hiba esetén üres.
  const sitePages = ref<Page[]>([])
  // A webhely megjelenése az előnézethez; hiba esetén az alapértelmezett megjelenés marad.
  const website = ref<Website | null>(null)

  const form = reactive<{ title: string; slug: string; content: PageComponent[] }>({
    title: '',
    slug: '',
    content: [],
  })
  const saved = ref('')
  const saving = ref(false)
  const errors = ref<Record<string, string[]>>({})
  const message = ref<string | null>(null)

  // Az aktív komponens csak szerkesztői állapot: nem része a mentett tartalomnak és a pillanatképnek.
  const activeId = ref<string | null>(null)

  const snapshot = () =>
    JSON.stringify({ title: form.title, slug: form.slug, content: form.content })
  const dirty = computed(() => saved.value !== '' && snapshot() !== saved.value)

  // Gyors oldalváltásnál az elavult válasz nem írhatja felül a legutóbb kért oldalt.
  let loadSeq = 0

  async function load(): Promise<void> {
    const seq = ++loadSeq
    loading.value = true
    loadError.value = null
    // Oldalváltáskor (azonos nézetpéldány) nem maradhat a régi oldal hibája vagy kijelölése.
    errors.value = {}
    message.value = null
    activeId.value = null
    try {
      const loaded = await pagesApi.get(pageId.value)
      if (seq !== loadSeq) return
      page.value = loaded
      form.title = page.value.title
      form.slug = page.value.slug
      form.content = page.value.content
      saved.value = snapshot()
      void loadTargets(page.value.website_id, seq)
    } catch (e) {
      if (seq === loadSeq) loadError.value = errorMessage(e)
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  // A javaslatok kiegészítők: a hibájuk nem akadályozza a szerkesztést.
  async function loadTargets(websiteId: number, seq: number): Promise<void> {
    try {
      const [loaded, pages] = await Promise.all([
        websitesApi.get(websiteId),
        pagesApi.list(websiteId),
      ])
      if (seq !== loadSeq) return
      website.value = loaded
      targets.value = pageTargets(loaded.slug, pages)
      sitePages.value = pages
    } catch {
      if (seq !== loadSeq) return
      targets.value = []
      sitePages.value = []
    }
  }

  async function save(): Promise<void> {
    if (saving.value) return
    saving.value = true
    errors.value = {}
    message.value = null
    try {
      const updated = await pagesApi.update(pageId.value, {
        title: form.title,
        slug: form.slug,
        content: form.content,
      })
      page.value = updated
      saved.value = snapshot()
      toast.success('Oldal mentve.')
    } catch (e) {
      if (e instanceof ValidationError) {
        errors.value = e.errors
        message.value = 'Javítsd a jelölt mezőket, majd mentsd újra.'
        const firstInvalid = Object.keys(e.errors)
          .map((key) => /^content\.(\d+)\./.exec(key)?.[1])
          .filter((index): index is string => index !== undefined)
          .map(Number)
          .sort((a, b) => a - b)[0]
        onSaveFailure?.({
          settings: Boolean(e.errors.title || e.errors.slug),
          componentId: firstInvalid === undefined ? null : (form.content[firstInvalid]?.id ?? null),
        })
      } else {
        message.value = errorMessage(e)
      }
    } finally {
      saving.value = false
    }
  }

  function toggleActive(id: string, parentId?: string): void {
    activeId.value = activeId.value === id ? (parentId ?? null) : id
  }

  // Az oszlopkonténer nyitva van, amíg az aktív elem ő maga vagy a beágyazott elemei egyike.
  function toggleComponent(component: PageComponent): void {
    activeId.value = holdsComponent(component, activeId.value) ? null : component.id
  }

  // A felső szintű választó tiltásai a beszúrás szabályaiból (egy lábléc, az oldal komponensszám-korlátja); a szerver is ellenőrzi.
  const topLevelDisabled = computed(() => {
    const path = { parentId: null, index: form.content.length }
    return Object.fromEntries(
      componentTypes
        .map((item) => [item.type, insertionError(form.content, path, item.type)] as const)
        .filter(([, reason]) => reason !== null),
    ) as Partial<Record<ComponentType, string>>
  })

  /** Új komponens a lista végére; az azonosítót adja vissza (szabálysértésnél `null`, a tartalom érintetlen). */
  function add(type: ComponentType): string | null {
    const component = createComponent(type)
    const next = insertAt(form.content, { parentId: null, index: form.content.length }, component)
    if (!next) return null
    form.content = next
    return component.id
  }

  /** Új komponens tetszőleges (érvényes) helyre, akár beágyazva; szabálysértésnél `null` és a tartalom érintetlen. */
  function insert(type: ComponentType, path: InsertPath): string | null {
    const component = createComponent(type)
    const next = insertAt(form.content, path, component)
    if (!next) return null
    form.content = next
    return component.id
  }

  function duplicate(index: number): string | null {
    const source = form.content[index]
    if (!source) return null
    const copy = cloneComponent(source)
    form.content.splice(index + 1, 0, copy)
    return copy.id
  }

  function remove(index: number): void {
    if (form.content[index]?.id === activeId.value) activeId.value = null
    form.content.splice(index, 1)
  }

  function move(from: number, to: number): void {
    form.content = moveItem(form.content, from, to)
  }

  /** Áthelyezés bármely szintről bármely (érvényes) helyre; tiltott vagy semmit sem változtató mozgásnál `false`. */
  function moveTo(id: string, path: InsertPath): boolean {
    const next = moveComponent(form.content, id, path)
    if (!next) return false
    form.content = next
    return true
  }

  // A szerver hibái "content.<index>.<mező>" kulccsal érkeznek: komponensenként szűrjük.
  function componentErrors(index: number): Record<string, string[]> {
    const prefix = `content.${index}.`
    return Object.fromEntries(
      Object.entries(errors.value)
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, value]) => [key.slice(prefix.length), value]),
    )
  }

  return {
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
    add,
    insert,
    duplicate,
    remove,
    move,
    moveTo,
    componentErrors,
  }
}
