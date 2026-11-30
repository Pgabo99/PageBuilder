import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import StatusBlock from '../StatusBlock.vue'

const base = {
  loading: false,
  error: null,
  empty: false,
  emptyTitle: 'Nincs elem',
  emptyText: 'Hozz létre egyet.',
}

describe('StatusBlock', () => {
  it('betöltés közben jelzi az állapotot', () => {
    const wrapper = mount(StatusBlock, { props: { ...base, loading: true } })

    expect(wrapper.find('[role="status"]').text()).toBe('Betöltés…')
  })

  it('hibát és újrapróbálás gombot mutat', async () => {
    const wrapper = mount(StatusBlock, { props: { ...base, error: 'Szerverhiba.' } })

    expect(wrapper.find('[role="alert"]').text()).toContain('Szerverhiba.')
    await wrapper.find('button').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  it('üres listánál a címet, a leírást és a fő műveletet mutatja', () => {
    const wrapper = mount(StatusBlock, {
      props: { ...base, empty: true },
      slots: { 'empty-action': '<a href="/uj">Létrehozás</a>' },
    })

    expect(wrapper.find('h2').text()).toBe('Nincs elem')
    expect(wrapper.text()).toContain('Hozz létre egyet.')
    expect(wrapper.find('a').text()).toBe('Létrehozás')
  })

  it('művelet nélkül nem rendel üres műveletsort', () => {
    const wrapper = mount(StatusBlock, { props: { ...base, empty: true } })

    expect(wrapper.find('.empty-state__action').exists()).toBe(false)
  })

  it('skeleton megadásakor a betöltést lista-váz jelzi, enélkül a közös jelző', () => {
    const skeleton = mount(StatusBlock, { props: { ...base, loading: true, skeleton: 'list' } })
    const loader = mount(StatusBlock, { props: { ...base, loading: true } })

    expect(skeleton.find('[role="status"]').text()).toBe('Betöltés…')
    expect(skeleton.findComponent({ name: 'SkeletonList' }).exists()).toBe(true)
    expect(loader.findComponent({ name: 'SkeletonList' }).exists()).toBe(false)
  })

  it('egyébként a tartalmat jeleníti meg', () => {
    const wrapper = mount(StatusBlock, { props: base, slots: { default: '<p>Tartalom</p>' } })

    expect(wrapper.text()).toBe('Tartalom')
  })
})
