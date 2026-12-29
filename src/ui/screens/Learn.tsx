import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { askFor, openingWords } from '../../domain/cardText'
import { gradeTicks, type Outcome, type Session } from '../../domain/session'
import type { Card, CardType, Question } from '../../domain/types'
import { formatWork } from '../../domain/works'
import { repo, typing, useApp } from '../app-state'
import { Icon } from '../icons'
import { Bar, IconButton, LineButton, MainButton } from '../parts'

export const TYPE_NAMES: Record<CardType, string> = { zitat: 'Zitat', werk: 'Werk', epoche: 'Epoche', begriff: 'Begriff' }
/** Remembers the turned card while she edits it. */
const TURNED = 'turned-card'

export function Learn() {
  const { cards, stats } = useApp()
  const navigate = useNavigate()
  const [session, setSession] = useState<Session | null>(null)
  const [open, setOpen] = useState(false)
  const [still, setStill] = useState(true)
  const [ticks, setTicks] = useState<number[]>([])
  const shownAt = useRef(0)
  const busy = useRef(false)
  /** Set while a turned card waits for its rating, so a second tap can't rate it again. */
  const ratable = useRef(false)

  const show = useCallback((next: Session, turned = false) => {
    setSession(next)
    setStill(true)
    setOpen(turned)
    ratable.current = turned
    setTicks([])
    shownAt.current = Date.now()
  }, [])

  const card = session && cards.find((c) => c.id === session.queue[0])
  /** At the beginning, and again if the card on screen was deleted elsewhere. */
  const missing = !card
  useEffect(() => {
    if (!missing) return
    void repo.loadSession().then((s) => {
      if (!s || (s.queue.length === 0 && s.finished.length === 0)) return navigate('/', { replace: true })
      if (s.queue.length === 0) return navigate('/ergebnis', { replace: true })
      show(s, sessionStorage.getItem(TURNED) === s.queue[0])
      sessionStorage.removeItem(TURNED)
    })
  }, [missing, navigate, show])

  const question = card ? stats.get(card.id)!.nextQuestion : 'main'
  const listed = !!card && card.type !== 'zitat' && card.points.length > 1

  const give = async (outcome: Outcome, ticked: number[] = []) => {
    if (!session || busy.current || !ratable.current) return
    busy.current = true
    ratable.current = false
    try {
      const durationMs = Math.min(Date.now() - shownAt.current, 600_000)
      const result = await repo.recordAnswer(session, outcome, { question, ticked, durationMs })
      if (result.end) navigate('/ergebnis', { replace: true })
      else show(result.session)
    } finally {
      busy.current = false
    }
  }
  const turn = () => { setStill(false); setOpen(true); ratable.current = true }
  const undo = async () => {
    if (!session || busy.current) return
    busy.current = true
    try {
      const back = await repo.undoLast(session)
      if (back) show(back, true)
    } finally {
      busy.current = false
    }
  }
  /** A round simply stays open. Mixed learning has no end of its own, so stopping shows what she did. */
  const leave = async () => {
    if (!session || session.kind !== 'mixed' || session.finished.length === 0) return navigate('/')
    await repo.stopSession(session)
    navigate('/ergebnis', { replace: true })
  }
  const toggle = (i: number) => setTicks((t) => (t.includes(i) ? t.filter((x) => x !== i) : [...t, i]))
  const all = () => card && void give({ finished: true, clean: true }, card.points.map((_, i) => i))
  const next = () => card && void give(gradeTicks(ticks.length, card.points.length), ticks)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || e.altKey || !card) return
      const key = e.key.toLowerCase()
      const run = (action: () => void) => { e.preventDefault(); action() }
      if (e.metaKey || e.ctrlKey) return key === 'z' ? run(() => void undo()) : undefined
      const onButton = e.target instanceof HTMLElement && e.target.closest('button') !== null
      if (!open) return key === ' ' && !onButton ? run(turn) : undefined
      if (listed) {
        if (/^[1-9]$/.test(key) && Number(key) <= card.points.length) run(() => toggle(Number(key) - 1))
        else if (key === 'a') run(all)
        else if (key === 'enter' && !onButton) run(next)
      } else if (key === '1') run(() => void give({ finished: false, clean: false }))
      else if (key === '2') run(() => void give({ finished: true, clean: true }))
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  if (!session || !card) return <main className="min-h-dvh bg-mist" />
  const done = session.finished.length
  const hint = !open ? 'Erst selbst antworten, dann umdrehen.'
    : !listed ? '„Noch einmal“ bringt sie gleich wieder.'
    : ticks.length === card.points.length ? 'Alles gewusst.'
    : ticks.length * 2 >= card.points.length ? 'Fast. Sie gilt noch als wacklig.'
    : 'Tippe an, was du gewusst hast.'

  return (
    <main className="mx-auto flex h-dvh max-w-[560px] flex-col gap-4 overflow-hidden bg-mist px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+16px)] wide:max-w-[1180px] wide:px-10 wide:py-7">
      <div className="flex shrink-0 items-center gap-2">
        <IconButton icon="close" label="Lernen beenden" className="-ml-3" onClick={() => void leave()} />
        <div className="flex flex-1 flex-col gap-1.5 text-center text-[15px] leading-4.5 font-bold">
          {session.kind === 'mixed' ? `${done} gelernt` : `${Math.min(done + 1, session.total)} von ${session.total}`}
          {session.kind !== 'mixed' && <Bar share={done / session.total} color="var(--color-ink)" />}
        </div>
        <IconButton icon="undo" label="Letzte Bewertung zurücknehmen" className="-mr-3" onClick={() => void undo()} />
      </div>
      <Sides key={`${card.id}-${done}-${session.missed.length}`} card={card} question={question} open={open} still={still} listed={listed} ticks={ticks} onTurn={turn} onToggle={toggle}
        onEdit={() => { sessionStorage.setItem(TURNED, card.id); navigate(`/karte/${card.id}`) }} />
      <div className="flex shrink-0 flex-col gap-2.5 wide:flex-row-reverse wide:items-center wide:justify-between">
        <div className="flex gap-3 wide:w-[500px]">
          {!open ? <MainButton onClick={turn}>Umdrehen</MainButton> : listed ? (
            <>
              <LineButton className="flex-1" onClick={all}>Alles gewusst</LineButton>
              <MainButton className="flex-1 !text-[18px]" onClick={next}><span className="text-sun">{ticks.length} von {card.points.length}</span> Weiter</MainButton>
            </>
          ) : (
            <>
              <LineButton className="flex-1" onClick={() => void give({ finished: false, clean: false })}>Noch einmal</LineButton>
              <MainButton className="flex-1" onClick={() => void give({ finished: true, clean: true })}>Gewusst</MainButton>
            </>
          )}
        </div>
        <p className="text-center text-[16px] leading-[22px] text-soft" role="status">{hint}</p>
      </div>
    </main>
  )
}

interface SidesProps {
  card: Card; question: Question; open: boolean; still: boolean; listed: boolean; ticks: number[]
  onTurn: () => void; onToggle: (i: number) => void; onEdit: () => void
}

function Sides({ card, question, open, still, listed, ticks, onTurn, onToggle, onEdit }: SidesProps) {
  const { works, stats, area } = useApp()
  const front = useRef<HTMLHeadingElement>(null)
  const back = useRef<HTMLHeadingElement>(null)
  useEffect(() => { (open ? back : front).current?.focus({ preventScroll: true }) }, [open])

  const work = works.find((w) => w.id === card.workId)
  const label = work ? formatWork(work) : ''
  const place = area(card.epochId)
  const { count } = stats.get(card.id)!
  const quote = `„${card.front}“`
  const wording = question === 'wording'
  const isQuote = card.type === 'zitat'
  const frontText = isQuote ? (wording ? `${label || 'Zitat'}\n\n„${openingWords(card.front)}` : quote) : card.front || (work ? formatWork(work, false) : '')
  const heading = isQuote ? (wording ? quote : label || card.observation) : card.points.length === 1 ? card.points[0]! : card.front && work ? label : ''
  const notes = [
    { label: 'Passt zu', text: isQuote || card.points.length === 1 ? card.motifs.join(', ') : '' },
    { label: 'Beobachtung', text: isQuote && (label || wording) ? card.observation : '' },
    { label: 'Werk', text: !isQuote && card.points.length === 1 ? label : '' },
  ].filter((n) => n.text)
  const paper = 'side flex flex-col overflow-hidden rounded-2xl bg-white shadow-[0_10px_28px_rgba(22,32,61,0.18)]'

  return (
    <div className="flip min-h-0 flex-1">
      <div className="sides" data-open={open || undefined} data-still={still || undefined}>
        <section className={`${paper} side-front`} inert={open && !matchMedia('(min-width: 900px)').matches} aria-label="Frage" onClick={open ? undefined : onTurn}>
          <header className="flex h-12 shrink-0 items-center justify-between border-b-2 border-rule px-5.5 text-[15px] font-bold text-soft">
            <span>{TYPE_NAMES[card.type]}{wording && ', auswendig'}</span>
            <span>{count ? `${count}× gelernt` : 'Neu'}</span>
          </header>
          <div className="ruled flex min-h-0 flex-1 flex-col justify-between gap-4 overflow-y-auto px-5.5 pt-7 pb-5 [background-attachment:local]">
            <h1 ref={front} tabIndex={-1} className={`font-serif leading-9 font-medium whitespace-pre-line ${isQuote ? 'text-[20.5px]' : 'text-[24px]'}`}>{frontText}</h1>
            <p className="-mx-5.5 -mb-5 bg-white px-5.5 pt-1.5 pb-6.5 text-[18px] leading-[25px] font-bold">{askFor(card, question)}</p>
          </div>
        </section>
        <section className={`${paper} side-back`} inert={!open} aria-hidden={!open} aria-label="Antwort">
          <header className="flex h-12 shrink-0 items-center justify-between pl-5.5 text-[15px] font-bold" style={{ background: place.id === 'basics' ? '#dfe4ec' : place.color }}>
            <span>{place.name}</span>
            <IconButton icon="edit" label="Karte bearbeiten" onClick={onEdit} />
          </header>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5.5 py-5">
            <h2 ref={back} tabIndex={-1} className={heading ? 'font-serif text-[23px] leading-[31px] font-semibold whitespace-pre-line' : 'sr-only'}>{heading || 'Antwort'}</h2>
            {listed ? (
              <ul className="flex flex-col gap-2.5">
                {card.points.map((text, i) => <li key={i}><TickRow text={text} on={ticks.includes(i)} onClick={() => onToggle(i)} /></li>)}
              </ul>
            ) : notes.map((n) => (
              <div key={n.label}>
                <div className="text-[15px] leading-5 font-bold text-soft">{n.label}</div>
                <div>{n.text}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

function TickRow({ text, on, onClick }: { text: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`flex min-h-15 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-[16.5px] leading-[22px] font-medium ${on ? 'border-ink bg-mark' : 'border-edge bg-white'}`}>
      <span className={`flex size-6 shrink-0 items-center justify-center rounded-md border-2 border-ink text-sun ${on ? 'bg-ink' : 'bg-white'}`}>{on && <Icon name="check" size={16} stroke={4} />}</span>
      {text}
    </button>
  )
}
