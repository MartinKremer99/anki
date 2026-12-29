import { useState } from 'react'
import { useNavigate } from 'react-router'
import { allMotifs } from '../../domain/topics'
import { formatWork } from '../../domain/works'
import { cardsText, repo, useApp } from '../app-state'
import { TopBar } from '../parts'
import { CardRow } from './CardRow'

const lower = (text: string) => text.toLocaleLowerCase('de')

export function Search() {
  const { cards, works, area } = useApp()
  const navigate = useNavigate()
  const [text, setText] = useState(() => sessionStorage.getItem('search') ?? '')
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null)
  const words = lower(text).split(/\s+/).filter(Boolean)
  const hit = (...parts: string[]) => words.length > 0 && words.every((w) => lower(parts.join(' ')).includes(w))
  const workText = (id: string | null) => { const w = works.find((x) => x.id === id); return w ? formatWork(w) : '' }
  const foundWorks = works.filter((w) => hit(formatWork(w))).slice(0, 12)
  const foundMotifs = allMotifs(cards).filter((m) => hit(m)).slice(0, 8)
  const foundCards = cards.filter((c) => hit(c.front, c.question, c.points.join(' '), c.observation, c.motifs.join(' '), workText(c.workId), area(c.epochId).name))
  const nothing = words.length > 0 && !foundWorks.length && !foundMotifs.length && !foundCards.length
  const title = 'mt-5 mb-2 text-[18px] font-extrabold'
  return (
    <main className="page mx-auto max-w-[720px]">
      <TopBar title="Suchen" onBack={() => navigate(-1)} />
      <input type="search" autoFocus aria-label="Karten, Werke und Motive durchsuchen" placeholder="Nathan, Sehnsucht, Ringe …" value={text} onChange={(e) => { setText(e.target.value); sessionStorage.setItem('search', e.target.value) }} className="mt-3 h-14 w-full rounded-2xl bg-white px-5 text-[18px]" />
      {nothing && <p className="mt-6 text-[18px]">Dazu gibt es noch keine Karte.</p>}
      {foundWorks.length > 0 && <h2 className={title}>Werke</h2>}
      <div className="flex flex-col gap-2">
        {foundWorks.map((w) => (
          <button key={w.id} type="button" onClick={() => navigate(`/werk/${w.id}`)} className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-white px-4 py-2 text-left">
            <span className="font-bold">{formatWork(w)}</span>
            <span className="shrink-0 text-[15px] text-soft">{cardsText(cards.filter((c) => c.workId === w.id).length)}</span>
          </button>
        ))}
      </div>
      {foundMotifs.length > 0 && <h2 className={title}>Motive</h2>}
      <div className="flex flex-col gap-2">
        {foundMotifs.map((m) => renaming?.from === m ? (
          <form key={m} className="flex gap-2 rounded-2xl bg-white p-2" onSubmit={(e) => { e.preventDefault(); if (renaming.to.trim()) void repo.renameMotif(m, renaming.to); setRenaming(null) }}>
            <input autoFocus aria-label="Neuer Name des Motivs" value={renaming.to} onChange={(e) => setRenaming({ from: m, to: e.target.value })} className="h-11 min-w-0 flex-1 rounded-xl px-3 text-[17px]" />
            <button type="submit" className="h-11 rounded-xl bg-ink px-4 text-[16px] font-bold text-white">Umbenennen</button>
          </form>
        ) : (
          <div key={m} className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-white pr-2 pl-4">
            <span className="font-bold">{m}</span>
            <span className="flex items-center gap-2 text-[15px] text-soft">{cardsText(cards.filter((c) => c.motifs.includes(m)).length)}<button type="button" className="h-11 rounded-xl px-2 font-bold text-ink" onClick={() => setRenaming({ from: m, to: m })}>Umbenennen</button></span>
          </div>
        ))}
      </div>
      {foundCards.length > 0 && <h2 className={title}>{cardsText(foundCards.length)}</h2>}
      <div className="flex flex-col gap-2">{foundCards.slice(0, 60).map((c) => <CardRow key={c.id} card={c} />)}</div>
    </main>
  )
}
