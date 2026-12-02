import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { editorContextKey } from '@/composables/useEditorContext'
import type { ColumnsComponent } from '@/types/content'
import ColumnsEditor from '../ColumnsEditor.vue'
import ComponentPicker from '../ComponentPicker.vue'

function component(): ColumnsComponent {
  return {
    id: 'cols',
    type: 'columns',
    columns: [
      {
        id: 'k1',
        items: [
          { id: 'a', type: 'heading', text: 'Első', level: 2 },
          { id: 'b', type: 'text', text: 'Második' },
        ],
      },
      { id: 'k2', items: [] },
    ],
  }
}

async function mountEditor(model = component(), errors: Record<string, string[]> = {}) {
  const calls: string[] = []
  const activeId = ref<string | null>(null)
  const wrapper = mount(ColumnsEditor, {
    props: {
      modelValue: model,
      errors,
      'onUpdate:modelValue': (value: ColumnsComponent) => wrapper.setProps({ modelValue: value }),
    },
    global: {
      provide: {
        [editorContextKey as symbol]: {
          activeId,
          toggle: (id: string) => calls.push(`toggle:${id}`),
          activate: (id: string) => calls.push(`activate:${id}`),
        },
      },
    },
  })
  // A beágyazott szerkesztő késleltetve töltődik be (körkörös import).
  await vi.dynamicImportSettled()
  await flushPromises()
  return { wrapper, calls }
}

type Wrapper = Awaited<ReturnType<typeof mountEditor>>['wrapper']
const model = (wrapper: Wrapper) => wrapper.props('modelValue') as ColumnsComponent
const titles = (wrapper: Wrapper, column: number) =>
  model(wrapper).columns[column]!.items.map((item) => item.id)

describe('ColumnsEditor', () => {
  it('oszloponként listázza a beágyazott szerkesztőket, az üres oszlopot jelzi', async () => {
    const { wrapper } = await mountEditor()

    expect(wrapper.findAll('section')).toHaveLength(2)
    expect(wrapper.text()).toContain('1. oszlop')
    expect(wrapper.text()).toContain('Az oszlop még üres.')
    expect(
      wrapper
        .findAll('[data-nested-component-id]')
        .map((el) => el.attributes('data-nested-component-id')),
    ).toEqual(['a', 'b'])
    // Beágyazott elemnek nincs húzófogantyúja.
    expect(wrapper.find('.component__handle').exists()).toBe(false)
  })

  it('a választóból felvett komponens az adott oszlop végére kerül, és aktiválódik', async () => {
    const { wrapper, calls } = await mountEditor()

    wrapper.findAllComponents(ComponentPicker)[1]!.vm.$emit('select', 'divider')
    await flushPromises()

    expect(model(wrapper).columns[1]!.items).toHaveLength(1)
    expect(model(wrapper).columns[1]!.items[0]!.type).toBe('divider')
    expect(calls).toEqual([`activate:${model(wrapper).columns[1]!.items[0]!.id}`])
  })

  it('az oszlopba nem választható konténer és lábléc', async () => {
    const { wrapper } = await mountEditor()
    const types = wrapper
      .findComponent(ComponentPicker)
      .props('types')
      .map((item) => item.type)

    expect(types).not.toContain('columns')
    expect(types).not.toContain('footer')
  })

  it('a teli oszlopnál a választó minden típust letilt', async () => {
    const full = component()
    full.columns[0]!.items = Array.from({ length: 20 }, (_, i) => ({
      id: `d${i}`,
      type: 'divider' as const,
    }))
    const { wrapper } = await mountEditor(full)

    const disabled = wrapper.findComponent(ComponentPicker).props('disabled') ?? {}
    expect(Object.keys(disabled).length).toBeGreaterThan(0)
  })

  it('a fel/le gomb az oszlopon belül rendez, a szélső elem gombja letiltott', async () => {
    const { wrapper } = await mountEditor()
    const down = wrapper.findAll('button[aria-label="Lejjebb"]')
    const up = wrapper.findAll('button[aria-label="Feljebb"]')

    expect(up[0]!.attributes('disabled')).toBeDefined()
    expect(down[1]!.attributes('disabled')).toBeDefined()
    await down[0]!.trigger('click')

    expect(titles(wrapper, 0)).toEqual(['b', 'a'])
  })

  it('a törlés kiveszi az elemet, a másolat új azonosítóval az eredeti mögé kerül', async () => {
    const { wrapper, calls } = await mountEditor()
    const menus = wrapper.findAll('button[aria-label="További műveletek"]')

    await menus[0]!.trigger('click')
    const copy = wrapper
      .findAll('button[role="menuitem"]')
      .find((b) => b.text().includes('másolása'))!
    await copy.trigger('click')
    await flushPromises()

    const ids = titles(wrapper, 0)
    expect(ids).toHaveLength(3)
    expect(ids[0]).toBe('a')
    expect(ids[1]).not.toBe('b')
    expect(calls).toEqual([`activate:${ids[1]}`])

    const menu = wrapper.findAll('button[aria-label="További műveletek"]')[0]!
    await menu.trigger('click')
    const remove = wrapper
      .findAll('button[role="menuitem"]')
      .find((b) => b.text().includes('törlése'))!
    await remove.trigger('click')
    expect(titles(wrapper, 0)).toHaveLength(2)
    expect(titles(wrapper, 0)).not.toContain('a')
  })

  it('az oszlopszám növelése új üres oszlopot ad, a csökkentése nem veszít elemet', async () => {
    const { wrapper } = await mountEditor()
    const select = wrapper.findComponent({ name: 'SelectField' })

    select.vm.$emit('update:modelValue', 3)
    await flushPromises()
    expect(model(wrapper).columns).toHaveLength(3)
    expect(model(wrapper).columns[2]!.items).toEqual([])

    wrapper.findAllComponents(ComponentPicker)[2]!.vm.$emit('select', 'divider')
    await flushPromises()
    wrapper.findComponent({ name: 'SelectField' }).vm.$emit('update:modelValue', 2)
    await flushPromises()

    expect(model(wrapper).columns).toHaveLength(2)
    // Az első oszlop érintetlen, az elhagyott harmadik oszlop eleme a második (utolsó megmaradó) oszlopba került.
    expect(titles(wrapper, 0)).toEqual(['a', 'b'])
    expect(model(wrapper).columns[1]!.items.map((item) => item.type)).toEqual(['divider'])
  })

  it('a szerver hibái a beágyazott mezőnél jelennek meg', async () => {
    const { wrapper } = await mountEditor(component(), {
      'columns.0.items.0.text': ['A szöveg kötelező.'],
    })

    expect(wrapper.text()).toContain('Hibás mező')
  })

  it('az oszlopszám csökkentése elmarad, ha az elemek nem férnek el egy oszlopban', async () => {
    const crowded = component()
    crowded.columns[0]!.items = Array.from({ length: 15 }, (_, i) => ({
      id: `a${i}`,
      type: 'divider' as const,
    }))
    crowded.columns[1]!.items = Array.from({ length: 10 }, (_, i) => ({
      id: `b${i}`,
      type: 'divider' as const,
    }))
    crowded.columns.push({
      id: 'k3',
      items: Array.from({ length: 11 }, (_, i) => ({ id: `c${i}`, type: 'divider' as const })),
    })
    const { wrapper } = await mountEditor(crowded)

    wrapper.findComponent({ name: 'SelectField' }).vm.$emit('update:modelValue', 2)
    await flushPromises()

    expect(model(wrapper).columns).toHaveLength(3)
    expect(wrapper.text()).toContain('nem férnek el egy oszlopban')
  })

  describe('áthelyezés oszlopok között', () => {
    const menuItem = (wrapper: Wrapper, nth: number, text: string) => {
      const menu = wrapper.findAll('button[aria-label="További műveletek"]')[nth]!
      return {
        menu,
        find: () => wrapper.findAll('button[role="menuitem"]').find((b) => b.text().includes(text)),
      }
    }

    it('az elem a cél oszlop végére kerül, a forrásból kikerül, azonosítója megmarad', async () => {
      const { wrapper } = await mountEditor()
      const { menu, find } = menuItem(wrapper, 0, 'Áthelyezés: 2. oszlopba')

      await menu.trigger('click')
      await find()!.trigger('click')
      await flushPromises()

      expect(titles(wrapper, 0)).toEqual(['b'])
      expect(titles(wrapper, 1)).toEqual(['a'])
    })

    it('az oszlop menüjében csak a többi oszlop szerepel', async () => {
      const three = component()
      three.columns.push({ id: 'k3', items: [] })
      const { wrapper } = await mountEditor(three)

      await wrapper.findAll('button[aria-label="További műveletek"]')[0]!.trigger('click')
      const items = wrapper.findAll('button[role="menuitem"]').map((b) => b.text())

      expect(items.some((text) => text.includes('2. oszlopba'))).toBe(true)
      expect(items.some((text) => text.includes('3. oszlopba'))).toBe(true)
      expect(items.some((text) => text.includes('1. oszlopba'))).toBe(false)
    })

    it('a teli cél oszlopba nem helyezhető át (letiltott menüelem)', async () => {
      const full = component()
      full.columns[1]!.items = Array.from({ length: 20 }, (_, i) => ({
        id: `d${i}`,
        type: 'divider' as const,
      }))
      const { wrapper } = await mountEditor(full)
      const { menu, find } = menuItem(wrapper, 0, 'Áthelyezés: 2. oszlopba')

      await menu.trigger('click')

      expect(find()!.attributes('disabled')).toBeDefined()
      await find()!.trigger('click')
      expect(titles(wrapper, 0)).toEqual(['a', 'b'])
      expect(model(wrapper).columns[1]!.items).toHaveLength(20)
    })
  })
})
