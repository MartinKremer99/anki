import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { allMotifs, topicList } from '../../domain/topics'
import type { Rating } from '../../domain/types'
import { plural, repo, useApp } from '../app-state'
import { LineButton, LineField, MainButton, TopBar } from '../parts'

export const RATINGS: Record<Rating, string> = { holprig: 'Holprig', gingso: 'Ging so', gut: 'Gut' }

export function useTopics() {
  const { cards, works, topics, plans, theses } = useApp()
  return useMemo(() => topicList(cards, works, topics, plans, theses), [cards, works, topics, plans, theses])
}

export function Topics() {
  const list = useTopics()
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  return (
    <main className="page mx-auto flex max-w-[720px] flex-col">
      <TopBar title="Themen" onBack={() => navigate('/')} />
      <p className="mt-2 text-soft">Plane einen Aufsatz. Neues und Holpriges steht oben.</p>
      {adding ? <NewTopic onDone={() => setAdding(false)} /> : (
        <>
          <ul className="mt-4 flex flex-col gap-2.5">
            {list.map((t) => (
              <li key={t.key}>
                <button type="button" onClick={() => navigate(`/thema/${encodeURIComponent(t.key)}`)} className="flex min-h-21 w-full flex-col justify-center gap-1 rounded-2xl bg-white px-4.5 py-3.5 text-left">
                  <span className="font-serif text-[19px] leading-[26px] font-semibold">{t.title}</span>
                  <span className="text-[15px] leading-5 text-soft">{plural(t.workCount, 'passendes Werk', 'passende Werke')}, {t.lastRating ? `${t.times}× geübt, zuletzt ${RATINGS[t.lastRating].toLowerCase()}` : 'neu'}</span>
                </button>
              </li>
            ))}
          </ul>
          {list.length === 0 && <p className="mt-6 text-[18px] leading-[27px]">Ein Thema entsteht, sobald zwei Werke dasselbe Motiv haben, zum Beispiel „Außenseiter“.</p>}
          <div className="mt-auto pt-6"><LineButton className="w-full" onClick={() => setAdding(true)}>Eigenes Thema</LineButton></div>
        </>
      )}
    </main>
  )
}

function NewTopic({ onDone }: { onDone: () => void }) {
  const { cards } = useApp()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [motifs, setMotifs] = useState<string[]>([])
  const save = async () => {
    const topic = await repo.put('topics', { title: title.trim(), motifs })
    navigate(`/thema/${topic.id}`)
  }
  return (
    <form className="mt-4 flex flex-1 flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (title.trim()) void save() }}>
      <div className="rounded-2xl bg-white pb-1"><LineField autoFocus label="Thema" placeholder="Der Künstler und die Gesellschaft" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
      <fieldset>
        <legend className="mb-2 text-[15px] font-bold text-soft">Passende Motive aus deinen Karten</legend>
        <div className="flex flex-wrap gap-2">
          {allMotifs(cards).map((m) => {
            const on = motifs.includes(m)
            return <button key={m} type="button" aria-pressed={on} onClick={() => setMotifs(on ? motifs.filter((x) => x !== m) : [...motifs, m])} className={`h-11 rounded-xl px-3.5 text-[16px] font-semibold ${on ? 'bg-ink text-white' : 'bg-white'}`}>{m}</button>
          })}
        </div>
      </fieldset>
      <div className="mt-auto flex flex-col gap-2.5">
        <MainButton type="submit" disabled={!title.trim()}>Thema üben</MainButton>
        <button type="button" className="h-12 font-bold" onClick={onDone}>Abbrechen</button>
      </div>
    </form>
  )
}
