import { describe, expect, it } from 'vitest'
import { areaTimes, isAskable, openCards, orderMixed, orderRound, statsFor, suggest } from './learning'
import { at, card, review, round, seeded } from './testing'
import type { Card, CardStats } from './types'

const stat = (p: Partial<CardStats> = {}): CardStats => ({ count: 0, status: 'neu', lastAt: 0, nextQuestion: 'main', ...p })

describe('isAskable', () => {
  it('needs a quotation plus a work or an observation', () => {
    expect(isAskable(card({ type: 'zitat', front: 'Edel sei der Mensch', points: [], workId: 'w' }))).toBe(true)
    expect(isAskable(card({ type: 'zitat', front: 'Edel sei der Mensch', points: [], observation: 'Humanität' }))).toBe(true)
    expect(isAskable(card({ type: 'zitat', front: 'Edel sei der Mensch', points: [] }))).toBe(false)
  })
  it('needs at least one point for the other types', () => {
    expect(isAskable(card({ points: [] }))).toBe(false)
    expect(isAskable(card({ points: ['  '] }))).toBe(false)
    expect(isAskable(card({ type: 'werk', front: '', workId: 'w', points: ['Ringparabel'] }))).toBe(true)
    expect(isAskable(card({ type: 'werk', front: '', workId: null, points: ['Ringparabel'] }))).toBe(false)
  })
})

describe('statsFor', () => {
  const c = card()
  const status = (...r: Parameters<typeof review>[1][]) => statsFor(c, r.map((p) => review(c.id, p))).status

  it('starts as new and shows unfinished cards', () => {
    expect(statsFor(c, [])).toMatchObject({ count: 0, status: 'neu' })
    expect(statsFor(card({ points: [] }), []).status).toBe('unfertig')
  })
  it('sits after two good answers with a night between them', () => {
    expect(status({ at: at(0, 18) }, { at: at(1, 18) })).toBe('sitzt')
  })
  it('never gets worse by learning more on the same evening', () => {
    expect(status({ at: at(0, 18) }, { at: at(1, 18) }, { at: at(1, 19) })).toBe('sitzt')
  })
  it('does not take ten to midnight and ten past as two days', () => {
    expect(status({ at: at(0, 23.8) }, { at: at(1, 0.2) })).toBe('wackelt')
    expect(status({ at: at(0, 18) }, { at: at(0, 19) }, { at: at(0, 20) })).toBe('wackelt')
  })
  it('wobbles after a miss, and a card that was only missed is not new', () => {
    expect(status({ at: at(0, 18) }, { at: at(1, 18) }, { at: at(2, 18), finished: false, firstGo: false })).toBe('wackelt')
    expect(status({ at: 1, finished: false, firstGo: false })).toBe('wackelt')
    expect(status({ at: at(0, 18) }, { at: at(1, 18), firstGo: false })).toBe('wackelt')
  })
  it('counts finished answers, but not repeats, misses or undone answers', () => {
    const r = [
      review(c.id, { at: 1 }), review(c.id, { at: 2, kind: 'mixed' }), review(c.id, { at: 3, kind: 'repeat' }),
      review(c.id, { at: 4, finished: false, firstGo: false }), review(c.id, { at: 5, undone: true }),
    ]
    expect(statsFor(c, r).count).toBe(2)
  })
  it('works with reviews in any order', () => {
    const a = review(c.id, { at: at(0, 18), finished: false, firstGo: false })
    const b = review(c.id, { at: at(1, 18) })
    const d = review(c.id, { at: at(2, 18) })
    expect(statsFor(c, [d, a, b])).toEqual(statsFor(c, [a, b, d]))
    expect(statsFor(c, [d, a, b]).status).toBe('sitzt')
  })
  it('alternates between source and wording, and repeats a missed question', () => {
    const q = card({ type: 'zitat', front: 'Was sag ich? wir vergehn', points: [], workId: 'w', byHeart: true })
    const next = (...r: Parameters<typeof review>[1][]) => statsFor(q, r.map((p) => review(q.id, p))).nextQuestion
    expect(next()).toBe('main')
    expect(next({ at: 1 })).toBe('wording')
    expect(next({ at: 1 }, { at: 2, question: 'wording' })).toBe('main')
    expect(next({ at: 1 }, { at: 2, question: 'wording', finished: false, firstGo: false })).toBe('wording')
    expect(next({ at: 1 }, { at: 2, question: 'wording', finished: false, firstGo: false }, { at: 3, question: 'wording', firstGo: false })).toBe('wording')
    expect(statsFor({ ...q, byHeart: false }, [review(q.id, { at: 1 })]).nextQuestion).toBe('main')
  })
})

describe('areas and rounds', () => {
  it('keeps the counter whatever happens to the cards', () => {
    const rounds = [round('barock'), round('barock'), round('barock'), round('barock', { completedAt: null }), round('klassik')]
    expect(areaTimes('barock', rounds)).toBe(3)
    expect(areaTimes('barock', [...rounds, round('barock', { deletedAt: 5 })])).toBe(3)
  })
  it('lets new cards join and moved, deleted or unfinished cards leave an open round', () => {
    const open = round('barock', { id: 'r4', completedAt: null })
    const [a, b, added] = [card(), card(), card()]
    const cards = [a, b, added, card({ deletedAt: 1 }), card({ epochId: 'klassik' }), card({ points: [] })]
    const reviews = [review(a.id, { roundId: 'r4' }), review(b.id, { roundId: 'r4', finished: false, firstGo: false })]
    expect(openCards('barock', cards, [open], reviews).map((c) => c.id)).toEqual([b.id, added.id])
  })
  it('offers all cards when no round is open', () => {
    const cards = [card(), card()]
    const done = round('barock', { id: 'r1' })
    expect(openCards('barock', cards, [done], [review(cards[0]!.id, { roundId: 'r1' })])).toHaveLength(2)
  })
  it('collects cards without an epoch in the basics', () => {
    expect(openCards('basics', [card({ epochId: null }), card()], [], [])).toHaveLength(1)
  })
})

describe('order', () => {
  const ids = (c: Card[]) => c.map((x) => x.id)
  it('puts the least learned first, then the wobbly, then the longest unseen', () => {
    const [a, b, c, d] = [card({ id: 'a' }), card({ id: 'b' }), card({ id: 'c' }), card({ id: 'd' })]
    const stats = new Map([
      ['a', stat({ count: 2, status: 'sitzt', lastAt: 5 })], ['b', stat({ count: 2, status: 'wackelt', lastAt: 9 })],
      ['c', stat({ count: 1, status: 'sitzt', lastAt: 9 })], ['d', stat({ count: 2, status: 'sitzt', lastAt: 1 })],
    ])
    expect(ids(orderRound([a, b, c, d], stats, seeded(1)))).toEqual(['c', 'b', 'd', 'a'])
  })
  it('mixes at most every third new card in while seen cards remain', () => {
    const seen = Array.from({ length: 8 }, (_, i) => card({ id: `s${i}` }))
    const fresh = Array.from({ length: 6 }, (_, i) => card({ id: `n${i}` }))
    const stats = new Map([...seen.map((c, i) => [c.id, stat({ count: 5, status: 'sitzt', lastAt: 10 - i })] as const), ...fresh.map((c) => [c.id, stat()] as const)])
    const out = ids(orderMixed([...fresh, ...seen], stats, seeded(1)))
    expect(out).toHaveLength(14)
    expect(out.filter((x) => x.startsWith('s'))).toEqual(['s7', 's6', 's5', 's4', 's3', 's2', 's1', 's0'])
    const lastSeen = out.lastIndexOf('s0')
    for (let i = 0; i + 2 <= lastSeen; i++) expect(out.slice(i, i + 3).filter((x) => x.startsWith('n')).length).toBeLessThanOrEqual(1)
  })
})

describe('suggest', () => {
  const areas = [{ id: 'barock', position: 1 }, { id: 'klassik', position: 2 }, { id: 'romantik', position: 3 }]
  const cards = [card(), card(), card({ epochId: 'klassik' }), card({ epochId: 'romantik', points: [] })]

  it('continues a round she has begun, the latest first', () => {
    const rounds = [round('klassik'), round('klassik', { id: 'k2', completedAt: null, startedAt: 9 })]
    const reviews = [review(cards[2]!.id, { roundId: 'k2', finished: false, firstGo: false, at: 9 })]
    expect(suggest(areas, cards, rounds, reviews)).toEqual({ areaId: 'klassik', times: 1, started: true, left: 1, total: 1 })
  })
  it('otherwise takes the least learned area, the earlier one when equal', () => {
    expect(suggest(areas, cards, [], [])).toEqual({ areaId: 'barock', times: 0, started: false, left: 2, total: 2 })
    expect(suggest(areas, cards, [round('barock')], [])?.areaId).toBe('klassik')
  })
  it('skips areas without askable cards and says nothing without cards', () => {
    expect(suggest(areas, [cards[3]!], [], [])).toBeNull()
    expect(suggest([], [], [], [])).toBeNull()
    expect(suggest(areas, cards, [round('barock'), round('klassik')], [])?.areaId).toBe('barock')
  })
  it('is not moved by mixed learning or repeats', () => {
    const reviews = [review(cards[2]!.id, { kind: 'mixed', at: 99 }), review(cards[2]!.id, { kind: 'repeat', at: 99 })]
    expect(suggest(areas, cards, [], reviews)).toMatchObject({ areaId: 'barock', started: false })
  })
})
