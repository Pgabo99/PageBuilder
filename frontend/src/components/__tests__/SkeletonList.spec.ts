import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LOADER_DELAY_MS } from '@/composables/useDelayedFlag'
import SkeletonList from '../SkeletonList.vue'

describe('SkeletonList', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('a szöveges állapot azonnal jelen van, a váz csak a késleltetés után jelenik meg', async () => {
    const wrapper = mount(SkeletonList, { props: { loading: true, rows: 2 } })

    expect(wrapper.find('[role="status"]').text()).toBe('Betöltés…')
    expect(wrapper.find('.skeleton').exists()).toBe(false)

    await vi.advanceTimersByTimeAsync(LOADER_DELAY_MS + 10)

    expect(wrapper.findAll('.skeleton__row')).toHaveLength(2)
    expect(wrapper.find('.skeleton').attributes('aria-hidden')).toBe('true')
  })

  it('rövid betöltésnél a váz meg sem jelenik, betöltés után nem renderel semmit', async () => {
    const wrapper = mount(SkeletonList, { props: { loading: true } })
    await vi.advanceTimersByTimeAsync(LOADER_DELAY_MS - 50)
    await wrapper.setProps({ loading: false })
    await vi.advanceTimersByTimeAsync(1000)

    expect(wrapper.find('.skeleton').exists()).toBe(false)
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  it('kártyarácsos változat külön osztályt kap', async () => {
    const wrapper = mount(SkeletonList, { props: { loading: true, cards: true } })
    await vi.advanceTimersByTimeAsync(LOADER_DELAY_MS + 10)

    expect(wrapper.find('.skeleton--cards').exists()).toBe(true)
  })
})
