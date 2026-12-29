import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import type { Work } from '../../domain/types'
import { formatWork } from '../../domain/works'
import { cardsText, repo, useApp, useToast } from '../app-state'
import { Chip, Label, LineButton, LineField, TopBar } from '../parts'
import { CardRow } from './CardRow'

export function WorkPage() {
  const { id } = useParams()
  const { works } = useApp()
  const navigate = useNavigate()
  const work = works.find((w) => w.id === id)
  if (!work) return <main className="page"><TopBar title="Werk" onBack={() => navigate(-1)} /><p className="mt-4">Dieses Werk gibt es nicht mehr.</p></main>
  return <WorkForm key={work.id} work={work} />
}

function WorkForm({ work }: { work: Work }) {
  const { works, cards, epochs } = useApp()
  const navigate = useNavigate()
  const toast = useToast()
  const [form, setForm] = useState({ author: work.author, title: work.title, year: work.year })
  const [merging, setMerging] = useState(false)
  const mine = cards.filter((c) => c.workId === work.id)
  const set = (changes: Partial<typeof form>) => {
    const next = { ...form, ...changes }
    setForm(next)
    if (next.title.trim()) void repo.patch('works', work.id, { author: next.author.trim(), title: next.title.trim(), year: next.year.trim() })
  }
  const merge = async (into: Work) => {
    await repo.mergeWorks(work.id, into.id)
    toast({ text: `Zusammengelegt mit ${into.title}` })
    navigate(`/werk/${into.id}`, { replace: true })
  }
  return (
    <main className="page mx-auto flex max-w-[720px] flex-col gap-4">
      <TopBar title="Werk" onBack={() => navigate(-1)} />
      <div className="divide-y divide-line rounded-2xl bg-white shadow-[0_8px_22px_rgba(22,32,61,0.14)]">
        <LineField label="Titel" value={form.title} onChange={(e) => set({ title: e.target.value })} />
        <LineField label="Autor" value={form.author} onChange={(e) => set({ author: e.target.value })} />
        <LineField label="Jahr" value={form.year} onChange={(e) => set({ year: e.target.value })} />
      </div>
      <div className="flex flex-col gap-2">
        <Label>Epoche</Label>
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1.5 wide:mx-0 wide:flex-wrap wide:px-0">
          {epochs.map((e) => <Chip key={e.id} color={e.color} on={work.epochId === e.id} onClick={() => void repo.patch('works', work.id, { epochId: work.epochId === e.id ? null : e.id })}>{e.name}</Chip>)}
        </div>
      </div>
      <h2 className="mt-2 text-[18px] font-extrabold">{cardsText(mine.length)}</h2>
      <div className="flex flex-col gap-2">{mine.map((c) => <CardRow key={c.id} card={c} />)}</div>
      {!merging ? <LineButton small className="mt-2" onClick={() => setMerging(true)}>Mit anderem Werk zusammenlegen</LineButton> : (
        <div className="flex flex-col gap-2">
          <h2 className="text-[18px] font-extrabold">Alle Karten gehen über zu:</h2>
          {works.filter((w) => w.id !== work.id).sort((a, b) => formatWork(a).localeCompare(formatWork(b), 'de')).map((w) => (
            <button key={w.id} type="button" className="min-h-12 rounded-xl bg-white px-4 text-left font-semibold" onClick={() => void merge(w)}>{formatWork(w)}</button>
          ))}
        </div>
      )}
    </main>
  )
}
