import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Cloud } from '../data/cloud'
import { AppDb } from '../data/db'
import { Repo } from '../data/repo'
import { allStats, areaTimes, askableIn, suggest, withKnownEpochs, withKnownWorks, type Suggestion } from '../domain/learning'
import { alive, BASICS, type Card, type CardStats, type Epoch, type Id, type Plan, type Review, type Round, type Settings, type Thesis, type Topic, type Work } from '../domain/types'

export const repo = new Repo(new AppDb())
export const cloud = new Cloud(repo)

export interface Area {
  id: Id
  name: string
  year: number | null
  color: string
  position: number
  times: number
  cards: Card[]
  /** Share of askable cards that are "sitzt". */
  solid: number
  askable: number
}

interface AppData {
  epochs: Epoch[]
  works: Work[]
  cards: Card[]
  rounds: Round[]
  reviews: Review[]
  topics: Topic[]
  theses: Thesis[]
  plans: Plan[]
  settings: Settings | undefined
  stats: Map<Id, CardStats>
  areas: Area[]
  area: (id: Id | null) => Area
  suggestion: Suggestion | null
}

interface Toast { text: string; undo?: () => void }
const DataContext = createContext<AppData | null>(null)
const ToastContext = createContext<(toast: Toast) => void>(() => {})

const BASICS_AREA = { id: BASICS, name: 'Grundbegriffe', year: null, color: '#ffffff', position: 10_000 }

export function AppProvider({ children }: { children: ReactNode }) {
  const [failed, setFailed] = useState<unknown>(null)
  useEffect(() => { repo.seed().catch(setFailed) }, [])
  if (failed) throw failed
  const { db } = repo
  const rows = useLiveQuery(async () => {
    const [epochs, works, cards, rounds, reviews, topics, theses, plans, settings, seeded] = await Promise.all([
      db.epochs.toArray(), db.works.toArray(), db.cards.toArray(), db.rounds.toArray(), db.reviews.toArray(), db.topics.toArray(), db.theses.toArray(), db.plans.toArray(), db.settings.get('settings'), db.local.get('seeded'),
    ])
    if (!seeded) return undefined
    return { epochs: alive(epochs).sort((a, b) => a.position - b.position), works: alive(works), cards: withKnownWorks(withKnownEpochs(alive(cards), epochs), works), rounds: alive(rounds), reviews, topics: alive(topics), theses: withKnownWorks(alive(theses), works), plans: alive(plans), settings }
  }, [])

  const data = useMemo((): AppData | null => {
    if (!rows) return null
    const { epochs, cards, rounds, reviews } = rows
    const stats = allStats(cards, reviews)
    const areas = [...epochs, BASICS_AREA].map((e): Area => {
      const askable = askableIn(e.id, cards)
      const solid = askable.filter((c) => stats.get(c.id)!.status === 'sitzt').length
      return {
        id: e.id, name: e.name, year: e.year, color: e.color, position: e.position, times: areaTimes(e.id, rounds),
        cards: cards.filter((c) => (c.epochId ?? BASICS) === e.id).sort((a, b) => a.createdAt - b.createdAt), solid: askable.length ? solid / askable.length : 0, askable: askable.length,
      }
    })
    const byId = new Map(areas.map((a) => [a.id, a]))
    return { ...rows, stats, areas, area: (id) => byId.get(id ?? BASICS) ?? byId.get(BASICS)!, suggestion: suggest(areas, cards, rounds, reviews) }
  }, [rows])

  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef(0)
  const show = useCallback((next: Toast) => {
    clearTimeout(timer.current)
    setToast(next)
    timer.current = window.setTimeout(() => setToast(null), next.undo ? 10_000 : 3_500)
  }, [])

  if (!data) return <div className="min-h-dvh bg-sun" />
  return (
    <DataContext value={data}>
      <ToastContext value={show}>
        {children}
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center px-5 pb-[calc(env(safe-area-inset-bottom)+20px)]">
          {toast && (
            <div className="pointer-events-auto flex min-h-15 w-full max-w-md items-center justify-between gap-3 rounded-2xl border-2 border-ink bg-white pr-2 pl-5 font-semibold text-ink shadow-xl">
              <span>{toast.text}</span>
              {toast.undo && <button type="button" className="h-11 rounded-xl px-3 font-extrabold underline underline-offset-4" onClick={() => { toast.undo!(); setToast(null) }}>Rückgängig</button>}
            </div>
          )}
        </div>
      </ToastContext>
    </DataContext>
  )
}

export function useApp(): AppData {
  const data = useContext(DataContext)
  if (!data) throw new Error('useApp outside AppProvider')
  return data
}
export const useToast = () => useContext(ToastContext)

export function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const list = matchMedia(query)
    const update = () => setMatches(list.matches)
    update()
    list.addEventListener('change', update)
    return () => list.removeEventListener('change', update)
  }, [query])
  return matches
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
export const cardsText = (n: number) => plural(n, 'Karte', 'Karten')
export const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
