import { describe, expect, it } from 'vitest'

import type { PageComponent } from '@/types/content'

import { brandIconNames, findTypeIcon, iconNames } from '../icons'

import {
  cloneComponent,
  countComponents,
  insertAt,
  insertionError,
  locateComponent,
  moveComponent,
  moveError,
  MAX_PAGE_COMPONENTS,
  groupComponentTypes,
  ENTRANCE_ANIMATIONS,
  entranceAnimation,
  holdsComponent,
  nestedComponentTypes,
  componentLabel,
  componentSummary,
  componentCategories,
  componentTypes,
  normalizeSearch,
  buttonClasses,
  cardsClasses,
  buttonWrapClasses,
  alertMarker,
  alertVariant,
  createAccordionItem,
  createFooterLink,
  createSocial,
  phoneHref,
  createStat,
  MAX_SOCIAL,
  MIN_SOCIAL,
  SOCIAL_PLATFORMS,
  MAX_STATS,
  MIN_STATS,
  spacerHeight,
  dividerClasses,
  createCard,
  createComponent,
  MAX_ACCORDION_ITEMS,
  MAX_CARDS,
  MIN_ACCORDION_ITEMS,
  MIN_CARDS,
  dropSlot,
  headingClasses,
  moveItem,
  pageTargets,
  slotTarget,
} from '../components'

describe('kártyakomponens', () => {
  it('az új kártyacsoport egy kártyát tartalmaz, kötelező címmel és üres opcionális mezőkkel', () => {
    const component = createComponent('cards')

    expect(component).toMatchObject({ type: 'cards' })
    if (component.type !== 'cards') throw new Error('nem kártyacsoport')
    expect(component.cards).toHaveLength(MIN_CARDS)
    expect(component.cards[0]).toMatchObject({
      title: 'Új kártya',
      icon: null,
      text: '',
      label: '',
      url: '',
    })
    expect(createCard().id).not.toBe(createCard().id)
    expect(MAX_CARDS).toBe(6)
  })

  it('a típuslistában szerepel', () => {
    expect(componentTypes.map((t) => t.type)).toContain('cards')
    expect(componentLabel('cards')).toBe('Kártyák')
  })

  it('a másolat új azonosítókat kap, és nem osztozik a kártyákon az eredetivel', () => {
    const original = createComponent('cards')
    if (original.type !== 'cards') throw new Error('nem kártyacsoport')
    original.cards.push(createCard())

    const copy = cloneComponent(original)
    if (copy.type !== 'cards') throw new Error('nem kártyacsoport')
    copy.cards[0]!.title = 'Módosított'
    copy.cards.pop()

    expect(copy.id).not.toBe(original.id)
    expect(copy.cards[0]!.id).not.toBe(original.cards[0]!.id)
    expect(original.cards).toHaveLength(2)
    expect(original.cards[0]!.title).toBe('Új kártya')
  })

  it('az összefoglaló a kártyák számát és az első címet mutatja', () => {
    expect(
      componentSummary({
        id: 'k',
        type: 'cards',
        cards: [
          { id: 'a', title: 'Első' },
          { id: 'b', title: 'Második' },
        ],
      }),
    ).toBe('2 kártya: Első')
    expect(componentSummary({ id: 'k', type: 'cards', cards: [{ id: 'a', title: '' }] })).toBe(
      '1 kártya',
    )
  })
})

describe('becsukható részek komponens', () => {
  it('az új accordion egy kitöltött részt tartalmaz', () => {
    const component = createComponent('accordion')

    if (component.type !== 'accordion') throw new Error('nem accordion')
    expect(component.items).toHaveLength(MIN_ACCORDION_ITEMS)
    expect(component.items[0]!.title).not.toBe('')
    expect(component.items[0]!.text).not.toBe('')
    expect(createAccordionItem().id).not.toBe(createAccordionItem().id)
    expect(MAX_ACCORDION_ITEMS).toBe(20)
  })

  it('a típuslistában szerepel', () => {
    expect(componentTypes.map((t) => t.type)).toContain('accordion')
    expect(componentLabel('accordion')).toBe('Becsukható részek')
  })

  it('a másolat új azonosítókat kap, és nem osztozik a részeken az eredetivel', () => {
    const original = createComponent('accordion')
    if (original.type !== 'accordion') throw new Error('nem accordion')
    original.items.push(createAccordionItem())

    const copy = cloneComponent(original)
    if (copy.type !== 'accordion') throw new Error('nem accordion')
    copy.items[0]!.title = 'Módosított'
    copy.items.pop()

    expect(copy.id).not.toBe(original.id)
    expect(copy.items[0]!.id).not.toBe(original.items[0]!.id)
    expect(original.items).toHaveLength(2)
    expect(original.items[0]!.title).toBe('Új rész')
  })

  it('az összefoglaló a részek számát és az első címet mutatja', () => {
    expect(
      componentSummary({
        id: 'a',
        type: 'accordion',
        items: [
          { id: 'x', title: 'Kérdés', text: 'Válasz' },
          { id: 'y', title: 'Másik', text: 'Szöveg' },
        ],
      }),
    ).toBe('2 rész: Kérdés')
    expect(
      componentSummary({ id: 'a', type: 'accordion', items: [{ id: 'x', title: '', text: 'Y' }] }),
    ).toBe('1 rész')
  })
})

describe('dropSlot', () => {
  it('a kurzor feletti közepű elemek számát adja', () => {
    const mids = [50, 150, 250]

    expect(dropSlot(mids, 0)).toBe(0)
    expect(dropSlot(mids, 60)).toBe(1)
    expect(dropSlot(mids, 160)).toBe(2)
    expect(dropSlot(mids, 999)).toBe(3)
  })

  it('üres listánál a rés 0', () => {
    expect(dropSlot([], 40)).toBe(0)
  })
})

describe('slotTarget', () => {
  it('lefelé húzásnál az eltávolított elem miatt eggyel kisebb index', () => {
    expect(slotTarget(0, 3)).toBe(2)
    expect(slotTarget(0, 2)).toBe(1)
  })

  it('felfelé húzásnál és a saját helyén változatlan', () => {
    expect(slotTarget(2, 0)).toBe(0)
    expect(slotTarget(1, 1)).toBe(1)
    expect(slotTarget(1, 2)).toBe(1)
  })
})

describe('componentSummary', () => {
  it('típusonként a szöveget vagy a feliratot és a célt mutatja', () => {
    expect(componentSummary({ id: '1', type: 'heading', text: 'Cím', level: 1 })).toBe('Cím')
    expect(componentSummary({ id: '2', type: 'text', text: 'Bekezdés' })).toBe('Bekezdés')
    expect(componentSummary({ id: '3', type: 'button', label: 'Gomb', url: '/x' })).toBe(
      'Gomb → /x',
    )
  })

  it('a sortöréseket és a többszörös szóközt egyetlen szóközzé vonja', () => {
    expect(componentSummary({ id: '1', type: 'text', text: ' egy\n\n  két ' })).toBe('egy két')
  })

  it('a hosszú szöveget többponttal rövidíti, az üreset jelzi', () => {
    const long = componentSummary({ id: '1', type: 'text', text: 'a'.repeat(100) }, 10)
    expect(long).toBe(`${'a'.repeat(9)}…`)
    expect(componentSummary({ id: '2', type: 'text', text: '   ' })).toBe('(üres)')
  })
})

describe('moveItem', () => {
  it('előre és hátra mozgat, az eredetit nem módosítja', () => {
    const list = ['a', 'b', 'c']

    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(list, 2, 0)).toEqual(['c', 'a', 'b'])
    expect(list).toEqual(['a', 'b', 'c'])
  })

  it('érvénytelen vagy azonos pozíciónál változatlan másolatot ad', () => {
    expect(moveItem(['a', 'b'], 0, 0)).toEqual(['a', 'b'])
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b'])
    expect(moveItem(['a', 'b'], -1, 1)).toEqual(['a', 'b'])
  })
})

describe('createComponent', () => {
  it('típusonként érvényes alapértékekkel hoz létre, egyedi azonosítóval', () => {
    const heading = createComponent('heading')
    const text = createComponent('text')
    const button = createComponent('button')

    expect(heading).toMatchObject({ type: 'heading', level: 2 })
    expect(text).toMatchObject({ type: 'text', format: 'markdown' })
    expect(button).toMatchObject({ type: 'button', url: '/' })
    expect(new Set([heading.id, text.id, button.id]).size).toBe(3)
  })
})

describe('cloneComponent', () => {
  it('azonos tartalommal, új azonosítóval másol, az eredetit nem érinti', () => {
    const original = createComponent('button')
    const copy = cloneComponent(original)

    expect(copy).toEqual({ ...original, id: copy.id })
    expect(copy.id).not.toBe(original.id)
    expect(copy).not.toBe(original)
  })
})

describe('pageTargets', () => {
  it('a pozíció szerinti első oldal a webhely gyökere, a többi az almappája', () => {
    const pages = [
      { title: 'Kapcsolat', slug: 'kapcsolat', position: 2 },
      { title: 'Kezdőlap', slug: 'kezdolap', position: 1 },
    ]

    expect(pageTargets('demo', pages)).toEqual([
      { label: 'Kezdőlap', url: '/sites/demo/' },
      { label: 'Kapcsolat', url: '/sites/demo/kapcsolat/' },
    ])
  })
})

describe('headingClasses', () => {
  it('csak az engedélyezett méretből és igazításból képez osztályt', () => {
    expect(headingClasses({ size: 'large', align: 'center' })).toEqual([
      'preview__heading--large',
      'preview__heading--center',
    ])
    expect(headingClasses({ size: 'large' })).toEqual(['preview__heading--large'])
  })

  it('üres, hiányzó vagy ismeretlen értéknél nincs osztály', () => {
    expect(headingClasses({})).toEqual([])
    expect(headingClasses({ size: null, align: null })).toEqual([])
    expect(headingClasses({ size: 'huge', align: '"><x' })).toEqual([])
  })
})

describe('buttonClasses', () => {
  it('csak az engedélyezett értékekből képez osztályt', () => {
    expect(buttonClasses({ style: 'soft', size: 'small', radius: 'none' })).toEqual([
      'preview__button--soft',
      'preview__button--small',
      'preview__button--r-none',
    ])
    expect(buttonWrapClasses({ align: 'right' })).toEqual(['preview__button-wrap--right'])
  })

  it('üres, hiányzó vagy ismeretlen értéknél nincs osztály', () => {
    expect(buttonClasses({})).toEqual([])
    expect(buttonClasses({ style: null, size: null, radius: null })).toEqual([])
    expect(buttonClasses({ style: 'neon', size: '"><x', radius: 'round' })).toEqual([])
    expect(buttonWrapClasses({ align: 'justify' })).toEqual([])
    expect(buttonWrapClasses({})).toEqual([])
  })
})

describe('cardsClasses', () => {
  it('csak az engedélyezett értékekből képez osztályt', () => {
    expect(
      cardsClasses({
        columns: 2,
        icon_position: 'top-center',
        text_align: 'right',
        radius: 'none',
      }),
    ).toEqual([
      'preview__cards--columns-2',
      'preview__cards--icon-position-top-center',
      'preview__cards--text-align-right',
      'preview__cards--radius-none',
    ])
  })

  it('üres, hiányzó vagy ismeretlen értéknél nincs osztály', () => {
    expect(cardsClasses({})).toEqual([])
    expect(cardsClasses({ columns: null, gap: null })).toEqual([])
    expect(
      cardsClasses({ columns: 7 as 4, gap: '"><x' as 'small', shadow: ['small'] as never }),
    ).toEqual([])
  })
})

describe('elválasztó', () => {
  it('felvehető alapértelmezett (mező nélküli) formában, és van összefoglalója', () => {
    const divider = createComponent('divider')

    expect(divider).toMatchObject({ type: 'divider' })
    expect(Object.keys(divider).sort()).toEqual(['id', 'type'])
    expect(componentSummary(divider)).toBe('Vízszintes vonal')
    expect(componentTypes.map((t) => t.type)).toContain('divider')
  })

  it('csak az engedélyezett értékekből képez osztályt', () => {
    expect(dividerClasses({ thickness: 'medium', color: 'text' })).toEqual([
      'preview__divider--thickness-medium',
      'preview__divider--color-text',
    ])
    expect(dividerClasses({})).toEqual([])
    expect(dividerClasses({ thickness: 'huge', style: '"><x', color: null })).toEqual([])
  })
})

describe('térköz', () => {
  it('alapértelmezett magassággal vehető fel, és van összefoglalója', () => {
    const spacer = createComponent('spacer')

    expect(spacer).toMatchObject({ type: 'spacer', height: 2 })
    expect(componentSummary(spacer)).toBe('2 rem térköz')
    expect(componentTypes.map((t) => t.type)).toContain('spacer')
  })

  it('a magasságot a megengedett tartományra szorítja, hibás érték esetén az alapérték', () => {
    expect(spacerHeight(5)).toBe(5)
    expect(spacerHeight(0)).toBe(1)
    expect(spacerHeight(99)).toBe(20)
    expect(spacerHeight(3.9)).toBe(3)
    expect(spacerHeight('x')).toBe(2)
    expect(spacerHeight(undefined)).toBe(2)
  })
})

describe('értesítődoboz', () => {
  it('információ típussal vehető fel, és van összefoglalója', () => {
    const alert = createComponent('alert')

    expect(alert).toMatchObject({ type: 'alert', variant: 'info', text: 'Új értesítés' })
    expect(componentSummary(alert)).toBe('Új értesítés')
    expect(componentSummary({ ...(alert as object), title: 'Cím' } as typeof alert)).toBe('Cím')
    expect(componentTypes.map((t) => t.type)).toContain('alert')
  })

  it('az ismeretlen típus információ, a jel típusonként különbözik', () => {
    expect(alertVariant('error')).toBe('error')
    expect(alertVariant('danger')).toBe('info')
    expect(alertVariant(undefined)).toBe('info')
    expect(['info', 'success', 'warning', 'error'].map(alertMarker)).toEqual(['i', '✓', '!', '✕'])
  })
})

describe('idézet', () => {
  it('szöveggel vehető fel, és van összefoglalója', () => {
    const quote = createComponent('quote')

    expect(quote).toMatchObject({ type: 'quote', text: 'Új idézet' })
    expect(Object.keys(quote).sort()).toEqual(['id', 'text', 'type'])
    expect(componentSummary(quote)).toBe('Új idézet')
    expect(componentTypes.map((t) => t.type)).toContain('quote')
  })
})

describe('statisztika', () => {
  it('egy elemmel vehető fel, és van összefoglalója', () => {
    const stats = createComponent('stats')

    expect(stats).toMatchObject({ type: 'stats' })
    expect((stats as { items: unknown[] }).items).toHaveLength(MIN_STATS)
    expect(componentSummary(stats)).toBe('1 statisztika: Új statisztika')
    expect(componentTypes.map((t) => t.type)).toContain('stats')
    expect(MAX_STATS).toBe(6)
  })

  it('az új elem érvényes, a másolat új azonosítókat kap és nem osztozik az eredetivel', () => {
    const stat = createStat()
    expect(stat).toMatchObject({ value: '100', label: 'Új statisztika' })

    const original = createComponent('stats')
    const copy = cloneComponent(original) as { id: string; items: { id: string }[] }
    const source = original as unknown as { id: string; items: { id: string }[] }

    expect(copy.id).not.toBe(source.id)
    expect(copy.items[0]!.id).not.toBe(source.items[0]!.id)
    expect(copy.items).not.toBe(source.items)
  })
})

describe('közösségi média', () => {
  it('egy hivatkozással vehető fel, és van összefoglalója', () => {
    const social = createComponent('social')

    expect(social).toMatchObject({ type: 'social' })
    expect((social as { items: unknown[] }).items).toHaveLength(MIN_SOCIAL)
    expect(componentSummary(social)).toBe('1 hivatkozás: Facebook')
    expect(componentTypes.map((t) => t.type)).toContain('social')
    expect(MAX_SOCIAL).toBe(10)
  })

  it('az új elem érvényes, a platformok megegyeznek a márkaikonokkal, a másolat nem osztozik', () => {
    expect(createSocial()).toMatchObject({ platform: 'facebook' })
    expect(SOCIAL_PLATFORMS.map((p) => p.value).sort()).toEqual([...brandIconNames].sort())

    const original = createComponent('social') as unknown as { id: string; items: { id: string }[] }
    const copy = cloneComponent(original as never) as unknown as typeof original

    expect(copy.id).not.toBe(original.id)
    expect(copy.items[0]!.id).not.toBe(original.items[0]!.id)
    expect(copy.items).not.toBe(original.items)
  })
})

describe('lábléc', () => {
  it('copyright-szöveggel, link nélkül vehető fel, és van összefoglalója', () => {
    const footer = createComponent('footer')

    expect(footer).toMatchObject({ type: 'footer', copyright: '© Weboldal', links: [] })
    expect(componentSummary(footer)).toBe('© Weboldal')
    expect(componentSummary({ id: 'x', type: 'footer' })).toBe('Lábléc')
    expect(componentTypes.map((t) => t.type)).toContain('footer')
    expect(createFooterLink()).toMatchObject({ label: 'Új link', url: '/' })
  })

  it('a másolat új azonosítókat kap, és a régi (link nélküli) lábléc is másolható', () => {
    const original = {
      id: 'f',
      type: 'footer' as const,
      links: [{ id: 'l', label: 'L', url: '/' }],
    }
    const copy = cloneComponent(original) as typeof original

    expect(copy.id).not.toBe('f')
    expect(copy.links[0]!.id).not.toBe('l')
    expect(cloneComponent({ id: 'g', type: 'footer' })).toMatchObject({ type: 'footer' })
  })

  it('a telefonszámból csak érvényes számnál készít tel: hivatkozást', () => {
    expect(phoneHref('+36 (30) 123-4567')).toBe('tel:+36301234567')
    expect(phoneHref('06.30.123.4567')).toBe('tel:06301234567')
    for (const bad of ['nem szám', '+ - ()', '', null, undefined, 42, 'javascript:alert(1)']) {
      expect(phoneHref(bad)).toBeNull()
    }
  })
})

describe('komponenstípus-definíció', () => {
  it('minden típushoz van ikon és létező kategória, az ikonok nem az ikonválasztóban vannak', () => {
    const categories = componentCategories.map((category) => category.id)
    for (const item of componentTypes) {
      expect(findTypeIcon(item.icon)?.name).toBe(item.icon)
      expect(categories).toContain(item.category)
      expect(iconNames).not.toContain(item.icon)
    }
  })

  it('a típusok egyediek', () => {
    const types = componentTypes.map((item) => item.type)
    expect(new Set(types).size).toBe(types.length)
  })

  it('a keresési alak ékezet-, kis/nagybetű- és szóköz-független', () => {
    expect(normalizeSearch('  ÉrtesÍtődoboz ')).toBe('ertesitodoboz')
  })
})

describe('belépési animáció', () => {
  it('a lista a backend készletével azonos, öt elem', () => {
    expect(ENTRANCE_ANIMATIONS.map((item) => item.value)).toEqual([
      'fade-in',
      'slide-up',
      'slide-left',
      'slide-right',
      'scale-in',
    ])
  })

  it('érvénytelen értéket és a láblécet nem animálja', () => {
    expect(entranceAnimation({ type: 'heading', animation: 'slide-up' })).toBe('slide-up')
    expect(entranceAnimation({ type: 'heading', animation: 'spin' })).toBeNull()
    expect(entranceAnimation({ type: 'heading', animation: null })).toBeNull()
    expect(entranceAnimation({ type: 'heading' })).toBeNull()
    expect(entranceAnimation({ type: 'footer', animation: 'fade-in' })).toBeNull()
  })
})

describe('oszlopkonténer segédek', () => {
  it('az új oszlopkonténer két üres oszlopot kap, egyedi azonosítókkal', () => {
    const component = createComponent('columns')

    expect(component.type).toBe('columns')
    if (component.type !== 'columns') return
    expect(component.columns).toHaveLength(2)
    expect(component.columns.every((column) => column.items.length === 0)).toBe(true)
    expect(new Set(component.columns.map((column) => column.id)).size).toBe(2)
  })

  it('a másolat mély: új azonosítók mindenhol, és nem osztozik az eredetivel', () => {
    const original = createComponent('columns')
    if (original.type !== 'columns') return
    original.columns[0]!.items.push({ id: 'h', type: 'heading', text: 'Cím', level: 2 })

    const copy = cloneComponent(original)
    if (copy.type !== 'columns') return

    expect(copy.id).not.toBe(original.id)
    expect(copy.columns[0]!.id).not.toBe(original.columns[0]!.id)
    expect(copy.columns[0]!.items[0]!.id).not.toBe('h')
    copy.columns[0]!.items.push({ id: 'x', type: 'divider' })
    expect(original.columns[0]!.items).toHaveLength(1)
  })

  it('az összefoglaló az oszlopok és az elemek számát mutatja', () => {
    const component = createComponent('columns')
    if (component.type !== 'columns') return
    component.columns[1]!.items.push({ id: 'a', type: 'divider' }, { id: 'b', type: 'divider' })

    expect(componentSummary(component)).toBe('2 oszlop, 2 elem')
    expect(componentLabel('columns')).toBe('Oszlopok')
  })

  it('az oszlopba tehető típusok közt nincs oszlopkonténer és lábléc', () => {
    const types = nestedComponentTypes().map((item) => item.type)

    expect(types).toContain('heading')
    expect(types).not.toContain('columns')
    expect(types).not.toContain('footer')
  })
})

describe('holdsComponent', () => {
  it('az azonosítójú komponens és az oszlopkonténere nyitva marad', () => {
    const columns = createComponent('columns')
    if (columns.type !== 'columns') return
    columns.columns[1]!.items.push({ id: 'child', type: 'divider' })

    expect(holdsComponent(columns, columns.id)).toBe(true)
    expect(holdsComponent(columns, 'child')).toBe(true)
    expect(holdsComponent(columns, 'other')).toBe(false)
    expect(holdsComponent(columns, null)).toBe(false)
    expect(holdsComponent({ id: 'x', type: 'divider' }, 'child')).toBe(false)
  })
})

describe('accordion csoportok segédek', () => {
  it('a csoportba tehető típusok közt nincs konténer, accordion és lábléc', () => {
    const types = groupComponentTypes().map((item) => item.type)

    expect(types).toContain('text')
    expect(types).not.toContain('columns')
    expect(types).not.toContain('accordion')
    expect(types).not.toContain('footer')
  })

  it('a másolat a beágyazott komponenseket is mélyen másolja, új azonosítókkal', () => {
    const original = createComponent('accordion')
    if (original.type !== 'accordion') return
    original.items[0]!.components = [{ id: 'h', type: 'heading', text: 'Cím', level: 2 }]

    const copy = cloneComponent(original)
    if (copy.type !== 'accordion') return

    expect(copy.items[0]!.id).not.toBe(original.items[0]!.id)
    expect(copy.items[0]!.components![0]!.id).not.toBe('h')
    copy.items[0]!.components!.push({ id: 'x', type: 'divider' })
    expect(original.items[0]!.components).toHaveLength(1)
  })
})

describe('holdsComponent accordionnal', () => {
  it('az accordion nyitva marad, amíg az aktív elem a részeibe ágyazott komponens', () => {
    const accordion = createComponent('accordion')
    if (accordion.type !== 'accordion') return
    accordion.items[0]!.components = [{ id: 'child', type: 'divider' }]

    expect(holdsComponent(accordion, 'child')).toBe(true)
    expect(holdsComponent(accordion, accordion.id)).toBe(true)
    expect(holdsComponent(accordion, 'other')).toBe(false)
  })
})

describe('insertAt és insertionError', () => {
  const h = (id: string): PageComponent => ({ id, type: 'heading', text: id, level: 2 })
  const divider = (id: string): PageComponent => ({ id, type: 'divider' })
  const columns = (
    id: string,
    first: PageComponent[] = [],
    second: PageComponent[] = [],
  ): PageComponent => ({
    id,
    type: 'columns',
    columns: [
      { id: `${id}-1`, items: first },
      { id: `${id}-2`, items: second },
    ],
  })
  const accordion = (id: string, components: PageComponent[] = []): PageComponent => ({
    id,
    type: 'accordion',
    items: [{ id: `${id}-p1`, title: 'Rész', text: 'Szöveg', components }],
  })
  const footer = (id: string): PageComponent => ({ id, type: 'footer', copyright: '©', links: [] })
  const ids = (list: readonly PageComponent[]) => list.map((component) => component.id)
  type Columns = Extract<PageComponent, { type: 'columns' }>
  type Accordion = Extract<PageComponent, { type: 'accordion' }>

  it('a legfelső szinten az elejére, közé és a végére szúr, az indexet a hosszra szorítja', () => {
    const content = [h('a'), h('b')]

    expect(ids(insertAt(content, { parentId: null, index: 0 }, h('x'))!)).toEqual(['x', 'a', 'b'])
    expect(ids(insertAt(content, { parentId: null, index: 1 }, h('x'))!)).toEqual(['a', 'x', 'b'])
    expect(ids(insertAt(content, { parentId: null, index: 2 }, h('x'))!)).toEqual(['a', 'b', 'x'])
    expect(ids(insertAt(content, { parentId: null, index: 99 }, h('x'))!)).toEqual(['a', 'b', 'x'])
    expect(ids(insertAt(content, { parentId: null, index: -3 }, h('x'))!)).toEqual(['x', 'a', 'b'])
    expect(insertAt([], { parentId: null, index: 0 }, h('x'))).toHaveLength(1)
  })

  it('a bemenetet nem módosítja', () => {
    const content = [h('a'), columns('c', [h('k')])]
    const copy = structuredClone(content)

    insertAt(content, { parentId: null, index: 1 }, h('x'))
    insertAt(content, { parentId: 'c', slot: 'c-1', index: 0 }, h('y'))

    expect(content).toEqual(copy)
  })

  it('oszlopba azonosító szerint szúr be, a többi oszlop és elem érintetlen', () => {
    const content = [columns('c', [h('k1')], [h('k2')])]

    const result = insertAt(content, { parentId: 'c', slot: 'c-2', index: 0 }, h('x'))!
    const cols = (result[0] as Columns).columns

    expect(ids(cols[0]!.items)).toEqual(['k1'])
    expect(ids(cols[1]!.items)).toEqual(['x', 'k2'])
  })

  it('accordion részbe is beszúr, a components mezőt nem tartalmazó régi részbe is', () => {
    const result = insertAt(
      [accordion('acc', [h('r1')])],
      { parentId: 'acc', slot: 'acc-p1', index: 1 },
      h('x'),
    )!
    expect(ids((result[0] as Accordion).items[0]!.components!)).toEqual(['r1', 'x'])

    const old: PageComponent = {
      id: 'o',
      type: 'accordion',
      items: [{ id: 'p', title: 'K', text: 'V' }],
    }
    const legacy = insertAt([old], { parentId: 'o', slot: 'p', index: 0 }, h('y'))!
    expect(ids((legacy[0] as Accordion).items[0]!.components!)).toEqual(['y'])
  })

  it('oszlopba nem tehető oszlopkonténer és lábléc, csoportba oszlop, accordion és lábléc sem', () => {
    const content = [columns('c'), accordion('acc')]
    const col = { parentId: 'c', slot: 'c-1', index: 0 }
    const part = { parentId: 'acc', slot: 'acc-p1', index: 0 }

    expect(insertionError(content, col, 'columns')).not.toBeNull()
    expect(insertionError(content, col, 'footer')).not.toBeNull()
    expect(insertionError(content, col, 'accordion')).toBeNull()
    expect(insertionError(content, part, 'columns')).not.toBeNull()
    expect(insertionError(content, part, 'accordion')).not.toBeNull()
    expect(insertionError(content, part, 'footer')).not.toBeNull()
    expect(insertionError(content, part, 'heading')).toBeNull()
    expect(insertAt(content, col, columns('x'))).toBeNull()
  })

  it('a teli oszlop és a teli rész (20 elem) tiltott, indoklással', () => {
    const twenty = Array.from({ length: 20 }, (_, i) => divider(`d${i}`))
    const content = [columns('c', twenty), accordion('acc', twenty)]

    expect(insertionError(content, { parentId: 'c', slot: 'c-1', index: 0 }, 'heading')).toContain(
      'oszlopban',
    )
    expect(
      insertionError(content, { parentId: 'acc', slot: 'acc-p1', index: 0 }, 'heading'),
    ).toContain('részben')
    expect(insertAt(content, { parentId: 'c', slot: 'c-1', index: 0 }, h('x'))).toBeNull()
    expect(insertionError(content, { parentId: 'c', slot: 'c-2', index: 0 }, 'heading')).toBeNull()
  })

  it('az oldal 100 komponensnél megtelik, a beágyazottakkal együtt számolva', () => {
    const many = Array.from({ length: MAX_PAGE_COMPONENTS - 2 }, (_, i) => divider(`d${i}`))
    const content = [...many, columns('c', [h('k')])]

    expect(countComponents(content)).toBe(MAX_PAGE_COMPONENTS)
    expect(insertionError(content, { parentId: null, index: 0 }, 'heading')).toContain('100')
    expect(insertAt(content, { parentId: null, index: 0 }, h('x'))).toBeNull()
    expect(
      countComponents([accordion('a', [h('r'), h('s')]), columns('c', [h('k')], [h('l')])]),
    ).toBe(6)
  })

  it('oldalanként legfeljebb egy lábléc lehet', () => {
    expect(insertionError([h('a')], { parentId: null, index: 1 }, 'footer')).toBeNull()
    expect(insertionError([h('a'), footer('f')], { parentId: null, index: 1 }, 'footer')).toContain(
      'lábléc',
    )
    expect(insertAt([footer('f')], { parentId: null, index: 0 }, footer('g'))).toBeNull()
  })

  it('teli oszlopban a tiltott típus a „nem tehető ide” indoklást kapja, az oszlopba ágyazott accordion részébe nem tehető komponens', () => {
    const twenty = Array.from({ length: 20 }, (_, i) => divider(`d${i}`))
    const full = [columns('c', twenty)]
    expect(insertionError(full, { parentId: 'c', slot: 'c-1', index: 0 }, 'columns')).toBe(
      'Ez a komponens ide nem tehető.',
    )

    const nested = [columns('c2', [accordion('inner')])]
    expect(
      insertionError(nested, { parentId: 'inner', slot: 'inner-p1', index: 0 }, 'heading'),
    ).toContain('Oszlopba ágyazott accordion')
    expect(insertAt(nested, { parentId: 'inner', slot: 'inner-p1', index: 0 }, h('x'))).toBeNull()
  })

  it('az oldal 100-as korlátjánál a lábléc is tiltott a korlát indoklásával', () => {
    const many = Array.from({ length: MAX_PAGE_COMPONENTS }, (_, i) => divider(`d${i}`))

    expect(insertionError(many, { parentId: null, index: 0 }, 'footer')).toContain('100')
  })

  it('ismeretlen szülő vagy hely esetén nem szúr be', () => {
    const content = [columns('c'), h('a')]

    expect(
      insertionError(content, { parentId: 'nincs', slot: 'x', index: 0 }, 'heading'),
    ).toContain('nem található')
    expect(
      insertionError(content, { parentId: 'c', slot: 'nincs', index: 0 }, 'heading'),
    ).toContain('nem található')
    expect(insertionError(content, { parentId: 'a', slot: 'x', index: 0 }, 'heading')).toContain(
      'nem található',
    )
    expect(insertAt(content, { parentId: 'c', slot: 'nincs', index: 0 }, h('x'))).toBeNull()
  })
})

describe('áthelyezés (locateComponent, moveError, moveComponent)', () => {
  const h = (id: string): PageComponent => ({ id, type: 'heading', text: id, level: 2 })
  const footer: PageComponent = { id: 'f', type: 'footer', copyright: '©', links: [] }
  const columns = (
    id: string,
    a: PageComponent[] = [],
    b: PageComponent[] = [],
  ): PageComponent => ({
    id,
    type: 'columns',
    columns: [
      { id: `${id}1`, items: a },
      { id: `${id}2`, items: b },
    ],
  })
  const accordion = (id: string, components: PageComponent[] = []): PageComponent => ({
    id,
    type: 'accordion',
    items: [
      { id: `${id}p`, title: 'Rész', text: 'Szöveg', components },
      { id: `${id}q`, title: 'Másik', text: 'Szöveg' },
    ],
  })
  // Az azonosítók az eredménylistából, szintenként.
  const ids = (content: PageComponent[] | null) =>
    content?.map((c) =>
      c.type === 'columns'
        ? [c.id, c.columns.map((col) => col.items.map((i) => i.id))]
        : c.type === 'accordion'
          ? [c.id, c.items.map((p) => (p.components ?? []).map((i) => i.id))]
          : c.id,
    )

  it('megtalálja a komponenst és a tárolóját bármely szinten', () => {
    const content = [h('a'), columns('c', [h('x')], [h('y')]), accordion('acc', [h('z')])]
    expect(locateComponent(content, 'a')?.path).toEqual({ parentId: null, index: 0 })
    expect(locateComponent(content, 'y')?.path).toEqual({ parentId: 'c', slot: 'c2', index: 0 })
    expect(locateComponent(content, 'z')?.path).toEqual({ parentId: 'acc', slot: 'accp', index: 0 })
    expect(locateComponent(content, 'nincs')).toBeNull()
  })

  it('felső szintről oszlopba, oszlopok között, oszlopból vissza és az accordion részei között is mozgat', () => {
    const content = [h('a'), columns('c', [h('x')]), accordion('acc', [h('z')])]

    expect(ids(moveComponent(content, 'a', { parentId: 'c', slot: 'c2', index: 0 }))).toEqual([
      ['c', [['x'], ['a']]],
      ['acc', [['z'], []]],
    ])
    expect(ids(moveComponent(content, 'x', { parentId: 'c', slot: 'c2', index: 0 }))).toEqual([
      'a',
      ['c', [[], ['x']]],
      ['acc', [['z'], []]],
    ])
    expect(ids(moveComponent(content, 'x', { parentId: null, index: 0 }))).toEqual([
      'x',
      'a',
      ['c', [[], []]],
      ['acc', [['z'], []]],
    ])
    expect(ids(moveComponent(content, 'z', { parentId: 'acc', slot: 'accq', index: 0 }))).toEqual([
      'a',
      ['c', [['x'], []]],
      ['acc', [[], ['z']]],
    ])
    expect(ids(moveComponent(content, 'a', { parentId: 'acc', slot: 'accq', index: 0 }))).toEqual([
      ['c', [['x'], []]],
      ['acc', [['z'], ['a']]],
    ])
  })

  it('azonos listán belül a beszúrási pont indexe az áthelyezés előtti listára vonatkozik', () => {
    const content = [h('a'), h('b'), h('c'), h('d')]
    expect(ids(moveComponent(content, 'a', { parentId: null, index: 3 }))).toEqual([
      'b',
      'c',
      'a',
      'd',
    ])
    expect(ids(moveComponent(content, 'd', { parentId: null, index: 1 }))).toEqual([
      'a',
      'd',
      'b',
      'c',
    ])
    expect(ids(moveComponent(content, 'a', { parentId: null, index: 4 }))).toEqual([
      'b',
      'c',
      'd',
      'a',
    ])
    // Saját helye előtt és után: nincs változás.
    expect(moveComponent(content, 'b', { parentId: null, index: 1 })).toBeNull()
    expect(moveComponent(content, 'b', { parentId: null, index: 2 })).toBeNull()
  })

  it('a bemenetet nem módosítja', () => {
    const content = [h('a'), columns('c', [h('x')])]
    const before = JSON.stringify(content)
    moveComponent(content, 'a', { parentId: 'c', slot: 'c2', index: 0 })
    expect(JSON.stringify(content)).toBe(before)
  })

  it('tiltott áthelyezésnél indokot ad és nem módosít: konténer oszlopba, lábléc, nem létező cél, elemszám', () => {
    const full = Array.from({ length: 20 }, (_, i) => h(`e${i}`))
    const content = [h('a'), columns('c', full), columns('d'), accordion('acc'), footer]

    expect(moveError(content, 'd', { parentId: 'c', slot: 'c2', index: 0 })).toBe(
      'Ez a komponens ide nem tehető.',
    )
    expect(moveError(content, 'f', { parentId: null, index: 0 })).toBe(
      'A lábléc nem helyezhető át.',
    )
    expect(moveError(content, 'a', { parentId: 'c', slot: 'c1', index: 0 })).toBe(
      'Egy oszlopban legfeljebb 20 elem lehet.',
    )
    expect(moveError(content, 'a', { parentId: 'acc', slot: 'nincs', index: 0 })).toContain(
      'nem található',
    )
    expect(moveError(content, 'nincs', { parentId: null, index: 0 })).toContain('nem található')
    expect(moveError(content, 'acc', { parentId: 'acc', slot: 'accp', index: 0 })).toContain(
      'nem található',
    )
    expect(moveComponent(content, 'd', { parentId: 'c', slot: 'c2', index: 0 })).toBeNull()
    expect(moveComponent(content, 'a', { parentId: 'c', slot: 'c1', index: 0 })).toBeNull()
  })

  it('a teli oszlopon belüli átrendezés megengedett, a teli oszlopba kívülről nem', () => {
    const full = Array.from({ length: 20 }, (_, i) => h(`e${i}`))
    const content = [h('a'), columns('c', full)]
    expect(moveError(content, 'e0', { parentId: 'c', slot: 'c1', index: 20 })).toBeNull()
    expect(moveComponent(content, 'e0', { parentId: 'c', slot: 'c1', index: 20 })).not.toBeNull()
  })

  it('beágyazott elemeket tartalmazó accordion oszlopba nem tehető, üres igen; az oszlopba tett accordion részeibe nem mozgat', () => {
    const content = [
      accordion('full', [h('z')]),
      accordion('empty'),
      columns('c', [accordion('inner')]),
    ]

    expect(moveError(content, 'full', { parentId: 'c', slot: 'c2', index: 0 })).toBe(
      'Beágyazott komponenseket tartalmazó accordion oszlopba nem tehető.',
    )
    expect(moveComponent(content, 'empty', { parentId: 'c', slot: 'c2', index: 0 })).not.toBeNull()
    expect(moveError(content, 'z', { parentId: 'inner', slot: 'innerp', index: 0 })).toBe(
      'Oszlopba ágyazott accordion részeibe nem tehető komponens.',
    )
  })

  it('az oldal komponensszám-korlátja áthelyezésnél nem sérül (a szám nem nő)', () => {
    const many = Array.from({ length: MAX_PAGE_COMPONENTS }, (_, i) => h(`m${i}`))
    const content = [...many.slice(0, 98), columns('c', [], [])]
    expect(countComponents(content)).toBe(99)
    expect(moveComponent(content, 'm0', { parentId: 'c', slot: 'c1', index: 0 })).not.toBeNull()
  })
})
