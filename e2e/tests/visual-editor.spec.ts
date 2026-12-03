import { expect, test, type Page } from '@playwright/test'

import { createPage, createWebsite, savePage, signUp, uniqueId } from './helpers'

const points = (page: Page) => page.getByRole('button', { name: 'Komponens beszúrása ide' })

async function insert(page: Page, point: number, label: string): Promise<void> {
  await points(page).nth(point).click()
  await page
    .locator('.insertion-point')
    .getByRole('group', { name: 'Komponens hozzáadása' })
    .getByRole('button', { name: label, exact: true })
    .click()
}

test('vizuális mód: beszúrás felül, között, alul, oszlopban és accordion részben, mentés után is megmarad', async ({
  page,
}) => {
  const id = uniqueId()
  const first = `Első ${id}`
  const last = `Utolsó ${id}`
  const inColumn = `Oszlopban ${id}`

  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, `webhely-${id}`)
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)

  // Új felhasználónál a kétoszlopos mód az alapértelmezett; a váltóval lehet a vizuálisra állni.
  await expect(page.getByRole('group', { name: 'Szerkesztési mód' })).toBeVisible()
  await expect(page.locator('.editor-grid')).toBeVisible()
  await page.getByRole('button', { name: 'Vizuális', exact: true }).click()
  await expect(page.locator('.editor-grid')).toHaveCount(0)

  // Üres oldalon is van beszúrási pont; az új elem kijelölt és szerkeszthető.
  await expect(points(page)).toHaveCount(1)
  await insert(page, 0, 'Címsor')
  await page.getByLabel('Szöveg', { exact: true }).fill(last)
  const canvas = page.locator('.visual-editor .preview')
  await expect(canvas.getByText(last)).toBeVisible()

  // Felül és közé is lehet szúrni.
  await insert(page, 0, 'Címsor')
  await page.getByLabel('Szöveg', { exact: true }).fill(first)
  await insert(page, 1, 'Elválasztó')
  await expect(canvas.locator('.preview__item')).toHaveCount(3)
  await expect(canvas.locator('.preview__item').first()).toContainText(first)
  await expect(canvas.locator('.preview__item').last()).toContainText(last)

  // Alul: a lábléc mögötti pont hiánya a #298 tesztjében; itt az utolsó elem mögötti pont.
  await insert(page, 3, 'Szöveg')
  await page.getByLabel('Szöveg', { exact: true }).fill('Alul')
  await expect(canvas.locator('.preview__item').last()).toContainText('Alul')

  // Oszlopban és accordion részben (az oszlopba nem tehető oszlop és lábléc).
  await insert(page, 4, 'Oszlopok')
  await expect(canvas.locator('.preview__column')).toHaveCount(2)
  const columnPoints = page.locator('.preview__column').first().getByRole('button', {
    name: 'Komponens beszúrása ide',
  })
  await columnPoints.first().click()
  const picker = page.locator('.insertion-point').getByRole('group', { name: 'Komponens hozzáadása' })
  await expect(picker.getByRole('button', { name: 'Oszlopok', exact: true })).toBeDisabled()
  await expect(picker.getByRole('button', { name: 'Lábléc', exact: true })).toBeDisabled()
  await picker.getByRole('button', { name: 'Címsor', exact: true }).click()
  await page.getByLabel('Szöveg', { exact: true }).last().fill(inColumn)
  await expect(canvas.locator('.preview__column').first().getByText(inColumn)).toBeVisible()

  await insert(page, 0, 'Becsukható részek')
  await expect(canvas.locator('.preview__accordion')).toHaveCount(1)
  const partPoint = canvas
    .locator('.preview__accordion details')
    .first()
    .getByRole('button', { name: 'Komponens beszúrása ide' })
  await canvas.locator('.preview__accordion summary').first().click()
  await partPoint.first().click()
  await page
    .locator('.insertion-point')
    .getByRole('group', { name: 'Komponens hozzáadása' })
    .getByRole('button', { name: 'Elválasztó', exact: true })
    .click()
  await expect(canvas.locator('.preview__accordion .preview__group .preview__item')).toHaveCount(1)

  // A mentés után újratöltve ugyanaz a tartalom látszik, és a mód megmarad (localStorage).
  await savePage(page)
  await page.reload()
  await expect(page.locator('.visual-editor')).toBeVisible()
  await expect(page.locator('.visual-editor .preview').getByText(inColumn)).toBeVisible()

  // Visszaváltva a kétoszlopos szerkesztő ugyanazt az állapotot mutatja, mentetlen módosítás nélkül.
  await page.getByRole('button', { name: 'Kétoszlopos', exact: true }).click()
  await expect(page.locator('.editor-grid')).toBeVisible()
  await expect(page.getByText('Mentve', { exact: true })).toBeVisible()
})
