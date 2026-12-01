import { expect, test } from '@playwright/test'

import {
  addComponent,
  chooseOption,
  createPage,
  createWebsite,
  openGroup,
  savePage,
  signUp,
  uniqueId,
} from './helpers'

test('belépési animáció: beállítás, előnézet, publikált oldal és reduced-motion', async ({
  page,
}) => {
  const id = uniqueId()
  const slug = `webhely-${id}`
  const heading = `Animált címsor ${id}`

  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, slug)
  const websiteUrl = page.url()
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)
  await addComponent(page, 'Címsor')
  await page.getByLabel('Szöveg', { exact: true }).fill(heading)
  await addComponent(page, 'Szöveg')

  // A második (szöveg) komponens animáció nélkül marad; az elsőt animáljuk.
  await page.locator('.component__toggle').first().click()
  await openGroup(page, 'Animáció')
  await chooseOption(
    page.getByRole('combobox', { name: 'Belépési animáció (publikált oldalon)' }),
    'Beúszás alulról',
  )

  // Az előnézet a kijelölt elemen bemutatja az animációt.
  await expect(page.locator('.preview h2[data-animation="slide-up"]')).toHaveCount(1)
  await savePage(page)

  await page.goto(websiteUrl)
  await page.getByRole('button', { name: 'Publikálás', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Publikálva:' })).toBeVisible({
    timeout: 30_000,
  })

  // A publikált oldalon csak az animált komponens kap burkolót; nincs inline szkript.
  await page.goto(`/sites/${slug}/`)
  const animated = page.locator('.anim')
  await expect(animated).toHaveCount(1)
  await expect(animated.getByRole('heading', { name: heading })).toBeVisible()
  await expect(animated).toHaveClass(/anim--slide-up/)
  await expect(animated).toHaveCSS('animation-name', 'pb-slide-up')
  expect(await page.locator('script').count()).toBe(0)

  // Csökkentett mozgásnál nincs animáció.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(animated).toHaveCSS('animation-name', 'none')
})
