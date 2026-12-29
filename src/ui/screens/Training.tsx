import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { compareWorks } from '../../domain/topics'
import type { Rating } from '../../domain/types'
import { findWork, formatWork, suggestWorks } from '../../domain/works'
import { repo, useApp, useToast } from '../app-state'
import { keepFocus, LineButton, MainButton, TopBar } from '../parts'
import { RATINGS, useTopics } from './Topics'

type Pair = { work: string; thesis: string }
const blank = (): Pair => ({ work: '', thesis: '' })
const ORDINALS = ['Erstes', 'Zweites', 'Drittes', 'Viertes', 'Fünftes', 'Sechstes']

export function Training() {
  const { key = '' } = useParams()
  const { cards, works, epochs, theses, plans, area } = useApp()
  const navigate = useNavigate()
  const toast = useToast()
  const topic = useTopics().find((t) => t.key === key)
  const [pairs, setPairs] = useState<Pair[] | null>(null)
  const [comparing, setComparing] = useState(false)
  const [active, setActive] = useState<number | null>(null)
  const store = `plan:${key}`

  useEffect(() => { void repo.getLocal<Pair[]>(store).then((p) => setPairs(p ?? [blank(), blank(), blank()])) }, [store])
  if (!pairs) return <main className="min-h-dvh bg-mist" />
  if (!topic) return <main className="page"><TopBar title="Thema" onBack={() => navigate('/themen')} /><p className="mt-4">Dieses Thema gibt es nicht mehr.</p></main>

  const set = (next: Pair[]) => { setPairs(next); void repo.setLocal(store, next) }
  const change = (i: number, changes: Partial<Pair>) => set(pairs.map((p, j) => (j === i ? { ...p, ...changes } : p)))
  const last = plans.filter((p) => p.topicKey === key).sort((a, b) => b.at - a.at)[0]
  const written = pairs.filter((p) => p.work.trim() || p.thesis.trim())
  const lines = compareWorks(topic.motifs, cards, works, epochs, theses, key)

  const takeLast = () => {
    if (!last?.pairs.length) return
    const before = pairs
    set(last.pairs)
    if (written.length) toast({ text: 'Letzter Plan eingesetzt', undo: () => set(before) })
  }

  const rate = async (rating: Rating) => {
    await repo.put('plans', { topicKey: key, pairs: written, rating, at: Date.now() })
    for (const p of written.filter((x) => x.thesis.trim() && x.work.trim())) {
      const work = findWork(p.work, works)
      const old = theses.find((t) => t.topicKey === key && (work ? t.workId === work.id : t.workId === null && t.workText === p.work.trim()))
      await repo.put('theses', { topicKey: key, workId: work?.id ?? null, workText: work ? '' : p.work.trim(), text: p.thesis.trim() }, old?.id)
    }
    await repo.setLocal(store, undefined)
    navigate('/themen')
  }

  return (
    <main className="page mx-auto flex max-w-[720px] flex-col">
      <TopBar close onBack={() => (comparing ? setComparing(false) : navigate('/themen'))}>
        {last && !comparing && <button type="button" className="h-12 rounded-xl px-1 font-bold" onClick={takeLast}>Letzter Plan</button>}
      </TopBar>
      <p className="mt-1.5 text-[16px] text-soft">{topic.times ? `Thema, ${topic.times}× geübt` : 'Neues Thema'}</p>
      <h1 className="mt-1 font-serif text-[27px] leading-[34px] font-semibold hyphens-auto">{topic.title}</h1>

      {!comparing ? (
        <>
          <p className="mt-3">Welche Werke nimmst du, und was beweist jedes?</p>
          <div className="mt-4 flex flex-col gap-3">
            {pairs.map((p, i) => {
              const ideas = active === i && !findWork(p.work, works) ? suggestWorks(p.work, works, 3) : []
              return (
                <div key={i} className="rounded-2xl bg-white px-4 py-2">
                  <div onFocus={() => setActive(i)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setActive(null) }}>
                    <label className="flex items-center border-b border-line"><span className="w-15.5 shrink-0 text-[15px] font-bold text-soft">Werk</span><input value={p.work} placeholder={`${ORDINALS[i] ?? 'Weiteres'} Beispiel`} onChange={(e) => change(i, { work: e.target.value })} className="h-12 min-w-0 flex-1 text-[17px] outline-offset-0" /></label>
                    {ideas.map((w) => <button key={w.id} type="button" onMouseDown={keepFocus} className="block min-h-11 w-full rounded-xl px-2 text-left font-semibold hover:bg-mist" onClick={() => { change(i, { work: formatWork(w, false) }); setActive(null) }}>{formatWork(w)}</button>)}
                  </div>
                  <label className="flex items-start"><span className="w-15.5 shrink-0 pt-3 text-[15px] font-bold text-soft">These</span><textarea rows={1} value={p.thesis} placeholder="Was beweist es?" onChange={(e) => change(i, { thesis: e.target.value })} className="field-sizing-content min-h-12 min-w-0 flex-1 resize-none py-2.5 text-[17px] leading-7 outline-offset-0" /></label>
                </div>
              )
            })}
            {pairs.length < 9 && <button type="button" className="h-12 rounded-xl font-bold" onClick={() => set([...pairs, blank()])}>Weiteres Werk</button>}
          </div>
          <div className="mt-auto pt-5"><MainButton onClick={() => { setComparing(true); scrollTo(0, 0) }}>Mit meinen Karten vergleichen</MainButton></div>
        </>
      ) : (
        <>
          <section aria-label="Dein Plan" className="mt-3 rounded-2xl border-2 border-ink px-4 py-3">
            <h2 className="text-[15px] font-bold text-soft">Dein Plan</h2>
            {written.length === 0 && <p>Noch nichts geschrieben.</p>}
            <ol className="list-decimal pl-5">{written.map((p, i) => <li key={i}><b>{p.work || 'Noch offen'}</b>{p.thesis && `: ${p.thesis}`}</li>)}</ol>
          </section>
          <h2 className="mt-5 font-bold">{lines.length ? 'Das passt aus deinen Karten:' : 'Zu diesem Thema gibt es noch keine Karten.'}</h2>
          <ul className="mt-2.5 flex flex-col gap-2.5">
            {lines.map((x) => {
              const place = x.epochId ? area(x.epochId) : null
              return (
                <li key={x.label} className="overflow-hidden rounded-2xl bg-white">
                  {place && <div className="px-4 py-1 text-[14px] leading-5 font-bold" style={{ background: place.color }}>{place.name}</div>}
                  <div className="px-4 pt-2 pb-3"><div className="font-bold">{x.label}</div>{x.line && <div className="text-[16px] leading-[22px] text-soft">{x.line}</div>}</div>
                </li>
              )
            })}
          </ul>
          <button type="button" className="mt-3 h-12 rounded-xl font-bold" onClick={() => navigate('/karte/neu')}>Karte ergänzen</button>
          <div className="sticky bottom-0 -mx-5 mt-auto bg-mist px-5 pt-3 pb-1">
            <h2 className="text-[18px] font-extrabold">Wie lief es?</h2>
            <div className="mt-2.5 grid grid-cols-3 gap-2.5">{(Object.keys(RATINGS) as Rating[]).map((r) => <LineButton key={r} onClick={() => void rate(r)}>{RATINGS[r]}</LineButton>)}</div>
          </div>
        </>
      )}
    </main>
  )
}
