import { expect, test } from '@playwright/test'
import { BAROCK, importCards, WORKS } from './helpers'

test('shows corrections before importing and leaves out what she does not want', async ({ page }) => {
  await page.goto('/import')
  await page.getByLabel('Karten als Text').fill(`${BAROCK}\nHinweis: Das Jahr stand falsch in den Notizen.`)
  await expect(page.getByText('Das Jahr stand falsch in den Notizen.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Weglassen' }).first().click()
  await page.getByRole('button', { name: '2 Karten speichern' }).click()
  await expect(page.getByText('2 Karten gespeichert')).toBeVisible()
  await expect(page.getByText('2 Karten gespeichert')).toBeHidden({ timeout: 5000 })
  await page.goto('/suche')
  await page.getByRole('searchbox').fill('rauch')
  await expect(page.getByRole('heading', { name: '1 Karte' })).toBeVisible()
})

test('deletes a card and takes it back', async ({ page }) => {
  await importCards(page, BAROCK)
  await page.goto('/epoche/e-barock')
  await page.getByRole('button', { name: /Alexandriner/ }).click()
  await page.getByRole('button', { name: 'Karte löschen' }).click()
  await expect(page.getByRole('button', { name: /Alexandriner/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(page.getByRole('button', { name: /Alexandriner/ })).toBeVisible()
})

test('merges two works', async ({ page }) => {
  await importCards(page, `${WORKS}\n---\nWerk: Werther\nWissen: Briefroman\nEpoche: Sturm und Drang`)
  await page.goto('/suche')
  await page.getByRole('searchbox').fill('werther')
  await page.getByRole('button', { name: /^Werther/ }).first().click()
  await page.getByRole('button', { name: 'Mit anderem Werk zusammenlegen' }).click()
  await page.getByRole('button', { name: /Goethe, Die Leiden/ }).click()
  await expect(page.getByRole('heading', { name: '2 Karten' })).toBeVisible()
  await expect(page.getByLabel('Autor')).toHaveValue('Goethe')
})

test('removing an epoch keeps its cards', async ({ page }) => {
  await importCards(page, BAROCK)
  await page.goto('/einstellungen')
  await page.getByRole('button', { name: 'Bearbeiten' }).click()
  const row = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Barock nach oben' }) })
  await row.getByRole('button', { name: 'Entfernen' }).click()
  await row.getByRole('button', { name: 'Wirklich entfernen' }).click()
  await expect(row).toHaveCount(0)
  await page.goto('/epoche/basics')
  await expect(page.getByRole('button', { name: /Alexandriner/ })).toBeVisible()
})

test('saves everything to a file and reads it into an empty app', async ({ page, browser, baseURL }) => {
  await importCards(page, BAROCK)
  await page.goto('/einstellungen')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Sichern' }).click()])
  const path = await download.path()
  const other = await (await browser.newContext({ baseURL })).newPage()
  await other.goto('/einstellungen')
  await other.getByLabel('Sicherung wählen').setInputFiles(path)
  await expect(other.getByText('Sicherung eingelesen')).toBeVisible()
  await other.goto('/epoche/e-barock')
  await expect(other.getByRole('button', { name: /Alexandriner/ })).toBeVisible()
})
