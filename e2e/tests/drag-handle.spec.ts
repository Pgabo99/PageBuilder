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
