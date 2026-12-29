import { expect, test } from '@playwright/test'
import { BAROCK, importCards, learnAll } from './helpers'

test.describe('installing', () => {
  test.use({ storageState: { cookies: [], origins: [] } })
  test('explains the home screen once and can be put off', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Auf den Home-Bildschirm' })).toBeVisible()
    await page.getByRole('button', { name: 'Später' }).click()
    await expect(page.getByRole('heading', { name: 'Deine erste Karte' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Deine erste Karte' })).toBeVisible()
  })
})

test('opens and learns without internet', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright cannot switch WebKit offline with a service worker')
  await importCards(page, BAROCK)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await context.setOffline(true)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Neu\s*Barock/)
  await page.getByRole('main').getByRole('button', { name: 'Lernen', exact: true }).click()
  await learnAll(page)
  await page.reload()
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/1×\s*Barock gelernt/)
const fonts = await page.evaluate(() => Promise.all(['16px "Archivo Variable"', '16px "Literata Variable"'].map(async (f) => (await document.fonts.load(f, 'Größe')).every((x) => x.status === 'loaded') && document.fonts.check(f, 'Größe'))))
  expect(fonts).toEqual([true, true])
})

test('says what is wrong when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => { for (const name of ['indexedDB', 'webkitIndexedDB']) Object.defineProperty(window, name, { value: undefined }) })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Da ist etwas schiefgegangen' })).toBeVisible()
})
