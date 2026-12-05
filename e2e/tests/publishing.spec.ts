import { expect, test } from '@playwright/test'

import { addComponent, createPage, createWebsite, openGroup, savePage, signUp, uniqueId } from './helpers'

test('publikálás: a publikált oldal tényleges tartalma elérhető, az állapot megmarad', async ({
  page,
}) => {
  const id = uniqueId()
  const slug = `webhely-${id}`
  const heading = `Publikált címsor ${id}`

  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, slug)
  const websiteUrl = page.url()
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)
  await addComponent(page, 'Címsor')
  await page.getByLabel('Szöveg', { exact: true }).fill(heading)
  await openGroup(page, 'Ikon')
  await page.getByRole('radio', { name: 'Csillag' }).check()
  await savePage(page)

  await page.goto(websiteUrl)
  await page.getByRole('button', { name: 'Publikálás', exact: true }).click()
  // A worker dolgozza fel a jobot: az állapotot Playwright-várakozás figyeli, fix idő nélkül.
  await expect(page.getByRole('status').filter({ hasText: 'Publikálva:' })).toBeVisible({
    timeout: 30_000,
  })

  await page.goto(`/sites/${slug}/`)
  await expect(page.getByRole('heading', { name: heading })).toBeVisible()
  // Az ikon a publikált oldalon is inline SVG-ként látszik (a CSP nem tiltja).
  await expect(page.getByRole('heading', { name: heading }).locator('svg.icon')).toBeVisible()

  await page.goto(websiteUrl)
  await expect(page.getByRole('status').filter({ hasText: 'Publikálva:' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Megnyitás az új lapon' })).toBeVisible()

  // A részletek alapból zártak, a kapcsolóval nyílnak, és mutatják a publikált címet.
  const toggle = page.getByRole('button', { name: 'Legutóbbi publikálás részletei' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.publish__details')).toContainText(`/sites/${slug}/`)

  // Megfigyelhetőség: a belső porton a sikeres publikálás számlálóban látszik; a nyilvános porton a végpont nem érhető el.
  const origin = new URL(page.url()).hostname
  const internal = await page.request.get(`http://${origin}:9102/metrics`)
  expect(internal.ok()).toBe(true)
  const body = await internal.text()
  expect(body).toMatch(/pagebuilder_publish_total\{status="succeeded"\} [1-9]/)
  expect(body).toContain('pagebuilder_queue_length ')
  const publicResponse = await page.request.get('/metrics')
  expect(await publicResponse.text()).not.toContain('pagebuilder_publish_total')
})
