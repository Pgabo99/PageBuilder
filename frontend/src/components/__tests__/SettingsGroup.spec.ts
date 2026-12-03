import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { computed, defineComponent, h, provide, ref } from 'vue'

import { componentIdKey, editorContextKey } from '@/composables/useEditorContext'

import SettingsGroup from '../SettingsGroup.vue'

const slots = { default: '<input class="inside" />' }

describe('SettingsGroup', () => {
  it('alapból zárt: a tartalom nincs a DOM-ban, a fejléc aria-expanded=false', () => {
    const wrapper = mount(SettingsGroup, { props: { title: 'Megjelenés' }, slots })
    const toggle = wrapper.find('.settings-group__toggle')

    expect(toggle.text()).toBe('Megjelenés')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('.inside').exists()).toBe(false)
  })

  it('a `open` esetén nyitva indul, a fejléc kapcsolja a tartalmat (aria-controls)', () => {
    const wrapper = mount(SettingsGroup, { props: { title: 'Tartalom', open: true }, slots })
    const toggle = wrapper.find('.settings-group__toggle')

    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('.inside').exists()).toBe(true)
    expect(toggle.attributes('aria-controls')).toBe(wrapper.find('.collapse').attributes('id'))
  })

  it('kattintásra nyit és zár', async () => {
    const wrapper = mount(SettingsGroup, { props: { title: 'Ikon' }, slots })
    const toggle = wrapper.find('.settings-group__toggle')

    await toggle.trigger('click')
    await flushPromises()
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('.inside').exists()).toBe(true)

    await toggle.trigger('click')
    await flushPromises()
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('.inside').exists()).toBe(false)
  })

  it('hibás mezőnél magától kinyílik: induláskor és később is', async () => {
    const initial = mount(SettingsGroup, { props: { title: 'Forrás', invalid: true }, slots })
    expect(initial.find('.settings-group__toggle').attributes('aria-expanded')).toBe('true')

    const later = mount(SettingsGroup, { props: { title: 'Forrás' }, slots })
    expect(later.find('.inside').exists()).toBe(false)
    await later.setProps({ invalid: true })
    await flushPromises()
    expect(later.find('.settings-group__toggle').attributes('aria-expanded')).toBe('true')
    expect(later.find('.inside').exists()).toBe(true)
  })

  it('a felhasználó által becsukott csoport zárva marad, amíg a hiba fennáll', async () => {
    const wrapper = mount(SettingsGroup, { props: { title: 'Forrás', invalid: true }, slots })

    await wrapper.find('.settings-group__toggle').trigger('click')
    await flushPromises()
    await wrapper.setProps({ invalid: true })
    await flushPromises()

    expect(wrapper.find('.settings-group__toggle').attributes('aria-expanded')).toBe('false')
  })

  it('zárt, hibás csoportnál a fejlécben hibajelzés látszik, nyitva nem', async () => {
    const wrapper = mount(SettingsGroup, { props: { title: 'Forrás', invalid: true }, slots })
    expect(wrapper.find('.badge--danger').exists()).toBe(false)

    await wrapper.find('.settings-group__toggle').trigger('click')
    await flushPromises()

    expect(wrapper.find('.badge--danger').text()).toBe('Hibás mező')
  })

  describe('megőrzött állapot', () => {
    // A szerkesztő környezetét játssza: közös csoportállapot és a komponens azonosítója.
    const host = (state: Map<string, boolean> | undefined, id: string) =>
      defineComponent({
        setup() {
          provide(editorContextKey, {
            activeId: ref(null),
            toggle: () => undefined,
            activate: () => undefined,
            groupState: state,
          })
          provide(
            componentIdKey,
            computed(() => id),
          )
          return () => h(SettingsGroup, { title: 'Megjelenés' }, slots)
        },
      })

    it('az összecsukott (megszűnt) csoport újraépítéskor ugyanúgy nyitva áll', async () => {
      const state = new Map<string, boolean>()
      const first = mount(host(state, 'c1'))
      await first.find('.settings-group__toggle').trigger('click')
      expect(state.get('c1:Megjelenés')).toBe(true)
      first.unmount()

      const second = mount(host(state, 'c1'))
      expect(second.find('.settings-group__toggle').attributes('aria-expanded')).toBe('true')
    })

    it('másik komponens csoportja és a bezárt csoport az alapállapotban indul', async () => {
      const state = new Map<string, boolean>([['c1:Megjelenés', true]])

      expect(
        mount(host(state, 'c2')).find('.settings-group__toggle').attributes('aria-expanded'),
      ).toBe('false')

      const same = mount(host(state, 'c1'))
      await same.find('.settings-group__toggle').trigger('click')
      expect(state.get('c1:Megjelenés')).toBe(false)
      same.unmount()
      expect(
        mount(host(state, 'c1')).find('.settings-group__toggle').attributes('aria-expanded'),
      ).toBe('false')
    })

    it('a tárolt zárt állapot ellenére a hibás mezőt tartalmazó csoport nyitva indul', () => {
      const state = new Map<string, boolean>([['c1:Megjelenés', false]])
      const Invalid = defineComponent({
        setup() {
          provide(editorContextKey, {
            activeId: ref(null),
            toggle: () => undefined,
            activate: () => undefined,
            groupState: state,
          })
          provide(
            componentIdKey,
            computed(() => 'c1'),
          )
          return () => h(SettingsGroup, { title: 'Megjelenés', invalid: true }, slots)
        },
      })

      expect(mount(Invalid).find('.settings-group__toggle').attributes('aria-expanded')).toBe(
        'true',
      )
    })

    it('kontextus (csoportállapot) nélkül a csoport helyi állapotú marad', async () => {
      const wrapper = mount(host(undefined, 'c1'))
      await wrapper.find('.settings-group__toggle').trigger('click')
      expect(wrapper.find('.settings-group__toggle').attributes('aria-expanded')).toBe('true')

      expect(
        mount(host(undefined, 'c1')).find('.settings-group__toggle').attributes('aria-expanded'),
      ).toBe('false')
    })
  })
})
