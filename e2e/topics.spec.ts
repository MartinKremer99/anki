import { expect, test } from '@playwright/test'
import { importCards, WORKS } from './helpers'

test('plans an essay, compares it with the cards and rates it', async ({ page }) => {
  await importCards(page, WORKS)
  await page.goto('/themen')
  await expect(page.getByRole('listitem')).toHaveCount(2)
  await page.getByRole('button', { name: /Außenseiter/ }).click()
  await page.getByPlaceholder('Erstes Beispiel').fill('verwand')
  await page.getByRole('button', { name: 'Kafka, Die Verwandlung (1915)' }).click()
  await page.getByPlaceholder('Was beweist es?').first().fill('Fremd in der eigenen Familie')
  await page.reload()
  await expect(page.getByPlaceholder('Was beweist es?').first()).toHaveValue('Fremd in der eigenen Familie')
  await page.getByRole('button', { name: 'Mit meinen Karten vergleichen' }).click()
  await expect(page.getByRole('region', { name: 'Dein Plan' })).toContainText('Kafka, Die Verwandlung: Fremd in der eigenen Familie')
  await expect(page.getByText('Scheitert an der Gesellschaft')).toBeVisible()
  await page.getByRole('button', { name: 'Gut' }).click()
  await expect(page.getByRole('listitem').first()).toContainText('Liebe')
  await expect(page.getByRole('listitem').last()).toContainText('1× geübt, zuletzt gut')

  await page.getByRole('button', { name: /Liebe/ }).click()
  await page.getByRole('button', { name: 'Mit meinen Karten vergleichen' }).click()
  await page.getByRole('button', { name: 'Holprig' }).click()
  await expect(page.getByRole('listitem').first()).toContainText('zuletzt holprig')

  await page.getByRole('button', { name: /Außenseiter/ }).click()
  await page.getByRole('button', { name: 'Letzter Plan' }).click()
  await expect(page.getByPlaceholder('Erstes Beispiel')).toHaveValue('Kafka, Die Verwandlung')
  await page.getByRole('button', { name: 'Mit meinen Karten vergleichen' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Expressionismus' })).toContainText('Fremd in der eigenen Familie')
})

test('adds a topic of her own', async ({ page }) => {
  await importCards(page, WORKS)
  await page.goto('/themen')
  await page.getByRole('button', { name: 'Eigenes Thema' }).click()
  await page.getByLabel('Thema').fill('Liebe gegen die Gesellschaft')
  await page.getByRole('button', { name: 'Liebe', exact: true }).click()
  await page.getByRole('button', { name: 'Thema üben' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Liebe gegen die Gesellschaft')
  await page.getByRole('button', { name: 'Mit meinen Karten vergleichen' }).click()
  await expect(page.getByText('Fontane, Effi Briest')).toBeVisible()
})
