import { expect, test } from '@playwright/test'

import { addComponent, createPage, createWebsite, savePage, signUp, uniqueId } from './helpers'

test('oszlopok: beágyazott komponensek, előnézet, publikálás és reszponzív törés', async ({
  page,
}) => {
  const id = uniqueId()
  const slug = `webhely-${id}`
  const heading = `Bal oldal ${id}`
  const text = `Jobb oldal ${id}`

  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, slug)
  const websiteUrl = page.url()
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)

  // Két üres oszlop; a beágyazott elemeket az oszlop saját választójával vesszük fel.
  await addComponent(page, 'Oszlopok')
  const first = page.getByRole('region', { name: '1. oszlop' })
  const second = page.getByRole('region', { name: '2. oszlop' })
  await expect(second.getByText('Az oszlop még üres.')).toBeVisible()

  await first.getByRole('button', { name: '+ Elem hozzáadása' }).click()
  await first.getByRole('group', { name: 'Komponens hozzáadása' }).getByRole('button', { name: 'Címsor', exact: true }).click()
  await first.getByLabel('Szöveg', { exact: true }).fill(heading)

  await second.getByRole('button', { name: '+ Elem hozzáadása' }).click()
  await second.getByRole('group', { name: 'Komponens hozzáadása' }).getByRole('button', { name: 'Szöveg', exact: true }).click()
  await second.getByLabel('Szöveg', { exact: true }).fill(text)

  // Az oszlopba nem választható oszlopkonténer és lábléc (egy beágyazási szint).
  const picker = first.getByRole('group', { name: 'Komponens hozzáadása' })
  await first.getByRole('button', { name: '+ Elem hozzáadása' }).click()
  await expect(picker.getByRole('button', { name: 'Oszlopok', exact: true })).toHaveCount(0)
  await expect(picker.getByRole('button', { name: 'Lábléc', exact: true })).toHaveCount(0)
  // Újra kattintva a választó bezárul.
  await first.getByRole('button', { name: '+ Elem hozzáadása' }).click()

  // Az élő előnézet két oszlopot mutat a beágyazott tartalommal.
  const columns = page.locator('.preview .preview__columns')
  await expect(columns.locator('.preview__column')).toHaveCount(2)
  await expect(columns.locator('.preview__column').first().getByText(heading)).toBeVisible()
  await expect(columns.locator('.preview__column').nth(1).getByText(text)).toBeVisible()
  await savePage(page)

  // Publikálás: a statikus oldal ugyanazt a két oszlopot tartalmazza.
  await page.goto(websiteUrl)
  await page.getByRole('button', { name: 'Publikálás', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Publikálva:' })).toBeVisible({
    timeout: 30_000,
  })

  await page.goto(`/sites/${slug}/`)
  const published = page.locator('.columns')
  await expect(published.locator('.column')).toHaveCount(2)
  await expect(published.locator('.column').first().getByText(heading)).toBeVisible()
  await expect(published.locator('.column').nth(1).getByText(text)).toBeVisible()

  // Széles képernyőn egymás mellett, keskenyen egymás alatt.
  await page.setViewportSize({ width: 1200, height: 800 })
  const wide = await published.locator('.column').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top))
  expect(Math.abs(wide[0]! - wide[1]!)).toBeLessThan(2)
  await page.setViewportSize({ width: 360, height: 800 })
  const narrow = await published.locator('.column').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top))
  expect(narrow[1]! - narrow[0]!).toBeGreaterThan(10)
})
