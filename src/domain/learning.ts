import { alive, BASICS, type Card, type CardStats, type Epoch, type Id, type Question, type Review, type Round, type Status, type Work } from './types'

/** A night should lie between two good answers before a card counts as known. */
export const NIGHT = 8 * 3_600_000
/** In mixed learning at most every third card is new. */
const NEW_EVERY = 3

const filled = (text: string) => text.trim() !== ''

export const isAskable = (card: Card): boolean =>
  card.type === 'zitat'
    ? filled(card.front) && (card.workId !== null || filled(card.observation))
    : card.points.some(filled) && (filled(card.front) || card.workId !== null)

/** Cards of an epoch that no longer exists belong to the basics, so none can get lost. */
export function withKnownEpochs(cards: Card[], epochs: Epoch[]): Card[] {
  const known = new Set(alive(epochs).map((e) => e.id))
  return cards.map((c) => (c.epochId === null || known.has(c.epochId) ? c : { ...c, epochId: null }))
}

/** Follows merged works, so a card never points to one that is gone. */
export function withKnownWorks<T extends { workId: Id | null }>(rows: T[], works: Work[]): T[] {
  const moved = new Map(works.filter((w) => w.deletedAt !== null && w.mergedInto).map((w) => [w.id, w.mergedInto!]))
  if (moved.size === 0) return rows
  return rows.map((row) => {
    let id = row.workId
    for (let i = 0; id !== null && moved.has(id) && i < 20; i++) id = moved.get(id)!
    return id === row.workId ? row : { ...row, workId: id }
  })
}

export const areaOf = (card: Card): Id => card.epochId ?? BASICS

const counted = (reviews: Review[]) => reviews.filter((r) => !r.undone && r.deletedAt === null)

export function statsFor(card: Card, reviews: Review[]): CardStats {
  const mine = counted(reviews).sort((a, b) => a.at - b.at)
  const last = mine.at(-1)
  return {
    count: mine.filter((r) => r.finished && r.kind !== 'repeat').length,
    status: statusOf(card, mine),
    lastAt: last?.at ?? 0,
    nextQuestion: questionAfter(card, last),
  }
}

function statusOf(card: Card, sorted: Review[]): Status {
  if (!isAskable(card)) return 'unfertig'
  if (sorted.length === 0) return 'neu'
  let first: Review | undefined
  for (const r of sorted) first = r.firstGo ? (first ?? r) : undefined
  return first && sorted.at(-1)!.at - first.at >= NIGHT ? 'sitzt' : 'wackelt'
}

function questionAfter(card: Card, last: Review | undefined): Question {
  if (card.type !== 'zitat' || !card.byHeart || !last) return 'main'
  if (!last.firstGo) return last.question
  return last.question === 'main' ? 'wording' : 'main'
}

export function allStats(cards: Card[], reviews: Review[]): Map<Id, CardStats> {
  const byCard = new Map<Id, Review[]>()
  for (const r of reviews) {
    const list = byCard.get(r.cardId)
    if (list) list.push(r)
    else byCard.set(r.cardId, [r])
  }
  return new Map(cards.map((c) => [c.id, statsFor(c, byCard.get(c.id) ?? [])]))
}

/** Completed rounds are saved and never recalculated, so the counter can't change by itself. */
export const areaTimes = (areaId: Id, rounds: Round[]): number =>
  alive(rounds).filter((r) => r.areaId === areaId && r.completedAt !== null).length

/** Usually one. Two devices can each have begun one while offline; then they count together. Oldest first. */
export const openRounds = (areaId: Id, rounds: Round[]): Round[] =>
  alive(rounds).filter((r) => r.areaId === areaId && r.completedAt === null).sort((a, b) => a.startedAt - b.startedAt)

export const askableIn = (areaId: Id, cards: Card[]): Card[] =>
  alive(cards).filter((c) => areaOf(c) === areaId && isAskable(c))

export const answersIn = (open: Round[], reviews: Review[]): Review[] => {
  const ids = new Set(open.map((r) => r.id))
  return counted(reviews).filter((r) => r.roundId !== null && ids.has(r.roundId)).sort((a, b) => a.at - b.at)
}

/** The cards still to be finished in the open round, or all cards when none is open. */
export function openCards(areaId: Id, cards: Card[], rounds: Round[], reviews: Review[]): Card[] {
  const done = new Set(answersIn(openRounds(areaId, rounds), reviews).filter((r) => r.finished).map((r) => r.cardId))
  return askableIn(areaId, cards).filter((c) => !done.has(c.id))
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** What has been learned least comes first, then what wobbles, then what wasn't seen for longest. */
export function orderRound(cards: Card[], stats: Map<Id, CardStats>, random: () => number = Math.random): Card[] {
  const of = (c: Card) => stats.get(c.id)!
  const solid = (c: Card) => (of(c).status === 'sitzt' ? 1 : 0)
  return shuffled(cards, random).sort((a, b) => of(a).count - of(b).count || solid(a) - solid(b) || of(a).lastAt - of(b).lastAt)
}

export function orderMixed(cards: Card[], stats: Map<Id, CardStats>, random: () => number = Math.random): Card[] {
  const isNew = (c: Card) => stats.get(c.id)!.status === 'neu'
  const mixed = shuffled(cards, random)
  const fresh = mixed.filter(isNew)
  const seen = mixed.filter((c) => !isNew(c)).sort((a, b) => stats.get(a.id)!.lastAt - stats.get(b.id)!.lastAt)
  const out: Card[] = []
  while (seen.length && fresh.length) out.push(...seen.splice(0, NEW_EVERY - 1), fresh.shift()!)
  return [...out, ...seen, ...fresh]
}

export interface Suggestion {
  areaId: Id
  times: number
  started: boolean
  left: number
  total: number
}

export function suggest(areas: { id: Id; position: number }[], cards: Card[], rounds: Round[], reviews: Review[]): Suggestion | null {
  const options = areas.flatMap((area) => {
    const total = askableIn(area.id, cards).length
    const left = openCards(area.id, cards, rounds, reviews).length
    if (left === 0) return []
    const answers = answersIn(openRounds(area.id, rounds), reviews)
    const lastAt = Math.max(-1, ...answers.map((r) => r.at))
    return [{ areaId: area.id, times: areaTimes(area.id, rounds), started: lastAt >= 0, left, total, lastAt, position: area.position }]
  })
  const begun = options.filter((o) => o.started).sort((a, b) => b.lastAt - a.lastAt)
  const best = begun[0] ?? options.sort((a, b) => a.times - b.times || a.position - b.position)[0]
  if (!best) return null
  const { areaId, times, started, left, total } = best
  return { areaId, times, started, left, total }
}
