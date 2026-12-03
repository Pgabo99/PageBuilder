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
