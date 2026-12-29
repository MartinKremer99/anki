import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { BAROCK, importCards, WORKS } from './helpers'

const PATHS = ['/', '/lernen', '/karte/neu', '/ueberblick', '/epoche/e-barock', '/suche', '/themen', '/thema/motif%3Aliebe', '/einstellungen', '/import']

test('no screen has a known accessibility fault', async ({ page }) => {
  await importCards(page, `${BAROCK}\n---\n${WORKS}`)
  await page.goto('/')
  await page.getByRole('main').getByRole('button', { name: 'Lernen', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Umdrehen' })).toBeVisible()
  const check = async (name: string) => {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
    expect(violations.map((v) => `${name}: ${v.id} ${v.nodes[0]?.html.slice(0, 160)}`)).toEqual([])
  }
  for (const path of PATHS) {
    await page.goto(path)
    await expect(page.locator('main').first()).toBeVisible()
    await check(path)
  }
  await page.goto('/lernen')
  await page.getByRole('button', { name: 'Umdrehen' }).click()
  await page.waitForTimeout(600)
  await check('turned card')
})
