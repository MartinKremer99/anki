import { alive, type Card, type Epoch, type Id, type Plan, type Rating, type Thesis, type Topic, type Work } from './types'
import { formatWork } from './works'

export interface TopicEntry {
  key: string
  title: string
  motifs: string[]
  workCount: number
  times: number
  lastRating: Rating | null
  lastAt: number
  own: boolean
}

export interface WorkLine {
  epochId: Id | null
  workId: Id | null
  label: string
  line: string
}

const lower = (text: string) => text.trim().toLocaleLowerCase('de')
export const motifKey = (motif: string) => `motif:${lower(motif)}`
const RANK: Record<Rating, number> = { holprig: 1, gingso: 2, gut: 3 }

const withMotif = (cards: Card[], motifs: string[]) => {
  const wanted = new Set(motifs.map(lower))
  return alive(cards).filter((c) => c.workId !== null && c.motifs.some((m) => wanted.has(lower(m))))
}

export function allMotifs(cards: Card[]): string[] {
  const names = new Map<string, string>()
  for (const c of alive(cards)) for (const m of c.motifs) if (!names.has(lower(m))) names.set(lower(m), m)
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'de'))
}

export function topicList(cards: Card[], works: Work[], topics: Topic[], plans: Plan[], theses: Thesis[]): TopicEntry[] {
  const own = alive(topics).map((t) => ({ key: t.id, title: t.title, motifs: t.motifs, own: true }))
  const taken = new Set(own.map((t) => lower(t.title)))
  const automatic = allMotifs(cards).filter((m) => !taken.has(lower(m))).map((m) => ({ key: motifKey(m), title: m, motifs: [m], own: false }))
  const known = new Set(alive(works).map((w) => w.id))
  const rank = (t: TopicEntry) => (t.lastRating ? RANK[t.lastRating] : 0)
  return [...own, ...automatic]
    .map((t): TopicEntry => {
      const ids = new Set(withMotif(cards, t.motifs).map((c) => c.workId!).filter((id) => known.has(id)))
      for (const x of alive(theses)) if (x.topicKey === t.key) ids.add(x.workId ?? lower(x.workText))
      const rated = alive(plans).filter((p) => p.topicKey === t.key && p.rating !== null).sort((a, b) => a.at - b.at)
      return { ...t, workCount: ids.size, times: rated.length, lastRating: rated.at(-1)?.rating ?? null, lastAt: rated.at(-1)?.at ?? 0 }
    })
    .filter((t) => t.own || t.workCount >= 2)
    .sort((a, b) => rank(a) - rank(b) || a.lastAt - b.lastAt || Number(b.own) - Number(a.own) || a.title.localeCompare(b.title, 'de'))
}

/** Her works for a topic: one line per work, in the order of the epochs. */
export function compareWorks(motifs: string[], cards: Card[], works: Work[], epochs: Epoch[], theses: Thesis[], topicKey: string): WorkLine[] {
  const mine = alive(theses).filter((t) => t.topicKey === topicKey).sort((a, b) => b.updatedAt - a.updatedAt)
  const fitting = withMotif(cards, motifs)
  const place = new Map(alive(epochs).map((e) => [e.id, e.position]))
  const lines = alive(works).flatMap((work): WorkLine[] => {
    const thesis = mine.find((t) => t.workId === work.id)
    const own = fitting.filter((c) => c.workId === work.id)
    if (!thesis && own.length === 0) return []
    const line = thesis?.text || own.find((c) => c.observation)?.observation || own.find((c) => c.points.length)?.points[0] || ''
    return [{ epochId: work.epochId ?? own[0]?.epochId ?? null, workId: work.id, label: formatWork(work, false), line }]
  })
  const loose = mine.filter((t) => t.workId === null).map((t): WorkLine => ({ epochId: null, workId: null, label: t.workText, line: t.text }))
  const order = (x: WorkLine) => (x.epochId === null ? Infinity : (place.get(x.epochId) ?? Infinity))
  return [...lines, ...loose].sort((a, b) => (order(a) === order(b) ? 0 : order(a) - order(b)))
}
