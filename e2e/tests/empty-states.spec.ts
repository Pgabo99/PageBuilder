import { expect, test } from '@playwright/test'

import { createWebsite, signUp, uniqueId } from './helpers'

test('üres állapotok: webhelylista, oldallista és üres oldal műveletre hív', async ({ page }) => {
  const id = uniqueId()
  await signUp(page)

  // Üres webhelylista: cím, leírás és fő művelet.
  await expect(page.getByRole('heading', { name: 'Még nincs webhelyed' })).toBeVisible()
  await page.getByRole('link', { name: 'Első webhely létrehozása' }).click()
  await page.getByLabel('Név', { exact: true }).fill(`Webhely ${id}`)
  await page.getByLabel('Webcím', { exact: true }).fill(`webhely-${id}`)
  await page.getByRole('button', { name: 'Mentés', exact: true }).click()
  await expect(page.getByRole('heading', { name: `Webhely ${id}`, level: 1 })).toBeVisible()

  // Üres oldallista.
  await expect(page.getByRole('heading', { name: 'Még nincs oldal' })).toBeVisible()
  await page.getByRole('link', { name: 'Első oldal létrehozása' }).click()
  await page.getByLabel('Cím', { exact: true }).fill(`Oldal ${id}`)
  await page.getByLabel('Webcím', { exact: true }).fill(`oldal-${id}`)
  await page.getByRole('button', { name: 'Mentés', exact: true }).click()
  await page.getByRole('link', { name: `Oldal ${id}` }).click()

  // Üres oldal a szerkesztőben; az első komponens felvétele után eltűnik.
  await expect(page.getByRole('heading', { name: 'Az oldal még üres' })).toBeVisible()
  await page.getByRole('button', { name: '+ Elem hozzáadása' }).click()
  await page
    .getByRole('group', { name: 'Komponens hozzáadása' })
    .getByRole('button', { name: 'Címsor', exact: true })
    .click()
  await expect(page.getByRole('heading', { name: 'Az oldal még üres' })).toHaveCount(0)
})

test('a webhelylista a webhely létrehozása után nem üres állapotot mutat', async ({ page }) => {
  const id = uniqueId()
  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, `webhely-${id}`)
  await page.goto('/')

  await expect(page.getByRole('link', { name: new RegExp(`Webhely ${id}`) })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Még nincs webhelyed' })).toHaveCount(0)
})
