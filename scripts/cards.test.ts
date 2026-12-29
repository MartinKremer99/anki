import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { askFor, parseCards, type Draft } from '../src/domain/cardText'
import { findWork, formatWork, parseWork } from '../src/domain/works'
import { EPOCHS } from '../src/data/seed'
import type { Work } from '../src/domain/types'

const DIR = new URL('../private/cards/', import.meta.url).pathname
const MOTIFS = 'Außenseiter, Erinnerung, Familie, Freiheit, Gefühl, Geschlechterrollen, Gesellschaft, Großstadt, Identität, Individuum, Krieg, Künstler, Liebe, Macht, Moral, Natur, Religion, Schuld, Sehnsucht, Sprache, Technik, Tod, Vernunft, Wirklichkeit'.split(', ')
const files = readdirSync(DIR).filter((f) => f.endsWith('.txt')).sort()
const parsed = files.map((f) => ({ file: f, ...parseCards(readFileSync(DIR + f, 'utf8'), EPOCHS.map((e) => e.name)) }))
const cards = parsed.flatMap((p) => p.cards.map((c) => ({ ...c, file: p.file })))
const name = (c: Draft) => (c.front || `${c.work}: ${c.question}`).split('\n')[0]!.slice(0, 70)

it('reads every file without problems', () => {
  expect(parsed.flatMap((p) => p.problems.map((x) => `${p.file} ${x.block}: ${x.text}`))).toEqual([])
})

it('keeps to the rules for cards', () => {
  const faults = cards.flatMap((c) => [
    c.points.length > 5 && 'more than five points',
    c.points.some((p) => p.length > 95) && `long point: ${c.points.find((p) => p.length > 95)}`,
    c.type !== 'zitat' && !c.points.length && 'no answer',
    c.type === 'zitat' && !c.work && 'quotation without source',
    c.type === 'werk' && !c.question.endsWith('?') && 'work without question',
    c.motifs.filter((m) => !MOTIFS.includes(m)).map((m) => `unknown motif ${m}`).join(),
    /[→&]|S&D|\bFR\b/.test([c.front, ...c.points, c.observation].join(' ')) && 'abbreviation or arrow',
    /"/.test([c.front, ...c.points, c.observation, c.question].join(' ')) && 'straight quotation mark',
  ].filter(Boolean).map((f) => `${c.file.slice(0, 1)} ${name(c)}: ${f}`))
  expect(faults).toEqual([])
})

it('has no card twice', () => {
  const keys = cards.map((c) => `${c.type}|${c.front}|${c.question}|${c.work}`.toLowerCase())
  expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([])
})

it('names each work the same way everywhere', () => {
  const works: Work[] = []
  const add = (text: string) => {
    const known = findWork(text, works)
    if (!known) works.push({ ...parseWork(text), id: String(works.length), epochId: null, createdAt: 0, updatedAt: 0, deletedAt: null })
    else if (parseWork(text).year && known.year && parseWork(text).year !== known.year) return `${formatWork(known)} and ${text}`
    return ''
  }
  const yearConflicts = cards.filter((c) => c.work).map((c) => add(c.work)).filter(Boolean)
  const missing = parsed.flatMap((p) => p.topics.flatMap((t) => t.theses)).filter((t) => !findWork(t.work, works)).map((t) => t.work)
  const words = (t: string) => new Set(t.toLowerCase().match(/[a-zäöüß]{5,}/g) ?? [])
  const similar = works.flatMap((a, i) => works.slice(i + 1).filter((b) => a.author === b.author && [...words(a.title)].some((w) => words(b.title).has(w))).map((b) => `${formatWork(a)} ~ ${formatWork(b)}`))
  console.log(`${cards.length} cards, ${cards.filter((c) => c.note).length} with corrections, ${works.length} works\n${EPOCHS.map((e) => `${e.name} ${cards.filter((c) => c.epoch === e.name).length}`).join(', ')}, Grundbegriffe ${cards.filter((c) => !c.epoch).length}\nMotifs with works: ${MOTIFS.map((m) => `${m} ${new Set(cards.filter((c) => c.work && c.motifs.includes(m)).map((c) => findWork(c.work, works)?.id)).size}`).join(', ')}\nSimilar titles: ${similar.join('; ')}`)
  expect({ yearConflicts, missing }).toEqual({ yearConflicts: [], missing: [] })
})

it('asks something sensible on every card', () => {
  expect(cards.filter((c) => !askFor(c, 'main') && !c.front.endsWith('?')).map(name)).toEqual([])
})
