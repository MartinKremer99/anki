import { useNavigate, useParams } from 'react-router'
import { openCards } from '../../domain/learning'
import { BASICS, type Id } from '../../domain/types'
import { cardsText, useApp, useMedia } from '../app-state'
import { IconButton, LineButton, MainButton } from '../parts'
import { useLearn } from '../useLearn'
import { CardForm } from './CardForm'
import { CardRow } from './CardRow'

export function EpochPage() {
  const { id = BASICS } = useParams()
  const desk = useMedia('(min-width: 1200px)')
  if (!desk) return <EpochPane areaId={id} />
  return (
    <div className="grid h-dvh grid-cols-[minmax(320px,0.8fr)_1.4fr] overflow-hidden">
      <EpochPane areaId={id} />
      <div className="overflow-y-auto"><CardForm key={id} epochId={id === BASICS ? null : id} epochGiven embedded /></div>
    </div>
  )
}

export function EpochPane({ areaId, active }: { areaId: Id; active?: Id }) {
  const { area, cards, rounds, reviews } = useApp()
  const navigate = useNavigate()
  const learn = useLearn()
  const desk = useMedia('(min-width: 1200px)')
  const a = area(areaId)
  const left = openCards(a.id, cards, rounds, reviews).length
  const begun = left > 0 && left < a.askable
  return (
    <main className="flex h-dvh flex-col bg-mist">
      <header className="flex shrink-0 flex-col gap-1 pt-[calc(env(safe-area-inset-top)+12px)] pr-6 pb-4.5 pl-5 desk:pt-7" style={{ background: a.color }}>
        {!desk && <IconButton icon="back" label="Zurück zum Überblick" className="-ml-3" onClick={() => navigate('/ueberblick')} />}
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="tight text-[33px] leading-[37px] font-extrabold hyphens-auto">{a.name}</h1>
            <p className="font-medium">{a.year !== null && `ab ${a.year}, `}{cardsText(a.cards.length)}</p>
          </div>
          <span className="text-[72px] leading-[62px] font-black tracking-[-0.05em] [font-stretch:80%]">{a.times}×</span>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 py-4">
        {a.cards.map((c) => <CardRow key={c.id} card={c} active={c.id === active} />)}
        {a.cards.length === 0 && <p className="px-1 py-4 text-[18px] leading-[27px]">Hier fehlt dir noch ein Beispiel. Eine einzige gute Karte reicht für den Anfang.</p>}
      </div>
      <div className="flex shrink-0 gap-2.5 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+20px)]">
        <LineButton className="flex w-17 shrink-0 items-center justify-center" aria-label="Karte hinzufügen" onClick={() => navigate(`/karte/neu?epoche=${a.id}`)}><span aria-hidden="true" className="text-[34px] leading-none font-medium">+</span></LineButton>
        <MainButton className="min-w-0 flex-1" disabled={a.askable === 0} onClick={() => void learn.round(a.id)}>{begun ? `Runde ${a.times + 1}: noch ${left}` : `Runde ${a.times + 1} lernen`}</MainButton>
      </div>
    </main>
  )
}
