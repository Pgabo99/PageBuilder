import { expect, test } from '@playwright/test'

import { addComponent, createPage, createWebsite, signUp, uniqueId } from './helpers'

test('húzófogantyú: ikon, húzással és gombbal átrendezés', async ({
  page,
}) => {
  const id = uniqueId()
  await signUp(page)
  await createWebsite(page, `Webhely ${id}`, `webhely-${id}`)
  await createPage(page, `Oldal ${id}`, `oldal-${id}`)
  await addComponent(page, 'Címsor')
  await addComponent(page, 'Szöveg')

  const cards = page.locator('.component')
  const titles = () => cards.locator('.component__toggle strong').allTextContents()
  await expect(cards).toHaveCount(2)
  await expect.poll(titles).toEqual(['Címsor', 'Szöveg'])

  // A fogantyú ikon, elnevezett és húzható.
  const handle = cards.first().getByRole('img', { name: 'Húzd az átrendezéshez' })
  await expect(handle.locator('svg')).toBeVisible()
  await expect(handle).toHaveAttribute('draggable', 'true')

  // Húzás közbeni állapot (szimulált eseményekkel): halvány elem és akcentussávos helykitöltő.
  await page.evaluate(() => {
    const list = document.querySelector('ul.list')!
    const dt = new DataTransfer()
    const first = document.querySelector('.component__handle')!
    first.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }))
    const last = [...list.querySelectorAll('[data-component-id]')].at(-1)!.getBoundingClientRect()
    list.dispatchEvent(
      new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: last.bottom - 2, clientX: last.left + 20 }),
    )
  })
  const placeholder = page.locator('.drop-placeholder')
  await expect(placeholder).toBeVisible()
  await expect(placeholder).toHaveText(/Ide kerül: Címsor/)
  await expect(placeholder).toHaveCSS('animation-name', /^placeholder-in/)
  await expect(placeholder).not.toHaveCSS('box-shadow', 'none')
  await expect(page.locator('.is-dragging')).toHaveCount(1)
  await page.evaluate(() => document.querySelector('ul.list')!.dispatchEvent(new DragEvent('dragend', { bubbles: true })))
  await expect(placeholder).toHaveCount(0)
  await expect(page.locator('.is-dragging')).toHaveCount(0)

  // Húzás: az első kártyát a második alá húzzuk.
  // (A beszúrási rést az egér függőleges helye adja: a másik kártya alsó felére ejtünk.)
  const box = (await cards.nth(1).boundingBox())!
  await handle.dragTo(cards.nth(1), { targetPosition: { x: 80, y: box.height - 6 } })
  await expect.poll(titles).toEqual(['Szöveg', 'Címsor'])
  await expect(page.locator('.drop-placeholder')).toHaveCount(0)

  // A billentyűzetes átrendezés a korábbiak szerint működik.
  await cards.first().getByRole('button', { name: 'Lejjebb' }).click()
  await expect.poll(titles).toEqual(['Címsor', 'Szöveg'])
})
