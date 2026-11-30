import { expect, test } from '@playwright/test'

import { createPage, createWebsite, signUp, uniqueId } from './helpers'

test('listák: kártyás webhelylista, kattintható oldalsor, ritka műveletek a menüben', async ({
  page,
}) => {
  const id = uniqueId()
  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, `webhely-${id}`)
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)
  await page.getByRole('link', { name: '← Vissza a webhelyhez' }).click()

  // Az oldal sora egyetlen link: a sor bármely pontja megnyitja a szerkesztőt.
  const row = page.locator('.list__item', { hasText: `Oldal ${id}` })
  await expect(row.getByRole('link')).toHaveCount(1)
  await expect(row.getByRole('button', { name: 'Törlés' })).toHaveCount(0)
  await row.click({ position: { x: 12, y: 12 } })
  await expect(page.getByRole('heading', { name: 'Oldal szerkesztése' })).toBeVisible()
  await page.getByRole('link', { name: '← Vissza a webhelyhez' }).click()
  await row.getByRole('link', { name: `Oldal ${id}` }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Oldal szerkesztése' })).toBeVisible()
  await page.getByRole('link', { name: '← Vissza a webhelyhez' }).click()

  // Az oldal menüje: szerkesztés és veszélyes törlés; a Mégsem nem töröl.
  await row.getByRole('button', { name: `Oldal ${id} műveletei` }).click()
  const menu = page.getByRole('menu', { name: `Oldal ${id} műveletei` })
  await expect(menu.getByRole('menuitem')).toHaveText(['Szerkesztés', 'Törlés'])
  await expect(menu.getByRole('menuitem', { name: 'Törlés' })).toHaveClass(/menu__item--danger/)
  await menu.getByRole('menuitem', { name: 'Törlés' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Mégsem' }).click()
  await expect(row).toBeVisible()

  // A webhely törlése a fejléc menüjében van, megerősítéssel.
  await expect(page.getByRole('button', { name: 'Törlés', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Webhely műveletei' }).click()
  await page.getByRole('menuitem', { name: 'Webhely törlése' }).click()
  await expect(dialog.getByRole('heading', { name: 'Webhely törlése' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Mégsem' }).click()

  // Dashboard: a webhely kártyája egyetlen kattintható link.
  await page.getByRole('link', { name: 'Webhelyeim' }).click()
  const card = page.locator('.card-grid .list__item', { hasText: `Webhely ${id}` })
  await expect(card.getByRole('link')).toHaveCount(1)
  await card.getByRole('link', { name: `Webhely ${id}` }).click()
  await expect(page.getByRole('heading', { name: `Webhely ${id}`, level: 1 })).toBeVisible()
})

test('listák: mobilon a sor menüje elérhető, nincs túlnyúlás', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  const id = uniqueId()
  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, `webhely-${id}`)
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)
  await page.getByRole('link', { name: '← Vissza a webhelyhez' }).click()

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: `Oldal ${id} műveletei` }).click()
  await expect(page.getByRole('menuitem', { name: 'Törlés' })).toBeVisible()
})
