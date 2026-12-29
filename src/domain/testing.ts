import type { Card, Review, Round } from './types'

let n = 0
const row = () => ({ id: `id${++n}`, createdAt: 0, updatedAt: 0, deletedAt: null })

export const HOUR = 3_600_000
/** Hours since a Monday 00:00. */
export const at = (day: number, hour: number) => (day * 24 + hour) * HOUR

export const card = (p: Partial<Card> = {}): Card => ({
  ...row(), type: 'begriff', front: 'Alexandriner', question: '', points: ['Sechshebiger Jambus'], observation: '',
  byHeart: false, workId: null, motifs: [], epochId: 'barock', imported: false, note: '', ...p,
})

export const review = (cardId: string, p: Partial<Review> = {}): Review => ({
  ...row(), cardId, sessionId: 's', roundId: null, kind: 'round', question: 'main', ticked: [], finished: true, firstGo: true,
  durationMs: 1000, at: 0, undone: false, ...p,
})

export const round = (areaId: string, p: Partial<Round> = {}): Round => ({
  ...row(), areaId, startedAt: 0, completedAt: 1, firstGo: 0, total: 0, ...p,
})

/** Small seeded generator, so failing tests can be repeated. */
export const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}
