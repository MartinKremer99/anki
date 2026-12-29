import { useLiveQuery } from 'dexie-react-hooks'
import { useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router'
import { cardsText, cloud, plural, repo, useApp, useMedia } from '../app-state'
import { BigNumber, IconButton, LineButton, MainButton } from '../parts'
import { useLearn } from '../useLearn'

const DAY = 86_400_000

function daysLeft(date: string | null | undefined): string {
  if (!date) return ''
  const days = Math.ceil((new Date(`${date}T00:00`).getTime() - Date.now()) / DAY)
  return days < 0 ? '' : days === 0 ? 'Heute ist der Aufsatz' : days === 1 ? 'Morgen ist der Aufsatz' : `Noch ${days} Tage bis zum Aufsatz`
}

export const minutesText = (cards: number) => {
  const minutes = Math.max(1, Math.round(cards * 0.6))
  return `etwa ${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'}`
}

/** In a browser tab Safari may clear unsent changes after a week. The installed app keeps them, so it stays quiet. */
function useUnsafeChanges(): number {
  const state = useSyncExternalStore(cloud.subscribe, cloud.getState)
  const count = useLiveQuery(() => repo.db.outbox.count(), []) ?? 0
  const installed = useMedia('(display-mode: standalone)')
  return !installed && (state === 'offline' || state === 'signin') ? count : 0
}

export function Start() {
  const { suggestion, area, settings, cards } = useApp()
  const navigate = useNavigate()
  const learn = useLearn()
  const wide = useMedia('(min-width: 900px)')
  const waiting = useUnsafeChanges()
  const s = suggestion
  const name = s ? area(s.areaId).name : ''
  const isNew = s?.times === 0
  const sub = !s ? 'Ein Zitat, ein Werk oder ein Begriff. Eine gute Karte reicht für den Anfang.'
    : s.started ? `Runde ${s.times + 1}: noch ${s.left} von ${cardsText(s.total)}.`
    : isNew ? `${cardsText(s.total)}, ${minutesText(s.total)}.`
    : `Runde ${s.times + 1} hat ${cardsText(s.total)}, ${minutesText(s.total)}.`

  return (
    <main className="page flex flex-col bg-sun wide:px-12 wide:py-10">
      <div className="flex min-h-12 items-center justify-between gap-4 font-semibold">
        <span>{!s ? 'Willkommen' : s.started ? 'Angefangen' : 'Am wenigsten gelernt'}</span>
        <span className="ml-auto text-right">{daysLeft(settings?.examDate)}</span>
        {!wide && <IconButton icon="settings" label="Einstellungen" className="-mr-3" onClick={() => navigate('/einstellungen')} />}
      </div>
      <h1 className="mt-7 flex flex-col wide:mt-12">
        {s && <BigNumber>{isNew ? 'Neu' : `${s.times}×`}</BigNumber>}
        <span className="tight mt-7 text-[40px] leading-[43px] font-extrabold hyphens-auto wide:text-[52px] wide:leading-14">{!s ? (cards.length ? 'Noch keine fertige Karte' : 'Deine erste Karte') : isNew ? name : `${name} gelernt`}</span>
      </h1>
      <p className="mt-2.5 text-[18px] leading-[26px] wide:text-[20px]">{sub}</p>
      {waiting > 0 && <p className="mt-4 font-semibold">{plural(waiting, 'Änderung ist', 'Änderungen sind')} noch nicht gesichert. Öffne die App bald mit Internet.</p>}
      <div className="mt-auto flex flex-col gap-3 pt-6">
        {s ? <MainButton sun onClick={() => learn.round(s.areaId)}>{s.started ? 'Weiterlernen' : 'Lernen'}</MainButton> : <MainButton sun onClick={() => navigate('/karte/neu')}>Karte schreiben</MainButton>}
        <div className="grid grid-cols-3 gap-2.5">
          {s ? <LineButton small onClick={() => navigate('/karte/neu')}>Neue Karte</LineButton> : <LineButton small onClick={() => navigate('/import')}>Einfügen</LineButton>}
          <LineButton small onClick={() => navigate('/ueberblick')}>Überblick</LineButton>
          <LineButton small onClick={() => navigate('/themen')}>Themen</LineButton>
        </div>
      </div>
    </main>
  )
}
