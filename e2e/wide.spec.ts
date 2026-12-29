import { expect, test } from '@playwright/test'
import { BAROCK, importCards } from './helpers'

test('question and answer lie side by side, and the keyboard works', async ({ page }) => {
  await importCards(page, BAROCK)
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: 'Übersicht' })).toBeVisible()
  await page.getByRole('main').getByRole('button', { name: 'Lernen', exact: true }).click()
  await expect(page.getByRole('navigation', { name: 'Übersicht' })).toHaveCount(0)
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(`${i + 1} von 3`, { exact: true })).toBeVisible()
    await page.keyboard.press('Space')
    const question = (await page.locator('section[aria-label=Frage]').boundingBox())!
    const reply = (await page.locator('section[aria-label=Antwort]').boundingBox())!
    expect(reply.x).toBeGreaterThan(question.x + question.width)
    if (await page.getByRole('button', { name: 'Alles gewusst' }).isVisible()) {
      await page.keyboard.press('2')
      await expect(page.getByRole('button', { name: /^1 von 3/ })).toBeVisible()
      await page.keyboard.press('a')
    } else await page.keyboard.press('2')
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/1×\s*Barock gelernt/)
})

test('keys stay normal text while writing a card, and the shortcut saves', async ({ page }) => {
  await page.goto('/karte/neu?epoche=e-barock')
  const field = page.getByLabel('Zitat', { exact: true })
  await field.click()
  await page.keyboard.type('1 2 a')
  await expect(field).toHaveValue('1 2 a')
  await page.getByLabel('Woher').fill('Goethe, Faust')
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(page.getByRole('button', { name: '1 gespeichert, nächste Karte' })).toBeVisible()
  await expect(field).toHaveValue('')
})

test('turning the iPad keeps pasted text', async ({ page }) => {
  await page.goto('/import')
  await page.getByLabel('Karten als Text').fill(BAROCK)
  await page.setViewportSize({ width: 820, height: 1180 })
  await expect(page.getByRole('navigation', { name: 'Übersicht' })).toHaveCount(0)
  await expect(page.getByLabel('Karten als Text')).toHaveValue(BAROCK)
})
