import { expect, test } from '@playwright/test'
import { BAROCK, importCards, WORKS } from './helpers'

const PATHS = ['/', '/lernen', '/karte/neu', '/ueberblick', '/epoche/e-barock', '/suche', '/themen', '/thema/motif%3Aliebe', '/einstellungen', '/import']

for (const [width, height] of [[320, 568], [375, 667], [820, 1180]] as const) {
  test(`nothing runs off the edge at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await importCards(page, `${BAROCK}\n---\n${WORKS}\n---\nBegriff: Donaudampfschifffahrtsgesellschaftskapitän und Verantwortungsbewusstsein\nWissen: Ein langes Wort\nEpoche: Barock`)
    await page.goto('/')
    await page.getByRole('main').getByRole('button', { name: 'Lernen', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Umdrehen' })).toBeVisible()
    const faults: string[] = []
    for (const path of PATHS) {
      await page.goto(path)
      await expect(page.locator('main h1, main h2').first()).toBeVisible()
      faults.push(...await page.evaluate((name) => {
        const scrolls = (el: Element): boolean => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1 && p.matches('[role=group], .overflow-x-auto')) return true; return false }
        const out = [...document.querySelectorAll('button, input, textarea, h1, h2, p')].filter((el) => {
          const r = el.getBoundingClientRect()
          return r.width > 0 && !el.closest('.sr-only, [aria-hidden=true]') && (r.right > innerWidth + 1 || r.left < -1) && !scrolls(el)
        }).map((el) => `${name}: ${el.tagName} "${(el.textContent || el.getAttribute('aria-label') || '').slice(0, 40)}"`)
        if (document.documentElement.scrollWidth > innerWidth) out.push(`${name}: page scrolls sideways`)
        const small = [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5) }).map((b) => `${name}: small button "${b.textContent}" ${Math.round(b.getBoundingClientRect().width)}×${Math.round(b.getBoundingClientRect().height)}`)
        const cut = [...document.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map((b) => `${name}: text cut in "${b.textContent?.slice(0, 40)}"`)
        // One word on a button must not be broken in the middle.
        const broken = [...document.querySelectorAll('button')].filter((b) => !/[\s-]/.test(b.textContent!.trim()) && b.children.length === 0 && b.firstChild && (() => { const r = document.createRange(); r.selectNodeContents(b); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1 })()).map((b) => `${name}: word broken in "${b.textContent}"`)
        return [...out, ...small, ...cut, ...broken]
      }, path))
    }
    expect(faults).toEqual([])
  })
}

test('the strip behind the clock has the colour of the page', async ({ page }) => {
  await importCards(page, BAROCK)
  const colours = () => page.evaluate(() => [document.documentElement, document.querySelector('main')!].map((el) => getComputedStyle(el).backgroundColor))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Lernen', exact: true })).toBeVisible()
  const [strip, start] = await colours()
  expect(strip).toBe(start)
  await page.getByRole('button', { name: 'Lernen', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Umdrehen' })).toBeVisible()
  const [stripLearning, card] = await colours()
  expect(stripLearning).toBe(card)
  expect(stripLearning).not.toBe(strip)
})
