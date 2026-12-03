import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { RouterView } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { pagesApi } from '@/api/pages'
import { websitesApi } from '@/api/websites'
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
  content: [{ id: 'a', type: 'heading', text: 'Első', level: 1 }],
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
    expect(wrapper.findAll('.component')).toHaveLength(1)
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('Új cím')
    expect(pagesApi.get).toHaveBeenCalledTimes(1)
  })

  it('a mentett vizuális választás a következő megnyitáskor él', async () => {
    window.localStorage.setItem('editor-mode', 'visual')
    const wrapper = await mountEditor()

    expect(wrapper.find('.visual-editor').exists()).toBe(true)
    expect(modeButton(wrapper, 'Vizuális').attributes('aria-pressed')).toBe('true')
  })
})
