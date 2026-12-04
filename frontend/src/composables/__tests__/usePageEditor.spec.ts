import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { ValidationError } from '@/api/client'
import { pagesApi } from '@/api/pages'
import { websitesApi } from '@/api/websites'
import { usePageEditor, type SaveFailure } from '@/composables/usePageEditor'
import type { Page, PageComponent, PagePayload, Website } from '@/types/content'

vi.mock('@/api/pages', () => ({
  pagesApi: {
    get: vi.fn<(id: number) => Promise<Page>>(),
    update: vi.fn<(id: number, payload: PagePayload) => Promise<Page>>(),
    list: vi.fn<(websiteId: number) => Promise<Page[]>>(),
  },
}))
vi.mock('@/api/websites', () => ({
  websitesApi: { get: vi.fn<(id: number) => Promise<Website>>() },
}))

const page = (content: Page['content'] = []): Page =>
  ({
    id: 1,
    website_id: 7,
    title: 'Cím',
    slug: 'cim',
    content,
    published_at: null,
  }) as unknown as Page

const heading = (id: string) => ({ id, type: 'heading' as const, text: id, level: 2 as const })

function setup(content: Page['content'] = [], onFailure?: (failure: SaveFailure) => void) {
  vi.mocked(pagesApi.get).mockResolvedValue(page(content))
  vi.mocked(pagesApi.list).mockResolvedValue([])
  vi.mocked(websitesApi.get).mockRejectedValue(new Error('nincs'))
  return usePageEditor(ref(1), onFailure)
}

describe('usePageEditor', () => {
  beforeEach(() => vi.resetAllMocks())

  it('betöltés után nem módosított, a szerkesztés dirty-vé teszi, a mentés visszaállítja', async () => {
    const editor = setup([heading('a')])
    await editor.load()
    expect(editor.dirty.value).toBe(false)

    editor.form.title = 'Új cím'
    expect(editor.dirty.value).toBe(true)

    vi.mocked(pagesApi.update).mockResolvedValue(page([heading('a')]))
    await editor.save()
    expect(pagesApi.update).toHaveBeenCalledWith(1, {
      title: 'Új cím',
      slug: 'cim',
      content: [heading('a')],
    })
    expect(editor.dirty.value).toBe(false)
  })

  it('betöltési hiba esetén a hibát tárolja', async () => {
    vi.mocked(pagesApi.get).mockRejectedValue(new Error('Hiba történt'))
    const editor = usePageEditor(ref(1))
    await editor.load()
    expect(editor.loadError.value).toBeTruthy()
    expect(editor.loading.value).toBe(false)
  })

  it('validációs hibánál jelzi az oldalbeállítást és az első hibás komponenst, a hibákat komponensenként adja', async () => {
    const onFailure = vi.fn<(failure: SaveFailure) => void>()
    const editor = setup([heading('a'), heading('b')], onFailure)
    await editor.load()
    await flushPromises()

    vi.mocked(pagesApi.update).mockRejectedValue(
      new ValidationError('x', {
        'content.1.text': ['Kötelező.'],
        'content.0.level': ['Hibás.'],
        slug: ['Foglalt.'],
      }),
    )
    await editor.save()

    expect(onFailure).toHaveBeenCalledWith({ settings: true, componentId: 'a' })
    expect(editor.message.value).toContain('Javítsd')
    expect(editor.componentErrors(1)).toEqual({ text: ['Kötelező.'] })
  })

  it('a lista-műveletek az azonosítót adják vissza, a szabálysértő beszúrás nem módosít', async () => {
    const editor = setup([heading('a')])
    await editor.load()

    const added = editor.add('divider')
    expect(added).toBe(editor.form.content[1]!.id)

    const copy = editor.duplicate(0)
    expect(editor.form.content.map((c) => c.id)).toEqual(['a', copy, added])

    editor.move(0, 2)
    expect(editor.form.content.map((c) => c.id)).toEqual([copy, added, 'a'])

    editor.activeId.value = 'a'
    editor.remove(2)
    expect(editor.activeId.value).toBeNull()

    expect(editor.add('footer')).not.toBeNull()
    const before = JSON.stringify(editor.form.content)
    expect(editor.add('footer')).toBeNull()
    expect(JSON.stringify(editor.form.content)).toBe(before)
    expect(editor.topLevelDisabled.value.footer).toBeTruthy()
  })

  it('az insert beágyazva is beszúr, szabálysértésnél nem módosít', async () => {
    const editor = setup([
      {
        id: 'c',
        type: 'columns',
        columns: [
          { id: 'c1', items: [] },
          { id: 'c2', items: [] },
        ],
      },
    ])
    await editor.load()

    const id = editor.insert('heading', { parentId: 'c', slot: 'c2', index: 0 })
    const columns = editor.form.content[0] as Extract<PageComponent, { type: 'columns' }>
    expect(columns.columns[1]!.items.map((item) => item.id)).toEqual([id])

    const before = JSON.stringify(editor.form.content)
    expect(editor.insert('columns', { parentId: 'c', slot: 'c1', index: 0 })).toBeNull()
    expect(editor.insert('heading', { parentId: 'nincs', slot: 'x', index: 0 })).toBeNull()
    expect(JSON.stringify(editor.form.content)).toBe(before)
  })

  it('a moveTo szintek között mozgat, tiltott vagy semmit sem változtató mozgásnál false és nem módosít', async () => {
    const editor = setup([
      heading('a'),
      {
        id: 'c',
        type: 'columns',
        columns: [
          { id: 'c1', items: [] },
          { id: 'c2', items: [] },
        ],
      },
    ])
    await editor.load()

    expect(editor.moveTo('a', { parentId: 'c', slot: 'c2', index: 0 })).toBe(true)
    const columns = editor.form.content[0] as Extract<PageComponent, { type: 'columns' }>
    expect(editor.form.content.map((c) => c.id)).toEqual(['c'])
    expect(columns.columns[1]!.items.map((item) => item.id)).toEqual(['a'])

    const before = JSON.stringify(editor.form.content)
    expect(editor.moveTo('c', { parentId: 'c', slot: 'c1', index: 0 })).toBe(false)
    expect(editor.moveTo('a', { parentId: 'c', slot: 'c2', index: 0 })).toBe(false)
    expect(editor.moveTo('a', { parentId: 'c', slot: 'c2', index: 1 })).toBe(false)
    expect(JSON.stringify(editor.form.content)).toBe(before)
  })

  it('a kijelölés váltása: ismételt kattintás a szülőre (vagy semmire) lép', () => {
    const editor = setup()
    editor.toggleActive('x', 'p')
    expect(editor.activeId.value).toBe('x')
    editor.toggleActive('x', 'p')
    expect(editor.activeId.value).toBe('p')
    editor.toggleActive('p')
    expect(editor.activeId.value).toBeNull()
  })
})
