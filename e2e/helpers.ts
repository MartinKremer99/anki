import { expect, type Page } from '@playwright/test'

export const BAROCK = `Epoche: Welche Leitmotive prägen den Barock?
Wissen: Vanitas: alles Irdische vergeht
Memento mori: Gedenke des Todes
Carpe diem: Nutze den Tag
Zu Epoche: Barock
---
Begriff: Alexandriner
Wissen: Sechshebiger Jambus mit Mittelzäsur
Epoche: Barock
---
Zitat: Was sag ich? wir vergehn, wie Rauch von starken Winden.
Woher: Gryphius, Menschliches Elende (1637)
Passt zu: Tod
Epoche: Barock`

export const WORKS = `Werk: Goethe, Die Leiden des jungen Werther (1774)
Wissen: Scheitert an der Gesellschaft
Passt zu: Außenseiter, Liebe
Epoche: Sturm und Drang
---
Werk: Kafka, Die Verwandlung (1915)
Wissen: Die Familie macht ihn zum Fremden
Passt zu: Außenseiter
Epoche: Expressionismus
---
Werk: Fontane, Effi Briest (1895)
Frage: Woran scheitert Effi?
Wissen: An der Ehre
An der Ehe
Passt zu: Liebe
Epoche: Realismus`

/** Reads cards in through the import screen, as she would. */
export async function importCards(page: Page, text: string) {
  await page.goto('/import')
  await page.getByLabel('Karten als Text').fill(text)
  await page.getByRole('button', { name: /speichern$/ }).click()
  await expect(page).toHaveURL(/ueberblick/)
}

/** Answers the card on screen. */
export async function answer(page: Page, how: 'gewusst' | 'nochmal') {
  await page.getByRole('button', { name: 'Umdrehen' }).click()
  const listed = page.getByRole('button', { name: 'Alles gewusst' })
  await expect(listed.or(page.getByRole('button', { name: 'Gewusst', exact: true }))).toBeVisible()
  if (await listed.isVisible()) await (how === 'gewusst' ? listed : page.getByRole('button', { name: /^0 von/ })).click()
  else await page.getByRole('button', { name: how === 'gewusst' ? 'Gewusst' : 'Noch einmal', exact: true }).click()
}

export async function learnAll(page: Page, misses = 0) {
  await expect(page.getByRole('button', { name: 'Umdrehen' })).toBeVisible()
  for (let i = 0; i < 60; i++) {
    await expect(page.getByRole('button', { name: 'Umdrehen' }).or(page.getByRole('button', { name: 'Überblick', exact: true }))).toBeVisible()
    if (!(await page.getByRole('button', { name: 'Umdrehen' }).isVisible())) return
    const before = await page.locator('main').innerText()
    await answer(page, i < misses ? 'nochmal' : 'gewusst')
    await expect.poll(() => page.locator('main').innerText()).not.toBe(before)
  }
}
