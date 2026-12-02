import { expect, test } from '@playwright/test'

import { addComponent, createPage, createWebsite, savePage, signUp, uniqueId } from './helpers'

test('accordion csoportok: ikon, alapállapot, exkluzív mód, beágyazott komponens és publikálás', async ({
  page,
}) => {
  const id = uniqueId()
  const slug = `webhely-${id}`
  const nested = `Beágyazott ${id}`

  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, slug)
  const websiteUrl = page.url()
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)

  await addComponent(page, 'Becsukható részek')
  await page.getByRole('switch', { name: 'Egyszerre csak egy rész lehet nyitva' }).check()

  // Az első rész: cím, ikon, alapból nyitva, beágyazott címsor.
  const first = page.getByRole('group', { name: 'Rész 1', exact: true })
  await first.getByLabel('Cím', { exact: true }).fill(`Első ${id}`)
  await first.getByLabel('Szöveg', { exact: true }).fill('Első szöveg')
  await first.getByRole('radio', { name: 'Csillag' }).check()
  await first.getByRole('switch', { name: 'Alapból nyitva' }).check()

  const nestedGroup = first.getByRole('group', { name: 'Beágyazott komponensek' })
  await nestedGroup.getByRole('button', { name: '+ Elem hozzáadása' }).click()
  await nestedGroup
    .getByRole('group', { name: 'Komponens hozzáadása' })
    .getByRole('button', { name: 'Címsor', exact: true })
    .click()
  await nestedGroup.getByLabel('Szöveg', { exact: true }).fill(nested)

  // A csoportba nem választható konténer, accordion és lábléc.
  await nestedGroup.getByRole('button', { name: '+ Elem hozzáadása' }).click()
  const picker = nestedGroup.getByRole('group', { name: 'Komponens hozzáadása' })
  for (const label of ['Oszlopok', 'Becsukható részek', 'Lábléc']) {
    await expect(picker.getByRole('button', { name: label, exact: true })).toHaveCount(0)
  }
  await nestedGroup.getByRole('button', { name: '+ Elem hozzáadása' }).click()

  // A második rész.
  await page.getByRole('button', { name: '+ Rész hozzáadása' }).click()
  const second = page.getByRole('group', { name: 'Rész 2', exact: true })
  await second.getByLabel('Cím', { exact: true }).fill(`Második ${id}`)
  await second.getByLabel('Szöveg', { exact: true }).fill('Második szöveg')

  // Az előnézet: az első rész nyitva, az ikon és a beágyazott címsor látszik.
  const preview = page.locator('.preview')
  await expect(preview.locator('details').first()).toHaveAttribute('open', '')
  await expect(preview.locator('details').nth(1)).not.toHaveAttribute('open', '')
  await expect(preview.locator('details summary svg')).toHaveCount(1)
  await expect(preview.locator('.preview__group').getByText(nested)).toBeVisible()
  await savePage(page)

  // Publikálás.
  await page.goto(websiteUrl)
  await page.getByRole('button', { name: 'Publikálás', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Publikálva:' })).toBeVisible({
    timeout: 30_000,
  })

  await page.goto(`/sites/${slug}/`)
  const details = page.locator('.accordion details')
  await expect(details).toHaveCount(2)
  await expect(details.first()).toHaveAttribute('open', '')
  await expect(details.first().locator('summary svg')).toHaveCount(1)
  await expect(details.first().locator('.accordion__content').getByRole('heading', { name: nested })).toBeVisible()
  await expect(details.first()).toHaveAttribute('name', /^acc-/)

  // Exkluzív mód: a második rész megnyitása bezárja az elsőt (JavaScript nélkül).
  await details.nth(1).locator('summary').click()
  await expect(details.nth(1)).toHaveAttribute('open', '')
  await expect(details.first()).not.toHaveAttribute('open', '')
  expect(await page.locator('script').count()).toBe(0)
})
