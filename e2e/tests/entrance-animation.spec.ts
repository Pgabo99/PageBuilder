import { expect, test } from '@playwright/test'

import {
  addComponent,
  chooseOption,
  createPage,
  createWebsite,
  openGroup,
  savePage,
  signUp,
  uniqueId,
} from './helpers'

test('belépési animáció: beállítás, előnézet, publikált oldal és reduced-motion', async ({
  page,
}) => {
  const id = uniqueId()
  const slug = `webhely-${id}`
  const heading = `Animált címsor ${id}`

  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, slug)
  const websiteUrl = page.url()
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)
  await addComponent(page, 'Címsor')
  await page.getByLabel('Szöveg', { exact: true }).fill(heading)
  await addComponent(page, 'Szöveg')

  // A második (szöveg) komponens animáció nélkül marad; az elsőt animáljuk.
  await page.locator('.component__toggle').first().click()
  await openGroup(page, 'Animáció')
  await chooseOption(
    page.getByRole('combobox', { name: 'Belépési animáció (publikált oldalon)' }),
    'slide-up',
  )

  // Az előnézet a kijelölt elemen bemutatja az animációt.
  await expect(page.locator('.preview h2[data-animation="slide-up"]')).toHaveCount(1)
  await savePage(page)

  await page.goto(websiteUrl)
  await page.getByRole('button', { name: 'Publikálás', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Publikálva:' })).toBeVisible({
    timeout: 30_000,
  })

  // A publikált oldalon csak az animált komponens kap burkolót; nincs inline szkript.
  await page.goto(`/sites/${slug}/`)
  const animated = page.locator('.anim')
  await expect(animated).toHaveCount(1)
  await expect(animated.getByRole('heading', { name: heading })).toBeVisible()
  await expect(animated).toHaveClass(/anim--slide-up/)
  await expect(animated).toHaveCSS('animation-name', 'pb-slide-up')
  expect(await page.locator('script').count()).toBe(0)

  // Csökkentett mozgásnál nincs animáció.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(animated).toHaveCSS('animation-name', 'none')
})

test('görgetésre induló animáció: CSP, külső szkript, reduced-motion és JavaScript nélkül is látható', async ({
  page,
  browser,
}) => {
  const id = uniqueId()
  const slug = `webhely-${id}`
  const heading = `Görgetős címsor ${id}`

  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, slug)
  const websiteUrl = page.url()
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)
  for (let i = 0; i < 12; i++) await addComponent(page, 'Szöveg')
  await addComponent(page, 'Címsor')
  await page.getByLabel('Szöveg', { exact: true }).last().fill(heading)
  await openGroup(page, 'Animáció')
  await chooseOption(
    page.getByRole('combobox', { name: 'Belépési animáció (publikált oldalon)' }),
    'slide-up',
  )
  await chooseOption(page.getByRole('combobox', { name: 'Az animáció indítása' }), 'scroll')
  await savePage(page)

  await page.goto(websiteUrl)
  await page.getByRole('button', { name: 'Publikálás', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Publikálva:' })).toBeVisible({
    timeout: 30_000,
  })

  const url = `/sites/${slug}/`
  const problems: string[] = []
  const visit = async (p: typeof page) => {
    p.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
    await p.setViewportSize({ width: 800, height: 300 })
    return p.goto(url)
  }

  // Normál mód: a képernyőn kívüli elem rejtett, görgetésre egyszer megjelenik; külső, helyes MIME-típusú szkript.
  const response = await visit(page)
  expect(response!.headers()['content-security-policy']).toContain("script-src 'self'")
  expect(response!.headers()['content-security-policy']).not.toContain('unsafe-eval')
  const scripts = page.locator('script')
  await expect(scripts).toHaveCount(1)
  await expect(scripts).toHaveAttribute('src', `/sites/${slug}/scroll-reveal.js`)
  expect(await scripts.evaluate((el) => el.textContent)).toBe('')
  const script = await page.request.get(`/sites/${slug}/scroll-reveal.js`)
  expect(script.headers()['content-type']).toMatch(/javascript/)
  expect(script.headers()['x-content-type-options']).toBe('nosniff')

  const animated = page.locator('.anim--scroll')
  await expect(page.locator('html')).toHaveClass(/pb-reveal/)
  await expect(animated).toHaveCSS('opacity', '0')
  await animated.scrollIntoViewIfNeeded()
  await expect(animated).toHaveClass(/is-visible/)
  await expect(animated).toHaveCSS('opacity', '1')
  await expect(animated.getByRole('heading', { name: heading })).toBeVisible()
  // Egyszer fut le: visszagörgetve is látható marad.
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(animated).toHaveClass(/is-visible/)

  // Idegen origin szkriptjét és inline szkriptet a CSP tiltja.
  const blocked = await page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const seen: string[] = []
        document.addEventListener('securitypolicyviolation', (e) => seen.push(e.effectiveDirective))
        const external = document.createElement('script')
        external.src = 'https://example.com/x.js'
        document.head.append(external)
        const inline = document.createElement('script')
        inline.textContent = 'window.__pwned = true'
        document.head.append(inline)
        setTimeout(() => resolve(seen), 500)
      }),
  )
  expect(blocked.length).toBeGreaterThan(0)
  expect(await page.evaluate(() => (window as unknown as { __pwned?: boolean }).__pwned)).toBeUndefined()
  expect(problems.filter((p) => !p.includes('example.com') && !p.includes('Content Security Policy'))).toEqual([])

  // Csökkentett mozgás: a szkript nem rejt, az elem azonnal látható.
  const reduced = await browser.newContext({ reducedMotion: 'reduce' })
  const reducedPage = await reduced.newPage()
  await visit(reducedPage)
  await expect(reducedPage.locator('html')).not.toHaveClass(/pb-reveal/)
  await expect(reducedPage.locator('.anim--scroll')).toHaveCSS('opacity', '1')
  await reduced.close()

  // JavaScript nélkül minden látható.
  const noJs = await browser.newContext({ javaScriptEnabled: false })
  const noJsPage = await noJs.newPage()
  await visit(noJsPage)
  await expect(noJsPage.locator('.anim--scroll')).toHaveCSS('opacity', '1')
  await expect(noJsPage.getByRole('heading', { name: heading })).toBeVisible()
  await noJs.close()
})
