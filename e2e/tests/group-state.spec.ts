import { expect, test } from '@playwright/test'

import { addComponent, createPage, createWebsite, openGroup, signUp, uniqueId } from './helpers'

test('beállítási csoportok: a nyitott állapot megmarad a komponens összecsukása után', async ({
  page,
}) => {
  const id = uniqueId()
  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, `webhely-${id}`)
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)
  await addComponent(page, 'Címsor')

  const toggle = page.locator('.component__toggle').first()
  const group = (name: string) =>
    page.locator('.component .settings-group__toggle').filter({ hasText: new RegExp(`^${name}`) })

  // A „Megjelenés” csoport nyitva, az „Ikon” zárva; összecsukás és újranyitás után ugyanígy áll.
  await openGroup(page, 'Megjelenés')
  await expect(group('Megjelenés')).toHaveAttribute('aria-expanded', 'true')
  await toggle.click()
  await expect(page.locator('.component--active')).toHaveCount(0)
  await toggle.click()

  await expect(group('Megjelenés')).toHaveAttribute('aria-expanded', 'true')
  await expect(group('Ikon')).toHaveAttribute('aria-expanded', 'false')
  await expect(group('Tartalom')).toHaveAttribute('aria-expanded', 'true')

  // Bezárt csoport zárva marad (az alapból nyitott „Tartalom” is).
  await group('Tartalom').click()
  await toggle.click()
  await toggle.click()
  await expect(group('Tartalom')).toHaveAttribute('aria-expanded', 'false')
})
