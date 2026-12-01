import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { RouterView } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { chooseOption, openGroups, openSelect, selectedValue } from '@/__tests__/selectHelpers'
import { ValidationError } from '@/api/client'
import { pagesApi } from '@/api/pages'
import { websitesApi } from '@/api/websites'
import router from '@/router'
import { useConfirm } from '@/composables/useConfirm'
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

// Komponens felvétele a választón át: megnyitás, majd a típus kiválasztása.
async function addByLabel(wrapper: VueWrapper, label: string): Promise<void> {
  if (!wrapper.find('.picker__panel').exists()) {
    await wrapper.find('.picker__trigger').trigger('click')
    await flushPromises()
  }
  await wrapper
    .findAll('.picker__item')
    .find((b) => b.find('.picker__label').text() === label)!
    .trigger('click')
  await flushPromises()
}

// A komponens hárompontos menüjének megnyitása (a másolás és a törlés itt érhető el).
async function openComponentMenu(wrapper: VueWrapper, index: number): Promise<void> {
  await wrapper.findAll('.component [aria-haspopup="menu"]')[index]!.trigger('click')
  await flushPromises()
}

async function componentMenuAction(
  wrapper: VueWrapper,
  index: number,
  label: 'Komponens másolása' | 'Komponens törlése',
): Promise<void> {
  await openComponentMenu(wrapper, index)
  await wrapper
    .findAll('[role="menuitem"]')
    .find((item) => item.text() === label)!
    .trigger('click')
  await flushPromises()
}

const page: Page = {
  id: 3,
  website_id: 1,
  title: 'Kezdőlap',
  slug: 'kezdolap',
  position: 1,
  content: [
    { id: 'a', type: 'heading', text: 'Első', level: 1 },
    { id: 'b', type: 'text', text: 'Második' },
    { id: 'c', type: 'button', label: 'Harmadik', url: '/x' },
  ],
  created_at: '',
  updated_at: '',
}

// A mountolt szerkesztők elhagyás-őrei élnek, amíg le nem szereljük őket.
const mounted: VueWrapper[] = []

async function mountEditor() {
  await router.replace('/pages/3')
  // RouterView-n át renderelünk: az elhagyás-őr csak így regisztrálódik az útvonalhoz.
  const wrapper = mount(
    { render: () => h(RouterView) },
    { global: { plugins: [router], stubs: { 'transition-group': PlainGroup } } },
  )
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

const titles = (wrapper: Awaited<ReturnType<typeof mountEditor>>) =>
  wrapper.findAll('.component').map((c) => c.find('strong').text())

const activeTitles = (wrapper: Awaited<ReturnType<typeof mountEditor>>) =>
  wrapper.findAll('.component--active').map((c) => c.find('strong').text())

describe('PageEditorView', () => {
  afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()))

  beforeEach(() => {
    setActivePinia(createPinia())
    const auth = useAuthStore()
    auth.user = { id: 1, name: 'A', email: 'a@example.com' }
    auth.initialized = true
    vi.mocked(pagesApi.get).mockResolvedValue(structuredClone(page))
    vi.mocked(pagesApi.update).mockReset()
    vi.mocked(pagesApi.list)
      .mockReset()
      .mockResolvedValue([
        page,
        { ...page, id: 4, title: 'Kapcsolat', slug: 'kapcsolat', position: 2 },
      ])
    vi.mocked(websitesApi.get)
      .mockReset()
      .mockResolvedValue({ id: 1, slug: 'demo' } as Website)
  })

  it('betölti az oldal komponenseit, és nincs mentetlen módosítás', async () => {
    const wrapper = await mountEditor()

    expect(titles(wrapper)).toEqual(['Címsor', 'Szöveg', 'Gomb'])
    expect(wrapper.text()).toContain('Mentve')
    expect(wrapper.find('button.btn:not(.btn--secondary)').attributes('disabled')).toBeDefined()
  })

  it('komponenst ad hozzá, majd a mentés elküldi a teljes tartalmat', async () => {
    const wrapper = await mountEditor()
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({
      ...page,
      ...payload,
    }))

    await addByLabel(wrapper, 'Szöveg')
    expect(wrapper.text()).toContain('Nem mentett módosítások')
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    const payload = vi.mocked(pagesApi.update).mock.calls[0]![1]
    expect(payload.content).toHaveLength(4)
    expect(payload.content[3]).toMatchObject({ type: 'text', text: 'Új bekezdés' })
    expect(wrapper.text()).toContain('Mentve')
  })

  it('a fel/le gombbal átrendez, és az első/utolsó gomb le van tiltva', async () => {
    const wrapper = await mountEditor()
    const components = () => wrapper.findAll('.component')

    expect(components()[0]!.find('[aria-label="Feljebb"]').attributes('disabled')).toBeDefined()
    expect(components()[2]!.find('[aria-label="Lejjebb"]').attributes('disabled')).toBeDefined()

    await components()[0]!.find('[aria-label="Lejjebb"]').trigger('click')

    expect(titles(wrapper)).toEqual(['Szöveg', 'Címsor', 'Gomb'])
  })

  describe('húzással átrendezés', () => {
    // A jsdom nem számol elrendezést: a lista 0–300 px, komponensenként 100 px magas sorral (közepek: 50, 150, 250).
    let rects: ReturnType<typeof vi.spyOn>

    beforeEach(() => {
      rects = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        if (this.classList.contains('list')) {
          return { left: 0, right: 500, top: 0, bottom: 300, width: 500, height: 300 } as DOMRect
        }
        const row = Array.from(this.parentElement?.children ?? []).filter(
          (el) => (el as HTMLElement).dataset.componentId !== undefined,
        )
        const top = Math.max(0, row.indexOf(this)) * 100
        return { left: 0, right: 500, top, bottom: top + 100, width: 500, height: 100 } as DOMRect
      })
    })

    afterEach(() => rects.mockRestore())

    const items = (wrapper: Awaited<ReturnType<typeof mountEditor>>) =>
      wrapper.findAll('.list > li[data-component-id]')
    const handle = (wrapper: Awaited<ReturnType<typeof mountEditor>>, index: number) =>
      items(wrapper)[index]!.find('.component__handle')
    const over = (wrapper: Awaited<ReturnType<typeof mountEditor>>, y: number) =>
      wrapper.find('ul.list').trigger('dragover', { clientY: y })
    // A helykitöltő és a komponensek sorrendje a listában.
    const layout = (wrapper: Awaited<ReturnType<typeof mountEditor>>) =>
      wrapper
        .findAll('.list > li')
        .map((li) => (li.classes().includes('drop-placeholder') ? '▭' : li.find('strong').text()))

    it('húzás közben a helykitöltő a beszúrás helyén jelenik meg, és követi az egeret', async () => {
      const wrapper = await mountEditor()
      await handle(wrapper, 0).trigger('dragstart')

      await over(wrapper, 240)
      expect(layout(wrapper)).toEqual(['Címsor', 'Szöveg', '▭', 'Gomb'])
      expect(wrapper.find('.drop-placeholder').text()).toBe('Ide kerül: Címsor')

      await over(wrapper, 290)
      expect(layout(wrapper)).toEqual(['Címsor', 'Szöveg', 'Gomb', '▭'])

      await over(wrapper, 160)
      expect(layout(wrapper)).toEqual(['Címsor', 'Szöveg', '▭', 'Gomb'])
    })

    it('a sorrend húzás közben nem változik, csak elengedéskor', async () => {
      const wrapper = await mountEditor()
      await handle(wrapper, 0).trigger('dragstart')
      await over(wrapper, 290)

      expect(titles(wrapper)).toEqual(['Címsor', 'Szöveg', 'Gomb'])

      await wrapper.find('ul.list').trigger('drop')

      expect(titles(wrapper)).toEqual(['Szöveg', 'Gomb', 'Címsor'])
      expect(wrapper.find('.drop-placeholder').exists()).toBe(false)
      expect(wrapper.find('.is-dragging').exists()).toBe(false)
    })

    it('a lista közepére engedve a megfelelő pozícióba kerül', async () => {
      const wrapper = await mountEditor()
      await handle(wrapper, 0).trigger('dragstart')
      await over(wrapper, 160)
      await wrapper.find('ul.list').trigger('drop')

      expect(titles(wrapper)).toEqual(['Szöveg', 'Címsor', 'Gomb'])
    })

    it('felfelé húzva a lista elejére kerül', async () => {
      const wrapper = await mountEditor()
      await handle(wrapper, 2).trigger('dragstart')
      await over(wrapper, 10)

      expect(layout(wrapper)).toEqual(['▭', 'Címsor', 'Szöveg', 'Gomb'])

      await wrapper.find('ul.list').trigger('drop')

      expect(titles(wrapper)).toEqual(['Gomb', 'Címsor', 'Szöveg'])
    })

    it('a húzott elem megkülönböztetett, és a saját helyén nincs helykitöltő', async () => {
      const wrapper = await mountEditor()
      await handle(wrapper, 1).trigger('dragstart')
      await over(wrapper, 140)

      expect(items(wrapper)[1]!.classes()).toContain('is-dragging')
      expect(items(wrapper).filter((li) => li.classes().includes('is-dragging'))).toHaveLength(1)
      expect(wrapper.find('.drop-placeholder').exists()).toBe(false)

      await wrapper.find('ul.list').trigger('drop')
      expect(titles(wrapper)).toEqual(['Címsor', 'Szöveg', 'Gomb'])
      expect(wrapper.text()).toContain('Mentve')
    })

    it('megszakított húzásnál (drop nélküli dragend) az eredeti sorrend marad', async () => {
      const wrapper = await mountEditor()
      await handle(wrapper, 0).trigger('dragstart')
      await over(wrapper, 290)
      expect(wrapper.find('.drop-placeholder').exists()).toBe(true)

      await handle(wrapper, 0).trigger('dragend')

      expect(titles(wrapper)).toEqual(['Címsor', 'Szöveg', 'Gomb'])
      expect(wrapper.find('.drop-placeholder').exists()).toBe(false)
      expect(wrapper.find('.is-dragging').exists()).toBe(false)
      expect(wrapper.text()).toContain('Mentve')
    })

    it('a listán kívülre húzva a helykitöltő eltűnik, és az elengedés nem mozgat', async () => {
      const wrapper = await mountEditor()
      await handle(wrapper, 0).trigger('dragstart')
      await over(wrapper, 290)

      await wrapper.find('ul.list').trigger('dragleave', { clientX: 250, clientY: 450 })
      expect(wrapper.find('.drop-placeholder').exists()).toBe(false)

      await wrapper.find('ul.list').trigger('drop')
      expect(titles(wrapper)).toEqual(['Címsor', 'Szöveg', 'Gomb'])
    })

    it('a lista belsejében a dragleave nem törli a helykitöltőt', async () => {
      const wrapper = await mountEditor()
      await handle(wrapper, 0).trigger('dragstart')
      await over(wrapper, 290)

      await wrapper.find('ul.list').trigger('dragleave', { clientX: 250, clientY: 120 })

      expect(wrapper.find('.drop-placeholder').exists()).toBe(true)
    })

    it('az aktív elem átrendezés után is aktív marad', async () => {
      const wrapper = await mountEditor()
      await wrapper.findAll('.component__toggle')[0]!.trigger('click')

      await handle(wrapper, 0).trigger('dragstart')
      await over(wrapper, 290)
      await wrapper.find('ul.list').trigger('drop')

      expect(titles(wrapper)).toEqual(['Szöveg', 'Gomb', 'Címsor'])
      expect(items(wrapper)[2]!.find('.component').classes()).toContain('component--active')
      expect(wrapper.findAll('.component--active')).toHaveLength(1)
    })

    it('idegen húzást (nem komponens) nem fogad el', async () => {
      const wrapper = await mountEditor()
      const event = new Event('dragover', { bubbles: true, cancelable: true })

      wrapper.find('ul.list').element.dispatchEvent(event)
      await flushPromises()

      expect(event.defaultPrevented).toBe(false)
      expect(wrapper.find('.drop-placeholder').exists()).toBe(false)
    })

    it('a fel/le gomb húzás mellett is működik', async () => {
      const wrapper = await mountEditor()

      await items(wrapper)[0]!.find('[aria-label="Lejjebb"]').trigger('click')

      expect(titles(wrapper)).toEqual(['Szöveg', 'Címsor', 'Gomb'])
    })
  })

  it('betöltés után minden komponens összecsukott, rövid összefoglalóval', async () => {
    const wrapper = await mountEditor()

    expect(activeTitles(wrapper)).toEqual([])
    expect(wrapper.find('.component input, .component textarea').exists()).toBe(false)
    expect(wrapper.findAll('.component__summary').map((s) => s.text())).toEqual([
      'Első',
      'Második',
      'Harmadik → /x',
    ])
  })

  it('egyszerre legfeljebb egy komponens nyitott', async () => {
    const wrapper = await mountEditor()
    const toggles = () => wrapper.findAll('.component__toggle')

    await toggles()[0]!.trigger('click')
    expect(activeTitles(wrapper)).toEqual(['Címsor'])
    expect(toggles()[0]!.attributes('aria-expanded')).toBe('true')

    await toggles()[1]!.trigger('click')
    expect(activeTitles(wrapper)).toEqual(['Szöveg'])
    expect(toggles()[0]!.attributes('aria-expanded')).toBe('false')
    expect(wrapper.findAll('.component textarea')).toHaveLength(1)

    await toggles()[1]!.trigger('click')
    expect(activeTitles(wrapper)).toEqual([])
  })

  it('az új komponens aktív lesz, az előzőleg nyitott összecsukódik', async () => {
    const wrapper = await mountEditor()
    await wrapper.findAll('.component__toggle')[0]!.trigger('click')

    await addByLabel(wrapper, 'Gomb')
    await flushPromises()

    expect(activeTitles(wrapper)).toEqual(['Gomb'])
    expect(wrapper.findAll('.component')).toHaveLength(4)
  })

  it('a másolat aktív lesz', async () => {
    const wrapper = await mountEditor()

    await componentMenuAction(wrapper, 1, 'Komponens másolása')
    await flushPromises()

    expect(wrapper.findAll('.component')[2]!.classes()).toContain('component--active')
    expect(activeTitles(wrapper)).toHaveLength(1)
  })

  it('az aktív komponens törlése után nincs aktív elem', async () => {
    const wrapper = await mountEditor()
    await wrapper.findAll('.component__toggle')[1]!.trigger('click')

    await componentMenuAction(wrapper, 1, 'Komponens törlése')

    expect(activeTitles(wrapper)).toEqual([])
  })

  it('átrendezés után ugyanaz az elem marad aktív', async () => {
    const wrapper = await mountEditor()
    await wrapper.findAll('.component__toggle')[0]!.trigger('click')

    await wrapper.findAll('.component')[0]!.find('[aria-label="Lejjebb"]').trigger('click')

    expect(titles(wrapper)).toEqual(['Szöveg', 'Címsor', 'Gomb'])
    expect(wrapper.findAll('.component')[1]!.classes()).toContain('component--active')
  })

  it('az előnézetben minden elem látszik, az aktív kijelölve', async () => {
    const wrapper = await mountEditor()
    await wrapper.findAll('.component__toggle')[1]!.trigger('click')

    const items = wrapper.findAll('.preview__item')
    expect(items).toHaveLength(3)
    expect(items.map((item) => item.classes().includes('preview__item--active'))).toEqual([
      false,
      true,
      false,
    ])
  })

  it('az előnézetre kattintva az elem aktív lesz a szerkesztőben', async () => {
    const wrapper = await mountEditor()

    await wrapper.findAll('.preview__item')[2]!.trigger('click')
    await flushPromises()

    expect(activeTitles(wrapper)).toEqual(['Gomb'])
    expect(wrapper.findAll('.preview__item--active')).toHaveLength(1)
  })

  it('a kijelölés nem mentetlen módosítás, és nem kerül a mentett tartalomba', async () => {
    const wrapper = await mountEditor()
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))

    await wrapper.findAll('.component__toggle')[0]!.trigger('click')
    await wrapper.findAll('.preview__item')[1]!.trigger('click')
    expect(wrapper.text()).toContain('Mentve')
    expect(wrapper.text()).not.toContain('Nem mentett módosítások')

    await wrapper.find('.component textarea').setValue('Átírt')
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    const saved = vi.mocked(pagesApi.update).mock.calls[0]![1]
    expect(saved.content.map((c) => Object.keys(c).sort())).toEqual([
      ['id', 'level', 'text', 'type'],
      ['id', 'text', 'type'],
      ['id', 'label', 'type', 'url'],
    ])
  })

  it('az összefoglaló sora billentyűzettel is használható (gomb, aria-expanded)', async () => {
    const wrapper = await mountEditor()
    const toggle = wrapper.find('.component__toggle')

    expect(toggle.element.tagName).toBe('BUTTON')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-controls')).toBeDefined()
  })

  it('a címsor szintje, mérete és igazítása külön állítható, az előnézet azonnal követi, mentéskor elmegy', async () => {
    const wrapper = await mountEditor()
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    await wrapper.findAll('.component__toggle')[0]!.trigger('click')
    await openGroups(wrapper)

    await openSelect(wrapper, 'Szint')
    expect(
      wrapper
        .findAll('.field')
        .find((f) => f.find('label').text() === 'Szint')!
        .findAll('[role="option"]'),
    ).toHaveLength(6)
    expect(selectedValue(wrapper, 'Megjelenési méret')).toBe('')
    expect(selectedValue(wrapper, 'Igazítás')).toBe('')

    await chooseOption(wrapper, 'Szint', 4)
    await chooseOption(wrapper, 'Megjelenési méret', 'xlarge')
    await chooseOption(wrapper, 'Igazítás', 'center')

    const heading = wrapper.find('.preview h4')
    expect(heading.exists()).toBe(true)
    expect(heading.classes()).toEqual(
      expect.arrayContaining(['preview__heading--xlarge', 'preview__heading--center']),
    )
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    expect(vi.mocked(pagesApi.update).mock.calls[0]![1].content[0]).toMatchObject({
      type: 'heading',
      level: 4,
      size: 'xlarge',
      align: 'center',
    })
  })

  it('az alapértelmezett méret visszaállítható (null)', async () => {
    vi.mocked(pagesApi.get).mockResolvedValue(
      structuredClone({
        ...page,
        content: [{ id: 'a', type: 'heading', text: 'Első', level: 1, size: 'large' }],
      } as Page),
    )
    const wrapper = await mountEditor()
    await wrapper.find('.component__toggle').trigger('click')
    await openGroups(wrapper)
    expect(wrapper.find('.preview h1').classes()).toContain('preview__heading--large')

    await chooseOption(wrapper, 'Megjelenési méret', '')

    expect(wrapper.find('.preview h1').classes()).not.toContain('preview__heading--large')
  })

  it('a gomb stílusa, mérete, igazítása és lekerekítése állítható, az előnézet követi, mentéskor elmegy', async () => {
    const wrapper = await mountEditor()
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    await wrapper.findAll('.component__toggle')[2]!.trigger('click')
    await openGroups(wrapper)

    await chooseOption(wrapper, 'Stílus', 'outline')
    await chooseOption(wrapper, 'Méret', 'large')
    await chooseOption(wrapper, 'Igazítás', 'right')
    await chooseOption(wrapper, 'Lekerekítés', 'full')

    const button = wrapper.find('.preview .preview__button')
    expect(button.classes()).toEqual(
      expect.arrayContaining([
        'preview__button--outline',
        'preview__button--large',
        'preview__button--r-full',
      ]),
    )
    expect(button.element.parentElement!.classList).toContain('preview__button-wrap--right')
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    expect(vi.mocked(pagesApi.update).mock.calls[0]![1].content[2]).toMatchObject({
      type: 'button',
      style: 'outline',
      size: 'large',
      align: 'right',
      radius: 'full',
    })
  })

  it('a gomb alapértelmezett stílusa visszaállítható (null)', async () => {
    vi.mocked(pagesApi.get).mockResolvedValue(
      structuredClone({
        ...page,
        content: [{ id: 'a', type: 'button', label: 'Gomb', url: '/x', style: 'soft' }],
      } as Page),
    )
    const wrapper = await mountEditor()
    await wrapper.find('.component__toggle').trigger('click')
    await openGroups(wrapper)
    expect(wrapper.find('.preview .preview__button').classes()).toContain('preview__button--soft')

    await chooseOption(wrapper, 'Stílus', '')

    expect(wrapper.find('.preview .preview__button').classes()).not.toContain(
      'preview__button--soft',
    )
  })

  it('a kártyacsoport elrendezése állítható, az előnézet követi, mentéskor elmegy (az oszlopszám szám)', async () => {
    vi.mocked(pagesApi.get).mockResolvedValue(
      structuredClone({
        ...page,
        content: [{ id: 'k', type: 'cards', cards: [{ id: 'a', title: 'A' }] }],
      } as Page),
    )
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    const wrapper = await mountEditor()
    await wrapper.find('.component__toggle').trigger('click')
    await openGroups(wrapper)

    expect(selectedValue(wrapper, 'Ikon helye')).toBe('')
    await chooseOption(wrapper, 'Oszlopok (legfeljebb)', '3')
    await chooseOption(wrapper, 'Ikon helye', 'left')
    await chooseOption(wrapper, 'Árnyék', 'medium')

    expect(wrapper.find('.preview__cards').classes()).toEqual(
      expect.arrayContaining([
        'preview__cards--columns-3',
        'preview__cards--icon-position-left',
        'preview__cards--shadow-medium',
      ]),
    )
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    expect(vi.mocked(pagesApi.update).mock.calls[0]![1].content[0]).toMatchObject({
      type: 'cards',
      columns: 3,
      icon_position: 'left',
      shadow: 'medium',
    })
  })

  it('a kártyacsoport alapbeállítása visszaállítható (null)', async () => {
    vi.mocked(pagesApi.get).mockResolvedValue(
      structuredClone({
        ...page,
        content: [{ id: 'k', type: 'cards', cards: [{ id: 'a', title: 'A' }], gap: 'large' }],
      } as Page),
    )
    const wrapper = await mountEditor()
    await wrapper.find('.component__toggle').trigger('click')
    await openGroups(wrapper)
    expect(wrapper.find('.preview__cards').classes()).toContain('preview__cards--gap-large')

    await chooseOption(wrapper, 'Kártyák közti térköz', '')

    expect(wrapper.find('.preview__cards').classes()).not.toContain('preview__cards--gap-large')
  })

  it('a lábléc felvehető, szerkeszthető, az előnézetben a tartalom után áll, és csak egy lehet', async () => {
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    const wrapper = await mountEditor()
    const before = wrapper.findAll('.component').length
    const field = (label: string) =>
      wrapper
        .findAll('.field')
        .find((f) => f.find('label').text().startsWith(label))!
        .find('input')

    await addByLabel(wrapper, 'Lábléc')
    expect(wrapper.findAll('.component')).toHaveLength(before + 1)
    // A második lábléc a választóban letiltott, indoklással.
    await wrapper.find('.picker__trigger').trigger('click')
    await flushPromises()
    const footerItem = wrapper
      .findAll('.picker__item')
      .find((b) => b.find('.picker__label').text() === 'Lábléc')!
    expect(footerItem.attributes('disabled')).toBeDefined()
    expect(wrapper.find('.picker__why').text()).toContain('legfeljebb egy lábléc')
    await wrapper.find('.picker__trigger').trigger('click')

    await field('Copyright').setValue('© Tesztcég')
    await field('E-mail').setValue('info@example.com')
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Link hozzáadása'))!
      .trigger('click')

    expect(wrapper.find('.preview__footer-copyright').text()).toBe('© Tesztcég')
    expect(wrapper.findAll('.preview__footer-links li')).toHaveLength(1)
    // A láblécnél nincs másolás: a menüben csak a törlés van.
    await openComponentMenu(wrapper, wrapper.findAll('.component').length - 1)
    expect(wrapper.findAll('[role="menuitem"]').map((item) => item.text())).toEqual([
      'Komponens törlése',
    ])
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    const saved = vi.mocked(pagesApi.update).mock.calls[0]![1].content[before] as {
      type: string
      copyright: string
      email: string
      links: { label: string; url: string }[]
    }
    expect(saved).toMatchObject({
      type: 'footer',
      copyright: '© Tesztcég',
      email: 'info@example.com',
    })
    expect(saved.links).toHaveLength(1)
  })

  it('a régi, link nélküli lábléc megnyitható, és az első link hozzáadása létrehozza a listát', async () => {
    vi.mocked(pagesApi.get).mockResolvedValue(
      structuredClone({
        ...page,
        content: [{ id: 'f', type: 'footer', copyright: '© Régi' }],
      } as Page),
    )
    const wrapper = await mountEditor()
    await wrapper.find('.component__toggle').trigger('click')

    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Link hozzáadása'))!
      .trigger('click')

    expect(wrapper.findAll('.preview__footer-links li')).toHaveLength(1)
  })

  it('a közösségi média felvehető, a platform és a link szerkeszthető, az előnézet követi, mentéskor elmegy', async () => {
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    const wrapper = await mountEditor()
    const before = wrapper.findAll('.component').length

    await addByLabel(wrapper, 'Közösségi média')
    expect(wrapper.findAll('.component')).toHaveLength(before + 1)
    expect(wrapper.findAll('.preview__social li')).toHaveLength(1)

    await chooseOption(wrapper, 'Platform', 'github')
    await wrapper
      .findAll('.field')
      .find((f) => f.find('label').text().startsWith('Link'))!
      .find('input')
      .setValue('https://github.com/x')
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Profil hozzáadása'))!
      .trigger('click')

    expect(wrapper.findAll('.preview__social li')).toHaveLength(2)
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    const saved = vi.mocked(pagesApi.update).mock.calls[0]![1].content[before] as {
      type: string
      items: { platform: string; url: string }[]
    }
    expect(saved.type).toBe('social')
    expect(saved.items[0]).toMatchObject({ platform: 'github', url: 'https://github.com/x' })
    expect(saved.items).toHaveLength(2)
  })

  it('a statisztika felvehető, az elemei szerkeszthetők, az előnézet követi, mentéskor elmegy', async () => {
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    const wrapper = await mountEditor()
    const before = wrapper.findAll('.component').length
    const field = (label: string) =>
      wrapper
        .findAll('.field')
        .find((f) => f.find('label').text() === label)!
        .find('input')

    await addByLabel(wrapper, 'Statisztika')
    expect(wrapper.findAll('.component')).toHaveLength(before + 1)

    await field('Érték').setValue('120')
    await field('Megnevezés').setValue('Ügyfél')
    await field('Előtag (opcionális)').setValue('~')
    await field('Utótag (opcionális)').setValue('+')
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Statisztika hozzáadása'))!
      .trigger('click')

    expect(wrapper.findAll('.preview__stat')).toHaveLength(2)
    expect(wrapper.find('.preview__stat-value').text()).toBe('~120+')
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    const saved = vi.mocked(pagesApi.update).mock.calls[0]![1].content[before] as {
      type: string
      items: { value: string; label: string; prefix: string; suffix: string }[]
    }
    expect(saved.type).toBe('stats')
    expect(saved.items).toHaveLength(2)
    expect(saved.items[0]).toMatchObject({
      value: '120',
      label: 'Ügyfél',
      prefix: '~',
      suffix: '+',
    })
  })

  it('az idézet felvehető, a mezői szerkeszthetők, az előnézet követi, mentéskor elmegy', async () => {
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    const wrapper = await mountEditor()
    const before = wrapper.findAll('.component').length
    const field = (label: string) =>
      wrapper
        .findAll('.field')
        .find((f) => f.find('label').text().startsWith(label))!
        .find('input, textarea')

    await addByLabel(wrapper, 'Idézet')
    await openGroups(wrapper)
    expect(wrapper.findAll('.component')).toHaveLength(before + 1)

    await field('Idézet').setValue('Az élet szép')
    await field('Szerző').setValue('Egy bölcs')
    await field('Forrás (').setValue('Bölcs könyv')
    await field('Forrás linkje').setValue('https://example.com/b')

    expect(wrapper.find('.preview__quote blockquote').text()).toBe('Az élet szép')
    expect(wrapper.find('.preview__quote figcaption').text()).toBe('Egy bölcs, Bölcs könyv')
    expect(wrapper.find('.preview__quote-link').exists()).toBe(true)
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    expect(vi.mocked(pagesApi.update).mock.calls[0]![1].content[before]).toMatchObject({
      type: 'quote',
      text: 'Az élet szép',
      author: 'Egy bölcs',
      source: 'Bölcs könyv',
      source_url: 'https://example.com/b',
    })
  })

  it('az értesítődoboz felvehető, szerkeszthető, az előnézet követi, mentéskor elmegy', async () => {
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    const wrapper = await mountEditor()
    const before = wrapper.findAll('.component').length

    await addByLabel(wrapper, 'Értesítődoboz')
    await openGroups(wrapper)
    expect(wrapper.findAll('.component')).toHaveLength(before + 1)
    expect(wrapper.find('.preview__alert').classes()).toContain('preview__alert--info')

    await chooseOption(wrapper, 'Típus', 'error')
    await wrapper
      .findAll('.field')
      .find((f) => f.find('label').text() === 'Cím (opcionális)')!
      .find('input')
      .setValue('Hiba történt')
    await wrapper.find('input[aria-label="Csillag"]').setValue(true)

    expect(wrapper.find('.preview__alert').classes()).toContain('preview__alert--error')
    expect(wrapper.find('.preview__alert-title').text()).toBe('Hiba történt')
    expect(wrapper.find('.preview__alert-icon svg').exists()).toBe(true)
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    expect(vi.mocked(pagesApi.update).mock.calls[0]![1].content[before]).toMatchObject({
      type: 'alert',
      variant: 'error',
      title: 'Hiba történt',
      icon: 'star',
    })
  })

  it('a szöveg formátuma választható, a súgó csak formázott szövegnél látszik, mentéskor elmegy', async () => {
    vi.mocked(pagesApi.get).mockResolvedValue(
      structuredClone({
        ...page,
        content: [{ id: 't', type: 'text', text: 'régi **szöveg**' }],
      } as Page),
    )
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    const wrapper = await mountEditor()
    await wrapper.find('.component__toggle').trigger('click')

    expect(selectedValue(wrapper, 'Formátum')).toBe('')
    expect(wrapper.text()).not.toContain('üres sor új bekezdés')
    expect(wrapper.find('.preview__rich').exists()).toBe(false)

    await chooseOption(wrapper, 'Formátum', 'markdown')

    expect(wrapper.text()).toContain('üres sor új bekezdés')
    expect(wrapper.find('.preview__rich strong').text()).toBe('szöveg')
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    expect(vi.mocked(pagesApi.update).mock.calls[0]![1].content[0]).toMatchObject({
      type: 'text',
      format: 'markdown',
    })
  })

  it('a térköz felvehető, a magassága állítható, az előnézet követi, mentéskor elmegy', async () => {
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    const wrapper = await mountEditor()
    const before = wrapper.findAll('.component').length

    await addByLabel(wrapper, 'Térköz')
    expect(wrapper.findAll('.component')).toHaveLength(before + 1)
    expect((wrapper.find('.preview__spacer').element as HTMLElement).style.height).toBe('2rem')

    await wrapper.find('input[type="number"]').setValue(6)

    expect((wrapper.find('.preview__spacer').element as HTMLElement).style.height).toBe('6rem')
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    expect(vi.mocked(pagesApi.update).mock.calls[0]![1].content[before]).toMatchObject({
      type: 'spacer',
      height: 6,
    })
  })

  it('az elválasztó felvehető, beállítható, az előnézet követi, mentéskor elmegy', async () => {
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    const wrapper = await mountEditor()
    const before = wrapper.findAll('.component').length

    await addByLabel(wrapper, 'Elválasztó')
    expect(wrapper.findAll('.component')).toHaveLength(before + 1)
    expect(wrapper.find('.preview hr').exists()).toBe(true)

    await chooseOption(wrapper, 'Vastagság', 'thick')
    await chooseOption(wrapper, 'Stílus', 'dotted')
    await chooseOption(wrapper, 'Szín', 'accent')

    expect(wrapper.find('.preview hr').classes()).toEqual(
      expect.arrayContaining([
        'preview__divider--thickness-thick',
        'preview__divider--style-dotted',
        'preview__divider--color-accent',
      ]),
    )
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    const saved = vi.mocked(pagesApi.update).mock.calls[0]![1].content[before]
    expect(saved).toMatchObject({
      type: 'divider',
      thickness: 'thick',
      style: 'dotted',
      color: 'accent',
    })
  })

  it('a címsor ikonja kiválasztható, azonnal látszik az előnézetben, és mentéskor elmegy', async () => {
    const wrapper = await mountEditor()
    vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({ ...page, ...payload }))
    await wrapper.findAll('.component__toggle')[0]!.trigger('click')
    await openGroups(wrapper)
    expect(wrapper.find('.preview h1 svg').exists()).toBe(false)

    await wrapper.find('input[aria-label="Csillag"]').setValue(true)

    expect(wrapper.find('.preview h1 svg').exists()).toBe(true)
    expect(wrapper.text()).toContain('Nem mentett módosítások')
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    expect(vi.mocked(pagesApi.update).mock.calls[0]![1].content[0]).toMatchObject({
      type: 'heading',
      icon: 'star',
    })
  })

  it('az ikon törölhető ("Nincs"), ilyenkor az előnézetben sincs ikon', async () => {
    vi.mocked(pagesApi.get).mockResolvedValue(
      structuredClone({
        ...page,
        content: [{ id: 'a', type: 'heading', text: 'Első', level: 1, icon: 'gift' }],
      } as Page),
    )
    const wrapper = await mountEditor()
    expect(wrapper.find('.preview h1 svg').exists()).toBe(true)

    await wrapper.find('.component__toggle').trigger('click')
    await openGroups(wrapper)
    await wrapper.find('input[value=""]').setValue(true)

    expect(wrapper.find('.preview h1 svg').exists()).toBe(false)
  })

  it('az ikonválasztó hibáját a címsornál jeleníti meg', async () => {
    const wrapper = await mountEditor()
    vi.mocked(pagesApi.update).mockRejectedValue(
      new ValidationError('Hibás', { 'content.0.icon': ['Ismeretlen ikon.'] }),
    )
    await wrapper.findAll('.component__toggle')[0]!.trigger('click')
    await openGroups(wrapper)
    await wrapper.find('input[aria-label="Szív"]').setValue(true)
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('.component')[0]!.text()).toContain('Ismeretlen ikon.')
  })

  describe('kártyák', () => {
    const addCards = async (wrapper: Awaited<ReturnType<typeof mountEditor>>) => {
      await addByLabel(wrapper, 'Kártyák')
      await flushPromises()
    }

    it('a kártyacsoport hozzáadva azonnal aktív, és mentés előtt megjelenik az előnézetben', async () => {
      const wrapper = await mountEditor()

      await addCards(wrapper)

      expect(titles(wrapper)).toEqual(['Címsor', 'Szöveg', 'Gomb', 'Kártyák'])
      expect(activeTitles(wrapper)).toEqual(['Kártyák'])
      expect(wrapper.find('.preview .preview__card h3').text()).toBe('Új kártya')
      expect(pagesApi.update).not.toHaveBeenCalled()
    })

    it('a kártya szövege mentés előtt frissíti az előnézetet, és a mentés a teljes csoportot elküldi', async () => {
      const wrapper = await mountEditor()
      vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({
        ...page,
        ...payload,
      }))
      await addCards(wrapper)

      await wrapper.find('.item-editor input[type="text"]').setValue('Első kártya')
      await wrapper.find('.item-editor input[aria-label="Csillag"]').setValue(true)
      expect(wrapper.find('.preview .preview__card h3').text()).toBe('Első kártya')
      expect(wrapper.find('.preview .preview__card-icon svg').exists()).toBe(true)

      await wrapper
        .findAll('button')
        .find((b) => b.text().includes('Kártya hozzáadása'))!
        .trigger('click')
      expect(wrapper.findAll('.preview .preview__card')).toHaveLength(2)

      await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
      await flushPromises()

      const saved = vi.mocked(pagesApi.update).mock.calls[0]![1].content[3]
      expect(saved).toMatchObject({ type: 'cards' })
      if (saved?.type !== 'cards') throw new Error('nem kártyacsoport')
      expect(saved.cards).toHaveLength(2)
      expect(saved.cards[0]).toMatchObject({ title: 'Első kártya', icon: 'star' })
    })

    it('az összecsukott kártyacsoport összefoglalót mutat', async () => {
      const wrapper = await mountEditor()
      await addCards(wrapper)

      await wrapper.findAll('.component__toggle')[0]!.trigger('click')

      const summaries = wrapper.findAll('.component__summary')
      expect(summaries[summaries.length - 1]!.text()).toBe('1 kártya: Új kártya')
    })

    it('a másolt kártyacsoport külön példány: a másolat szerkesztése az eredetit nem módosítja', async () => {
      const wrapper = await mountEditor()
      await addCards(wrapper)

      await componentMenuAction(wrapper, 3, 'Komponens másolása')
      await flushPromises()
      await wrapper.find('.item-editor input[type="text"]').setValue('Másolat címe')

      const headings = wrapper.findAll('.preview .preview__card h3').map((h) => h.text())
      expect(headings).toEqual(['Új kártya', 'Másolat címe'])
    })

    it('a szerver kártyahibáját a kártya mezője mellett jeleníti meg, és kinyitja a csoportot', async () => {
      const wrapper = await mountEditor()
      await addCards(wrapper)
      vi.mocked(pagesApi.update).mockRejectedValue(
        new ValidationError('Hibás', { 'content.3.cards.0.title': ['A cím kötelező.'] }),
      )
      await wrapper.find('.item-editor input[type="text"]').setValue('X')
      await wrapper.findAll('.component__toggle')[0]!.trigger('click')
      expect(activeTitles(wrapper)).toEqual(['Címsor'])

      await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
      await flushPromises()

      expect(activeTitles(wrapper)).toEqual(['Kártyák'])
      expect(wrapper.find('.item-editor').text()).toContain('A cím kötelező.')
    })

    it('az előnézeti kártyára kattintva a kártyacsoport aktív lesz', async () => {
      const wrapper = await mountEditor()
      await addCards(wrapper)
      await wrapper.findAll('.component__toggle')[1]!.trigger('click')
      expect(activeTitles(wrapper)).toEqual(['Szöveg'])

      await wrapper.find('.preview .preview__card').trigger('click')
      await flushPromises()

      expect(activeTitles(wrapper)).toEqual(['Kártyák'])
    })
  })

  describe('becsukható részek', () => {
    const addAccordion = async (wrapper: Awaited<ReturnType<typeof mountEditor>>) => {
      await addByLabel(wrapper, 'Becsukható részek')
      await flushPromises()
    }

    it('hozzáadva azonnal aktív, és mentés előtt zárt részekkel megjelenik az előnézetben', async () => {
      const wrapper = await mountEditor()

      await addAccordion(wrapper)

      expect(titles(wrapper)).toEqual(['Címsor', 'Szöveg', 'Gomb', 'Becsukható részek'])
      expect(activeTitles(wrapper)).toEqual(['Becsukható részek'])
      const details = wrapper.findAll('.preview details')
      expect(details).toHaveLength(1)
      expect((details[0]!.element as HTMLDetailsElement).open).toBe(false)
      expect(details[0]!.find('summary').text()).toBe('Új rész')
      expect(pagesApi.update).not.toHaveBeenCalled()
    })

    it('a szerkesztett cím és szöveg azonnal az előnézetben van, a mentés a teljes listát elküldi', async () => {
      const wrapper = await mountEditor()
      vi.mocked(pagesApi.update).mockImplementation(async (_id, payload) => ({
        ...page,
        ...payload,
      }))
      await addAccordion(wrapper)

      await wrapper.find('.item-editor input[type="text"]').setValue('Gyakori kérdés')
      await wrapper.find('.item-editor textarea').setValue('Ez a válasz.')
      expect(wrapper.find('.preview details summary').text()).toBe('Gyakori kérdés')
      expect(wrapper.find('.preview details p').text()).toBe('Ez a válasz.')

      await wrapper
        .findAll('button')
        .find((b) => b.text().includes('Rész hozzáadása'))!
        .trigger('click')
      expect(wrapper.findAll('.preview details')).toHaveLength(2)

      await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
      await flushPromises()

      const saved = vi.mocked(pagesApi.update).mock.calls[0]![1].content[3]
      if (saved?.type !== 'accordion') throw new Error('nem accordion')
      expect(saved.items).toHaveLength(2)
      expect(saved.items[0]).toMatchObject({ title: 'Gyakori kérdés', text: 'Ez a válasz.' })
    })

    it('az előnézetben nyitott rész a szerkesztés közben is nyitva marad', async () => {
      const wrapper = await mountEditor()
      await addAccordion(wrapper)
      ;(wrapper.find('.preview details').element as HTMLDetailsElement).open = true

      await wrapper.find('.item-editor input[type="text"]').setValue('Átírt cím')

      expect((wrapper.find('.preview details').element as HTMLDetailsElement).open).toBe(true)
    })

    it('az előnézeti részre kattintva a komponens aktív lesz', async () => {
      const wrapper = await mountEditor()
      await addAccordion(wrapper)
      await wrapper.findAll('.component__toggle')[1]!.trigger('click')
      expect(activeTitles(wrapper)).toEqual(['Szöveg'])

      await wrapper.find('.preview details summary').trigger('click')
      await flushPromises()

      expect(activeTitles(wrapper)).toEqual(['Becsukható részek'])
    })

    it('az összecsukott accordion összefoglalót mutat, a másolat külön példány', async () => {
      const wrapper = await mountEditor()
      await addAccordion(wrapper)

      await wrapper.findAll('.component__toggle')[0]!.trigger('click')
      const summaries = wrapper.findAll('.component__summary')
      expect(summaries[summaries.length - 1]!.text()).toBe('1 rész: Új rész')

      await componentMenuAction(wrapper, 3, 'Komponens másolása')
      await flushPromises()
      await wrapper.find('.item-editor input[type="text"]').setValue('Másolat')

      expect(wrapper.findAll('.preview details summary').map((s) => s.text())).toEqual([
        'Új rész',
        'Másolat',
      ])
    })

    it('a szerver részhibáját a rész mezője mellett jeleníti meg, és kinyitja a komponenst', async () => {
      const wrapper = await mountEditor()
      await addAccordion(wrapper)
      vi.mocked(pagesApi.update).mockRejectedValue(
        new ValidationError('Hibás', { 'content.3.items.0.text': ['A szöveg kötelező.'] }),
      )
      await wrapper.find('.item-editor input[type="text"]').setValue('X')
      await wrapper.findAll('.component__toggle')[0]!.trigger('click')
      expect(activeTitles(wrapper)).toEqual(['Címsor'])

      await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
      await flushPromises()

      expect(activeTitles(wrapper)).toEqual(['Becsukható részek'])
      expect(wrapper.find('.item-editor').text()).toContain('A szöveg kötelező.')
    })
  })

  it('az előnézet a betöltött tartalmat mutatja', async () => {
    const wrapper = await mountEditor()
    const preview = wrapper.find('.preview')

    expect(preview.find('h1').text()).toBe('Első')
    expect(preview.text()).toContain('Második')
    expect(preview.find('.preview__button').text()).toBe('Harmadik')
  })

  it('az új komponens mentés előtt azonnal megjelenik az előnézetben', async () => {
    const wrapper = await mountEditor()

    await addByLabel(wrapper, 'Szöveg')

    expect(wrapper.find('.preview').text()).toContain('Új bekezdés')
    expect(pagesApi.update).not.toHaveBeenCalled()
  })

  it('a szerkesztett szöveg mentés előtt frissíti az előnézetet', async () => {
    const wrapper = await mountEditor()

    await wrapper.find('.component__toggle').trigger('click')
    await wrapper.find('.component input').setValue('Átírt cím')

    expect(wrapper.find('.preview h1').text()).toBe('Átírt cím')
    expect(pagesApi.update).not.toHaveBeenCalled()
  })

  it('a törölt komponens eltűnik az előnézetből', async () => {
    const wrapper = await mountEditor()

    await componentMenuAction(wrapper, 1, 'Komponens törlése')

    expect(wrapper.find('.preview').text()).not.toContain('Második')
  })

  it('az előnézet a webhely témáját és kiemelőszínét használja', async () => {
    vi.mocked(websitesApi.get).mockResolvedValue({
      id: 1,
      slug: 'demo',
      page_theme: 'purple',
      accent_color: '#e11d48',
    } as Website)
    const wrapper = await mountEditor()

    const style = wrapper.find('.preview').attributes('style')
    expect(style).toContain('--bg: #f5f0ff')
    expect(style).toContain('--accent: #e11d48')
  })

  it('a webhely betöltési hibája után az alapértelmezett megjelenéssel marad az előnézet', async () => {
    vi.mocked(websitesApi.get).mockRejectedValue(new Error('hiba'))
    const wrapper = await mountEditor()

    expect(wrapper.find('.preview').attributes('style')).toContain('--bg: #ffffff')
    expect(wrapper.find('.preview h1').text()).toBe('Első')
  })

  it('másolja a komponenst az eredeti alá, mentetlen állapotot jelezve', async () => {
    const wrapper = await mountEditor()

    await componentMenuAction(wrapper, 1, 'Komponens másolása')

    expect(titles(wrapper)).toEqual(['Címsor', 'Szöveg', 'Szöveg', 'Gomb'])
    expect(wrapper.text()).toContain('Nem mentett módosítások')
  })

  it('a gomb céljához az oldalak címét javasolja', async () => {
    const wrapper = await mountEditor()
    await wrapper.findAll('.component__toggle')[2]!.trigger('click')

    const options = wrapper.findAll('datalist option').map((o) => o.attributes('value'))
    expect(options).toEqual(['/sites/demo/', '/sites/demo/kapcsolat/'])
    const input = wrapper.find('input[list]')
    expect(input.attributes('list')).toBe(wrapper.find('datalist').attributes('id'))
  })

  it('a javaslatok hibája nem akadályozza a szerkesztést', async () => {
    vi.mocked(pagesApi.list).mockRejectedValue(new Error('hiba'))
    const wrapper = await mountEditor()

    expect(titles(wrapper)).toEqual(['Címsor', 'Szöveg', 'Gomb'])
    expect(wrapper.find('datalist').exists()).toBe(false)
  })

  it('törli a komponenst', async () => {
    const wrapper = await mountEditor()

    await componentMenuAction(wrapper, 1, 'Komponens törlése')

    expect(titles(wrapper)).toEqual(['Címsor', 'Gomb'])
  })

  it('a szerver validációs hibáját a komponens mezője mellett jeleníti meg', async () => {
    const wrapper = await mountEditor()
    vi.mocked(pagesApi.update).mockRejectedValue(
      new ValidationError('Hibás', { 'content.2.url': ['Hibás cím.'], title: ['Hibás cím.'] }),
    )

    await wrapper.findAll('.component__toggle')[2]!.trigger('click')
    await wrapper.findAll('.component')[2]!.find('input').setValue('javascript:x')
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('.component')[2]!.text()).toContain('Hibás cím.')
    expect(wrapper.find('[role="alert"]').text()).toContain('Javítsd a jelölt mezőket')
  })

  it('mentési hibánál az első hibás, összecsukott komponens kinyílik', async () => {
    const wrapper = await mountEditor()
    vi.mocked(pagesApi.update).mockRejectedValue(
      new ValidationError('Hibás', {
        'content.2.url': ['Hibás cím.'],
        'content.1.text': ['Üres.'],
      }),
    )
    // Módosítás kell ahhoz, hogy a mentés engedélyezett legyen; közben egyik elem sem marad nyitva.
    await wrapper.findAll('.component__toggle')[0]!.trigger('click')
    await wrapper.find('.component input').setValue('Átírt cím')
    await wrapper.findAll('.component__toggle')[0]!.trigger('click')
    expect(activeTitles(wrapper)).toEqual([])

    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    expect(activeTitles(wrapper)).toEqual(['Szöveg'])
    expect(wrapper.findAll('.component')[1]!.text()).toContain('Üres.')
  })

  it('az összecsukott, hibás komponensen jelzi a hibát', async () => {
    const wrapper = await mountEditor()
    vi.mocked(pagesApi.update).mockRejectedValue(
      new ValidationError('Hibás', { 'content.0.text': ['Üres.'], 'content.2.url': ['Hibás.'] }),
    )
    await wrapper.findAll('.component__toggle')[0]!.trigger('click')
    await wrapper.find('.component input').setValue('Átírt cím')
    await wrapper.findAll('.component__toggle')[0]!.trigger('click')
    await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
    await flushPromises()

    // Az első hibás komponens kinyílik; a másik hibás összecsukva marad, és jelzi a hibát.
    expect(activeTitles(wrapper)).toEqual(['Címsor'])
    const invalid = wrapper.findAll('.component__invalid')
    expect(invalid).toHaveLength(1)
    expect(wrapper.findAll('.component')[2]!.find('.component__invalid').text()).toBe('Hibás mező')
  })

  it('mentetlen módosításnál az elhagyás előtt rákérdez; a mégsem a lapon tart', async () => {
    const wrapper = await mountEditor()
    await componentMenuAction(wrapper, 0, 'Komponens törlése')

    const navigation = router.push('/')
    await flushPromises()
    expect(useConfirm().pending.value?.title).toBe('Nem mentett módosítások')

    useConfirm().answer(false)
    await navigation
    expect(router.currentRoute.value.path).toBe('/pages/3')
  })

  it('mentetlen módosításnál a megerősítés elengedi a navigációt', async () => {
    const wrapper = await mountEditor()
    await componentMenuAction(wrapper, 0, 'Komponens törlése')

    const navigation = router.push('/')
    await flushPromises()
    useConfirm().answer(true)
    await navigation

    expect(router.currentRoute.value.path).toBe('/')
  })

  it('mentett állapotban kérdés nélkül elhagyható', async () => {
    await mountEditor()

    await router.push('/')

    expect(useConfirm().pending.value).toBeNull()
    expect(router.currentRoute.value.path).toBe('/')
  })

  describe('elrendezés: eszköztár, oldalbeállítások, nézetváltó, előnézet-vászon', () => {
    it('a mentési állapotot jelzőcímke mutatja: mentve, nem mentett módosítás', async () => {
      const wrapper = await mountEditor()

      expect(wrapper.find('.editor-bar .badge--success').text()).toBe('Mentve')
      expect(wrapper.find('.editor-bar [role="status"]').exists()).toBe(true)

      await addByLabel(wrapper, 'Szöveg')

      expect(wrapper.find('.editor-bar .badge--warning').text()).toBe('Nem mentett módosítások')
      expect(wrapper.find('.editor-bar .badge--success').exists()).toBe(false)
    })

    it('az oldalbeállítások alapból összecsukottak, az összefoglaló a címet és a webcímet mutatja', async () => {
      const wrapper = await mountEditor()
      const toggle = wrapper.find('.page-settings__toggle')

      expect(toggle.attributes('aria-expanded')).toBe('false')
      expect(wrapper.find('.page-settings__summary').text()).toBe('Kezdőlap · /kezdolap')
      expect(wrapper.find('.page-settings__form').exists()).toBe(false)

      await toggle.trigger('click')
      await flushPromises()

      expect(toggle.attributes('aria-expanded')).toBe('true')
      expect(wrapper.findAll('.page-settings__form input')).toHaveLength(2)
    })

    it('hibás cím vagy webcím esetén az oldalbeállítások kinyílnak, és a hiba látszik', async () => {
      vi.mocked(pagesApi.update).mockRejectedValue(
        new ValidationError('Hibás', { slug: ['A webcím már foglalt.'] }),
      )
      const wrapper = await mountEditor()
      await addByLabel(wrapper, 'Szöveg')

      await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
      await flushPromises()

      expect(wrapper.find('.page-settings__toggle').attributes('aria-expanded')).toBe('true')
      expect(wrapper.find('.page-settings__form').text()).toContain('A webcím már foglalt.')
    })

    it('validációs hiba az előnézet nézetben a szerkesztő nézetre vált, hogy a hiba látszódjon', async () => {
      vi.mocked(pagesApi.update).mockRejectedValue(
        new ValidationError('Hibás', { 'content.0.text': ['Üres.'] }),
      )
      const wrapper = await mountEditor()
      await addByLabel(wrapper, 'Szöveg')
      await wrapper.findAll('.view-toggle__btn')[1]!.trigger('click')
      expect(wrapper.find('.editor-grid').attributes('data-view')).toBe('preview')

      await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
      await flushPromises()

      expect(wrapper.find('.editor-grid').attributes('data-view')).toBe('edit')
    })

    it('a nézetváltó alapból a szerkesztőt mutatja; az előnézetből kijelölve visszavált', async () => {
      const wrapper = await mountEditor()
      const buttons = wrapper.findAll('.view-toggle__btn')

      expect(wrapper.find('.editor-grid').attributes('data-view')).toBe('edit')
      expect(buttons[0]!.attributes('aria-pressed')).toBe('true')

      await buttons[1]!.trigger('click')

      expect(wrapper.find('.editor-grid').attributes('data-view')).toBe('preview')
      expect(buttons[1]!.attributes('aria-pressed')).toBe('true')
      expect(buttons[0]!.attributes('aria-pressed')).toBe('false')

      wrapper.findComponent({ name: 'PagePreview' }).vm.$emit('select', 'a')
      await flushPromises()

      expect(wrapper.find('.editor-grid').attributes('data-view')).toBe('edit')
      expect(activeTitles(wrapper)).toEqual(['Címsor'])
    })

    it('az előnézet külön vászon felületen áll, a Mentés az első `.btn` gomb', async () => {
      const wrapper = await mountEditor()

      expect(wrapper.find('.preview-canvas .preview').exists()).toBe(true)
      expect(wrapper.find('.editor-bar .btn').text()).toBe('Mentés')
    })
  })

  describe('beállítási csoportok', () => {
    it('a gyakori csoport nyitva, a ritkább zárva indul; a hibás mezőt tartalmazó csoport magától kinyílik', async () => {
      vi.mocked(pagesApi.update).mockRejectedValue(
        new ValidationError('Hibás', { 'content.0.size': ['Érvénytelen méret.'] }),
      )
      const wrapper = await mountEditor()
      await wrapper.findAll('.component__toggle')[0]!.trigger('click')
      await flushPromises()

      const groups = () => wrapper.findAll('.component')[0]!.findAll('.settings-group__toggle')
      expect(groups().map((g) => [g.text(), g.attributes('aria-expanded')])).toEqual([
        ['Tartalom', 'true'],
        ['Megjelenés', 'false'],
        ['Ikon', 'false'],
        ['Animáció', 'false'],
      ])

      await addByLabel(wrapper, 'Szöveg')
      await wrapper.find('button.btn:not(.btn--secondary)').trigger('click')
      await flushPromises()

      const open = wrapper.findAll('.settings-group__toggle[aria-expanded="true"]')
      expect(open.map((g) => g.text())).toContain('Megjelenés')
      expect(
        groups()
          .find((g) => g.text().startsWith('Ikon'))!
          .attributes('aria-expanded'),
      ).toBe('false')
    })
  })

  describe('húzófogantyú', () => {
    it('a fogantyú ikonos, húzható és elnevezett; a billentyűzetes fel/le gomb megmarad', async () => {
      const wrapper = await mountEditor()
      const handle = wrapper.find('.component__handle')

      expect(handle.attributes('draggable')).toBe('true')
      expect(handle.attributes('aria-label')).toBe('Húzd az átrendezéshez')
      expect(handle.find('svg').attributes('aria-hidden')).toBe('true')
      expect(handle.text()).toBe('')
      expect(wrapper.find('[aria-label="Lejjebb"]').exists()).toBe(true)
      expect(wrapper.find('[aria-label="Feljebb"]').exists()).toBe(true)
    })

    it('húzás közben a helykitöltő és a halvány elem megjelenik, megszakításkor eltűnik', async () => {
      const wrapper = await mountEditor()
      const handle = wrapper.find('.component__handle')

      await handle.trigger('dragstart')
      wrapper.find('ul.list').trigger('dragover', { clientY: 5000 })
      await flushPromises()

      expect(wrapper.find('.drop-placeholder').exists()).toBe(true)
      expect(wrapper.find('.is-dragging').exists()).toBe(true)

      await wrapper.find('ul.list').trigger('dragend')
      await flushPromises()

      expect(wrapper.find('.drop-placeholder').exists()).toBe(false)
      expect(wrapper.find('.is-dragging').exists()).toBe(false)
    })
  })
})
