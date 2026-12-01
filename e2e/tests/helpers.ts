import { randomUUID } from 'node:crypto'

import { expect, type Locator, type Page } from '@playwright/test'

/** Kisbetűs, kötőjelmentes azonosító (webcímnek is megfelel); minden teszt saját adatot hoz létre. */
export const uniqueId = (): string => randomUUID().replaceAll('-', '').slice(0, 12)

/** Új, futásidőben generált felhasználó regisztrációja a felületen; valódi adat nem kerül a tesztbe. */
export async function signUp(page: Page): Promise<void> {
  const password = `Pw-${randomUUID()}`

  await page.goto('/register')
  await page.getByLabel('Név', { exact: true }).fill('E2E Teszt')
  await page.getByLabel('E-mail-cím').fill(`e2e-${uniqueId()}@example.com`)
  await page.getByLabel('Jelszó', { exact: true }).fill(password)
  await page.getByLabel('Jelszó megerősítése').fill(password)
  await page.getByRole('button', { name: 'Regisztráció' }).click()

  await expect(page.getByRole('heading', { name: 'Webhelyeim' })).toBeVisible()
}

/** A webhelyek nézetről új webhelyet hoz létre; a webhely nézetén ér véget. */
export async function createWebsite(page: Page, name: string, slug: string): Promise<void> {
  await page.getByRole('link', { name: 'Új webhely' }).click()
  await page.getByLabel('Név', { exact: true }).fill(name)
  await page.getByLabel('Webcím', { exact: true }).fill(slug)
  await page.getByRole('button', { name: 'Mentés', exact: true }).click()

  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}

/** A webhely nézetről új (üres) oldalt hoz létre, és megnyitja a szerkesztőjét. */
export async function createPage(page: Page, title: string, slug: string): Promise<void> {
  await page.getByRole('link', { name: 'Új oldal' }).click()
  await page.getByLabel('Cím', { exact: true }).fill(title)
  await page.getByLabel('Webcím', { exact: true }).fill(slug)
  await page.getByRole('button', { name: 'Mentés', exact: true }).click()

  await page.getByRole('link', { name: title }).click()
  await expect(page.getByRole('heading', { name: 'Oldal szerkesztése' })).toBeVisible()
}

/** A szerkesztőben a "Hozzáadás" sávból új komponenst vesz fel. */
export async function addComponent(page: Page, label: 'Címsor' | 'Oszlopok' | 'Szöveg' | 'Gomb' | 'Kártyák' | 'Becsukható részek' | 'Elválasztó' | 'Térköz' | 'Értesítődoboz' | 'Idézet' | 'Statisztika' | 'Közösségi média' | 'Lábléc'): Promise<void> {
  const trigger = page.getByRole('button', { name: '+ Elem hozzáadása' })
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click()
  await page
    .getByRole('group', { name: 'Komponens hozzáadása' })
    .getByRole('button', { name: label, exact: true })
    .click()
}

/** Mentés a szerkesztőben, megvárva a "Mentve" állapotot. */
export async function savePage(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Mentés', exact: true }).click()
  await expect(page.getByText('Mentve', { exact: true })).toBeVisible()
}

/** Kiválaszt egy értéket az egyedi legördülő listából (a gombját a címkéjével kell megadni). */
export async function chooseOption(select: Locator, value: string): Promise<void> {
  // A lista azonosítóját a megnyitás előtt olvassuk: nyitva a lista címkéje is egyezik a mező címkéjével.
  const listId = await select.getAttribute('aria-controls')
  await select.click()
  await select.page().locator(`[id="${listId}"] [role="option"][data-value="${value}"]`).click()
}

/** Kinyitja a szerkesztő összecsukható oldalbeállításait (cím, webcím), ha zárva vannak. */
export async function openPageSettings(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: /Oldal beállításai/ })
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
}

/** Kinyitja az aktív komponens egy beállítási csoportját (pl. „Megjelenés”), ha zárva van. */
export async function openGroup(page: Page, name: string): Promise<void> {
  const toggle = page
    .locator('.component--active .settings-group__toggle')
    .filter({ hasText: new RegExp(`^${name}`) })
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
}
