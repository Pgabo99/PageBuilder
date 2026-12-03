import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import type { PageComponent } from '@/types/content'
import type { InsertPath } from '@/utils/components'

import InsertionPoint from '../InsertionPoint.vue'

const divider = (id: string): PageComponent => ({ id, type: 'divider' })
const footer: PageComponent = { id: 'f', type: 'footer', copyright: '©', links: [] }

async function open(content: PageComponent[], path: InsertPath = { parentId: null, index: 0 }) {
  const wrapper = mount(InsertionPoint, { props: { path, content }, attachTo: document.body })
  await wrapper.find('.insertion-point__btn').trigger('click')
  await flushPromises()
  return wrapper
}

const item = (wrapper: Awaited<ReturnType<typeof open>>, label: string) =>
  wrapper.findAll('.picker__item').find((b) => b.find('.picker__label').text() === label)!

describe('InsertionPoint', () => {
  it('zárva csak a címkézett + gombot mutatja, kattintásra megnyitja és fókuszt ad a keresőnek', async () => {
    const wrapper = mount(InsertionPoint, {
      props: { path: { parentId: null, index: 0 }, content: [] },
      attachTo: document.body,
    })
    const button = wrapper.find('.insertion-point__btn')

    expect(button.attributes('aria-label')).toBe('Komponens beszúrása ide (1. hely)')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('.picker').exists()).toBe(false)

    await button.trigger('click')
    await flushPromises()
    expect(button.attributes('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(wrapper.find('.picker__search').element)
    wrapper.unmount()
  })

  it('választáskor az útvonallal együtt jelez és bezár', async () => {
    const path = { parentId: 'c', slot: 'c1', index: 0 }
    const wrapper = await open(
      [{ id: 'c', type: 'columns', columns: [{ id: 'c1', items: [] }] }],
      path,
    )

    await item(wrapper, 'Elválasztó').trigger('click')
    expect(wrapper.emitted('insert')).toEqual([['divider', path]])
    expect(wrapper.find('.picker').exists()).toBe(false)
    wrapper.unmount()
  })

  it('Escape bezár és visszaadja a fókuszt a gombnak', async () => {
    const wrapper = await open([])

    await wrapper.find('.insertion-point').trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(wrapper.find('.picker').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.find('.insertion-point__btn').element)
    wrapper.unmount()
  })

  it('a második láblécet indoklással letiltja', async () => {
    const wrapper = await open([footer])
    const button = item(wrapper, 'Lábléc')

    expect(button.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Oldalanként legfeljebb egy lábléc lehet.')
    await button.trigger('click')
    expect(wrapper.emitted('insert')).toBeUndefined()
    wrapper.unmount()
  })

  it('a teli oszlopban minden típus letiltott a korlát indoklásával', async () => {
    const twenty = Array.from({ length: 20 }, (_, i) => divider(`d${i}`))
    const content: PageComponent[] = [
      {
        id: 'c',
        type: 'columns',
        columns: [
          { id: 'c1', items: twenty },
          { id: 'c2', items: [] },
        ],
      },
    ]
    const wrapper = await open(content, { parentId: 'c', slot: 'c1', index: 0 })

    expect(wrapper.findAll('.picker__item:not([disabled])')).toHaveLength(0)
    expect(wrapper.text()).toContain('Egy oszlopban legfeljebb 20 elem lehet.')
    wrapper.unmount()
  })

  it('oszlopban a konténer és a lábléc tiltott, a többi választható', async () => {
    const content: PageComponent[] = [
      { id: 'c', type: 'columns', columns: [{ id: 'c1', items: [] }] },
    ]
    const wrapper = await open(content, { parentId: 'c', slot: 'c1', index: 0 })

    expect(item(wrapper, 'Oszlopok').attributes('disabled')).toBeDefined()
    expect(item(wrapper, 'Lábléc').attributes('disabled')).toBeDefined()
    expect(item(wrapper, 'Címsor').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })
})
