import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { isAskable } from '../../domain/learning'
import { allMotifs } from '../../domain/topics'
import { BASICS, type CardType, type Id } from '../../domain/types'
import { findWork, formatWork, suggestWorks } from '../../domain/works'
import { repo, useApp, useMedia, useToast } from '../app-state'
import { AreaField, Chip, IconButton, keepFocus, Label, LineField, MainButton, Switch } from '../parts'
import { EpochPane } from './Epoch'
import { TYPE_NAMES } from './Learn'

interface Draft {
  type: CardType
  front: string
  question: string
  points: string
  observation: string
  byHeart: boolean
  work: string
  motifs: string
  epochId: Id | null
}

const STANDARD = 'Was musst du sicher wissen?'
const empty = (epochId: Id | null): Draft => ({ type: 'zitat', front: '', question: '', points: '', observation: '', byHeart: true, work: '', motifs: '', epochId })
const splitMotifs = (text: string) => [...new Set(text.split(',').map((m) => m.trim()).filter(Boolean))]

/** New card and edit card. On large screens the cards of the epoch stay visible next to it. */
export function CardPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { cards, epochs } = useApp()
  const desk = useMedia('(min-width: 1200px)')
  const card = cards.find((c) => c.id === id)
  const wanted = params.get('epoche')
  const epochId = card ? card.epochId : wanted === BASICS ? null : (epochs.find((e) => e.id === wanted)?.id ?? null)
  const form = <CardForm key={id ?? 'new'} id={id} epochId={epochId} epochGiven={wanted !== null} />
  if (!desk || (!card && !wanted)) return form
  return (
    <div className="grid h-dvh grid-cols-[minmax(320px,0.8fr)_1.4fr] overflow-hidden">
      <EpochPane areaId={epochId ?? BASICS} active={id} />
      <div className="overflow-y-auto">{form}</div>
    </div>
  )
}

export function CardForm({ id, epochId, epochGiven, embedded }: { id?: Id; epochId: Id | null; epochGiven?: boolean; embedded?: boolean }) {
  const { cards, works, epochs, stats, areas } = useApp()
  const navigate = useNavigate()
  const toast = useToast()
  const first = useRef<HTMLDivElement>(null)
  const chips = useRef<HTMLDivElement>(null)
  const busy = useRef(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saved, setSaved] = useState(0)
  const [workOpen, setWorkOpen] = useState(false)
  const [motifOpen, setMotifOpen] = useState(false)
  const card = cards.find((c) => c.id === id)
  const key = `draft:${id ?? 'new'}`

  useEffect(() => {
    void repo.getLocal<Draft>(key).then((stored) => {
      const work = works.find((w) => w.id === card?.workId)
      const start: Draft = card
        ? { type: card.type, front: card.front, question: card.question, points: card.points.join('\n'), observation: card.observation, byHeart: card.byHeart, work: work ? formatWork(work) : '', motifs: card.motifs.join(', '), epochId: card.epochId }
        : empty(epochId)
      const next = stored ?? start
      setDraft(!card && epochGiven ? { ...next, epochId } : next)
    })
    // The form is filled once; later changes come from typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, epochId])
  useEffect(() => { chips.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [draft?.epochId, draft === null])

  if (!draft) return <main className="min-h-dvh bg-mist" />
  if (id && !card) return <main className="page bg-mist">Diese Karte gibt es nicht mehr.</main>

  const set = (changes: Partial<Draft>) => {
    const next = { ...draft, ...changes }
    setDraft(next)
    void repo.setLocal(key, next)
  }
  const isWork = draft.type === 'werk'
  const isQuote = draft.type === 'zitat'
  const filled = (isWork ? draft.work : draft.front).trim() !== ''
  const known = findWork(draft.work, works)
  const motifs = splitMotifs(draft.motifs)
  const lastMotif = draft.motifs.split(',').at(-1)!.trim().toLowerCase()
  const motifIdeas = allMotifs(cards).filter((m) => !motifs.slice(0, lastMotif ? -1 : undefined).includes(m) && m.toLowerCase().includes(lastMotif) && m.toLowerCase() !== lastMotif).slice(0, 8)

  const save = async () => {
    await repo.saveCard({
      id, type: draft.type, front: isWork ? '' : draft.front, question: isWork && draft.question.trim() !== STANDARD ? draft.question.trim() : isWork ? '' : (card?.question ?? ''),
      points: isQuote ? [] : draft.points.split('\n'), observation: isQuote ? draft.observation.trim() : '', byHeart: isQuote && draft.byHeart,
      workText: isWork || isQuote ? draft.work : (works.find((w) => w.id === card?.workId) ? formatWork(works.find((w) => w.id === card!.workId)!) : ''), motifs, epochId: draft.epochId,
    })
    await repo.setLocal(key, undefined)
  }
  const saveNext = async () => {
    // A quick second tap must not save the card twice.
    if (!filled || busy.current) return
    busy.current = true
    await save().finally(() => { busy.current = false })
    setSaved(saved + 1)
    const next = { ...empty(draft.epochId), type: draft.type, work: draft.work, byHeart: draft.byHeart }
    setDraft(next)
    const field = first.current?.querySelector<HTMLElement>('textarea, input')
    field?.focus()
  }
  const leave = () => (embedded ? undefined : navigate(-1))
  const finish = async () => {
    if (busy.current) return
    busy.current = true
    if (filled) await save().finally(() => { busy.current = false })
    else await repo.setLocal(key, undefined)
    busy.current = false
    if (embedded && !id) setDraft(empty(draft.epochId))
    leave()
  }
  const remove = async () => {
    if (!card) return
    await repo.setLocal(key, undefined)
    const undo = await repo.deleteCard(card.id)
    toast({ text: 'Karte gelöscht', undo: () => void undo() })
    leave()
  }

  return (
    <main
      className="page mx-auto flex max-w-[640px] flex-col gap-4 bg-mist"
      onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); void (id ? finish() : saveNext()) } }}
    >
      <div className="flex min-h-12 items-center justify-between">
        <h1 className="tight text-[29px] leading-9 font-extrabold">{id ? 'Karte bearbeiten' : 'Neue Karte'}</h1>
        {!embedded && <button type="button" className="h-12 rounded-xl px-1 text-[18px] font-bold" onClick={() => void finish()}>Fertig</button>}
      </div>
      <div role="group" aria-label="Art der Karte" className="grid grid-cols-4 gap-2">
        {(Object.keys(TYPE_NAMES) as CardType[]).map((t) => (
          <button key={t} type="button" aria-pressed={t === draft.type} onClick={() => set({ type: t })} className={`h-12 rounded-xl text-[16px] font-bold ${t === draft.type ? 'bg-ink text-white' : 'bg-white'}`}>{TYPE_NAMES[t]}</button>
        ))}
      </div>
      {card?.note && <p className="rounded-xl bg-mark px-4 py-3 text-[16px] leading-6">{card.note}</p>}

      <div ref={first} className="rounded-2xl bg-white pb-2 shadow-[0_8px_22px_rgba(22,32,61,0.14)]">
        <div className="border-b-2 border-rule">
          {isWork ? (
            <>
              {workField('Werk', 'Lessing, Nathan der Weise (1779)')}
              <div className="border-t border-line"><LineField label="Frage" placeholder={STANDARD} value={draft.question} onChange={(e) => set({ question: e.target.value })} /></div>
            </>
          ) : isQuote ? (
            <div className="relative">
              <div className="absolute top-0.5 right-5"><Switch label="Auswendig" on={draft.byHeart} onChange={(byHeart) => set({ byHeart })} /></div>
              <AreaField label="Zitat" serif placeholder="Und meine Seele spannte …" value={draft.front} onChange={(e) => set({ front: e.target.value })} />
            </div>
          ) : (
            <AreaField label={draft.type === 'epoche' ? 'Epoche oder Frage' : 'Begriff oder Frage'} serif placeholder={draft.type === 'epoche' ? 'Wogegen tritt der Sturm und Drang ein?' : 'Alexandriner'} value={draft.front} onChange={(e) => set({ front: e.target.value })} />
          )}
        </div>
        {isQuote ? (
          <>
            {workField('Woher', 'Eichendorff, Mondnacht (1837)')}
            <div className="border-t border-line"><AreaField label="Beobachtung" placeholder="Wofür kannst du es brauchen?" value={draft.observation} onChange={(e) => set({ observation: e.target.value })} /></div>
          </>
        ) : (
          <AreaField label="Antwort" hint="eine Zeile pro Punkt" placeholder={isWork ? 'Drei Ringe stehen für drei Religionen\nEchtheit zeigt sich allein im Handeln' : 'Sechshebiger Jambus\nZäsur in der Mitte'} value={draft.points} onChange={(e) => set({ points: e.target.value })} />
        )}
        <div className="border-t border-line" onFocus={() => setMotifOpen(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMotifOpen(false) }}>
          <LineField label="Passt zu" placeholder="Sehnsucht, Natur, Tod" value={draft.motifs} onChange={(e) => set({ motifs: e.target.value })} />
          {motifOpen && motifIdeas.length > 0 && (
            <div className="flex gap-2 overflow-x-auto px-5 pt-1 pb-2">
              {motifIdeas.map((m) => (
                <button key={m} type="button" onMouseDown={keepFocus} className="h-11 shrink-0 rounded-xl bg-mist px-3.5 text-[15px] font-semibold" onClick={() => set({ motifs: `${[...draft.motifs.split(',').slice(0, -1).map((x) => x.trim()).filter(Boolean), m].join(', ')}, ` })}>{m}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Epoche</Label>
        <div ref={chips} role="group" aria-label="Epoche" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1.5 wide:mx-0 wide:flex-wrap wide:overflow-visible wide:px-0">
          {epochs.map((e) => <Chip key={e.id} color={e.color} on={draft.epochId === e.id} onClick={() => set({ epochId: draft.epochId === e.id ? null : e.id })}>{e.name}</Chip>)}
        </div>
      </div>

      {card && <p className="text-[16px] text-soft">{describe(stats.get(card.id)!.status, stats.get(card.id)!.count, areas.find((a) => a.id === (card.epochId ?? BASICS))!.name)}{!isAskable(card) && ' Sie wird erst gefragt, wenn eine Antwort dasteht.'}</p>}
      <div className="mt-auto flex flex-col gap-3 pt-2">
        {id ? (
          <>
            {embedded && <MainButton onClick={() => void finish()}>Speichern</MainButton>}
            <button type="button" className="h-13 rounded-2xl text-[17px] font-bold text-[#b3262d]" onClick={() => void remove()}>Karte löschen</button>
          </>
        ) : (
          <MainButton disabled={!filled} onClick={() => void saveNext()}>{saved ? `${saved} gespeichert, nächste Karte` : 'Speichern, nächste Karte'}</MainButton>
        )}
      </div>
    </main>
  )

  function workField(label: string, placeholder: string) {
    const ideas = workOpen && !known ? suggestWorks(draft!.work, works) : []
    return (
      <div onFocus={() => setWorkOpen(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setWorkOpen(false) }}>
        <div className="flex items-end">
          <div className="min-w-0 flex-1"><LineField label={label} placeholder={placeholder} value={draft!.work} onChange={(e) => set({ work: e.target.value })} /></div>
          {known && <IconButton icon="edit" label="Werk bearbeiten" className="mr-2" onClick={() => navigate(`/werk/${known.id}`)} />}
        </div>
        {ideas.length > 0 && (
          <div className="flex flex-col px-2 pb-2">
            {ideas.map((w) => (
              <button key={w.id} type="button" onMouseDown={keepFocus} className="min-h-11 rounded-xl px-3 text-left font-semibold hover:bg-mist" onClick={() => { set({ work: formatWork(w), epochId: w.epochId ?? draft!.epochId }); setWorkOpen(false) }}>{formatWork(w)}</button>
            ))}
          </div>
        )}
      </div>
    )
  }
}

const describe = (status: string, count: number, area: string) => (status === 'neu' || status === 'unfertig' ? `Noch nicht gelernt, liegt bei ${area}.` : `${count}× gelernt, ${status}, liegt bei ${area}.`)
