import { expect, it } from 'vitest'
import { areaTimes, openCards, orderRound, statsFor, suggest } from './learning'
import { answer, newSession } from './session'
import { card, review, round, seeded } from './testing'
import type { Id, Review, Round } from './types'

const SIZES = [5, 3, 12, 14, 3, 9, 11, 16, 4, 8, 12, 8, 13, 10, 3, 5, 6, 5, 11, 3, 6]

/** Always presses the main button: learn the suggestion, repeat what wobbled, go on. */
it.each([1, 2, 3])('learns all epochs evenly (seed %i)', (seed) => {
  const random = seeded(seed)
  const areas = SIZES.map((_, i) => ({ id: `e${i}`, position: i }))
  const cards = SIZES.flatMap((size, i) => Array.from({ length: size }, () => card({ epochId: `e${i}` })))
  const reviews: Review[] = []
  const rounds: Round[] = []
  const learned: Id[] = []
  let time = 0
  const knows = (id: Id) => {
    const mine = reviews.filter((r) => r.cardId === id)
    const last = mine.at(-1)
    return random() < (!last ? 0.3 : time - last.at < 20 ? 0.85 : Math.min(0.95, 0.4 + 0.12 * mine.length))
  }
  while (reviews.length < 900) {
    const s = suggest(areas, cards, rounds, reviews)!
    expect(s.started).toBe(false)
    const r = round(s.areaId, { completedAt: null, startedAt: time })
    rounds.push(r)
    const run = (kind: 'round' | 'repeat', queue: Id[]) => {
      let session = newSession({ id: `${kind}${time}`, kind, areaId: s.areaId, roundId: kind === 'round' ? r.id : null, queue })
      for (;;) {
        const id = session.queue[0]!
        const ok = knows(id)
        const a = answer(session, { finished: ok, clean: ok })
        reviews.push(review(id, { at: ++time, kind, roundId: session.roundId, finished: ok, firstGo: a.firstGo }))
        session = a.session
        if (a.end) return session.missed
      }
    }
    const stats = new Map(cards.map((c) => [c.id, statsFor(c, reviews.filter((x) => x.cardId === c.id))]))
    const missed = run('round', orderRound(openCards(s.areaId, cards, rounds, reviews), stats, random).map((c) => c.id))
    r.completedAt = time
    learned.push(s.areaId)
    if (missed.length) run('repeat', missed)
  }
  learned.slice(1).forEach((id, i) => expect(id).not.toBe(learned[i]))
  const times = areas.map((a) => areaTimes(a.id, rounds))
  expect(Math.max(...times) - Math.min(...times)).toBeLessThanOrEqual(1)
  expect(Math.min(...times)).toBeGreaterThanOrEqual(1)
})
