import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import AuthCard from '../AuthCard.vue'

describe('AuthCard', () => {
  it('márkajelet, h1 címet, bevezetőt, űrlapot és láblécet jelenít meg', () => {
    const wrapper = mount(AuthCard, {
      props: { title: 'Bejelentkezés', lead: 'Üdv újra!' },
      slots: { default: '<form>Űrlap</form>', footer: '<a href="/x">Másik</a>' },
    })

    expect(wrapper.find('main.auth h1').text()).toBe('Bejelentkezés')
    expect(wrapper.find('.auth__lead').text()).toBe('Üdv újra!')
    expect(wrapper.find('.auth__mark').attributes('aria-hidden')).toBe('true')
    expect(wrapper.find('.auth__mark svg').exists()).toBe(true)
    expect(wrapper.find('form').text()).toBe('Űrlap')
    expect(wrapper.find('.auth__footer a').text()).toBe('Másik')
  })

  it('lábléc nélkül nem rendel üres láblécet', () => {
    const wrapper = mount(AuthCard, { props: { title: 'Cím', lead: 'Bevezető' } })

    expect(wrapper.find('.auth__footer').exists()).toBe(false)
  })
})
