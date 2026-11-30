import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import EmptyState from '../EmptyState.vue'

describe('EmptyState', () => {
  it('ikont, címet és leírást mutat; az ikon dekoratív', () => {
    const wrapper = mount(EmptyState, {
      props: { title: 'Üres', description: 'Kezdd el.', icon: 'globe' },
    })

    expect(wrapper.find('h2').text()).toBe('Üres')
    expect(wrapper.text()).toContain('Kezdd el.')
    expect(wrapper.find('.empty-state__icon').attributes('aria-hidden')).toBe('true')
    expect(wrapper.find('svg').exists()).toBe(true)
  })

  it('az iconKind a megfelelő ikonkészletből keres', () => {
    const wrapper = mount(EmptyState, {
      props: { title: 'Üres', icon: 'layout', iconKind: 'type' },
    })
    const missing = mount(EmptyState, { props: { title: 'Üres', icon: 'layout' } })

    expect(wrapper.find('svg').exists()).toBe(true)
    expect(missing.find('svg').exists()).toBe(false)
  })

  it('a fő művelet a slotból jön, leírás és művelet nélkül nincs üres elem', () => {
    const withAction = mount(EmptyState, {
      props: { title: 'Üres' },
      slots: { default: '<button>Létrehozás</button>' },
    })
    const bare = mount(EmptyState, { props: { title: 'Üres' } })

    expect(withAction.find('.empty-state__action button').text()).toBe('Létrehozás')
    expect(bare.find('.empty-state__text').exists()).toBe(false)
    expect(bare.find('.empty-state__action').exists()).toBe(false)
  })
})
