import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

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
})
