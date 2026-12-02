import { expect, test } from '@playwright/test'

import { addComponent, createPage, createWebsite, savePage, signUp, uniqueId } from './helpers'

test('oszlopok: komponens áthelyezése másik oszlopba a menüből', async ({ page }) => {
  const id = uniqueId()
  const heading = `Áthelyezett ${id}`

  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, `webhely-${id}`)
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)
  await addComponent(page, 'Oszlopok')

  const first = page.getByRole('region', { name: '1. oszlop' })
  const second = page.getByRole('region', { name: '2. oszlop' })
  await first.getByRole('button', { name: '+ Elem hozzáadása' }).click()
  await first
    .getByRole('group', { name: 'Komponens hozzáadása' })
    .getByRole('button', { name: 'Címsor', exact: true })
    .click()
  await first.getByLabel('Szöveg', { exact: true }).fill(heading)

  const columns = page.locator('.preview .preview__column')
  await expect(columns.first().getByText(heading)).toBeVisible()

  // Áthelyezés a 2. oszlopba: a forrás üres lesz, az elem a cél végére kerül, és aktív marad.
  await first.getByRole('button', { name: 'További műveletek' }).click()
  await page.getByRole('menuitem', { name: 'Áthelyezés: 2. oszlopba' }).click()

  await expect(first.getByText('Az oszlop még üres.')).toBeVisible()
  await expect(second.getByLabel('Szöveg', { exact: true })).toHaveValue(heading)
  await expect(columns.first().getByText(heading)).toHaveCount(0)
  await expect(columns.nth(1).getByText(heading)).toBeVisible()

  // Az áthelyezett állapot menthető, és az oldal újratöltése után is a 2. oszlopban van.
  await savePage(page)
  await page.reload()
  await expect(page.locator('.preview .preview__column').nth(1).getByText(heading)).toBeVisible()
})
