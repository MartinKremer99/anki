import { describe, expect, it } from 'vitest'
import { askFor, openingWords, parseCards } from './cardText'
import { card } from './testing'

const EPOCHS = ['Romantik', 'Aufklärung', 'Barock']
const VERSE = 'Und meine Seele spannte\nWeit ihre Flügel aus,\nFlog durch die stillen Lande,\nAls flöge sie nach Haus.'

describe('parseCards', () => {
  it('reads the examples from the design', () => {
    const { cards, problems } = parseCards(`Zitat: ${VERSE}
Woher: Eichendorff, Mondnacht (1837)
Passt zu: Sehnsucht, Natur
Epoche: Romantik
---
Werk: Lessing, Nathan der Weise (1779)
Wissen: Ringparabel: drei Ringe, drei Religionen
Echtheit zeigt sich allein im Handeln
Passt zu: Toleranz`, EPOCHS)
    expect(problems).toEqual([])
    expect(cards[0]).toMatchObject({ type: 'zitat', front: VERSE, work: 'Eichendorff, Mondnacht (1837)', motifs: ['Sehnsucht', 'Natur'], epoch: 'Romantik', byHeart: true })
    expect(cards[1]).toMatchObject({ type: 'werk', front: '', work: 'Lessing, Nathan der Weise (1779)', points: ['Ringparabel: drei Ringe, drei Religionen', 'Echtheit zeigt sich allein im Handeln'], motifs: ['Toleranz'], epoch: '' })
  })
  it('tells the epoch card from the epoch field', () => {
    const { cards } = parseCards('Epoche: Was wollte die Aufklärung?\nWissen: Belehren\nZu Epoche: Aufklärung\n---\nBegriff: Vanitas\nWissen: Alles vergeht\nEpoche: Barock\nHinweis: Jahr berichtigt.', EPOCHS)
    expect(cards[0]).toMatchObject({ type: 'epoche', front: 'Was wollte die Aufklärung?', epoch: 'Aufklärung' })
    expect(cards[1]).toMatchObject({ type: 'begriff', epoch: 'Barock', note: 'Jahr berichtigt.' })
  })
  it('survives pasted text with other spaces, tabs, line ends and quotation marks', () => {
    const { cards } = parseCards('Zitat:\u00a0„Was sag ich? wir\u00a0vergehn“\r\nWoher:\tGryphius, Menschliches Elende\r\nAuswendig: nein\r\n\r\n  ---  \r\nbegriff : Zäsur\r\nWISSEN: - Einschnitt im Vers\r\n• Beim Alexandriner in der Mitte', EPOCHS)
    expect(cards[0]).toMatchObject({ front: 'Was sag ich? wir vergehn', work: 'Gryphius, Menschliches Elende', byHeart: false })
    expect(cards[1]).toMatchObject({ front: 'Zäsur', points: ['Einschnitt im Vers', 'Beim Alexandriner in der Mitte'] })
  })
  it('keeps quotation marks inside a quotation', () => {
    const { cards } = parseCards('Zitat: Er sagte: „Nein.“ Dann ging er.\nWoher: X, Y', EPOCHS)
    expect(cards[0]!.front).toBe('Er sagte: „Nein.“ Dann ging er.')
  })
  it('makes a term card from text without labels', () => {
    expect(parseCards('Erlebte Rede\nDritte Person\nKeine Redeeinleitung', EPOCHS).cards[0]).toMatchObject({ type: 'begriff', front: 'Erlebte Rede', points: ['Dritte Person', 'Keine Redeeinleitung'] })
  })
  it('reports an unknown epoch and an empty card, but keeps the rest', () => {
    const { cards, problems } = parseCards('Begriff: A\nWissen: b\nEpoche: Barrock\n---\nWissen: ohne Anfang\n---\nBegriff: C\nWissen: d', EPOCHS)
    expect(cards.map((c) => c.front)).toEqual(['A', 'C'])
    expect(cards[0]!.epoch).toBe('')
    expect(problems).toEqual([{ block: 1, text: 'Die Epoche „Barrock“ gibt es nicht.' }, { block: 2, text: 'Hier fehlt die erste Zeile, zum Beispiel „Begriff: …“.' }])
  })
  it('reads a topic with its theses', () => {
    const { topics, cards } = parseCards('Thema: Das Individuum in der Literatur\nMotive: Individuum\nThese: Goethe, Werther | Scheitert an der Gesellschaft\nThese: Grass, Die Blechtrommel | Erzählt das Verschwiegene', EPOCHS)
    expect(cards).toEqual([])
    expect(topics).toEqual([{ title: 'Das Individuum in der Literatur', motifs: ['Individuum'], theses: [{ work: 'Goethe, Werther', text: 'Scheitert an der Gesellschaft' }, { work: 'Grass, Die Blechtrommel', text: 'Erzählt das Verschwiegene' }] }])
  })
})

it('gives the first words of a quotation', () => {
  expect(openingWords(VERSE)).toBe('Und meine Seele spannte …')
  expect(openingWords('Was sag ich? wir vergehn, wie Rauch von starken Winden.')).toBe('Was sag ich? …')
  expect(openingWords('Als Gregor Samsa eines Morgens aus unruhigen Träumen erwachte, fand er sich in seinem Bett zu einem ungeheueren Ungeziefer verwandelt.')).toBe('Als Gregor Samsa eines Morgens …')
  expect(openingWords('Gott ist tot')).toBe('Gott …')
})

describe('askFor', () => {
  it('names the number of points and respects her own question', () => {
    expect(askFor(card({ points: ['a', 'b', 'c'] }), 'main')).toBe('Was gehört dazu? Es sind drei Punkte.')
    expect(askFor(card({ points: ['a'] }), 'main')).toBe('Was bedeutet das?')
    expect(askFor(card({ type: 'werk', points: ['a', 'b'] }), 'main')).toBe('Was musst du sicher wissen? Es sind zwei Punkte.')
    expect(askFor(card({ type: 'werk', question: 'Was beweist die Ringparabel?', points: ['a', 'b'] }), 'main')).toBe('Was beweist die Ringparabel? Es sind zwei Punkte.')
    expect(askFor(card({ front: 'Woran erkennst du erlebte Rede?', points: ['a', 'b'] }), 'main')).toBe('Es sind zwei Punkte.')
    expect(askFor(card({ front: 'Was ist eine Zäsur?', points: ['a'] }), 'main')).toBe('')
  })
  it('asks a quotation in two ways', () => {
    const q = card({ type: 'zitat' })
    expect(askFor(q, 'main')).toBe('Woher stammt das, und wofür kannst du es im Aufsatz brauchen?')
    expect(askFor(q, 'wording')).toBe('Wie geht es weiter? Sprich es laut zu Ende.')
  })
})
