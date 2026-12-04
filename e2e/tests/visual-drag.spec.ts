import { expect, test, type Locator, type Page } from '@playwright/test'

import { createPage, createWebsite, signUp, uniqueId } from './helpers'

const points = (page: Page) => page.getByRole('button', { name: 'Komponens beszúrása ide' })
const items = (page: Page) => page.locator('.visual-editor .preview > .preview__item')

async function addHeading(page: Page, point: number, text: string): Promise<void> {
  await points(page).nth(point).click()
  await page
    .locator('.insertion-point')
    .getByRole('group', { name: 'Komponens hozzáadása' })
    .getByRole('button', { name: 'Címsor', exact: true })
    .click()
  await page.getByLabel('Szöveg', { exact: true }).fill(text)
}

// Lépésenkénti egérmozgás: a böngészőben a natív húzás csak így indul el megbízhatóan (egyetlen ugrásra nem).
async function drag(page: Page, source: Locator, target: Locator): Promise<void> {
  await source.hover()
  await page.mouse.down()
  const box = (await source.boundingBox())!
  await page.mouse.move(box.x + box.width / 2 + 10, box.y + box.height / 2 + 10, { steps: 8 })
  await target.hover()
  await page.mouse.up()
}

// A reduced-motion beállítás nem változtat a működésen: ugyanaz a húzás mindkét esetben lefut.
for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`vizuális mód húzása (${reducedMotion}): oldalsávból beszúrás, átrendezés, megszakított húzás`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion })
    const id = uniqueId()
    await signUp(page)
    await createWebsite(page, `Webhely ${id}`, `webhely-${id}`)
    await createPage(page, `Oldal ${id}`, `oldal-${id}`)
    await page.getByRole('button', { name: 'Vizuális', exact: true }).click()

    await addHeading(page, 0, 'Első')
    await addHeading(page, 1, 'Második')
    await expect(items(page)).toHaveCount(2)

    // Oldalsávból húzva az első beszúrási pontra: új elem kerül az elejére.
    const sidebarItem = page
      .locator('.editor-sidebar .picker__items li')
      .filter({ hasText: 'Elválasztó' })
    await drag(page, sidebarItem, points(page).first())
    await expect(items(page)).toHaveCount(3)
    await expect(items(page).first().locator('hr')).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'Komponens beszúrva' })).toBeVisible()

    // Átrendezés: az utolsó (Második) elem az elejére húzva.
    await drag(page, items(page).last(), points(page).first())
    await expect(items(page).first()).toContainText('Második')
    await expect(page.getByRole('status').filter({ hasText: 'Komponens áthelyezve' })).toBeVisible()

    // Megszakított húzás (nem beszúrási pontra ejtve) nem módosít.
    const before = await items(page).allTextContents()
    await drag(page, items(page).first(), page.getByRole('heading', { name: 'Oldal szerkesztése' }))
    expect(await items(page).allTextContents()).toEqual(before)
  })
}

const column = (page: Page, n: number) => page.locator('.visual-editor .preview__column').nth(n)
const columnItems = (page: Page, n: number) => column(page, n).locator('> .preview__item')
const columnPoints = (page: Page, n: number) =>
  column(page, n).getByRole('button', { name: 'Komponens beszúrása ide' })
const topPoints = (page: Page) => page.locator('.visual-editor .preview > .insertion-point button')

test('vizuális mód: beágyazott húzás oszlopokban és accordion részekben, tiltott célpont és megszakítás nem módosít', async ({
  page,
}) => {
  const id = uniqueId()
  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, `webhely-${id}`)
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)
  await page.getByRole('button', { name: 'Vizuális', exact: true }).click()

  await addHeading(page, 0, 'Alfa')
  await addHeading(page, 1, 'Béta')
  await points(page).nth(2).click()
  await page
    .locator('.insertion-point')
    .getByRole('group', { name: 'Komponens hozzáadása' })
    .getByRole('button', { name: 'Oszlopok', exact: true })
    .click()
  await expect(page.locator('.visual-editor .preview__column')).toHaveCount(2)

  // Felső szintről az első oszlopba, majd a másodikba.
  await drag(page, items(page).first(), columnPoints(page, 0).first())
  await expect(columnItems(page, 0)).toHaveCount(1)
  await expect(columnItems(page, 0).first()).toContainText('Alfa')
  await drag(page, items(page).first(), columnPoints(page, 1).first())
  await expect(columnItems(page, 1)).toContainText(['Béta'])

  // Oszlopok között: a második oszlop eleme az első oszlop elejére.
  await drag(page, columnItems(page, 1).first(), columnPoints(page, 0).first())
  await expect(columnItems(page, 0)).toHaveCount(2)
  await expect(columnItems(page, 0).first()).toContainText('Béta')
  await expect(columnItems(page, 1)).toHaveCount(0)

  // Oszlopon belüli átrendezés: az utolsó elem az oszlop elejére.
  await drag(page, columnItems(page, 0).last(), columnPoints(page, 0).first())
  await expect(columnItems(page, 0).first()).toContainText('Alfa')

  // Oszlopból vissza a legfelső szintre (a konténer elé).
  await drag(page, columnItems(page, 0).first(), topPoints(page).first())
  await expect(items(page).first()).toContainText('Alfa')
  await expect(columnItems(page, 0)).toHaveCount(1)
  await expect(page.getByRole('status').filter({ hasText: 'Komponens áthelyezve' })).toBeVisible()

  // Oldalsávból az oszlopba húzott új elem.
  const sidebarItem = page
    .locator('.editor-sidebar .picker__items li')
    .filter({ hasText: 'Elválasztó' })
  await drag(page, sidebarItem, columnPoints(page, 1).first())
  await expect(columnItems(page, 1).locator('hr')).toHaveCount(1)

  // Az oszlopkonténer oszlopba nem húzható: a célpontok tiltottak, a tartalom változatlan.
  const container = page.locator('.visual-editor .preview > .preview__columns')
  const blockedBefore = await page.locator('.visual-editor .preview').innerHTML()
  await container.locator('.preview__column').first().hover()
  const box = (await container.boundingBox())!
  await page.mouse.move(box.x + 4, box.y + 4)
  await page.mouse.down()
  await page.mouse.move(box.x + 14, box.y + 14, { steps: 8 })
  await columnPoints(page, 1).first().hover()
  await expect(page.locator('.insertion-point--blocked').first()).toBeVisible()
  await page.mouse.up()
  expect(await page.locator('.visual-editor .preview').innerHTML()).toBe(blockedBefore)

  // Accordion: a felső szintű elem a részbe, onnan a másik részbe.
  await points(page).last().click()
  await page
    .locator('.insertion-point')
    .getByRole('group', { name: 'Komponens hozzáadása' })
    .getByRole('button', { name: 'Becsukható részek', exact: true })
    .click()
  await page.getByRole('button', { name: '+ Rész hozzáadása' }).click()
  const accordion = page.locator('.visual-editor .preview__accordion')
  await expect(accordion).toHaveCount(1)
  const parts = accordion.locator('details')
  await parts.nth(0).locator('summary').click()
  await parts.nth(1).locator('summary').click()
  const partItems = (n: number) => parts.nth(n).locator('.preview__group .preview__item')
  const partPoints = (n: number) =>
    parts.nth(n).getByRole('button', { name: 'Komponens beszúrása ide' })

  await drag(page, items(page).first(), partPoints(0).first())
  await expect(partItems(0)).toHaveCount(1)
  await expect(partItems(0).first()).toContainText('Alfa')
  await drag(page, partItems(0).first(), partPoints(1).first())
  await expect(partItems(0)).toHaveCount(0)
  await expect(partItems(1)).toHaveCount(1)

  // Mentés és újratöltés után a beágyazott szerkezet megmarad.
  await page.getByRole('button', { name: 'Mentés', exact: true }).click()
  await expect(page.getByText('Mentve', { exact: true })).toBeVisible()
  await page.reload()
  await expect(columnItems(page, 1).locator('hr')).toHaveCount(1)
  await expect(page.locator('.visual-editor .preview__accordion details').nth(1)).toContainText(
    'Alfa',
  )
})
