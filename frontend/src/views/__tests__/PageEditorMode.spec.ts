import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { RouterView } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ValidationError } from '@/api/client'
import { pagesApi } from '@/api/pages'
import { websitesApi } from '@/api/websites'
import { COMPONENT_DRAG_TYPE } from '@/utils/components'
import { useConfirm } from '@/composables/useConfirm'
import router from '@/router'
import { useAuthStore } from '@/stores/auth'
import type { Page, PagePayload, Website } from '@/types/content'

vi.mock('@/api/pages', () => ({
  pagesApi: {
    get: vi.fn<(id: number) => Promise<Page>>(),
    update: vi.fn<(id: number, payload: PagePayload) => Promise<Page>>(),
    list: vi.fn<(websiteId: number) => Promise<Page[]>>(),
    create: vi.fn<(websiteId: number, payload: PagePayload) => Promise<Page>>(),
    remove: vi.fn<(id: number) => Promise<void>>(),
  },
}))

vi.mock('@/api/websites', () => ({
  websitesApi: { get: vi.fn<(id: number) => Promise<Website>>() },
}))

// Átmenet nélküli TransitionGroup: a tesztek ne várjanak az animációra.
const PlainGroup = defineComponent({
  props: { tag: { type: String, default: 'div' } },
  setup:
    (props, { slots }) =>
    () =>
      h(props.tag, slots.default?.()),
})

vi.mock('@/composables/editorModeAvailability', () => ({ VISUAL_MODE_AVAILABLE: true }))

const page: Page = {
  id: 3,
  website_id: 1,
  title: 'Kezdőlap',
  slug: 'kezdolap',
  position: 1,
  content: [
    { id: 'a', type: 'heading', text: 'Első', level: 1 },
    { id: 'b', type: 'text', text: 'Második' },
  ],
  created_at: '',
  updated_at: '',
}

// A Node 26 saját (kísérleti) localStorage-a elfedi a jsdom-ét, ezért memóriabeli tárhelyet telepítünk.
function installStorage(overrides: Partial<Pick<Storage, 'getItem' | 'setItem'>> = {}) {
  const data = new Map<string, string>()
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    ...overrides,
  }
  Object.defineProperty(window, 'localStorage', { value: storage, configurable: true })
  return storage
}

const mounted: VueWrapper[] = []

async function mountEditor() {
  await router.replace('/pages/3')
  const wrapper = mount(
    { render: () => h(RouterView) },
    { global: { plugins: [router], stubs: { 'transition-group': PlainGroup } } },
  )
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

const modeButton = (wrapper: VueWrapper, label: string) =>
  wrapper
    .findAll('[aria-label="Szerkesztési mód"] button')
    .find((button) => button.text() === label)!

describe('PageEditorView szerkesztési mód', () => {
  afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()))

  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    const auth = useAuthStore()
    auth.user = { id: 1, name: 'A', email: 'a@example.com' }
    auth.initialized = true
    vi.mocked(pagesApi.get).mockReset().mockResolvedValue(structuredClone(page))
    vi.mocked(pagesApi.update).mockReset()
    vi.mocked(pagesApi.list).mockReset().mockResolvedValue([page])
    vi.mocked(websitesApi.get).mockReset().mockRejectedValue(new Error('nincs'))
  })

  it('alapból kétoszlopos, a váltó mindkét módot felkínálja', async () => {
    const wrapper = await mountEditor()

    expect(wrapper.find('.editor-grid').exists()).toBe(true)
    expect(modeButton(wrapper, 'Kétoszlopos').attributes('aria-pressed')).toBe('true')
    expect(modeButton(wrapper, 'Vizuális').attributes('aria-pressed')).toBe('false')
  })

  it('módváltáskor a szerkesztő állapota megmarad (cím, mentetlen jelzés, tartalom), és a választás megmarad', async () => {
    const wrapper = await mountEditor()
    await wrapper.find('.page-settings__toggle').trigger('click')
    await wrapper.find('input').setValue('Új cím')
    expect(wrapper.text()).toContain('Nem mentett módosítások')

    await modeButton(wrapper, 'Vizuális').trigger('click')
    await flushPromises()
    expect(wrapper.find('.editor-grid').exists()).toBe(false)
    expect(wrapper.find('.visual-editor').exists()).toBe(true)
    expect(wrapper.text()).toContain('Nem mentett módosítások')
    expect(window.localStorage.getItem('editor-mode')).toBe('visual')
    expect(pagesApi.get).toHaveBeenCalledTimes(1)

    await modeButton(wrapper, 'Kétoszlopos').trigger('click')
    await flushPromises()
    expect(wrapper.find('.editor-grid').exists()).toBe(true)
    expect(wrapper.text()).toContain('Nem mentett módosítások')
    expect(wrapper.findAll('.component')).toHaveLength(2)
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('Új cím')
    expect(pagesApi.get).toHaveBeenCalledTimes(1)
  })

  it('a mentett vizuális választás a következő megnyitáskor él', async () => {
    window.localStorage.setItem('editor-mode', 'visual')
    const wrapper = await mountEditor()

    expect(wrapper.find('.visual-editor').exists()).toBe(true)
    expect(modeButton(wrapper, 'Vizuális').attributes('aria-pressed')).toBe('true')
  })

  describe('vizuális vászon', () => {
    async function visual() {
      window.localStorage.setItem('editor-mode', 'visual')
      return mountEditor()
    }
    const item = (wrapper: VueWrapper, id: string) =>
      wrapper.find(`.visual-editor .preview__item[data-component-id="${id}"]`)
    const panels = (wrapper: VueWrapper) => wrapper.findAll('.visual-editor__panel')

    it('alapból nincs kijelölés és szerkesztő; az elemek billentyűzettel elérhetők', async () => {
      const wrapper = await visual()

      expect(panels(wrapper)).toHaveLength(0)
      expect(item(wrapper, 'a').attributes('tabindex')).toBe('0')
      expect(wrapper.find('.visual-editor .preview').attributes('aria-hidden')).toBeUndefined()
    })

    it('kattintásra a kijelölt elem alatt jelenik meg a szerkesztő, a másik kijelölés átviszi', async () => {
      const wrapper = await visual()

      await item(wrapper, 'a').trigger('click')
      await flushPromises()
      expect(panels(wrapper)).toHaveLength(1)
      expect(panels(wrapper)[0]!.attributes('data-editor-id')).toBe('a')
      expect(item(wrapper, 'a').attributes('aria-pressed')).toBe('true')
      expect(item(wrapper, 'b').attributes('aria-pressed')).toBe('false')
      // A szerkesztő közvetlenül a kijelölt elem után áll a vásznon.
      expect(item(wrapper, 'a').element.nextElementSibling).toBe(panels(wrapper)[0]!.element)

      await item(wrapper, 'b').trigger('click')
      await flushPromises()
      expect(panels(wrapper).map((panel) => panel.attributes('data-editor-id'))).toEqual(['b'])
    })

    it('Enter és szóköz kijelöl; a szerkesztés a vásznon és a mentetlen jelzésben is látszik', async () => {
      const wrapper = await visual()

      await item(wrapper, 'b').trigger('keydown', { key: 'Enter' })
      await flushPromises()
      expect(panels(wrapper)).toHaveLength(1)

      await panels(wrapper)[0]!.find('textarea').setValue('Átírt szöveg')
      await flushPromises()
      expect(item(wrapper, 'b').text()).toContain('Átírt szöveg')
      expect(wrapper.text()).toContain('Nem mentett módosítások')

      await item(wrapper, 'a').trigger('keydown', { key: ' ' })
      await flushPromises()
      expect(panels(wrapper).map((panel) => panel.attributes('data-editor-id'))).toEqual(['a'])
    })

    it('a kijelölés módváltáskor megmarad, és a mentés elküldi a szerkesztett tartalmat', async () => {
      const wrapper = await visual()
      await item(wrapper, 'b').trigger('click')
      await flushPromises()
      await panels(wrapper)[0]!.find('textarea').setValue('Új')

      await modeButton(wrapper, 'Kétoszlopos').trigger('click')
      await flushPromises()
      expect(wrapper.findAll('.component--active')).toHaveLength(1)

      vi.mocked(pagesApi.update).mockResolvedValue(structuredClone(page))
      await wrapper.find('.editor-bar__end .btn').trigger('click')
      await flushPromises()
      const sent = vi.mocked(pagesApi.update).mock.calls[0]![1]
      expect(sent.content[1]).toMatchObject({ id: 'b', text: 'Új' })
    })

    it('szerverhibánál a hibás elem szerkesztője kinyílik a vásznon', async () => {
      const wrapper = await visual()
      vi.mocked(pagesApi.update).mockRejectedValue(
        new ValidationError('x', { 'content.1.text': ['Kötelező.'] }),
      )
      await item(wrapper, 'a').trigger('click')
      await flushPromises()
      await panels(wrapper)[0]!.find('input').setValue('Változott')
      await wrapper.find('.editor-bar__end .btn').trigger('click')
      await flushPromises()

      expect(panels(wrapper).map((panel) => panel.attributes('data-editor-id'))).toEqual(['b'])
      expect(wrapper.text()).toContain('Kötelező.')
    })

    describe('beszúrási pontok', () => {
      const points = (wrapper: VueWrapper) => wrapper.findAll('.insertion-point__btn')

      async function insertAt(wrapper: VueWrapper, index: number, label: string) {
        await points(wrapper)[index]!.trigger('click')
        await flushPromises()
        await wrapper
          .findAll('.insertion-point .picker__item')
          .find((b) => b.find('.picker__label').text() === label)!
          .trigger('click')
        await flushPromises()
      }

      it('minden elem előtt, között és mögött van beszúrási pont', async () => {
        const wrapper = await visual()

        expect(points(wrapper)).toHaveLength(3)
      })

      it('felül, között és alul is beszúr, az új elem kijelölt és szerkeszthető', async () => {
        const wrapper = await visual()

        await insertAt(wrapper, 0, 'Elválasztó')
        const order = () =>
          wrapper
            .findAll('.visual-editor .preview__item')
            .map((el) => el.attributes('data-component-id'))
        expect(order()).toHaveLength(3)
        expect(order().slice(1)).toEqual(['a', 'b'])
        expect(panels(wrapper)).toHaveLength(1)
        expect(panels(wrapper)[0]!.attributes('data-editor-id')).toBe(order()[0])

        await insertAt(wrapper, 2, 'Elválasztó')
        expect(order()).toHaveLength(4)
        expect(order()[2]).not.toBe('b')
        expect(order()[3]).toBe('b')
        expect(wrapper.text()).toContain('Nem mentett módosítások')

        await insertAt(wrapper, 4, 'Elválasztó')
        expect(order()).toHaveLength(5)
        expect(order()[4]).not.toBe('b')
      })

      it('oszlopban és accordion részben a megfelelő helyre szúr', async () => {
        vi.mocked(pagesApi.get).mockResolvedValue({
          ...structuredClone(page),
          content: [
            {
              id: 'c',
              type: 'columns',
              columns: [
                { id: 'c1', items: [] },
                { id: 'c2', items: [] },
              ],
            },
            {
              id: 'acc',
              type: 'accordion',
              items: [{ id: 'p1', title: 'Rész', text: 'Szöveg', components: [] }],
            },
          ],
        })
        const wrapper = await visual()

        // Pontok: felül, oszlop 1, oszlop 2, oszlopok után, accordion rész, alul.
        expect(points(wrapper)).toHaveLength(6)
        await insertAt(wrapper, 2, 'Elválasztó')
        const second = wrapper.findAll('.visual-editor .preview__column')[1]!
        expect(second.findAll('.preview__item')).toHaveLength(1)
        expect(
          wrapper.findAll('.visual-editor .preview__column')[0]!.find('.preview__item').exists(),
        ).toBe(false)
      })

      it('a második láblécet a vásznon is letiltja', async () => {
        vi.mocked(pagesApi.get).mockResolvedValue({
          ...structuredClone(page),
          content: [{ id: 'f', type: 'footer', copyright: '©', links: [] }],
        })
        const wrapper = await visual()

        // A lábléc mögött nincs pont: csak a lábléc előtti.
        expect(points(wrapper)).toHaveLength(1)
        await points(wrapper)[0]!.trigger('click')
        await flushPromises()
        const footerItem = wrapper
          .findAll('.insertion-point .picker__item')
          .find((b) => b.find('.picker__label').text() === 'Lábléc')!
        expect(footerItem.attributes('disabled')).toBeDefined()
      })
    })

    describe('oldalsáv', () => {
      const second: Page = {
        ...page,
        id: 4,
        title: 'Második oldal',
        slug: 'masodik',
        content: [{ id: 'z', type: 'heading', text: 'Másik', level: 1 }],
      }
      const sidebar = (wrapper: VueWrapper) => wrapper.find('.editor-sidebar')
      const headings = (wrapper: VueWrapper) =>
        wrapper.findAll('.visual-editor .preview__item').map((el) => el.text())

      async function withSidebar() {
        vi.mocked(pagesApi.get).mockImplementation((id) =>
          Promise.resolve(structuredClone(id === 4 ? second : page)),
        )
        vi.mocked(pagesApi.list).mockResolvedValue([page, second])
        vi.mocked(websitesApi.get).mockResolvedValue({
          id: 1,
          name: 'Webhely',
          slug: 'webhely',
        } as Website)
        return visual()
      }

      it('az oldalakat hivatkozásként listázza, a jelenlegit megjelölve; a kapcsoló összecsuk', async () => {
        const wrapper = await withSidebar()
        const links = sidebar(wrapper).findAll('.editor-sidebar__page')

        expect(links.map((link) => link.text())).toEqual(['Kezdőlap', 'Második oldal'])
        expect(links[0]!.attributes('aria-current')).toBe('page')
        expect(links[1]!.attributes('aria-current')).toBeUndefined()

        const toggle = sidebar(wrapper).find('.editor-sidebar__toggle')
        expect(toggle.attributes('aria-expanded')).toBe('true')
        await toggle.trigger('click')
        await flushPromises()
        expect(toggle.attributes('aria-expanded')).toBe('false')
      })

      it('a komponensválasztó a lista végére szúr be, és a második láblécet letiltja', async () => {
        const wrapper = await withSidebar()
        const pick = (label: string) =>
          sidebar(wrapper)
            .findAll('.picker__item')
            .find((b) => b.find('.picker__label').text() === label)!

        await pick('Lábléc').trigger('click')
        await flushPromises()
        expect(headings(wrapper)).toHaveLength(3)
        expect(wrapper.find('.visual-editor .preview__footer').exists()).toBe(true)
        expect(pick('Lábléc').attributes('disabled')).toBeDefined()
        expect(sidebar(wrapper).text()).toContain('Oldalanként legfeljebb egy lábléc lehet.')
      })

      it('az összecsukott oldalsáv oldalváltás után is összecsukott marad', async () => {
        const wrapper = await withSidebar()
        await sidebar(wrapper).find('.editor-sidebar__toggle').trigger('click')
        await flushPromises()

        await router.push('/pages/4')
        await flushPromises()

        expect(sidebar(wrapper).find('.editor-sidebar__toggle').attributes('aria-expanded')).toBe(
          'false',
        )
      })

      it('keskeny képernyőn az oldalsáv alapból összecsukott', async () => {
        vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width') }))
        try {
          const wrapper = await withSidebar()

          expect(sidebar(wrapper).find('.editor-sidebar__toggle').attributes('aria-expanded')).toBe(
            'false',
          )
        } finally {
          vi.unstubAllGlobals()
        }
      })

      it('gyors oldalváltásnál az elavult válasz nem írja felül a legutóbb kért oldalt', async () => {
        const third: Page = { ...second, id: 5, title: 'Harmadik', content: [] }
        const resolvers = new Map<number, (value: Page) => void>()
        vi.mocked(pagesApi.get).mockImplementation(
          (id) =>
            new Promise<Page>((resolve) => {
              resolvers.set(id, resolve)
            }),
        )
        vi.mocked(pagesApi.list).mockResolvedValue([page, second, third])
        vi.mocked(websitesApi.get).mockResolvedValue({ id: 1, name: 'W', slug: 'w' } as Website)
        const wrapper = await visual()
        resolvers.get(3)!(structuredClone(page))
        await flushPromises()

        await router.push('/pages/4')
        await router.push('/pages/5')
        resolvers.get(5)!(structuredClone(third))
        await flushPromises()
        resolvers.get(4)!(structuredClone(second))
        await flushPromises()

        expect(router.currentRoute.value.path).toBe('/pages/5')
        expect(headings(wrapper)).toEqual([])
        expect(wrapper.text()).not.toContain('Másik')
      })

      it('oldalváltás mentett állapotban kérdés nélkül betölti a másik oldalt, a kijelölés törlődik', async () => {
        const wrapper = await withSidebar()
        await wrapper.find('.visual-editor .preview__item').trigger('click')
        await flushPromises()
        expect(panels(wrapper)).toHaveLength(1)

        await sidebar(wrapper).findAll('.editor-sidebar__page')[1]!.trigger('click')
        await flushPromises()

        expect(router.currentRoute.value.path).toBe('/pages/4')
        expect(useConfirm().pending.value).toBeNull()
        expect(headings(wrapper)).toEqual(['Másik'])
        expect(panels(wrapper)).toHaveLength(0)
      })

      it('mentetlen módosításnál az oldalváltás megerősítést kér: a mégsem marad, az elhagyás vált', async () => {
        const wrapper = await withSidebar()
        await wrapper.find('.visual-editor .preview__item').trigger('click')
        await flushPromises()
        await panels(wrapper)[0]!.find('input').setValue('Módosított')

        await sidebar(wrapper).findAll('.editor-sidebar__page')[1]!.trigger('click')
        await flushPromises()
        expect(useConfirm().pending.value?.title).toBe('Nem mentett módosítások')
        useConfirm().answer(false)
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/pages/3')
        expect(headings(wrapper)[0]).toContain('Módosított')

        await sidebar(wrapper).findAll('.editor-sidebar__page')[1]!.trigger('click')
        await flushPromises()
        useConfirm().answer(true)
        await flushPromises()
        expect(router.currentRoute.value.path).toBe('/pages/4')
        expect(headings(wrapper)).toEqual(['Másik'])
        expect(wrapper.text()).not.toContain('Nem mentett módosítások')
      })
    })

    describe('húzás', () => {
      const tops = (wrapper: VueWrapper) =>
        wrapper
          .findAll('.visual-editor .preview__item')
          .map((el) => el.attributes('data-component-id'))
      const dragData = () => {
        const data: Record<string, string> = {}
        return {
          data,
          effectAllowed: '',
          dropEffect: '',
          get types() {
            return Object.keys(data)
          },
          setData: (key: string, value: string) => void (data[key] = value),
          getData: (key: string) => data[key] ?? '',
        }
      }
      const status = (wrapper: VueWrapper) => wrapper.find('.visual-editor [role="status"]')

      it('az oldalsávból húzott komponens a beszúrási pontra esik, bejelentéssel', async () => {
        const wrapper = await visual()
        const dataTransfer = dragData()
        const item = wrapper
          .findAll('.editor-sidebar .picker__items li')
          .find((li) => li.find('.picker__label').text() === 'Elválasztó')!

        await item.trigger('dragstart', { dataTransfer })
        expect(wrapper.find('.visual-editor').attributes('data-dragging')).toBeDefined()
        await wrapper.findAll('.insertion-point')[1]!.trigger('drop', { dataTransfer })
        await flushPromises()
        await item.trigger('dragend')

        expect(tops(wrapper)).toHaveLength(3)
        expect(tops(wrapper)[0]).toBe('a')
        expect(tops(wrapper)[2]).toBe('b')
        expect(status(wrapper).text()).toContain('Komponens beszúrva: Elválasztó')
        expect(wrapper.find('.visual-editor').attributes('data-dragging')).toBeUndefined()
      })

      it('a tiltott beszúrás (második lábléc) nem módosít, és az okot bejelenti', async () => {
        vi.mocked(pagesApi.get).mockResolvedValue({
          ...structuredClone(page),
          content: [{ id: 'f', type: 'footer', copyright: '©', links: [] }],
        })
        const wrapper = await visual()
        const dataTransfer = dragData()
        dataTransfer.setData(COMPONENT_DRAG_TYPE, 'footer')

        await wrapper.findAll('.insertion-point')[0]!.trigger('drop', { dataTransfer })
        await flushPromises()

        expect(tops(wrapper)).toEqual(['f'])
        expect(status(wrapper).text()).toContain('A beszúrás nem lehetséges')
        expect(wrapper.text()).not.toContain('Nem mentett módosítások')
      })

      it('a vásznon húzott elem a másik beszúrási pontra átrendeződik', async () => {
        const wrapper = await visual()
        const dataTransfer = dragData()
        const first = wrapper.find('.visual-editor .preview__item[data-component-id="a"]')
        expect(first.attributes('draggable')).toBe('true')

        await first.trigger('dragstart', { dataTransfer })
        await wrapper.findAll('.insertion-point')[2]!.trigger('drop', { dataTransfer })
        await flushPromises()

        expect(tops(wrapper)).toEqual(['b', 'a'])
        expect(status(wrapper).text()).toContain('Komponens áthelyezve')
        expect(wrapper.text()).toContain('Nem mentett módosítások')
      })

      it('megszakított húzás (elengedés nélkül) és a saját helyére ejtés nem módosít', async () => {
        const wrapper = await visual()
        const first = wrapper.find('.visual-editor .preview__item[data-component-id="a"]')

        const cancelled = dragData()
        await first.trigger('dragstart', { dataTransfer: cancelled })
        await first.trigger('dragend')
        expect(tops(wrapper)).toEqual(['a', 'b'])
        expect(wrapper.find('.visual-editor').attributes('data-dragging')).toBeUndefined()

        const same = dragData()
        await first.trigger('dragstart', { dataTransfer: same })
        await wrapper.findAll('.insertion-point')[1]!.trigger('drop', { dataTransfer: same })
        await flushPromises()
        expect(tops(wrapper)).toEqual(['a', 'b'])
        expect(wrapper.text()).not.toContain('Nem mentett módosítások')
      })

      it('a lábléc nem húzható', async () => {
        vi.mocked(pagesApi.get).mockResolvedValue({
          ...structuredClone(page),
          content: [{ id: 'f', type: 'footer', copyright: '©', links: [] }],
        })
        const wrapper = await visual()

        expect(
          wrapper.find('.visual-editor .preview__footer').attributes('draggable'),
        ).toBeUndefined()
      })
    })
  })
})
