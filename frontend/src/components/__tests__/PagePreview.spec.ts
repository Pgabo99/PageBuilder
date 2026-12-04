import { mount } from '@vue/test-utils'
import { h } from 'vue'
import { describe, expect, it } from 'vitest'

import type { PageComponent } from '@/types/content'

import { MOVE_DRAG_TYPE } from '@/utils/components'

import PagePreview from '../PagePreview.vue'

const components: PageComponent[] = [
  { id: 'a', type: 'heading', text: 'Cím', level: 2 },
  { id: 'b', type: 'text', text: 'Bekezdés' },
  { id: 'c', type: 'button', label: 'Gomb', url: '/x' },
]

describe('PagePreview', () => {
  it('a komponenseket a publikált oldal szerkezetével jeleníti meg', () => {
    const wrapper = mount(PagePreview, { props: { components } })

    expect(wrapper.find('h2').text()).toBe('Cím')
    expect(wrapper.find('p').text()).toBe('Bekezdés')
    expect(wrapper.find('.preview__button').text()).toBe('Gomb')
  })

  it('a címsorszintet 1 és 6 közé szorítja', () => {
    const wrapper = mount(PagePreview, {
      props: {
        components: [
          { id: 'a', type: 'heading', text: 'Egy', level: 1 },
          { id: 'b', type: 'heading', text: 'Hat', level: 6 },
          { id: 'c', type: 'heading', text: 'Hibás', level: 9 as 6 },
        ],
      },
    })

    expect(wrapper.findAll('h1, h2, h3, h4, h5, h6').map((h) => h.element.tagName)).toEqual([
      'H1',
      'H6',
      'H6',
    ])
  })

  it('a címsor mérete és igazítása a szinttől függetlenül osztályként jelenik meg', () => {
    const wrapper = mount(PagePreview, {
      props: {
        components: [
          { id: 'a', type: 'heading', text: 'A', level: 6, size: 'xlarge', align: 'center' },
          { id: 'b', type: 'heading', text: 'B', level: 1, size: 'small' },
          { id: 'c', type: 'heading', text: 'C', level: 3, align: 'right' },
        ],
      },
    })
    const classes = (selector: string) => wrapper.find(selector).classes()

    expect(classes('h6')).toEqual(
      expect.arrayContaining(['preview__heading--xlarge', 'preview__heading--center']),
    )
    expect(classes('h1')).toContain('preview__heading--small')
    expect(classes('h1').some((c) => c.includes('--left') || c.includes('--center'))).toBe(false)
    expect(classes('h3')).toEqual(expect.arrayContaining(['preview__heading--right']))
    expect(classes('h3').some((c) => /--(small|medium|large|xlarge)/.test(c))).toBe(false)
  })

  it('a régi, méret nélküli, null értékű és hibás értékű címsor alapmegjelenést kap', () => {
    const wrapper = mount(PagePreview, {
      props: {
        components: [
          { id: 'a', type: 'heading', text: 'Régi', level: 2 },
          { id: 'b', type: 'heading', text: 'Null', level: 2, size: null, align: null },
          {
            id: 'c',
            type: 'heading',
            text: 'Hibás',
            level: 2,
            size: 'huge' as 'small',
            align: 'justify' as 'left',
          },
        ],
      },
    })

    for (const h of wrapper.findAll('h2')) {
      expect(h.classes().filter((c) => c.startsWith('preview__heading'))).toEqual([])
    }
  })

  it('a címsor ikonját a szöveg előtt, a kiemelőszínnel rajzolja ki', () => {
    const wrapper = mount(PagePreview, {
      props: {
        components: [
          { id: 'a', type: 'heading', text: 'Kapcsolat', level: 2, icon: 'mail' },
          { id: 'b', type: 'heading', text: 'Ikon nélkül', level: 2 },
          { id: 'c', type: 'heading', text: 'Hibás', level: 2, icon: 'nincs-ilyen' },
        ],
        theme: 'purple',
      },
    })
    const headings = wrapper.findAll('h2')

    expect(headings[0]!.find('svg.icon').exists()).toBe(true)
    expect(headings[0]!.find('svg').classes()).toContain('preview__icon')
    expect(headings[0]!.text()).toBe('Kapcsolat')
    expect(headings[1]!.find('svg').exists()).toBe(false)
    expect(headings[2]!.find('svg').exists()).toBe(false)
    expect(wrapper.attributes('style')).toContain('--accent: #6d3fd0')
  })

  describe('gomb', () => {
    it('a stílus, a méret és a lekerekítés a gombon, az igazítás a bekezdésen jelenik meg', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            {
              id: 'a',
              type: 'button',
              label: 'Egy',
              url: '/x',
              style: 'outline',
              size: 'large',
              radius: 'full',
              align: 'center',
            },
          ],
        },
      })

      expect(wrapper.find('.preview__button').classes()).toEqual(
        expect.arrayContaining([
          'preview__button--outline',
          'preview__button--large',
          'preview__button--r-full',
        ]),
      )
      expect(wrapper.find('p').classes()).toContain('preview__button-wrap--center')
    })

    it('a régi, null értékű és hibás értékű gomb alapmegjelenést kap', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            { id: 'a', type: 'button', label: 'Régi', url: '/x' },
            {
              id: 'b',
              type: 'button',
              label: 'Null',
              url: '/x',
              style: null,
              size: null,
              align: null,
              radius: null,
            },
            {
              id: 'c',
              type: 'button',
              label: 'Hibás',
              url: '/x',
              style: 'neon' as 'soft',
              size: 'huge' as 'small',
              align: 'justify' as 'left',
              radius: 'round' as 'none',
            },
          ],
        },
      })

      for (const button of wrapper.findAll('.preview__button')) {
        expect(button.classes()).toEqual(['preview__button'])
      }
      for (const p of wrapper.findAll('p')) {
        expect(p.classes().filter((c) => c.includes('button-wrap'))).toEqual([])
      }
    })
  })

  describe('formázott szöveg', () => {
    it('a markdown szöveg formázva, a régi sima szöveg változatlanul jelenik meg', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            { id: 'a', type: 'text', format: 'markdown', text: '**Fontos** [link](/x)\n- egy' },
            { id: 'b', type: 'text', text: '**nem félkövér** [nem link](/x)' },
          ],
        },
      })

      expect(wrapper.find('.preview__rich strong').text()).toBe('Fontos')
      expect(wrapper.find('.preview__rich a').attributes('href')).toBe('/x')
      expect(wrapper.find('.preview__rich li').text()).toBe('egy')
      const plain = wrapper.findAll('p').find((p) => p.text().includes('nem félkövér'))!
      expect(plain.text()).toBe('**nem félkövér** [nem link](/x)')
      expect(plain.find('strong').exists()).toBe(false)
    })

    it('a nyers HTML és a veszélyes link nem jut az előnézetbe, a kattintás kijelöl', async () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            {
              id: 'a',
              type: 'text',
              format: 'markdown',
              text: '<img src=x onerror=alert(1)> [x](javascript:alert(1))',
            },
          ],
        },
      })

      expect(wrapper.find('img').exists()).toBe(false)
      expect(wrapper.find('a').exists()).toBe(false)
      expect(wrapper.text()).toContain('<img src=x onerror=alert(1)>')
      await wrapper.find('.preview__rich').trigger('click')
      expect(wrapper.emitted('select')).toEqual([['a']])
    })
  })

  describe('egyedi paletta', () => {
    it('a CSS-változók az egyedi színekből készülnek, paletta nélkül a téma színeivel', () => {
      const withPalette = mount(PagePreview, {
        props: {
          components,
          theme: 'dark',
          palette: { background: '#101820', text: '#f2f2f2', primary: '#ff8800' },
        },
      })
      const plain = mount(PagePreview, { props: { components, theme: 'dark' } })

      expect(withPalette.attributes('style')).toContain('--bg: #101820')
      expect(withPalette.attributes('style')).toContain('--text: #f2f2f2')
      expect(withPalette.attributes('style')).toContain('--primary: #ff8800')
      expect(plain.attributes('style')).toContain('--bg: #0f1115')
      expect(plain.attributes('style')).toContain('--primary: #2f5bea')
    })
  })

  describe('lábléc', () => {
    it('a tartalom után jelenik meg, a szerkesztési sorrendtől függetlenül, és csak az első', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            { id: 'f', type: 'footer', copyright: '© Első' },
            { id: 't', type: 'text', text: 'Tartalom' },
            { id: 'g', type: 'footer', copyright: '© Második' },
          ],
        },
      })
      const html = wrapper.html()

      expect(wrapper.findAll('footer')).toHaveLength(1)
      expect(wrapper.find('footer').text()).toContain('© Első')
      expect(wrapper.text()).not.toContain('Második')
      expect(html.indexOf('Tartalom')).toBeLessThan(html.indexOf('<footer'))
    })

    it('a linkeket, az elérhetőségeket és a copyrightot mutatja, a hibás linket és telefonszámot elhagyja', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            {
              id: 'f',
              type: 'footer',
              copyright: '© Teszt',
              email: 'info@example.com',
              phone: 'nem szám',
              address: 'Budapest',
              links: [
                { id: 'a', label: 'Kapcsolat', url: '/kapcsolat/' },
                { id: 'b', label: 'Rossz', url: 'javascript:alert(1)' },
              ],
            },
          ],
        },
      })

      expect(wrapper.findAll('.preview__footer-links li')).toHaveLength(1)
      expect(wrapper.find('address').text()).toContain('info@example.com')
      expect(wrapper.find('address').text()).toContain('Budapest')
      expect(wrapper.find('address').text()).not.toContain('nem szám')
      expect(wrapper.find('.preview__footer-copyright').text()).toBe('© Teszt')
      expect(wrapper.find('a').exists()).toBe(false)
    })

    it('az üres, régi (mező nélküli) lábléc hiba nélkül jelenik meg, és kattintásra kijelöl', async () => {
      const wrapper = mount(PagePreview, {
        props: { components: [{ id: 'f', type: 'footer' }] },
      })

      expect(wrapper.find('address').exists()).toBe(false)
      await wrapper.find('footer').trigger('click')
      expect(wrapper.emitted('select')).toEqual([['f']])
    })
  })

  describe('közösségi média', () => {
    it('minden érvényes hivatkozás márkaikonnal jelenik meg, a link nem navigál', async () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            {
              id: 's',
              type: 'social',
              items: [
                { id: 'a', platform: 'github', url: 'https://github.com/x' },
                { id: 'b', platform: 'youtube', url: '/helyi' },
              ],
            },
          ],
        },
      })

      expect(wrapper.findAll('.preview__social li')).toHaveLength(2)
      expect(wrapper.findAll('.preview__social svg')).toHaveLength(2)
      expect(wrapper.find('a').exists()).toBe(false)
      await wrapper.find('.preview__social').trigger('click')
      expect(wrapper.emitted('select')).toEqual([['s']])
    })

    it('az ismeretlen platformot és a nem biztonságos linket kihagyja, a darabszámot korlátozza', () => {
      const many = Array.from({ length: 15 }, (_, i) => ({
        id: `m${i}`,
        platform: 'github' as const,
        url: 'https://example.com',
      }))
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            {
              id: 's',
              type: 'social',
              items: [
                { id: 'a', platform: 'myspace' as 'github', url: 'https://example.com' },
                { id: 'b', platform: 'github', url: 'javascript:alert(1)' },
                { id: 'c', platform: 'star' as 'github', url: 'https://example.com' },
              ],
            },
            { id: 't', type: 'social', items: many },
          ],
        },
      })
      const groups = wrapper.findAll('.preview__social')

      expect(groups[0]!.findAll('li')).toHaveLength(0)
      expect(groups[1]!.findAll('li')).toHaveLength(10)
    })
  })

  describe('statisztikák', () => {
    it('érték, előtag, utótag, megnevezés és ikon szerint jelennek meg', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            {
              id: 's',
              type: 'stats',
              items: [
                { id: 'a', value: '120', label: 'Ügyfél', prefix: '~', suffix: '+', icon: 'users' },
                { id: 'b', value: '99%', label: 'Elégedett', icon: 'nincs-ilyen' },
              ],
            },
          ],
        },
      })
      const stats = wrapper.findAll('.preview__stat')

      expect(stats).toHaveLength(2)
      expect(stats[0]!.find('.preview__stat-value').text()).toBe('~120+')
      expect(stats[0]!.find('.preview__stat-label').text()).toBe('Ügyfél')
      expect(stats[0]!.find('svg').exists()).toBe(true)
      expect(stats[1]!.find('.preview__stat-value').text()).toBe('99%')
      expect(stats[1]!.find('svg').exists()).toBe(false)
    })

    it('legfeljebb a megengedett számú elemet mutatja, és kattintásra kijelöl', async () => {
      const items = Array.from({ length: 9 }, (_, i) => ({
        id: `i${i}`,
        value: String(i),
        label: 'L',
      }))
      const wrapper = mount(PagePreview, {
        props: { components: [{ id: 's', type: 'stats', items }] },
      })

      expect(wrapper.findAll('.preview__stat')).toHaveLength(6)
      await wrapper.find('.preview__stats').trigger('click')
      expect(wrapper.emitted('select')).toEqual([['s']])
    })
  })

  describe('idézet', () => {
    it('szöveggel, szerzővel és a forrás szövegével jelenik meg, a link nem navigál', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            {
              id: 'q',
              type: 'quote',
              text: 'Szöveg',
              author: 'Szerző',
              source: 'Könyv',
              source_url: 'https://example.com',
            },
          ],
        },
      })

      expect(wrapper.find('blockquote p').text()).toBe('Szöveg')
      expect(wrapper.find('figcaption').text()).toBe('Szerző, Könyv')
      expect(wrapper.find('cite .preview__quote-link').text()).toBe('Könyv')
      expect(wrapper.find('a').exists()).toBe(false)
    })

    it('a szerző és a forrás nélkül nincs aláírás, a nem biztonságos link nem látszik linknek', async () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            { id: 'a', type: 'quote', text: 'Csak szöveg' },
            {
              id: 'b',
              type: 'quote',
              text: 'Rossz',
              source: 'S',
              source_url: 'javascript:alert(1)',
            },
          ],
        },
      })

      expect(wrapper.findAll('figcaption')).toHaveLength(1)
      expect(wrapper.find('.preview__quote-link').exists()).toBe(false)
      await wrapper.find('.preview__quote').trigger('click')
      expect(wrapper.emitted('select')).toEqual([['a']])
    })
  })

  describe('értesítődoboz', () => {
    it('a típusnak megfelelő osztállyal, jellel, címmel és szöveggel jelenik meg', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            { id: 'a', type: 'alert', variant: 'warning', title: 'Figyelem', text: 'Szöveg' },
          ],
        },
      })

      expect(wrapper.find('.preview__alert').classes()).toContain('preview__alert--warning')
      expect(wrapper.find('.preview__alert-icon').text()).toBe('!')
      expect(wrapper.find('.preview__alert-title').text()).toBe('Figyelem')
      expect(wrapper.find('.preview__alert-body p').text()).toBe('Szöveg')
    })

    it('a választott ikon a jel helyett jelenik meg, a cím nélkül nincs címsor', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            { id: 'a', type: 'alert', variant: 'success', text: 'Szöveg', icon: 'star' },
          ],
        },
      })

      expect(wrapper.find('.preview__alert-icon svg').exists()).toBe(true)
      expect(wrapper.find('.preview__alert-icon').text()).toBe('')
      expect(wrapper.find('.preview__alert-title').exists()).toBe(false)
    })

    it('a hibás típus és ikon biztonságos alapértéket kap, és kattintásra kijelöl', async () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            {
              id: 'a',
              type: 'alert',
              variant: 'danger' as 'error',
              text: 'Szöveg',
              icon: 'nincs-ilyen',
            },
          ],
        },
      })

      expect(wrapper.find('.preview__alert').classes()).toContain('preview__alert--info')
      expect(wrapper.find('.preview__alert-icon').text()).toBe('i')
      await wrapper.find('.preview__alert').trigger('click')
      expect(wrapper.emitted('select')).toEqual([['a']])
    })
  })

  describe('térköz', () => {
    const heightOf = (wrapper: ReturnType<typeof mount>, index = 0) =>
      (wrapper.findAll('.preview__spacer')[index]!.element as HTMLElement).style.height

    it('a beállított magasságban jelenik meg, és kattintásra kijelöli a komponenst', async () => {
      const wrapper = mount(PagePreview, {
        props: { components: [{ id: 's', type: 'spacer', height: 5 }] },
      })

      expect(heightOf(wrapper)).toBe('5rem')
      await wrapper.find('.preview__spacer').trigger('click')
      expect(wrapper.emitted('select')).toEqual([['s']])
    })

    it('a hibás magasságot a megengedett tartományra szorítja', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            { id: 'a', type: 'spacer', height: 999 },
            { id: 'b', type: 'spacer', height: -4 },
            { id: 'c', type: 'spacer', height: 'x' as unknown as number },
          ],
        },
      })

      expect([0, 1, 2].map((i) => heightOf(wrapper, i))).toEqual(['20rem', '1rem', '2rem'])
    })
  })

  describe('elválasztó', () => {
    it('vízszintes vonalként jelenik meg, a beállítások osztályként', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            { id: 'a', type: 'divider', thickness: 'thick', style: 'dashed', color: 'accent' },
          ],
        },
      })

      expect(wrapper.find('hr').classes()).toEqual(
        expect.arrayContaining([
          'preview__divider--thickness-thick',
          'preview__divider--style-dashed',
          'preview__divider--color-accent',
        ]),
      )
    })

    it('az alapértelmezett, null és hibás értékű elválasztó alapmegjelenést kap', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            { id: 'a', type: 'divider' },
            { id: 'b', type: 'divider', thickness: null, style: null, color: null },
            { id: 'c', type: 'divider', thickness: 'huge' as 'thin', color: 'red' as 'text' },
          ],
        },
      })

      expect(wrapper.findAll('hr')).toHaveLength(3)
      for (const hr of wrapper.findAll('hr')) {
        expect(hr.classes()).toEqual(['preview__divider'])
      }
    })

    it('kattintásra kijelöli a komponenst', async () => {
      const wrapper = mount(PagePreview, {
        props: { components: [{ id: 'a', type: 'divider' }] },
      })

      await wrapper.find('.preview__item').trigger('click')

      expect(wrapper.emitted('select')).toEqual([['a']])
    })
  })

  describe('kártyacsoport elrendezése', () => {
    const base = { id: 'k', type: 'cards' as const, cards: [{ id: 'a', title: 'A' }] }

    it('az elrendezési beállítások osztályként jelennek meg', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            {
              ...base,
              columns: 3,
              icon_position: 'right',
              shadow: 'medium',
              button_position: 'center',
              gap: 'large',
            },
          ],
        },
      })

      expect(wrapper.find('.preview__cards').classes()).toEqual(
        expect.arrayContaining([
          'preview__cards--columns-3',
          'preview__cards--icon-position-right',
          'preview__cards--shadow-medium',
          'preview__cards--button-position-center',
          'preview__cards--gap-large',
        ]),
      )
    })

    it('a régi, null értékű és hibás értékű csoport alapmegjelenést kap', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            base,
            { ...base, id: 'l', columns: null, gap: null },
            {
              ...base,
              id: 'm',
              columns: 9 as 4,
              gap: 'huge' as 'small',
              shadow: 'glow' as 'small',
            },
          ],
        },
      })

      for (const group of wrapper.findAll('.preview__cards')) {
        expect(group.classes().filter((c) => c.startsWith('preview__cards--'))).toEqual([])
      }
    })
  })

  describe('kártyák', () => {
    const cards: PageComponent = {
      id: 'k',
      type: 'cards',
      cards: [
        {
          id: 'a',
          icon: 'star',
          title: 'Első',
          text: 'Leírás',
          label: 'Tovább',
          url: '/kapcsolat',
        },
        { id: 'b', title: 'Csak cím' },
        {
          id: 'c',
          icon: 'nincs-ilyen',
          title: 'Rossz',
          label: 'Rossz',
          url: 'javascript:alert(1)',
        },
      ],
    }

    it('rácsban jeleníti meg a kártyákat, ikonnal, címmel, leírással és gombbal', () => {
      const wrapper = mount(PagePreview, { props: { components: [cards] } })
      const items = wrapper.findAll('.preview__card')

      expect(wrapper.find('.preview__cards').exists()).toBe(true)
      expect(items).toHaveLength(3)
      expect(items[0]!.find('.preview__card-icon svg.icon').exists()).toBe(true)
      expect(items[0]!.find('h3').text()).toBe('Első')
      expect(items[0]!.find('p').text()).toBe('Leírás')
      expect(items[0]!.find('.preview__button').text()).toBe('Tovább')
      expect(items[1]!.find('.preview__card-icon').exists()).toBe(false)
      expect(items[1]!.find('p').exists()).toBe(false)
    })

    it('az ismeretlen ikont és a nem biztonságos gombot elhagyja, mint a publikált oldal', () => {
      const wrapper = mount(PagePreview, { props: { components: [cards] } })
      const bad = wrapper.findAll('.preview__card')[2]!

      expect(bad.find('.preview__card-icon').exists()).toBe(false)
      expect(bad.find('.preview__button').exists()).toBe(false)
      expect(bad.find('h3').text()).toBe('Rossz')
    })

    it('a kártya gombja nem navigál, és nem kattintható elem', () => {
      const wrapper = mount(PagePreview, { props: { components: [cards] } })

      expect(wrapper.find('a').exists()).toBe(false)
      expect(wrapper.find('button').exists()).toBe(false)
    })

    it('legfeljebb hat kártyát mutat, a szöveget escape-elve', () => {
      const many: PageComponent = {
        id: 'm',
        type: 'cards',
        cards: Array.from({ length: 9 }, (_, i) => ({ id: `k${i}`, title: `<b>Kártya ${i}</b>` })),
      }
      const wrapper = mount(PagePreview, { props: { components: [many] } })

      expect(wrapper.findAll('.preview__card')).toHaveLength(6)
      expect(wrapper.find('b').exists()).toBe(false)
      expect(wrapper.find('h3').text()).toBe('<b>Kártya 0</b>')
    })

    it('a kártyacsoportra kattintva kijelölést kér, és kiemelhető', async () => {
      const wrapper = mount(PagePreview, { props: { components: [cards], activeId: 'k' } })

      expect(wrapper.find('.preview__cards').classes()).toContain('preview__item--active')
      await wrapper.find('.preview__card h3').trigger('click')
      expect(wrapper.emitted('select')).toEqual([['k']])
    })
  })

  describe('becsukható részek', () => {
    const accordion: PageComponent = {
      id: 'acc',
      type: 'accordion',
      items: [
        { id: 'a', title: 'Első', text: 'Első szöveg' },
        { id: 'b', title: '<b>Második</b>', text: 'Második szöveg' },
      ],
    }

    it('natív details/summary elemekkel jeleníti meg a részeket, alapból zártan', () => {
      const wrapper = mount(PagePreview, { props: { components: [accordion] } })
      const details = wrapper.findAll('details')

      expect(wrapper.find('.preview__accordion').exists()).toBe(true)
      expect(details).toHaveLength(2)
      expect(details.every((d) => !(d.element as HTMLDetailsElement).open)).toBe(true)
      expect(details[0]!.find('summary').text()).toBe('Első')
      expect(details[0]!.find('p').text()).toBe('Első szöveg')
    })

    it('a szöveget escape-elve jeleníti meg, és a summary nem fókuszálható (az előnézet rejtett)', () => {
      const wrapper = mount(PagePreview, { props: { components: [accordion] } })
      const second = wrapper.findAll('summary')[1]!

      expect(wrapper.find('b').exists()).toBe(false)
      expect(second.text()).toBe('<b>Második</b>')
      expect(wrapper.findAll('summary').every((s) => s.attributes('tabindex') === '-1')).toBe(true)
    })

    it('a nyitás és csukás nincs megakadályozva, a kattintás közben kijelölést kér', async () => {
      const wrapper = mount(PagePreview, {
        props: { components: [accordion] },
        attachTo: document.body,
      })
      const event = new MouseEvent('click', { bubbles: true, cancelable: true })

      wrapper.find('summary').element.dispatchEvent(event)

      expect(event.defaultPrevented).toBe(false)
      expect(wrapper.emitted('select')).toEqual([['acc']])
      wrapper.unmount()
    })

    it('a nyitott rész újrarenderelésnél (kijelölés, szerkesztés) nyitva marad', async () => {
      const wrapper = mount(PagePreview, { props: { components: [accordion] } })
      ;(wrapper.findAll('details')[0]!.element as HTMLDetailsElement).open = true

      await wrapper.setProps({ activeId: 'acc' })
      expect(wrapper.find('.preview__accordion').classes()).toContain('preview__item--active')
      await wrapper.setProps({
        components: [
          {
            ...accordion,
            items: [{ id: 'a', title: 'Átírt', text: 'Első szöveg' }, accordion.items[1]!],
          } as PageComponent,
        ],
      })

      const first = wrapper.findAll('details')[0]!
      expect(first.find('summary').text()).toBe('Átírt')
      expect((first.element as HTMLDetailsElement).open).toBe(true)
      expect((wrapper.findAll('details')[1]!.element as HTMLDetailsElement).open).toBe(false)
    })

    it('legfeljebb húsz részt mutat', () => {
      const many: PageComponent = {
        id: 'm',
        type: 'accordion',
        items: Array.from({ length: 25 }, (_, i) => ({
          id: `i${i}`,
          title: `Rész ${i}`,
          text: 'X',
        })),
      }

      expect(mount(PagePreview, { props: { components: [many] } }).findAll('details')).toHaveLength(
        20,
      )
    })
  })

  it('a gomb nem navigál: nincs link és nincs kattintható elem', () => {
    const wrapper = mount(PagePreview, { props: { components } })

    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('a nem biztonságos URL-ű gombot elhagyja, mint a publikált oldal', () => {
    const wrapper = mount(PagePreview, {
      props: {
        components: [
          { id: 'a', type: 'button', label: 'Rossz', url: 'javascript:alert(1)' },
          { id: 'b', type: 'button', label: 'Jó', url: 'https://example.com' },
        ],
      },
    })

    expect(wrapper.findAll('.preview__button').map((b) => b.text())).toEqual(['Jó'])
  })

  it('a szöveget escape-elve jeleníti meg', () => {
    const wrapper = mount(PagePreview, {
      props: { components: [{ id: 'a', type: 'text', text: '<b>kövér</b><script>x</script>' }] },
    })

    expect(wrapper.find('b').exists()).toBe(false)
    expect(wrapper.find('p').text()).toBe('<b>kövér</b><script>x</script>')
  })

  it('üres tartalomnál jelzi, hogy az oldal üres', () => {
    expect(mount(PagePreview, { props: { components: [] } }).text()).toContain('még üres')
  })

  it('a webhely témájának és kiemelőszínének CSS-változóit használja', () => {
    const wrapper = mount(PagePreview, { props: { components, theme: 'purple' } })
    expect(wrapper.attributes('style')).toContain('--bg: #f5f0ff')
    expect(wrapper.attributes('style')).toContain('--accent: #6d3fd0')

    const custom = mount(PagePreview, { props: { components, theme: 'dark', accent: '#E11D48' } })
    expect(custom.attributes('style')).toContain('--accent: #e11d48')
    expect(custom.attributes('style')).toContain('--bg: #0f1115')
  })

  it('a kattintás kijelölést kér, és a megadott azonosítójú elem kiemelt', async () => {
    const wrapper = mount(PagePreview, { props: { components, activeId: 'b' } })

    expect(wrapper.findAll('.preview__item')).toHaveLength(3)
    expect(wrapper.findAll('.preview__item--active')).toHaveLength(1)
    expect(wrapper.find('.preview__item--active').text()).toBe('Bekezdés')

    await wrapper.findAll('.preview__item')[2]!.trigger('click')
    expect(wrapper.emitted('select')).toEqual([['c']])
  })

  it('a képernyőolvasók elől rejtett: a tartalom az űrlapban is elérhető', () => {
    expect(mount(PagePreview, { props: { components } }).attributes('aria-hidden')).toBe('true')
  })

  describe('belépési animáció', () => {
    const animated: PageComponent[] = [
      { id: 'a', type: 'heading', text: 'Cím', level: 2, animation: 'slide-up' },
      { id: 'b', type: 'text', text: 'Szöveg', animation: 'fade-in' },
      { id: 'c', type: 'text', text: 'Hibás', animation: 'spin' as 'fade-in' },
    ]

    it('csak a kijelölt elemen mutatja be az animációt', () => {
      const wrapper = mount(PagePreview, { props: { components: animated, activeId: 'a' } })

      expect(wrapper.find('h2').attributes('data-animation')).toBe('slide-up')
      expect(wrapper.findAll('[data-animation]')).toHaveLength(1)
    })

    it('az oszlopkonténeren és a beágyazott elemen is bemutatja az animációt', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            {
              id: 'cols',
              type: 'columns',
              animation: 'scale-in',
              columns: [
                {
                  id: 'k1',
                  items: [
                    { id: 'h', type: 'heading', text: 'Bal', level: 2, animation: 'fade-in' },
                  ],
                },
                { id: 'k2', items: [] },
              ],
            },
          ],
          activeId: 'cols',
        },
      })

      expect(wrapper.find('.preview__columns').attributes('data-animation')).toBe('scale-in')
      expect(wrapper.find('h2').attributes('data-animation')).toBeUndefined()
    })

    it('kijelölés nélkül és érvénytelen értéknél nincs animáció', () => {
      expect(
        mount(PagePreview, { props: { components: animated } }).findAll('[data-animation]'),
      ).toHaveLength(0)
      expect(
        mount(PagePreview, { props: { components: animated, activeId: 'c' } }).findAll(
          '[data-animation]',
        ),
      ).toHaveLength(0)
    })
  })

  describe('oszlopkonténer', () => {
    const columns = (...lists: PageComponent[][]): PageComponent => ({
      id: 'cols',
      type: 'columns',
      columns: lists.map((items, index) => ({ id: `k${index}`, items })),
    })

    it('az oszlopokat rácsban, a beágyazott komponensekkel jeleníti meg', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            columns(
              [{ id: 'h', type: 'heading', text: 'Bal', level: 2 }],
              [{ id: 't', type: 'text', text: 'Jobb' }],
            ),
          ],
        },
      })

      expect(wrapper.find('.preview__columns').classes()).toContain('preview__columns--2')
      expect(wrapper.findAll('.preview__column')).toHaveLength(2)
      expect(wrapper.find('.preview__column h2').text()).toBe('Bal')
      expect(wrapper.text()).toContain('Jobb')
      // A beágyazott előnézet nem kap saját témát és keretet.
      expect(wrapper.findAll('.preview')).toHaveLength(1)
    })

    it('három oszlopnál külön osztályt kap, az üres oszlop nem jelez üres oldalt', () => {
      const wrapper = mount(PagePreview, { props: { components: [columns([], [], [])] } })

      expect(wrapper.find('.preview__columns--3').exists()).toBe(true)
      expect(wrapper.find('.preview__empty').exists()).toBe(false)
    })

    it('oszlopban konténer és lábléc nem jelenik meg, a hibás adat nem törik meg', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            columns(
              [
                columns([]),
                { id: 'f', type: 'footer', copyright: 'Rejtett', links: [] },
                { id: 't', type: 'text', text: 'Marad' },
              ],
              [],
            ),
            { id: 'bad', type: 'columns' } as unknown as PageComponent,
          ],
        },
      })

      expect(wrapper.text()).toContain('Marad')
      expect(wrapper.text()).not.toContain('Rejtett')
      expect(wrapper.findAll('.preview__columns')).toHaveLength(2)
    })

    it('a beágyazott elemre kattintva a beágyazott elem azonosítóját jelzi, és kijelöltként mutatja', async () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [columns([{ id: 'h', type: 'heading', text: 'Bal', level: 2 }], [])],
          activeId: 'h',
        },
      })

      expect(wrapper.find('h2').classes()).toContain('preview__item--active')
      await wrapper.find('h2').trigger('click')
      expect(wrapper.emitted('select')).toEqual([['h']])
    })
  })

  describe('accordion csoportok', () => {
    const accordion = (extra: object = {}, itemExtra: object = {}): PageComponent =>
      ({
        id: 'acc 1<x',
        type: 'accordion',
        items: [
          { id: 'i1', title: 'Első', text: 'Szöveg', ...itemExtra },
          { id: 'i2', title: 'Második', text: 'Másik' },
        ],
        ...extra,
      }) as PageComponent

    it('a nyitott részt nyitva, az ikont a címben mutatja, a régi accordion zárt marad', () => {
      const wrapper = mount(PagePreview, {
        props: { components: [accordion({}, { open: true, icon: 'star' })] },
      })
      const details = wrapper.findAll('details')

      expect(details[0]!.attributes('open')).toBeDefined()
      expect(details[1]!.attributes('open')).toBeUndefined()
      expect(details[0]!.find('summary svg').exists()).toBe(true)
      expect(details[1]!.find('summary svg').exists()).toBe(false)
    })

    it('az exkluzív accordion részei közös, biztonságos nevet kapnak', () => {
      const wrapper = mount(PagePreview, {
        props: { components: [accordion({ exclusive: true })] },
      })
      const names = wrapper.findAll('details').map((d) => d.attributes('name'))

      expect(names).toEqual(['acc-acc1x', 'acc-acc1x'])
      expect(
        mount(PagePreview, { props: { components: [accordion()] } })
          .find('details')
          .attributes('name'),
      ).toBeUndefined()
    })

    it('a beágyazott komponenseket rekurzívan mutatja, szűrve; a kattintás a beágyazott elemet jelöli ki', async () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            accordion(
              {},
              {
                components: [
                  { id: 'h', type: 'heading', text: 'Beágyazott', level: 3 },
                  { id: 'f', type: 'footer', copyright: 'Rejtett', links: [] },
                  { id: 'a', type: 'accordion', items: [{ id: 'z', title: 'Mély', text: 'Mély' }] },
                ],
              },
            ),
          ],
        },
      })

      expect(wrapper.find('.preview__group h3').text()).toBe('Beágyazott')
      expect(wrapper.text()).not.toContain('Rejtett')
      expect(wrapper.text()).not.toContain('Mély')
      await wrapper.find('.preview__group h3').trigger('click')
      expect(wrapper.emitted('select')).toEqual([['h']])
    })

    it('oszlopba ágyazott accordion csoportjának komponenseit nem mutatja', () => {
      const wrapper = mount(PagePreview, {
        props: {
          components: [
            {
              id: 'cols',
              type: 'columns',
              columns: [
                {
                  id: 'k1',
                  items: [
                    accordion(
                      {},
                      { components: [{ id: 'h', type: 'heading', text: 'Kétszintű', level: 3 }] },
                    ),
                  ],
                },
                { id: 'k2', items: [] },
              ],
            },
          ],
        },
      })

      expect(wrapper.text()).not.toContain('Kétszintű')
    })
  })
})

describe('PagePreview vizuális mód (insertable, interactive)', () => {
  const insert = ({ path }: { path: { parentId: string | null; slot?: string; index: number } }) =>
    h('i', { class: 'ins' }, `${path.parentId ?? '-'}|${path.slot ?? '-'}|${path.index}`)
  const mountWith = (list: PageComponent[], props: Record<string, unknown> = {}) =>
    mount(PagePreview, {
      props: { components: list, insertable: true, interactive: true, ...props },
      slots: { insert },
    })
  const inserts = (wrapper: ReturnType<typeof mountWith>) =>
    wrapper.findAll('.ins').map((el) => el.text())

  it('alapból rejtett a képernyőolvasók elől és nincs beszúrási slot; az alapkimenet nem változik', () => {
    const plain = mount(PagePreview, { props: { components }, slots: { insert } })
    const off = mount(PagePreview, {
      props: { components, insertable: false, interactive: false },
      slots: { insert },
    })

    expect(plain.attributes('aria-hidden')).toBe('true')
    expect(plain.find('.ins').exists()).toBe(false)
    expect(off.html()).toBe(plain.html())
  })

  it('interactive módban nincs aria-hidden, a summary fókuszálható', () => {
    const wrapper = mountWith([
      { id: 'x', type: 'accordion', items: [{ id: 'p', title: 'T', text: 'S' }] },
    ])

    expect(wrapper.attributes('aria-hidden')).toBeUndefined()
    expect(wrapper.find('summary').attributes('tabindex')).toBeUndefined()
  })

  it('az elemek előtt és a végén ad beszúrási pontot, a tartalomtömb indexével', () => {
    const wrapper = mountWith(components)

    expect(inserts(wrapper)).toEqual(['-|-|0', '-|-|1', '-|-|2', '-|-|3'])
  })

  it('üres oldalon egy beszúrási pont van', () => {
    expect(inserts(mountWith([]))).toEqual(['-|-|0'])
  })

  it('a lábléc mögött nincs beszúrási pont, és a tartalombeli index a lábléc helyét követi', () => {
    const footer: PageComponent = { id: 'f', type: 'footer', copyright: '©', links: [] }
    const wrapper = mountWith([components[0]!, footer, components[1]!])

    // Megjelenítve: Cím, Bekezdés, lábléc; a tartalomban: Cím, lábléc, Bekezdés.
    expect(inserts(wrapper)).toEqual(['-|-|0', '-|-|1', '-|-|3'])
    expect(wrapper.html().lastIndexOf('ins')).toBeLessThan(
      wrapper.html().lastIndexOf('preview__footer'),
    )
  })

  it('oszlopban és accordion részben a tároló és a rész azonosítójával adja az útvonalat', () => {
    const wrapper = mountWith([
      {
        id: 'c',
        type: 'columns',
        columns: [
          { id: 'c1', items: [{ id: 'k', type: 'divider' }] },
          { id: 'c2', items: [] },
        ],
      },
      {
        id: 'acc',
        type: 'accordion',
        items: [{ id: 'p1', title: 'T', text: 'S', components: [] }],
      },
    ])

    expect(inserts(wrapper)).toEqual([
      '-|-|0',
      'c|c1|0',
      'c|c1|1',
      'c|c2|0',
      '-|-|1',
      'acc|p1|0',
      '-|-|2',
    ])
  })

  it('az accordion oszlopba ágyazva nem kap beszúrási pontot a részeiben', () => {
    const wrapper = mountWith([
      {
        id: 'c',
        type: 'columns',
        columns: [
          {
            id: 'c1',
            items: [{ id: 'a', type: 'accordion', items: [{ id: 'p', title: 'T', text: 'S' }] }],
          },
          { id: 'c2', items: [] },
        ],
      },
    ])

    expect(inserts(wrapper).some((text) => text.startsWith('a|'))).toBe(false)
  })

  it('az after-item slot a komponenst és a tartalombeli indexét kapja, a kattintás továbbra is kijelöl', async () => {
    const wrapper = mount(PagePreview, {
      props: { components, insertable: true, interactive: true },
      slots: {
        'after-item': ({ component, index }: { component: PageComponent; index: number }) =>
          h('u', { class: 'after' }, `${component.id}${index}`),
      },
    })

    expect(wrapper.findAll('.after').map((el) => el.text())).toEqual(['a0', 'b1', 'c2'])
    await wrapper.find('[data-component-id="b"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['b']])
  })

  it('az after-item index a tartalombeli helyet adja akkor is, ha a lábléc nem a végén áll', () => {
    const footer: PageComponent = { id: 'f', type: 'footer', copyright: '©', links: [] }
    const wrapper = mount(PagePreview, {
      props: { components: [components[0]!, footer, components[1]!], insertable: true },
      slots: {
        'after-item': ({ component, index }: { component: PageComponent; index: number }) =>
          h('u', { class: 'after' }, `${component.id}${index}`),
      },
    })

    expect(wrapper.findAll('.after').map((el) => el.text())).toEqual(['a0', 'b2', 'f1'])
  })

  it('interactive módban Enter és szóköz kijelöl, a beágyazott elem billentyűje nem a szülőt jelöli ki', async () => {
    const wrapper = mountWith([
      { id: 'h', type: 'heading', text: 'Cím', level: 2 },
      { id: 'c', type: 'columns', columns: [{ id: 'c1', items: [{ id: 'k', type: 'divider' }] }] },
    ])

    await wrapper.find('[data-component-id="h"]').trigger('keydown', { key: 'Enter' })
    await wrapper.find('[data-component-id="h"]').trigger('keydown', { key: ' ' })
    await wrapper.find('[data-component-id="h"]').trigger('keydown', { key: 'a' })
    expect(wrapper.emitted('select')).toEqual([['h'], ['h']])

    await wrapper.find('[data-component-id="k"]').trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('select')![2]).toEqual(['k'])
    expect(wrapper.emitted('select')).toHaveLength(3)
  })

  it('a levélelem gomb szerepű és tartalmat is megnevez, a konténer csoport', () => {
    const wrapper = mountWith(
      [
        { id: 'h', type: 'heading', text: 'Üdv', level: 2 },
        { id: 'c', type: 'columns', columns: [{ id: 'c1', items: [] }] },
      ],
      { activeId: 'h' },
    )
    const leaf = wrapper.find('[data-component-id="h"]')
    const group = wrapper.find('[data-component-id="c"]')

    expect(leaf.attributes('role')).toBe('button')
    expect(leaf.attributes('aria-label')).toContain('Üdv')
    expect(leaf.attributes('aria-pressed')).toBe('true')
    expect(group.attributes('role')).toBe('group')
    expect(group.attributes('aria-pressed')).toBeUndefined()
  })

  it('alapmódban az elemek nem fókuszálhatók és nincs aria-label', () => {
    const wrapper = mount(PagePreview, { props: { components } })

    expect(wrapper.find('[data-component-id="a"]').attributes('tabindex')).toBeUndefined()
    expect(wrapper.find('[data-component-id="a"]').attributes('aria-label')).toBeUndefined()
  })

  it('nincs hivatkozás vagy gomb elem, így semmi nem navigál', () => {
    const wrapper = mountWith(components)

    expect(wrapper.find('a, button, form').exists()).toBe(false)
  })

  it('reorderable módban a beágyazott elemek is húzhatók, a lábléc nem; a húzás az azonosítót adja', async () => {
    const list: PageComponent[] = [
      {
        id: 'c',
        type: 'columns',
        columns: [
          { id: 'c1', items: [{ id: 'x', type: 'heading', text: 'Belül', level: 2 }] },
          { id: 'c2', items: [] },
        ],
      },
      { id: 'f', type: 'footer', copyright: '©', links: [] },
    ]
    const wrapper = mountWith(list, { reorderable: true })
    const nested = wrapper.find('[data-component-id="x"]')
    const data: Record<string, string> = {}
    const dataTransfer = { setData: (key: string, value: string) => (data[key] = value) }

    expect(nested.attributes('draggable')).toBe('true')
    expect(wrapper.find('[data-component-id="c"]').attributes('draggable')).toBe('true')
    expect(wrapper.find('[data-component-id="f"]').attributes('draggable')).toBeUndefined()

    await nested.trigger('dragstart', { dataTransfer })
    expect(data[MOVE_DRAG_TYPE]).toBe('x')
    expect(wrapper.emitted('reorder-start')).toEqual([['x']])
    await nested.trigger('dragend')
    expect(wrapper.emitted('reorder-end')).toHaveLength(1)
  })
})
