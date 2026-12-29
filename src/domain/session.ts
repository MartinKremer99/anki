import type { Id, Kind } from './types'

export interface Session {
  id: Id
  kind: Kind
  /** The epoch, or null when learning across all of them. */
  areaId: Id | null
  roundId: Id | null
  queue: Id[]
  finished: Id[]
  /** Cards missed at least once, or only half known. */
  missed: Id[]
  total: number
  /** What was still to come when mixed learning was stopped. */
  rest?: Id[]
}

export interface Outcome {
  finished: boolean
  clean: boolean
}

/** How many other cards come before a missed one returns in mixed learning. */
const RETURN_AFTER = 10

export function newSession(p: Omit<Session, 'finished' | 'missed' | 'total'> & Partial<Pick<Session, 'finished' | 'missed'>>): Session {
  const finished = p.finished ?? []
  return { ...p, finished, missed: p.missed ?? [], total: finished.length + p.queue.length }
}

export const gradeTicks = (ticked: number, of: number): Outcome => ({ finished: ticked * 2 >= of, clean: ticked === of })

export function answer(s: Session, o: Outcome): { session: Session; firstGo: boolean; end: boolean } {
  const [id, ...rest] = s.queue
  if (id === undefined) return { session: s, firstGo: false, end: true }
  const firstGo = o.clean && !s.missed.includes(id)
  const missed = o.clean || s.missed.includes(id) ? s.missed : [...s.missed, id]
  const queue = o.finished ? rest : s.kind === 'mixed' ? rest.toSpliced(RETURN_AFTER, 0, id) : [...rest, id]
  const finished = o.finished ? [...s.finished, id] : s.finished
  return { session: { ...s, queue, finished, missed }, firstGo, end: queue.length === 0 }
}
